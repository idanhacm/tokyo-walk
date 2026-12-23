//! Builds the street out of patches. A patch is a grid of vertices that owns a
//! rectangle in the light atlas, so every surface can hold its own baked light.

use crate::math::*;
use crate::surface::SIZE;

/// Which shader draws a surface.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
#[repr(u8)]
pub enum Kind {
    Solid = 0,
    Glass = 1,
    Ground = 2,
}

#[repr(C)]
#[derive(Clone, Copy, Default)]
pub struct Vertex {
    pub pos: [f32; 3],
    /// Texture coordinates. Panes of glass keep metres from the window's corner.
    pub uv: [f32; 2],
    pub normal: [i8; 4],
    pub tangent: [i8; 4],
    /// Place in the light atlas.
    pub light: [u16; 2],
    /// Texture layer, roughness, glow, grime. Glass: room type, width, height, seed.
    pub mat: [u8; 4],
    pub tint: [u8; 4],
}

pub struct Patch {
    pub first: u32,
    /// Where this patch's column and row positions (0 to 1) start in `Mesh::cuts`.
    pub cuts: u32,
    pub nu: u16,
    pub nv: u16,
    /// Its rectangle in the light atlas.
    pub x: u16,
    pub y: u16,
    pub w: u16,
    pub h: u16,
    /// Tall patches lie on their side in the atlas, which packs tighter.
    pub turned: bool,
    pub kind: Kind,
    pub size: [f32; 2],
}

/// A building's worth of triangles: what gets culled and sorted together.
pub struct Chunk {
    pub lo: V3,
    pub hi: V3,
    /// First index and count, for each `Kind`.
    pub ranges: [(u32, u32); 3],
}

/// An overhead wire. The browser draws it as a ribbon at least a pixel wide.
pub struct Wire {
    pub points: Vec<V3>,
    pub radius: f32,
}

pub const ATLAS_WIDTH: u32 = 1024;

#[derive(Default)]
pub struct Mesh {
    pub verts: Vec<Vertex>,
    pub index: Vec<u32>,
    pub patches: Vec<Patch>,
    pub cuts: Vec<f32>,
    pub chunks: Vec<Chunk>,
    pub wires: Vec<Wire>,
    pub atlas_height: u32,
}

/// The look of a surface.
#[derive(Clone, Copy)]
pub struct Pen {
    pub kind: Kind,
    pub layer: u8,
    pub rough: u8,
    pub glow: u8,
    pub grime: u8,
    pub tint: [u8; 4],
    pub shift: [f32; 2],
}

pub const fn rgb(hex: u32) -> [u8; 4] {
    [(hex >> 16) as u8, (hex >> 8) as u8, hex as u8, 255]
}

impl Pen {
    pub const fn new(layer: u8, hex: u32) -> Pen {
        Pen { kind: Kind::Solid, layer, rough: 128, glow: 0, grime: 110, tint: rgb(hex), shift: [0.0; 2] }
    }
    /// Scales the texture's roughness: 1 leaves it alone.
    pub const fn rough(mut self, k: f32) -> Pen {
        self.rough = (k * 128.0) as u8;
        self
    }
    pub const fn grime(mut self, g: u8) -> Pen {
        self.grime = g;
        self
    }
    /// Lamps and lit signs. The light it gives is `(glow / 255)² × GLOW × tint`.
    pub const fn glow(mut self, g: u8) -> Pen {
        self.glow = g;
        self
    }
    pub const fn tint(mut self, hex: u32) -> Pen {
        self.tint = rgb(hex);
        self
    }
    pub const fn shift(mut self, u: f32, v: f32) -> Pen {
        self.shift = [u, v];
        self
    }
    pub const fn ground(mut self) -> Pen {
        self.kind = Kind::Ground;
        self
    }
}

/// Brightest light a lamp surface can give, in the night scene's units.
pub const GLOW: f32 = 600.0;

/// A wall to build on: `r` runs right along it, `n` points out of it.
#[derive(Clone, Copy)]
pub struct Frame {
    pub o: V3,
    pub r: V3,
    pub n: V3,
}

impl Frame {
    pub fn at(&self, x: f32, y: f32, z: f32) -> V3 {
        self.o + self.r * x + UP * y + self.n * z
    }
    pub fn dir(&self, x: f32, y: f32, z: f32) -> V3 {
        self.r * x + UP * y + self.n * z
    }
    pub fn shift(&self, x: f32, y: f32, z: f32) -> Frame {
        Frame { o: self.at(x, y, z), ..*self }
    }
    /// The wall around the right-hand corner, `x` along this one.
    pub fn right(&self, x: f32) -> Frame {
        Frame { o: self.at(x, 0.0, 0.0), r: -self.n, n: self.r }
    }
    /// The wall on the left-hand side of a block `depth` deep.
    pub fn left(&self, depth: f32) -> Frame {
        Frame { o: self.at(0.0, 0.0, -depth), r: self.n, n: -self.r }
    }
    pub fn back(&self, x: f32, depth: f32) -> Frame {
        Frame { o: self.at(x, 0.0, -depth), r: -self.r, n: -self.n }
    }
}

pub const FRONT: u8 = 1;
pub const BACK: u8 = 2;
pub const LEFT: u8 = 4;
pub const RIGHT: u8 = 8;
pub const TOP: u8 = 16;
pub const BOTTOM: u8 = 32;
pub const ALL: u8 = 63;
/// Everything but the face that sits against a wall.
pub const OUT: u8 = ALL - BACK;

/// A rectangle on a wall: x, y, width, height.
#[derive(Clone, Copy, Debug)]
pub struct Rect {
    pub x: f32,
    pub y: f32,
    pub w: f32,
    pub h: f32,
}

pub const fn rect(x: f32, y: f32, w: f32, h: f32) -> Rect {
    Rect { x, y, w, h }
}

fn pack3(v: V3) -> [i8; 4] {
    let q = |a: f32| (a.clamp(-1.0, 1.0) * 127.0 + if a < 0.0 { -0.5 } else { 0.5 }) as i8;
    [q(v.x), q(v.y), q(v.z), 0]
}

#[derive(Default)]
pub struct Builder {
    pub mesh: Mesh,
    /// Light texels per metre.
    pub density: f32,
    pending: [Vec<u32>; 3],
}

impl Builder {
    pub fn new() -> Builder {
        Builder { density: 10.0, ..Default::default() }
    }

    /// Runs `f` with the light resolution scaled by `k`, for small parts.
    pub fn finer(&mut self, k: f32, f: impl FnOnce(&mut Builder)) {
        let was = self.density;
        self.density = was * k;
        f(self);
        self.density = was;
    }

    fn texels(&self, metres: f32) -> u16 {
        ((metres * self.density + 0.5) as i32 + 1).clamp(2, ATLAS_WIDTH as i32) as u16
    }

    /// The general patch: `us` and `vs` are distances in metres from the first
    /// column and row, `at` gives position, normal, tangent and uv in metres.
    pub fn grid(
        &mut self,
        pen: Pen,
        us: &[f32],
        vs: &[f32],
        hole: impl Fn(usize, usize) -> bool,
        at: impl Fn(usize, usize) -> (V3, V3, V3, [f32; 2]),
    ) {
        let (nu, nv) = (us.len() - 1, vs.len() - 1);
        let (lu, lv) = (us[nu], vs[nv]);
        let first = self.mesh.verts.len() as u32;
        let cuts = self.mesh.cuts.len() as u32;
        self.mesh.cuts.extend(us.iter().map(|u| u / lu.max(1e-6)));
        self.mesh.cuts.extend(vs.iter().map(|v| v / lv.max(1e-6)));
        let scale = match pen.kind {
            Kind::Glass => [1.0, 1.0],
            _ => SIZE[pen.layer as usize],
        };
        for j in 0..=nv {
            for i in 0..=nu {
                let (p, n, t, uv) = at(i, j);
                self.mesh.verts.push(Vertex {
                    pos: p.arr(),
                    uv: [
                        (uv[0] + pen.shift[0]) / scale[0],
                        (uv[1] + pen.shift[1]) / scale[1],
                    ],
                    normal: pack3(n),
                    tangent: pack3(t),
                    light: [0; 2],
                    mat: [pen.layer, pen.rough, pen.glow, pen.grime],
                    tint: pen.tint,
                });
            }
        }
        let row = nu as u32 + 1;
        let out = &mut self.pending[pen.kind as usize];
        for j in 0..nv {
            for i in 0..nu {
                if hole(i, j) {
                    continue;
                }
                let a = first + j as u32 * row + i as u32;
                out.extend_from_slice(&[a, a + 1, a + row + 1, a, a + row + 1, a + row]);
            }
        }
        let (w, h) = (self.texels(lu), self.texels(lv));
        let turned = h > w;
        let (w, h) = if turned { (h, w) } else { (w, h) };
        self.mesh.patches.push(Patch {
            first,
            cuts,
            nu: nu as u16,
            nv: nv as u16,
            x: 0,
            y: 0,
            w,
            h,
            turned,
            kind: pen.kind,
            size: [lu, lv],
        });
    }

    /// A flat rectangle from corner `a` towards `b` and `d`.
    pub fn quad(&mut self, pen: Pen, a: V3, b: V3, d: V3, uv: [[f32; 2]; 3]) {
        let (e, f) = (b - a, d - a);
        let (n, t) = (e.cross(f).norm(), e.norm());
        self.grid(pen, &[0.0, e.len()], &[0.0, f.len()], |_, _| false, |i, j| {
            let (i, j) = (i as f32, j as f32);
            (
                a + e * i + f * j,
                n,
                t,
                [
                    uv[0][0] + (uv[1][0] - uv[0][0]) * i + (uv[2][0] - uv[0][0]) * j,
                    uv[0][1] + (uv[1][1] - uv[0][1]) * i + (uv[2][1] - uv[0][1]) * j,
                ],
            )
        });
    }

    /// A box in a wall's own coordinates, `lo` to `hi`, with the chosen faces.
    pub fn bx(&mut self, f: &Frame, pen: Pen, lo: [f32; 3], hi: [f32; 3], faces: u8) {
        let ([x0, y0, z0], [x1, y1, z1]) = (lo, hi);
        let p = |x, y, z| f.at(x, y, z);
        if faces & FRONT != 0 {
            self.quad(pen, p(x0, y0, z1), p(x1, y0, z1), p(x0, y1, z1), [[x0, y0], [x1, y0], [x0, y1]]);
        }
        if faces & BACK != 0 {
            self.quad(pen, p(x1, y0, z0), p(x0, y0, z0), p(x1, y1, z0), [[-x1, y0], [-x0, y0], [-x1, y1]]);
        }
        if faces & RIGHT != 0 {
            self.quad(pen, p(x1, y0, z1), p(x1, y0, z0), p(x1, y1, z1), [[-z1, y0], [-z0, y0], [-z1, y1]]);
        }
        if faces & LEFT != 0 {
            self.quad(pen, p(x0, y0, z0), p(x0, y0, z1), p(x0, y1, z0), [[z0, y0], [z1, y0], [z0, y1]]);
        }
        if faces & TOP != 0 {
            self.quad(pen, p(x0, y1, z1), p(x1, y1, z1), p(x0, y1, z0), [[x0, -z1], [x1, -z1], [x0, -z0]]);
        }
        if faces & BOTTOM != 0 {
            self.quad(pen, p(x0, y0, z0), p(x1, y0, z0), p(x0, y0, z1), [[x0, z0], [x1, z0], [x0, z1]]);
        }
    }

    /// A wall in the frame's plane, `w` wide from `y0` to `y1`, with openings
    /// cut out. It stays one patch, so its light has no seams.
    pub fn wall(&mut self, f: &Frame, pen: Pen, w: f32, y0: f32, y1: f32, holes: &[Rect]) {
        let cut = |ends: [f32; 2], edges: &mut dyn Iterator<Item = f32>| {
            let mut c: Vec<f32> = ends.into_iter().chain(edges.filter(|e| *e > ends[0] + 1e-3 && *e < ends[1] - 1e-3)).collect();
            c.sort_by(|a, b| a.partial_cmp(b).unwrap());
            c.dedup_by(|a, b| (*a - *b).abs() < 1e-3);
            c
        };
        let xs = cut([0.0, w], &mut holes.iter().flat_map(|h| [h.x, h.x + h.w]));
        let ys = cut([y0, y1], &mut holes.iter().flat_map(|h| [h.y, h.y + h.h]));
        let rows: Vec<f32> = ys.iter().map(|y| y - y0).collect();
        let (n, t) = (f.n, f.r);
        self.grid(
            pen,
            &xs,
            &rows,
            |i, j| {
                let (cx, cy) = ((xs[i] + xs[i + 1]) * 0.5, (ys[j] + ys[j + 1]) * 0.5);
                holes.iter().any(|h| cx > h.x && cx < h.x + h.w && cy > h.y && cy < h.y + h.h)
            },
            |i, j| (f.at(xs[i], ys[j], 0.0), n, t, [xs[i], ys[j]]),
        );
    }

    /// A round pipe through `points`, bending smoothly at each one.
    pub fn tube(&mut self, pen: Pen, points: &[V3], radius: f32, sides: usize, capped: bool) {
        let n = points.len();
        let mut along = vec![0.0; n];
        for i in 1..n {
            along[i] = along[i - 1] + (points[i] - points[i - 1]).len();
        }
        let dir = |i: usize| {
            let a = if i > 0 { (points[i] - points[i - 1]).norm() } else { V3::ZERO };
            let b = if i + 1 < n { (points[i + 1] - points[i]).norm() } else { V3::ZERO };
            (a + b).norm()
        };
        let mut rings = Vec::with_capacity(n);
        let (mut s, _) = dir(0).frame();
        for i in 0..n {
            let d = dir(i);
            s = (s - d * s.dot(d)).norm();
            // Widen the ring at a bend so the pipe keeps its thickness.
            let widen = if i > 0 && i + 1 < n {
                1.0 / (points[i] - points[i - 1]).norm().dot(d).max(0.5)
            } else {
                1.0
            };
            rings.push((s, d.cross(s), widen));
        }
        let us: Vec<f32> = (0..=sides).map(|k| k as f32 / sides as f32 * TAU * radius).collect();
        let at = |i: usize, j: usize| {
            let a = i as f32 / sides as f32 * TAU;
            let (s, t, widen) = rings[j];
            let out = s * cos(a) + t * sin(a);
            (points[j] + out * (radius * widen), out, dir(j).cross(out), [us[i], along[j]])
        };
        self.grid(pen, &us, &along, |_, _| false, at);
        if capped {
            self.disc(pen, points[0], -dir(0), radius, sides);
            self.disc(pen, points[n - 1], dir(n - 1), radius, sides);
        }
    }

    /// Surface of revolution: `profile` lists radius and height along `axis`.
    /// Each step keeps a crisp edge.
    pub fn lathe(&mut self, pen: Pen, o: V3, axis: V3, profile: &[[f32; 2]], sides: usize) {
        let (s, t) = axis.frame();
        for w in profile.windows(2) {
            let ([r0, h0], [r1, h1]) = (w[0], w[1]);
            let slope = libm::hypotf(r1 - r0, h1 - h0).max(1e-5);
            let (out_k, up_k) = ((h1 - h0) / slope, (r0 - r1) / slope);
            let rim = r0.max(r1) * TAU;
            let us: Vec<f32> = (0..=sides).map(|k| k as f32 / sides as f32 * rim).collect();
            self.grid(pen, &us, &[0.0, slope], |_, _| false, |i, j| {
                let a = i as f32 / sides as f32 * TAU;
                let out = s * cos(a) + t * sin(a);
                let (r, h) = if j == 0 { (r0, h0) } else { (r1, h1) };
                (
                    o + out * r + axis * h,
                    (out * out_k + axis * up_k).norm(),
                    axis.cross(out),
                    [us[i], h],
                )
            });
        }
    }

    /// A shallow bulge for mirrors. A reflection shows the slightest error in a
    /// normal, more than a vertex's bytes can hold, so here the texture
    /// coordinates carry it: how far it leans along the tangent and across it.
    pub fn dome(&mut self, pen: Pen, c: V3, n: V3, radius: f32, rise: f32, sides: usize) {
        let ball = (radius * radius + rise * rise) / (2.0 * rise);
        let (s, t) = n.frame();
        let t = if n.cross(s).dot(t) < 0.0 { -t } else { t };
        let us: Vec<f32> = (0..=sides).map(|k| k as f32 / sides as f32 * radius * TAU).collect();
        let vs: Vec<f32> = (0..=8).map(|k| k as f32 / 8.0 * radius).collect();
        self.grid(pen, &us, &vs, |_, _| false, |i, j| {
            let a = i as f32 / sides as f32 * TAU;
            let r = radius - vs[j];
            let out = s * cos(a) + t * sin(a);
            let up = (ball * ball - r * r).sqrt() - (ball - rise);
            (c + out * r + n * up, n, s, [out.dot(s) * r / ball, out.dot(t) * r / ball])
        });
    }

    /// A flat round plate facing `n`.
    pub fn disc(&mut self, pen: Pen, c: V3, n: V3, r: f32, sides: usize) {
        self.ring(pen, c, n, 0.0, r, sides);
    }

    pub fn ring(&mut self, pen: Pen, c: V3, n: V3, r0: f32, r1: f32, sides: usize) {
        let (s, t) = n.frame();
        let us: Vec<f32> = (0..=sides).map(|k| k as f32 / sides as f32 * r1 * TAU * 0.5).collect();
        self.grid(pen, &us, &[0.0, r1 - r0], |_, _| false, |i, j| {
            let a = i as f32 / sides as f32 * TAU;
            let out = s * cos(a) + t * sin(a);
            let r = if j == 0 { r1 } else { r0 };
            (c + out * r, n, s, [out.dot(s) * r, out.dot(t) * r])
        });
    }

    /// Closes the triangles added since the last call into one chunk.
    pub fn chunk(&mut self) {
        let mut ranges = [(0, 0); 3];
        let (mut lo, mut hi) = (V3::splat(1e9), V3::splat(-1e9));
        for (k, list) in self.pending.iter_mut().enumerate() {
            ranges[k] = (self.mesh.index.len() as u32, list.len() as u32);
            for &i in list.iter() {
                let p: V3 = self.mesh.verts[i as usize].pos.into();
                lo = lo.min(p);
                hi = hi.max(p);
            }
            self.mesh.index.append(list);
        }
        self.mesh.chunks.push(Chunk { lo, hi, ranges });
    }

    /// Packs the light atlas and hands the finished mesh over.
    pub fn finish(mut self) -> Mesh {
        if self.pending.iter().any(|p| !p.is_empty()) {
            self.chunk();
        }
        let m = &mut self.mesh;
        let mut order: Vec<usize> = (0..m.patches.len()).collect();
        order.sort_by_key(|&i| {
            let p = &m.patches[i];
            (std::cmp::Reverse(p.h), std::cmp::Reverse(p.w), i)
        });
        let (mut x, mut y, mut shelf) = (0u32, 0u32, 0u32);
        for i in order {
            let p = &mut m.patches[i];
            if x + p.w as u32 > ATLAS_WIDTH {
                x = 0;
                y += shelf;
                shelf = 0;
            }
            p.x = x as u16;
            p.y = y as u16;
            x += p.w as u32;
            shelf = shelf.max(p.h as u32);
        }
        m.atlas_height = (y + shelf + 15) / 16 * 16;
        for p in &m.patches {
            let us = &m.cuts[p.cuts as usize..][..p.nu as usize + 1];
            let vs = &m.cuts[p.cuts as usize + p.nu as usize + 1..][..p.nv as usize + 1];
            let place = |at: u16, n: u16, t: f32, all: u32| {
                ((at as f32 + 0.5 + t * (n as f32 - 1.0)) / all as f32 * 65535.0 + 0.5) as u16
            };
            let mut k = p.first as usize;
            for &v in vs {
                for &u in us {
                    let (u, v) = if p.turned { (v, u) } else { (u, v) };
                    m.verts[k].light = [
                        place(p.x, p.w, u, ATLAS_WIDTH),
                        place(p.y, p.h, v, m.atlas_height),
                    ];
                    k += 1;
                }
            }
        }
        self.mesh
    }
}

impl Mesh {
    /// A fingerprint of the geometry, so stale baked light is caught.
    pub fn hash(&self) -> u32 {
        let mut h = 0x811c9dc5u32;
        let mut eat = |x: u32| h = (h ^ x).wrapping_mul(0x01000193).rotate_left(5);
        for v in &self.verts {
            v.pos.iter().for_each(|p| eat(p.to_bits()));
            eat(u32::from(v.light[0]) << 16 | u32::from(v.light[1]));
        }
        self.index.iter().for_each(|&i| eat(i));
        h
    }
}
