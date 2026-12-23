//! Small helpers over WebGL 2.

use js_sys::{Object, Uint32Array};
use std::cell::RefCell;
use wasm_bindgen::prelude::*;
pub use web_sys::WebGl2RenderingContext as Gl;
use web_sys::{WebGlFramebuffer, WebGlProgram, WebGlRenderbuffer, WebGlShader, WebGlTexture, WebGlUniformLocation};

/// Every sampler has a texture unit of its own, the same in every shader, so
/// textures are bound once and stay bound.
const UNITS: [&str; 19] = [
    "uAlbedo", "uRelief", "uLight", "uLean", "uShadow", "uWeather", "uEnv0", "uEnv1", "uEnv2", "uRoad", "uMirror", "uFog", "uDome", "uAir",
    "uFrom", "uBloom", "uOld", "uRaw", "uWide",
];

pub fn bind(gl: &Gl, name: &str, target: u32, texture: Option<&WebGlTexture>) {
    let unit = UNITS.iter().position(|u| *u == name).expect("a sampler without a unit");
    gl.active_texture(Gl::TEXTURE0 + unit as u32);
    gl.bind_texture(target, texture);
}

pub struct Program {
    pub id: WebGlProgram,
    name: &'static str,
    shaders: [WebGlShader; 2],
    places: RefCell<Vec<(&'static str, Option<WebGlUniformLocation>)>>,
}

impl Program {
    /// Hands the sources to the driver and returns at once. Drivers compile on
    /// threads of their own, so the textures can be made in the meantime.
    pub fn new(gl: &Gl, name: &'static str, vert: &[&str], frag: &[&str]) -> Program {
        let id = gl.create_program().unwrap();
        let shaders = [(Gl::VERTEX_SHADER, vert), (Gl::FRAGMENT_SHADER, frag)].map(|(kind, parts)| {
            let s = gl.create_shader(kind).unwrap();
            gl.shader_source(&s, &format!("#version 300 es\n{}", parts.concat()));
            gl.compile_shader(&s);
            gl.attach_shader(&id, &s);
            s
        });
        gl.link_program(&id);
        Program { id, name, shaders, places: RefCell::default() }
    }

    /// Waits for the driver, and sets what never changes.
    pub fn finish(&self, gl: &Gl) -> Result<(), String> {
        if !gl.get_program_parameter(&self.id, Gl::LINK_STATUS).is_truthy() {
            let logs: Vec<String> = self.shaders.iter().filter_map(|s| gl.get_shader_info_log(s)).collect();
            return Err(format!("{}: {} {}", self.name, gl.get_program_info_log(&self.id).unwrap_or_default(), logs.join(" ")));
        }
        self.shaders.iter().for_each(|s| gl.delete_shader(Some(s)));
        gl.use_program(Some(&self.id));
        for (unit, name) in UNITS.iter().enumerate() {
            if let Some(at) = gl.get_uniform_location(&self.id, name) {
                gl.uniform1i(Some(&at), unit as i32);
            }
        }
        let block = gl.get_uniform_block_index(&self.id, "Frame");
        if block != Gl::INVALID_INDEX {
            gl.uniform_block_binding(&self.id, block, 0);
        }
        Ok(())
    }

    pub fn set(&self, gl: &Gl, name: &'static str, v: [f32; 4]) {
        let mut places = self.places.borrow_mut();
        let k = places.iter().position(|p| p.0 == name).unwrap_or_else(|| {
            places.push((name, gl.get_uniform_location(&self.id, name)));
            places.len() - 1
        });
        gl.uniform4f(places[k].1.as_ref(), v[0], v[1], v[2], v[3]);
    }
}

/// How a texture is read between and beyond its pixels.
#[derive(Clone, Copy)]
pub struct Read {
    pub mips: bool,
    pub repeat: bool,
}
pub const EDGE: Read = Read { mips: false, repeat: false };
pub const EDGE_MIPS: Read = Read { mips: true, repeat: false };
pub const TILED: Read = Read { mips: true, repeat: true };

/// Makes an empty texture. `size` is width, height and, for stacks, depth.
pub fn texture(gl: &Gl, target: u32, format: u32, size: [i32; 3], levels: i32, read: Read) -> WebGlTexture {
    let t = gl.create_texture().unwrap();
    gl.active_texture(Gl::TEXTURE31);
    gl.bind_texture(target, Some(&t));
    match target {
        Gl::TEXTURE_2D | Gl::TEXTURE_CUBE_MAP => gl.tex_storage_2d(target, levels, format, size[0], size[1]),
        _ => gl.tex_storage_3d(target, levels, format, size[0], size[1], size[2]),
    }
    let put = |k: u32, v: u32| gl.tex_parameteri(target, k, v as i32);
    put(Gl::TEXTURE_MIN_FILTER, if read.mips { Gl::LINEAR_MIPMAP_LINEAR } else { Gl::LINEAR });
    put(Gl::TEXTURE_MAG_FILTER, Gl::LINEAR);
    let wrap = if read.repeat { Gl::REPEAT } else { Gl::CLAMP_TO_EDGE };
    put(Gl::TEXTURE_WRAP_S, wrap);
    put(Gl::TEXTURE_WRAP_T, wrap);
    if target == Gl::TEXTURE_3D {
        put(Gl::TEXTURE_WRAP_R, wrap);
    }
    t
}

/// Fills one level of a flat texture from bytes. It must be the one last made.
pub fn fill(gl: &Gl, format: u32, w: i32, h: i32, data: &[u8]) -> Result<(), JsValue> {
    gl.pixel_storei(Gl::UNPACK_ALIGNMENT, 1);
    gl.tex_sub_image_2d_with_i32_and_i32_and_u32_and_type_and_opt_u8_array(Gl::TEXTURE_2D, 0, 0, 0, w, h, format, Gl::UNSIGNED_BYTE, Some(data))
}

/// Fills a flat or solid texture with shared-exponent colours.
pub fn fill_light(gl: &Gl, target: u32, size: [i32; 3], data: &[u32]) -> Result<(), JsValue> {
    // SAFETY: nothing allocates between making the view and the upload.
    let view: Object = unsafe { Uint32Array::view(data) }.into();
    let kind = Gl::UNSIGNED_INT_5_9_9_9_REV;
    if target == Gl::TEXTURE_3D {
        gl.tex_sub_image_3d_with_opt_array_buffer_view(target, 0, 0, 0, 0, size[0], size[1], size[2], Gl::RGB, kind, Some(&view))
    } else {
        gl.tex_sub_image_2d_with_i32_and_i32_and_u32_and_type_and_opt_array_buffer_view(target, 0, 0, 0, size[0], size[1], Gl::RGB, kind, Some(&view))
    }
}

/// Somewhere to draw. The textures are freed when it is replaced.
pub struct Target {
    pub fbo: WebGlFramebuffer,
    pub texture: Option<WebGlTexture>,
    buffers: Vec<WebGlRenderbuffer>,
    pub w: i32,
    pub h: i32,
}

impl Target {
    /// A picture that can be read back as a texture.
    pub fn picture(gl: &Gl, format: u32, w: i32, h: i32, depth: bool, read: Read) -> Target {
        let levels = if read.mips { 32 - (w.max(h) as u32).leading_zeros() as i32 } else { 1 };
        let t = texture(gl, Gl::TEXTURE_2D, format, [w, h, 1], levels, read);
        let mut out = Target { fbo: gl.create_framebuffer().unwrap(), texture: None, buffers: vec![], w, h };
        out.bind(gl);
        gl.framebuffer_texture_2d(Gl::FRAMEBUFFER, Gl::COLOR_ATTACHMENT0, Gl::TEXTURE_2D, Some(&t), 0);
        out.texture = Some(t);
        if depth {
            out.buffer(gl, Gl::DEPTH_COMPONENT24, Gl::DEPTH_ATTACHMENT, 0);
        }
        out
    }

    /// Several samples a pixel, for smooth edges.
    pub fn sampled(gl: &Gl, format: u32, w: i32, h: i32, samples: i32) -> Target {
        let mut out = Target { fbo: gl.create_framebuffer().unwrap(), texture: None, buffers: vec![], w, h };
        out.bind(gl);
        out.buffer(gl, format, Gl::COLOR_ATTACHMENT0, samples);
        out.buffer(gl, Gl::DEPTH_COMPONENT24, Gl::DEPTH_ATTACHMENT, samples);
        out
    }

    fn buffer(&mut self, gl: &Gl, format: u32, place: u32, samples: i32) {
        let b = gl.create_renderbuffer().unwrap();
        gl.bind_renderbuffer(Gl::RENDERBUFFER, Some(&b));
        gl.renderbuffer_storage_multisample(Gl::RENDERBUFFER, samples, format, self.w, self.h);
        gl.framebuffer_renderbuffer(Gl::FRAMEBUFFER, place, Gl::RENDERBUFFER, Some(&b));
        self.buffers.push(b);
    }

    pub fn bind(&self, gl: &Gl) {
        gl.bind_framebuffer(Gl::FRAMEBUFFER, Some(&self.fbo));
        gl.viewport(0, 0, self.w, self.h);
    }

    pub fn free(&self, gl: &Gl) {
        gl.delete_framebuffer(Some(&self.fbo));
        gl.delete_texture(self.texture.as_ref());
        self.buffers.iter().for_each(|b| gl.delete_renderbuffer(Some(b)));
    }
}
