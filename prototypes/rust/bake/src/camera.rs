//! A slow, exact camera: it follows every ray instead of using the baked
//! light. It is the yardstick the browser's picture is held against.

use crate::light::*;
use rayon::prelude::*;
use scene::math::*;
use scene::mesh::*;
use scene::parts::{ROOM_ALBEDO, ROOM_GLOW, WINDOW_GLOW};

pub struct View {
    pub eye: V3,
    /// 0 looks north; positive turns right.
    pub yaw: f32,
    pub pitch: f32,
    /// Vertical field of view in degrees.
    pub fov: f32,
}

fn texel(img: &[u8], n: usize, uv: [f32; 2]) -> [f32; 4] {
    let (x, y) = ((uv[0] - uv[0].floor()) * n as f32, (uv[1] - uv[1].floor()) * n as f32);
    let k = ((y as usize).min(n - 1) * n + (x as usize).min(n - 1)) * 4;
    [0, 1, 2, 3].map(|c| img[k + c] as f32 / 255.0)
}

fn lin(c: f32) -> f32 {
    if c <= 0.04045 {
        c / 12.92
    } else {
        pow((c + 0.055) / 1.055, 2.4)
    }
}

impl World {
    /// Light coming back along one ray at one time of day.
    pub fn see(&self, o: V3, d: V3, time: usize, res: usize, weather: &[u8], g: &mut Rng) -> V3 {
        let (mut o, mut d) = (o, d);
        let carry = V3::splat(1.0);
        for _ in 0..4 {
            let Some(hit) = self.bvh.trace(o, d, 1e-4, 1e4) else {
                return carry * self.skies[time].radiance(d);
            };
            let t = &self.tris[hit.tri as usize];
            let p = o + d * hit.t;
            if t.v[0] == u32::MAX {
                return carry * 0.02;
            }
            let v = t.v.map(|i| &self.mesh.verts[i as usize]);
            let (b, c) = (hit.u, hit.v);
            let a = 1.0 - b - c;
            let small = |q: [i8; 4]| v3(q[0] as f32, q[1] as f32, q[2] as f32) * (1.0 / 127.0);
            let n = (small(v[0].normal) * a + small(v[1].normal) * b + small(v[2].normal) * c).norm();
            let tan = (small(v[0].tangent) * a + small(v[1].tangent) * b + small(v[2].tangent) * c).norm();
            let mut uv = [0, 1].map(|k| v[0].uv[k] * a + v[1].uv[k] * b + v[2].uv[k] * c);
            let mat = v[0].mat;
            let tint = v3(to_linear(v[0].tint[0]), to_linear(v[0].tint[1]), to_linear(v[0].tint[2]));
            let facing = -n.dot(d);
            if facing <= 0.0 {
                return V3::ZERO;
            }
            let mut albedo;
            let rough;
            let mut ns;
            let mut wet = 0.0;
            match t.kind {
                Kind::Glass => {
                    let f = 0.04 + 0.96 * pow(1.0 - facing, 5.0);
                    let f = 2.0 * f / (1.0 + f);
                    if g.f() < f {
                        o = p + n * 1.5e-3;
                        d = d + n * (2.0 * facing);
                        continue;
                    }
                    let k = mat[0] as usize;
                    let lit = if time == NIGHT { (v[0].tint[3] as f32 / 255.0).powi(2) * WINDOW_GLOW * ROOM_GLOW[k] } else { 0.0 };
                    let fold = 1.0 + if k < 2 { 0.12 * sin(uv[0] * 42.0 + v[0].mat[3] as f32) } else { 0.0 };
                    let e = self.gather(p, n, n, time, g);
                    return carry * (tint * lit + V3::splat(ROOM_ALBEDO[k]) * e * (1.0 / PI)) * fold;
                }
                Kind::Ground => {
                    uv = [p.x / 1.2, -p.z / 1.2];
                    let c = texel(&self.layers[0].albedo, res, uv);
                    albedo = v3(lin(c[0]), lin(c[1]), lin(c[2]));
                    rough = 0.9;
                    let m = texel(&self.layers[0].normal, res, uv);
                    ns = v3(m[0] * 2.0 - 1.0, 1.0, 1.0 - m[1] * 2.0).norm();
                    let w = texel(weather, 512, [p.x / 7.0, p.z / 7.0]);
                    let q = texel(weather, 512, [p.x / 2.3, p.z / 2.3]);
                    wet = smooth(0.50, 0.60, w[0] * 0.75 + q[1] * 0.25 + 0.10 * exp(-(p.x.abs() - 1.0).powi(2) * 8.0));
                    albedo = albedo * lerp(0.75, 0.45, wet);
                    ns = ns.lerp(n, wet).norm();
                }
                Kind::Solid => {
                    let c = texel(&self.layers[mat[0] as usize].albedo, res, uv);
                    albedo = v3(lin(c[0]), lin(c[1]), lin(c[2])) * tint;
                    rough = (c[3] * mat[1] as f32 / 128.0).clamp(0.03, 1.0);
                    let m = texel(&self.layers[mat[0] as usize].normal, res, uv);
                    let bit = n.cross(tan);
                    let (x, y) = (m[0] * 2.0 - 1.0, m[1] * 2.0 - 1.0);
                    ns = (tan * x + bit * y + n * f32::sqrt((1.0 - x * x - y * y).max(0.05))).norm();
                    if mat[2] > 0 && time == NIGHT {
                        return carry * albedo * ((mat[2] as f32 / 255.0).powi(2) * GLOW);
                    }
                    if mat[1] == 0 {
                        // Mirrors keep their exact normal in the texture coordinates.
                        ns = (tan * uv[0] + bit * uv[1] + n * f32::sqrt(1.0 - uv[0] * uv[0] - uv[1] * uv[1])).norm();
                        o = p + n * 1.5e-3;
                        d = d - ns * (2.0 * d.dot(ns));
                        continue;
                    }
                }
            }
            // A share of the light is mirrored, blurred by roughness.
            let face = -ns.dot(d);
            let f = 0.04 + 0.96 * pow(1.0 - face.clamp(0.0, 1.0), 5.0) * (1.0 - rough * 0.8);
            let f = lerp(f, 0.02 + 0.98 * pow(1.0 - face.clamp(0.0, 1.0), 5.0), wet);
            if g.f() < f {
                let r = lerp(rough, 0.03, wet);
                let half = cone(ns, r * r * 0.9, g);
                let m = d - half * (2.0 * d.dot(half));
                if m.dot(n) <= 0.0 {
                    return V3::ZERO;
                }
                o = p + n * 1.5e-3;
                d = m.norm();
                continue;
            }
            return carry * albedo * (1.0 / PI) * self.gather(p, n, ns, time, g);
        }
        V3::ZERO
    }

    /// All light falling on a point.
    fn gather(&self, p: V3, n: V3, ns: V3, time: usize, g: &mut Rng) -> V3 {
        let o = p + n * 2e-3;
        let mut e = V3::ZERO;
        let s = &self.skies[time];
        if time != NIGHT {
            let c = ns.dot(s.sun);
            if c > 0.0 && n.dot(s.sun) > 0.0 && self.sees_sun(o, time, g) {
                e += s.sun_light * c;
            }
            e += self.glint(o, n, time, g).0;
        } else if let Some((_, l)) = self.lamp(o, Some(n), g, 24) {
            e += l;
        }
        let d = cosine(ns, g.f(), g.f());
        if d.dot(n) > 0.0 {
            e += self.arriving(o, d, g, 4).0[time] * PI;
        }
        e
    }

    pub fn photo(&self, v: &View, time: usize, w: usize, h: usize, spp: u32, exposure: f32, res: usize) -> Vec<u8> {
        let weather = scene::surface::weather(512);
        let fwd = v3(sin(v.yaw) * cos(v.pitch), sin(v.pitch), -cos(v.yaw) * cos(v.pitch));
        let right = v3(cos(v.yaw), 0.0, sin(v.yaw));
        let up = right.cross(fwd);
        let k = libm::tanf(v.fov * 0.5 / 180.0 * PI);
        (0..w * h)
            .into_par_iter()
            .with_min_len(64)
            .flat_map_iter(|i| {
                let mut g = Rng::new(i as u32 ^ 0x77abc);
                let mut c = V3::ZERO;
                for _ in 0..spp {
                    let x = ((i % w) as f32 + g.f() - w as f32 * 0.5) / (h as f32 * 0.5) * k;
                    let y = (h as f32 * 0.5 - (i / w) as f32 - g.f()) / (h as f32 * 0.5) * k;
                    let l = self.see(v.eye, (fwd + right * x + up * y).norm(), time, res, &weather, &mut g) * exposure;
                    c += l * (1.0 / (1.0 + l.lum() * 0.05));
                }
                let c = film(c * (1.0 / spp as f32));
                [to_srgb(c.x), to_srgb(c.y), to_srgb(c.z)]
            })
            .collect()
    }
}

/// A film-like curve: soft highlights that lose colour as they brighten.
pub fn film(c: V3) -> V3 {
    let l = c.lum();
    let c = c.lerp(V3::splat(l), smooth(0.8, 6.0, l) * 0.35);
    let f = |x: f32| ((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14)).clamp(0.0, 1.0);
    v3(f(c.x * 0.8), f(c.y * 0.8), f(c.z * 0.8))
}
