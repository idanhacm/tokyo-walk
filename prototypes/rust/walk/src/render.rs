//! Draws the street. The heavy work, tracing light, was done beforehand; what
//! is left for each frame is a few dozen draw calls and a handful of filters.

use crate::gl::*;
use crate::load::Pack;
use crate::view::*;
use scene::math::*;
use scene::mesh::*;
use scene::pack::*;
use scene::{road, surface};
use wasm_bindgen::prelude::*;
use web_sys::{WebGlBuffer, WebGlTexture, WebGlVertexArrayObject};

macro_rules! shader {
    ($name:literal) => {
        include_str!(concat!("shaders/", $name))
    };
}

/// What the camera and the air do at each time of day.
struct Look {
    exposure: f32,
    haze: f32,
    wet: f32,
    bloom: f32,
    /// How far the eye adapts to dark and bright parts of the view, and the
    /// camera's exposure to all of it.
    ease: f32,
    meter: f32,
}
const LOOKS: [Look; 3] = [
    Look { exposure: 0.42, haze: 0.0026, wet: 0.72, bloom: 0.035, ease: 0.22, meter: 0.30 },
    Look { exposure: 0.60, haze: 0.0042, wet: 0.88, bloom: 0.050, ease: 0.26, meter: 0.25 },
    Look { exposure: 0.60, haze: 0.0110, wet: 1.0, bloom: 0.060, ease: 0.16, meter: 0.12 },
];

/// Where the street is photographed for reflections. The shaders know these too.
const PROBES: [V3; 3] = [v3(0.2, 2.4, 14.0), v3(-0.6, 2.4, 2.0), v3(0.0, 2.4, -11.6)];
const PROBE_LEVELS: i32 = 7;

const FOG: [i32; 2] = [8 * 80, 4 * 45];
const BLOOM_LEVELS: usize = 6;
const BLOOM_SPREAD: f32 = 0.85;
/// The bloom level the eye adapts to, about a thirtieth of the picture's size.
const WIDE: usize = 4;
/// The picture in the wet road reaches a little past the screen, for the rays
/// that scatter out of it.
const MIRROR_MARGIN: f32 = 1.12;

/// The block of numbers every shader shares.
#[repr(C)]
#[derive(Clone, Copy)]
struct Frame {
    cam: Mat,
    back: Mat,
    glass: Mat,
    eye: [f32; 4],
    sun: [f32; 4],
    sun_light: [f32; 4],
    sky: [f32; 4],
    size: [f32; 4],
}

struct Programs {
    solid: Program,
    glass: Program,
    ground: Program,
    sky: Program,
    wire: Program,
    /// Simpler versions, for what is only seen in reflections.
    plain: [Program; 5],
    fog: Program,
    cube: Program,
    down: Program,
    up: Program,
    keep: Program,
    film: Program,
}

impl Programs {
    fn new(gl: &Gl, small: bool) -> Programs {
        let common = shader!("common.glsl");
        let v = |a: V3| format!("vec3({:?}, {:?}, {:?})", a.x, a.y, a.z);
        let air = format!("\nconst vec3 AIR_LO = {}, AIR_HI = {};\n", v(AIR_LO), v(AIR_HI));
        let (lit, world, screen) = (shader!("lit.glsl"), shader!("world.vert"), shader!("screen.vert"));
        let shares = format!("\nconst int SHARES = {};\n", if small { 5 } else { 8 });
        let world = |name, plain: bool, frag: &str| {
            let plain = if plain { "#define PLAIN\n" } else { "" };
            Program::new(gl, name, &[common, world], &[plain, common, &shares, lit, frag])
        };
        let full = |name, frag: &str| Program::new(gl, name, &[common, screen], &[common, &air, frag]);
        let wire = |name, plain| Program::new(gl, name, &[common, shader!("wire.vert")], &[plain, common, &air, shader!("wire.frag")]);
        Programs {
            solid: world("solid", false, shader!("solid.frag")),
            glass: world("glass", false, shader!("glass.frag")),
            ground: world("ground", false, shader!("ground.frag")),
            sky: full("sky", shader!("sky.frag")),
            wire: wire("wire", ""),
            plain: [
                world("plain solid", true, shader!("solid.frag")),
                world("plain glass", true, shader!("glass.frag")),
                world("plain ground", true, shader!("ground.frag")),
                Program::new(gl, "plain sky", &[common, screen], &["#define PLAIN\n", common, shader!("sky.frag")]),
                wire("plain wire", "#define PLAIN\n"),
            ],
            fog: full("fog", shader!("fog.frag")),
            cube: full("cube", shader!("cube.frag")),
            down: full("down", shader!("down.frag")),
            up: full("up", shader!("up.frag")),
            keep: full("keep", shader!("keep.frag")),
            film: Program::new(gl, "film", &[common, shader!("film.vert")], &[common, shader!("film.frag")]),
        }
    }

    fn all(&self) -> impl Iterator<Item = &Program> {
        [&self.solid, &self.glass, &self.ground, &self.sky, &self.wire, &self.fog, &self.cube, &self.down, &self.up, &self.keep, &self.film]
            .into_iter()
            .chain(&self.plain)
    }
}

/// One time of day, ready on the GPU.
struct Time {
    light: WebGlTexture,
    lean: WebGlTexture,
    shadow: WebGlTexture,
    dome: WebGlTexture,
    air: WebGlTexture,
    probes: Vec<WebGlTexture>,
    moment: Moment,
}

/// Everything whose size follows the window.
struct Targets {
    main: Target,
    clean: Target,
    kept: Target,
    old: Target,
    mirror: Target,
    bloom: Vec<Target>,
}

/// What the last frame took.
#[derive(Clone, Copy, Default, Debug)]
pub struct Stats {
    pub calls: u32,
    pub triangles: u32,
    pub width: i32,
    pub height: i32,
}

pub struct Renderer {
    pub gl: Gl,
    programs: Programs,
    street: WebGlVertexArrayObject,
    wires: WebGlVertexArrayObject,
    nothing: WebGlVertexArrayObject,
    wire_count: i32,
    chunks: Vec<Chunk>,
    /// Shared numbers for the main view, the picture in the road, and the haze.
    blocks: [WebGlBuffer; 3],
    albedo: WebGlTexture,
    relief: WebGlTexture,
    material_size: i32,
    dark: WebGlTexture,
    fog: Target,
    times: [Option<Time>; 3],
    now: usize,
    targets: Option<Targets>,
    /// Phones get smaller reflections.
    small: bool,
    samples: i32,
    frame: u32,
    pub stats: Stats,
}

fn bytes<T>(v: &[T]) -> &[u8] {
    // SAFETY: only used on plain numbers without padding.
    unsafe { std::slice::from_raw_parts(v.as_ptr().cast(), std::mem::size_of_val(v)) }
}

impl Renderer {
    pub fn new(gl: Gl, mesh: &mut Mesh, small: bool) -> Result<Renderer, String> {
        if gl.get_extension("EXT_color_buffer_float").ok().flatten().is_none() && gl.get_extension("EXT_color_buffer_half_float").ok().flatten().is_none() {
            return Err("This device can't draw in high dynamic range.".into());
        }
        let programs = Programs::new(&gl, small);

        let street = gl.create_vertex_array().unwrap();
        gl.bind_vertex_array(Some(&street));
        let buffer = |target: u32, data: &[u8]| {
            let b = gl.create_buffer().unwrap();
            gl.bind_buffer(target, Some(&b));
            gl.buffer_data_with_u8_array(target, data, Gl::STATIC_DRAW);
        };
        buffer(Gl::ARRAY_BUFFER, bytes(&mesh.verts));
        buffer(Gl::ELEMENT_ARRAY_BUFFER, bytes(&mesh.index));
        let step = std::mem::size_of::<Vertex>() as i32;
        for (at, (count, kind, offset)) in [
            (3, Gl::FLOAT, 0),
            (2, Gl::FLOAT, 12),
            (4, Gl::BYTE, 20),
            (4, Gl::BYTE, 24),
            (2, Gl::UNSIGNED_SHORT, 28),
            (4, Gl::UNSIGNED_BYTE, 32),
            (4, Gl::UNSIGNED_BYTE, 36),
        ]
        .into_iter()
        .enumerate()
        {
            let at = at as u32;
            gl.enable_vertex_attrib_array(at);
            if at == 5 {
                gl.vertex_attrib_i_pointer_with_i32(at, count, kind, step, offset);
            } else {
                gl.vertex_attrib_pointer_with_i32(at, count, kind, kind != Gl::FLOAT, step, offset);
            }
        }

        let wires = gl.create_vertex_array().unwrap();
        gl.bind_vertex_array(Some(&wires));
        let mut ends: Vec<f32> = vec![];
        for w in &mesh.wires {
            for p in w.points.windows(2) {
                ends.extend([p[0].x, p[0].y, p[0].z, w.radius, p[1].x, p[1].y, p[1].z]);
            }
        }
        buffer(Gl::ARRAY_BUFFER, bytes(&ends));
        for (at, count, offset) in [(0, 4, 0), (1, 3, 16)] {
            gl.enable_vertex_attrib_array(at);
            gl.vertex_attrib_pointer_with_i32(at, count, Gl::FLOAT, false, 28, offset);
            gl.vertex_attrib_divisor(at, 1);
        }
        let nothing = gl.create_vertex_array().unwrap();
        gl.bind_vertex_array(None);

        let blocks = [0; 3].map(|_| {
            let b = gl.create_buffer().unwrap();
            gl.bind_buffer(Gl::UNIFORM_BUFFER, Some(&b));
            gl.buffer_data_with_i32(Gl::UNIFORM_BUFFER, std::mem::size_of::<Frame>() as i32, Gl::DYNAMIC_DRAW);
            b
        });

        let n = if small { 512 } else { 1024 };
        let levels = 32 - (n as u32).leading_zeros() as i32;
        let stack = |format| {
            let t = texture(&gl, Gl::TEXTURE_2D_ARRAY, format, [n, n, surface::LAYERS as i32], levels, TILED);
            sharpen(&gl, Gl::TEXTURE_2D_ARRAY, if small { 4.0 } else { 8.0 });
            t
        };
        let (albedo, relief) = (stack(Gl::SRGB8_ALPHA8), stack(Gl::RGBA8));
        bind(&gl, "uAlbedo", Gl::TEXTURE_2D_ARRAY, Some(&albedo));
        bind(&gl, "uRelief", Gl::TEXTURE_2D_ARRAY, Some(&relief));

        let dark = texture(&gl, Gl::TEXTURE_2D, Gl::R8, [1, 1, 1], 1, EDGE);
        fill(&gl, Gl::RED, 1, 1, &[0]).map_err(|e| format!("{e:?}"))?;
        let fog = Target::picture(&gl, Gl::RGBA16F, FOG[0], FOG[1], false, EDGE);
        bind(&gl, "uFog", Gl::TEXTURE_2D, fog.texture.as_ref());

        let most = gl
            .get_internalformat_parameter(Gl::RENDERBUFFER, Gl::RGB10_A2, Gl::SAMPLES)
            .ok()
            .and_then(|v| js_sys::Int32Array::new(&v).to_vec().first().copied())
            .unwrap_or(0);
        Ok(Renderer {
            programs,
            street,
            wires,
            nothing,
            wire_count: ends.len() as i32 / 7,
            chunks: std::mem::take(&mut mesh.chunks),
            blocks,
            albedo,
            relief,
            material_size: n,
            dark,
            fog,
            times: [None, None, None],
            now: 0,
            targets: None,
            small,
            samples: most.min(4),
            frame: 0,
            stats: Stats::default(),
            gl,
        })
    }

    /// Makes one material and hands it to the GPU.
    pub fn material(&self, layer: u8) -> Result<(), JsValue> {
        let gl = &self.gl;
        let n = self.material_size;
        let l = surface::build(layer, n as usize);
        gl.pixel_storei(Gl::UNPACK_ALIGNMENT, 1);
        for (t, data) in [(&self.albedo, &l.albedo), (&self.relief, &l.normal)] {
            gl.active_texture(Gl::TEXTURE31);
            gl.bind_texture(Gl::TEXTURE_2D_ARRAY, Some(t));
            gl.tex_sub_image_3d_with_opt_u8_array(Gl::TEXTURE_2D_ARRAY, 0, 0, 0, layer as i32, n, n, 1, Gl::RGBA, Gl::UNSIGNED_BYTE, Some(data))?;
            if layer as usize + 1 == surface::LAYERS {
                gl.generate_mipmap(Gl::TEXTURE_2D_ARRAY);
            }
        }
        Ok(())
    }

    /// The painted road and the slow noise that weathers everything.
    pub fn maps(&self) -> Result<(), JsValue> {
        let gl = &self.gl;
        let (w, h) = (road::WIDTH as i32, road::HEIGHT as i32);
        let t = texture(gl, Gl::TEXTURE_2D, Gl::RGBA8, [w, h, 1], 6, EDGE_MIPS);
        sharpen(gl, Gl::TEXTURE_2D, 8.0);
        fill(gl, Gl::RGBA, w, h, &road::map())?;
        gl.generate_mipmap(Gl::TEXTURE_2D);
        bind(gl, "uRoad", Gl::TEXTURE_2D, Some(&t));
        let t = texture(gl, Gl::TEXTURE_2D, Gl::RGBA8, [512, 512, 1], 10, TILED);
        fill(gl, Gl::RGBA, 512, 512, &surface::weather(512))?;
        gl.generate_mipmap(Gl::TEXTURE_2D);
        bind(gl, "uWeather", Gl::TEXTURE_2D, Some(&t));
        Ok(())
    }

    /// Waits for the shaders.
    pub fn finish(&self) -> Result<(), String> {
        self.programs.all().try_for_each(|p| p.finish(&self.gl))?;
        let p = &self.programs.ground;
        self.gl.use_program(Some(&p.id));
        let m = road::MAP;
        p.set(&self.gl, "uRoadMap", [m[0], m[1], m[2] - m[0], m[3] - m[1]]);
        Ok(())
    }

    pub fn ready(&self, time: usize) -> bool {
        self.times[time].is_some()
    }

    /// Unpacks one time of day and photographs the street for its reflections.
    pub fn prepare(&mut self, pack: &Pack, mesh: &Mesh, time: usize) -> Result<(), JsValue> {
        let gl = &self.gl;
        let (w, h) = (ATLAS_WIDTH as i32, mesh.atlas_height as i32);
        let light = texture(gl, Gl::TEXTURE_2D, Gl::RGB9_E5, [w, h, 1], 1, EDGE);
        fill_light(gl, Gl::TEXTURE_2D, [w, h, 1], &pack.light(mesh, time))?;
        let lean = texture(gl, Gl::TEXTURE_2D, Gl::RGBA8, [w, h, 1], 1, EDGE);
        fill(gl, Gl::RGBA, w, h, &pack.lean(mesh, time))?;
        let shadow = if time < 2 {
            let k = SUN_SCALE as i32;
            // Two smaller sizes are safe: patches start on multiples of four.
            let t = texture(gl, Gl::TEXTURE_2D, Gl::R8, [w * k, h * k, 1], 3, EDGE_MIPS);
            fill(gl, Gl::RED, w * k, h * k, &pack.shadow(mesh, time))?;
            gl.generate_mipmap(Gl::TEXTURE_2D);
            t
        } else {
            self.dark.clone()
        };
        let size = [SKY[0] as i32, SKY[1] as i32, 1];
        let dome = texture(gl, Gl::TEXTURE_2D, Gl::RGB9_E5, size, 1, EDGE);
        gl.tex_parameteri(Gl::TEXTURE_2D, Gl::TEXTURE_WRAP_S, Gl::REPEAT as i32);
        fill_light(gl, Gl::TEXTURE_2D, size, &pack.sky(time))?;
        let size = AIR.map(|v| v as i32);
        let air = texture(gl, Gl::TEXTURE_3D, Gl::RGB9_E5, size, 1, EDGE);
        fill_light(gl, Gl::TEXTURE_3D, size, &pack.air(time))?;
        self.times[time] = Some(Time { light, lean, shadow, dome, air, probes: vec![], moment: pack.moments[time] });
        let before = self.now;
        self.show(time);
        self.photograph(time);
        self.show(before);
        Ok(())
    }

    /// Picks the time of day that is drawn from now on.
    pub fn show(&mut self, time: usize) {
        let Some(t) = &self.times[time] else { return };
        let gl = &self.gl;
        for (name, texture) in [("uLight", &t.light), ("uLean", &t.lean), ("uShadow", &t.shadow), ("uDome", &t.dome)] {
            bind(gl, name, Gl::TEXTURE_2D, Some(texture));
        }
        bind(gl, "uAir", Gl::TEXTURE_3D, Some(&t.air));
        for (name, probe) in ["uEnv0", "uEnv1", "uEnv2"].into_iter().zip(&t.probes) {
            bind(gl, name, Gl::TEXTURE_CUBE_MAP, Some(probe));
        }
        self.now = time;
    }

    /// Takes the pictures that windows and walls reflect, sharp and blurred.
    fn photograph(&mut self, time: usize) {
        let gl = self.gl.clone();
        let n = if self.small { 256 } else { 512 };
        let raw = texture(&gl, Gl::TEXTURE_CUBE_MAP, Gl::RGBA16F, [n, n, 1], 32 - (n as u32).leading_zeros() as i32, EDGE_MIPS);
        bind(&gl, "uRaw", Gl::TEXTURE_CUBE_MAP, Some(&raw));
        let sharp = Target::picture(&gl, Gl::RGBA16F, n, n, true, EDGE);
        let blurred = gl.create_framebuffer().unwrap();
        for eye in PROBES {
            for (f, [right, up, ahead]) in FACES.into_iter().enumerate() {
                sharp.bind(&gl);
                gl.framebuffer_texture_2d(Gl::FRAMEBUFFER, Gl::COLOR_ATTACHMENT0, Gl::TEXTURE_CUBE_MAP_POSITIVE_X + f as u32, Some(&raw), 0);
                let cam = mul(&lens(1.0, 1.0, 0.05, 600.0, [0.0; 2]), &place(eye, right, up, ahead));
                self.share(1, &cam, &cam, eye, [n as f32, n as f32]);
                self.scene(&cam, eye, true, false);
            }
            gl.active_texture(Gl::TEXTURE31);
            gl.bind_texture(Gl::TEXTURE_CUBE_MAP, Some(&raw));
            gl.generate_mipmap(Gl::TEXTURE_CUBE_MAP);

            let out = texture(&gl, Gl::TEXTURE_CUBE_MAP, Gl::RGBA16F, [n, n, 1], PROBE_LEVELS, EDGE_MIPS);
            gl.bind_framebuffer(Gl::FRAMEBUFFER, Some(&blurred));
            gl.use_program(Some(&self.programs.cube.id));
            for level in 0..PROBE_LEVELS {
                // The roughness whose reflections are read from this level.
                let k = level as f32 / (PROBE_LEVELS - 1) as f32;
                let rough = (1.7 - (2.89 - 2.8 * k).max(0.0).sqrt()) / 1.4;
                gl.viewport(0, 0, n >> level, n >> level);
                for f in 0..6 {
                    gl.framebuffer_texture_2d(Gl::FRAMEBUFFER, Gl::COLOR_ATTACHMENT0, Gl::TEXTURE_CUBE_MAP_POSITIVE_X + f, Some(&out), level);
                    self.programs.cube.set(&gl, "uFace", [f as f32, rough, n as f32, 0.0]);
                    self.screen();
                }
            }
            self.times[time].as_mut().unwrap().probes.push(out);
        }
        bind(&gl, "uRaw", Gl::TEXTURE_CUBE_MAP, None);
        gl.delete_texture(Some(&raw));
        gl.delete_framebuffer(Some(&blurred));
        sharp.free(&gl);
    }

    /// Fills in the numbers the shaders share, and points the shaders at them.
    fn share(&self, block: usize, cam: &Mat, glass: &Mat, eye: V3, size: [f32; 2]) {
        let gl = &self.gl;
        let look = &LOOKS[self.now];
        let m = &self.times[self.now].as_ref().expect("a time of day that was not prepared").moment;
        let day = if self.now < 2 { 1.0 } else { 0.0 };
        let wide = |a: [f32; 3], w: f32| [a[0], a[1], a[2], w];
        let f = Frame {
            cam: *cam,
            back: invert(cam),
            glass: *glass,
            eye: wide(eye.arr(), look.exposure),
            sun: wide(m.sun, day),
            sun_light: wide(m.sun_light, 1.0 - day),
            sky: wide(m.sky_mean, look.haze),
            size: [size[0], size[1], (self.frame % 61) as f32, look.wet],
        };
        gl.bind_buffer_base(Gl::UNIFORM_BUFFER, 0, Some(&self.blocks[block]));
        gl.buffer_sub_data_with_i32_and_u8_array(Gl::UNIFORM_BUFFER, 0, bytes(&[f]));
    }

    fn screen(&self) {
        self.gl.bind_vertex_array(Some(&self.nothing));
        self.gl.draw_arrays(Gl::TRIANGLES, 0, 3);
    }

    /// Draws buildings, windows, road, sky and wires, nearest buildings first
    /// so what they hide is never shaded.
    fn scene(&mut self, cam: &Mat, eye: V3, plain: bool, wires: bool) {
        let gl = &self.gl;
        gl.clear(Gl::COLOR_BUFFER_BIT | Gl::DEPTH_BUFFER_BIT);
        gl.enable(Gl::DEPTH_TEST);
        gl.enable(Gl::CULL_FACE);
        let sides = sides(cam);
        let mut seen: Vec<(f32, &Chunk)> = self.chunks.iter().filter(|c| in_sight(&sides, c.lo, c.hi)).map(|c| (away(eye, c.lo, c.hi), c)).collect();
        seen.sort_by(|a, b| a.0.total_cmp(&b.0));
        let p = &self.programs;
        let use_ = if plain { p.plain.each_ref() } else { [&p.solid, &p.glass, &p.ground, &p.sky, &p.wire] };
        gl.bind_vertex_array(Some(&self.street));
        for kind in 0..3 {
            let mut started = false;
            for (_, c) in &seen {
                let (first, count) = c.ranges[kind];
                if count == 0 {
                    continue;
                }
                if !std::mem::replace(&mut started, true) {
                    gl.use_program(Some(&use_[kind].id));
                }
                gl.draw_elements_with_i32(Gl::TRIANGLES, count as i32, Gl::UNSIGNED_INT, first as i32 * 4);
                self.stats.calls += 1;
                self.stats.triangles += count / 3;
            }
        }
        gl.disable(Gl::CULL_FACE);
        gl.depth_mask(false);
        gl.depth_func(Gl::LEQUAL);
        gl.use_program(Some(&use_[3].id));
        self.screen();
        self.stats.calls += 1;
        if wires {
            gl.enable(Gl::BLEND);
            // The picture in the road keeps distances in alpha: leave those.
            gl.blend_func_separate(Gl::SRC_ALPHA, Gl::ONE_MINUS_SRC_ALPHA, Gl::ZERO, Gl::ONE);
            gl.use_program(Some(&use_[4].id));
            gl.bind_vertex_array(Some(&self.wires));
            gl.draw_arrays_instanced(Gl::TRIANGLE_STRIP, 0, 4, self.wire_count);
            gl.disable(Gl::BLEND);
            self.stats.calls += 1;
            self.stats.triangles += self.wire_count as u32 * 2;
        }
        gl.depth_func(Gl::LESS);
        gl.depth_mask(true);
        gl.disable(Gl::DEPTH_TEST);
    }

    /// Makes the pictures that follow the window's size. True if it changed.
    pub fn resize(&mut self, w: i32, h: i32) -> bool {
        if self.targets.as_ref().is_some_and(|t| t.main.w == w && t.main.h == h) {
            return false;
        }
        let gl = &self.gl;
        if let Some(t) = self.targets.take() {
            [&t.main, &t.clean, &t.kept, &t.old, &t.mirror].into_iter().chain(&t.bloom).for_each(|t| t.free(gl));
        }
        let share = if self.small { 0.4 } else { 0.5 };
        let part = |v: i32, k: f32| ((v as f32 * k) as i32).max(8);
        let t = Targets {
            main: Target::sampled(gl, Gl::RGB10_A2, w, h, self.samples),
            clean: Target::picture(gl, Gl::RGB10_A2, w, h, false, EDGE),
            kept: Target::picture(gl, Gl::RGBA16F, w, h, false, EDGE),
            old: Target::picture(gl, Gl::RGB10_A2, w, h, false, EDGE),
            mirror: Target::picture(gl, Gl::RGBA16F, part(w, share), part(h, share), true, EDGE_MIPS),
            bloom: (1..=BLOOM_LEVELS).map(|i| Target::picture(gl, Gl::RGBA16F, (w >> i).max(2), (h >> i).max(2), false, EDGE)).collect(),
        };
        bind(gl, "uMirror", Gl::TEXTURE_2D, t.mirror.texture.as_ref());
        sharpen(gl, Gl::TEXTURE_2D, if self.small { 4.0 } else { 16.0 });
        bind(gl, "uOld", Gl::TEXTURE_2D, t.old.texture.as_ref());
        self.targets = Some(t);
        true
    }

    /// Holds on to the last picture, to fade from it.
    pub fn remember(&self, still: u32) {
        let Some(t) = &self.targets else { return };
        let gl = &self.gl;
        t.old.bind(gl);
        gl.use_program(Some(&self.programs.keep.id));
        self.programs.keep.set(gl, "uStep", [0.0, 0.0, 0.0, 1.0]);
        bind(gl, "uFrom", Gl::TEXTURE_2D, if still > 0 { &t.kept } else { &t.clean }.texture.as_ref());
        self.screen();
    }

    /// Draws one frame. `still` counts the frames since the camera stopped:
    /// each of them is averaged in, until the picture has settled. `old` is how
    /// much of the remembered picture shows through.
    pub fn draw(&mut self, cam: &Camera, canvas: [i32; 2], still: u32, old: f32) {
        let Some(t) = self.targets.take() else { return };
        let gl = self.gl.clone();
        self.stats = Stats { width: t.main.w, height: t.main.h, ..Stats::default() };
        self.frame = self.frame.wrapping_add(1);
        let [right, up, ahead] = cam.axes();
        let world = place(cam.eye, right, up, ahead);
        let aspect = canvas[0] as f32 / canvas[1] as f32;
        // As tall as a wide-angle photo; on a phone held upright, wide enough.
        let k = (0.555f32).max(0.46 / aspect);
        let nudge = |i: u32, base: u32| {
            let (mut f, mut r, mut i) = (1.0, 0.0, i);
            while i > 0 {
                f /= base as f32;
                r += f * (i % base) as f32;
                i /= base;
            }
            r - 0.5
        };
        let (w, h) = (t.main.w as f32, t.main.h as f32);
        let shift = if still > 1 { [nudge(still, 2) * 2.0 / w, nudge(still, 3) * 2.0 / h] } else { [0.0; 2] };
        let view = mul(&lens(k, aspect, 0.06, 600.0, shift), &world);
        let glass = mul(&lens(k * MIRROR_MARGIN, aspect, 0.06, 600.0, [0.0; 2]), &world);

        // The street upside down, as the wet road shows it.
        t.mirror.bind(&gl);
        let flipped = mul(&glass, &FLIP);
        let below = v3(cam.eye.x, -cam.eye.y, cam.eye.z);
        self.share(1, &flipped, &glass, below, [t.mirror.w as f32, t.mirror.h as f32]);
        gl.front_face(Gl::CW);
        self.scene(&flipped, below, true, true);
        gl.front_face(Gl::CCW);
        gl.active_texture(Gl::TEXTURE31);
        gl.bind_texture(Gl::TEXTURE_2D, t.mirror.texture.as_ref());
        gl.generate_mipmap(Gl::TEXTURE_2D);

        self.fog.bind(&gl);
        self.share(2, &view, &glass, cam.eye, [FOG[0] as f32, FOG[1] as f32]);
        gl.use_program(Some(&self.programs.fog.id));
        self.screen();

        t.main.bind(&gl);
        self.share(0, &view, &glass, cam.eye, [w, h]);
        self.scene(&view, cam.eye, false, true);

        gl.bind_framebuffer(Gl::DRAW_FRAMEBUFFER, Some(&t.clean.fbo));
        gl.blit_framebuffer(0, 0, t.main.w, t.main.h, 0, 0, t.main.w, t.main.h, Gl::COLOR_BUFFER_BIT, Gl::NEAREST);
        let spent = js_sys::Array::of2(&Gl::COLOR_ATTACHMENT0.into(), &Gl::DEPTH_ATTACHMENT.into());
        let _ = gl.invalidate_framebuffer(Gl::READ_FRAMEBUFFER, &spent);

        let p = &self.programs;
        bind(&gl, "uFrom", Gl::TEXTURE_2D, t.clean.texture.as_ref());
        if still > 0 {
            t.kept.bind(&gl);
            gl.use_program(Some(&p.keep.id));
            p.keep.set(&gl, "uStep", [0.0, 0.0, 0.0, 1.0 / still as f32]);
            gl.enable(Gl::BLEND);
            gl.blend_func(Gl::SRC_ALPHA, Gl::ONE_MINUS_SRC_ALPHA);
            self.screen();
            gl.disable(Gl::BLEND);
        }
        let source = if still > 0 { &t.kept } else { &t.clean };

        gl.use_program(Some(&p.down.id));
        let mut from = source;
        for (i, to) in t.bloom.iter().enumerate() {
            to.bind(&gl);
            bind(&gl, "uFrom", Gl::TEXTURE_2D, from.texture.as_ref());
            p.down.set(&gl, "uStep", [1.0 / from.w as f32, 1.0 / from.h as f32, (i == 0) as u32 as f32, 0.0]);
            self.screen();
            from = to;
        }
        gl.use_program(Some(&p.up.id));
        gl.enable(Gl::BLEND);
        gl.blend_func(Gl::ONE, Gl::ONE);
        for i in (1..BLOOM_LEVELS).rev() {
            t.bloom[i - 1].bind(&gl);
            bind(&gl, "uFrom", Gl::TEXTURE_2D, t.bloom[i].texture.as_ref());
            p.up.set(&gl, "uStep", [1.0 / t.bloom[i].w as f32, 1.0 / t.bloom[i].h as f32, 0.0, BLOOM_SPREAD]);
            self.screen();
        }
        gl.disable(Gl::BLEND);

        gl.bind_framebuffer(Gl::FRAMEBUFFER, None);
        gl.viewport(0, 0, canvas[0], canvas[1]);
        gl.use_program(Some(&p.film.id));
        bind(&gl, "uFrom", Gl::TEXTURE_2D, source.texture.as_ref());
        bind(&gl, "uBloom", Gl::TEXTURE_2D, t.bloom[0].texture.as_ref());
        bind(&gl, "uWide", Gl::TEXTURE_2D, t.bloom[WIDE].texture.as_ref());
        let all = |first: usize| (0..BLOOM_LEVELS - first).map(|i| BLOOM_SPREAD.powi(i as i32)).sum::<f32>();
        let look = &LOOKS[self.now];
        p.film.set(&gl, "uStep", [look.bloom, old, 1.0 / all(0), 1.0 / all(WIDE)]);
        p.film.set(&gl, "uEase", [look.ease, 0.20, look.meter, 0.0]);
        self.screen();
        self.stats.calls += 3 + 2 * BLOOM_LEVELS as u32;
        self.targets = Some(t);
    }
}

/// Keeps a texture sharp when seen at a slant.
fn sharpen(gl: &Gl, target: u32, most: f32) {
    if gl.get_extension("EXT_texture_filter_anisotropic").ok().flatten().is_some() {
        gl.tex_parameterf(target, 0x84FE, most);
    }
}
