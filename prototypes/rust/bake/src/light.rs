//! Follows light through the street. One set of paths serves all three times
//! of day: only the sky, the sun and the lamps at the end of them differ.

use crate::bvh::Bvh;
use crate::sky::Sky;
use rayon::prelude::*;
use scene::math::*;
use scene::mesh::*;
use scene::pack::{AIR_HI, AIR_LO};
use scene::parts::{ROOM_ALBEDO, ROOM_GLOW, WINDOW_GLOW};
use scene::surface::{self, Layer};

pub const DAY: usize = 0;
pub const GOLDEN: usize = 1;
pub const NIGHT: usize = 2;

pub struct Tri {
    pub n: V3,
    pub albedo: V3,
    pub emit: V3,
    pub kind: Kind,
    pub v: [u32; 3],
}

struct Lamp {
    a: V3,
    e: V3,
    f: V3,
    n: V3,
    emit: V3,
    area: f32,
}

/// For each cell of the city, how likely each lamp is to matter there.
struct Guide {
    lo: V3,
    dims: [usize; 3],
    cdf: Vec<f32>,
    n: usize,
}

const CELL: f32 = 3.0;

pub struct World {
    pub mesh: Mesh,
    pub bvh: Bvh,
    pub tris: Vec<Tri>,
    pub skies: Vec<Sky>,
    pub layers: Vec<Layer>,
    lamps: Vec<Lamp>,
    guide: Guide,
    known: Option<Known>,
}

/// Light on every surface, from an earlier round. With it a path can stop at
/// the first thing it hits, which leaves far less to chance.
struct Known {
    w: usize,
    h: usize,
    light: [Vec<V3>; 3],
}

impl Known {
    fn at(&self, x: f32, y: f32) -> [V3; 3] {
        let (x, y) = ((x * self.w as f32 - 0.5).max(0.0), (y * self.h as f32 - 0.5).max(0.0));
        let (i, j) = ((x as usize).min(self.w - 2), (y as usize).min(self.h - 2));
        let (s, t) = (x - i as f32, y - j as f32);
        let q = j * self.w + i;
        [0, 1, 2].map(|k| {
            let l = &self.light[k];
            l[q].lerp(l[q + 1], s).lerp(l[q + self.w].lerp(l[q + self.w + 1], s), t)
        })
    }
}

fn linear(t: [u8; 4]) -> V3 {
    v3(to_linear(t[0]), to_linear(t[1]), to_linear(t[2]))
}

/// Light given off by a surface at night, from its vertex data.
pub fn emission(kind: Kind, v: &Vertex) -> V3 {
    let sq = |a: u8| (a as f32 / 255.0) * (a as f32 / 255.0);
    match kind {
        Kind::Glass => linear(v.tint) * (sq(v.tint[3]) * WINDOW_GLOW * ROOM_GLOW[v.mat[0] as usize]),
        _ => linear(v.tint) * (sq(v.mat[2]) * GLOW),
    }
}

impl World {
    pub fn new(mesh: Mesh, skies: Vec<Sky>, layers: Vec<Layer>, res: usize) -> World {
        let means: Vec<V3> = layers.par_iter().map(|l| l.small(res, 1)[0]).collect();
        let mut tris = vec![];
        let mut shapes = vec![];
        for c in &mesh.chunks {
            for (k, kind) in [Kind::Solid, Kind::Glass, Kind::Ground].into_iter().enumerate() {
                let (first, n) = c.ranges[k];
                for t in mesh.index[first as usize..(first + n) as usize].chunks_exact(3) {
                    let p: [V3; 3] = [0, 1, 2].map(|i| mesh.verts[t[i] as usize].pos.into());
                    let cross = (p[1] - p[0]).cross(p[2] - p[0]);
                    if cross.len() < 1e-10 {
                        continue;
                    }
                    let v = &mesh.verts[t[0] as usize];
                    let mean = means[(v.mat[0] as usize).min(means.len() - 1)];
                    let (albedo, emit) = match kind {
                        Kind::Glass => (V3::splat(ROOM_ALBEDO[v.mat[0] as usize]), emission(kind, v)),
                        // Damp asphalt is darker than dry.
                        Kind::Ground => (mean * 0.72, V3::ZERO),
                        Kind::Solid => (mean * linear(v.tint), emission(kind, v) * mean),
                    };
                    tris.push(Tri { n: cross.norm(), albedo, emit, kind, v: [t[0], t[1], t[2]] });
                    shapes.push(p);
                }
            }
        }
        // Wires only cast shadows here; the browser draws them its own way.
        for w in &mesh.wires {
            for s in w.points.windows(2) {
                let d = (s[1] - s[0]).norm();
                let (a, b) = d.frame();
                let ring: Vec<V3> = (0..3).map(|k| a * (cos(k as f32 * TAU / 3.0) * w.radius) + b * (sin(k as f32 * TAU / 3.0) * w.radius)).collect();
                for k in 0..3 {
                    let (p, q) = (ring[k], ring[(k + 1) % 3]);
                    for t in [[s[0] + p, s[0] + q, s[1] + q], [s[0] + p, s[1] + q, s[1] + p]] {
                        tris.push(Tri { n: (p + q).norm(), albedo: V3::splat(0.03), emit: V3::ZERO, kind: Kind::Solid, v: [u32::MAX; 3] });
                        shapes.push(t);
                    }
                }
            }
        }
        let bvh = Bvh::new(&shapes);
        let lamps: Vec<Lamp> = tris
            .iter()
            .zip(&shapes)
            .filter(|(t, _)| t.emit.lum() > 0.0)
            .map(|(t, s)| {
                let (e, f) = (s[1] - s[0], s[2] - s[0]);
                Lamp { a: s[0], e, f, n: t.n, emit: t.emit, area: e.cross(f).len() * 0.5 }
            })
            .collect();
        let guide = Guide::new(&lamps);
        World { mesh, bvh, tris, skies, layers, lamps, guide, known: None }
    }

    pub fn lamp_count(&self) -> usize {
        self.lamps.len()
    }

    /// Light from one lamp, picked well: its direction and what arrives.
    pub fn lamp(&self, p: V3, n: Option<V3>, g: &mut Rng, tries: u32) -> Option<(V3, V3)> {
        let row = self.guide.row(p);
        let mut sum = 0.0;
        let mut kept: Option<(V3, f32, V3, f32)> = None;
        for _ in 0..tries {
            let r = g.f();
            let i = row.partition_point(|c| *c <= r).min(row.len() - 1);
            let chance = row[i] - if i > 0 { row[i - 1] } else { 0.0 };
            if chance <= 0.0 {
                continue;
            }
            let l = &self.lamps[i];
            let (mut u, mut v) = (g.f(), g.f());
            if u + v > 1.0 {
                (u, v) = (1.0 - u, 1.0 - v);
            }
            let to = l.a + l.e * u + l.f * v - p;
            let d2 = to.dot(to).max(1e-6);
            let d = d2.sqrt();
            let w = to * (1.0 / d);
            let face = n.map_or(1.0, |n| n.dot(w));
            let out = -l.n.dot(w);
            if face <= 0.0 || out <= 0.0 {
                continue;
            }
            let light = l.emit * (face * out / d2.max(l.area * 0.02));
            let target = light.lum();
            let weight = target * l.area / chance;
            sum += weight;
            if g.f() * sum < weight {
                kept = Some((w, d, light, target));
            }
        }
        let (w, d, light, target) = kept?;
        let start = p + n.unwrap_or(w) * 1.5e-3;
        if self.bvh.blocked(start, w, 1e-4, d - 4e-3) {
            return None;
        }
        Some((w, light * (sum / tries as f32 / target)))
    }

    /// Whether the sun's disc shows from `p`, sampled at one point of it.
    pub fn sees_sun(&self, p: V3, time: usize, g: &mut Rng) -> bool {
        let s = self.skies[time].sun;
        !self.bvh.blocked(p, cone(s, 0.0055, g), 1e-4, 400.0)
    }

    /// Everything arriving along a ray, at each time of day, and how far away
    /// it first hit something. Negative distance: it left through a surface's
    /// back, so the start point was buried.
    pub fn arriving(&self, o: V3, d: V3, g: &mut Rng, bounces: u32) -> ([V3; 3], f32) {
        let (mut o, mut d) = (o, d);
        let mut out = [V3::ZERO; 3];
        let mut carry = V3::splat(1.0);
        let mut first = f32::MAX;
        for depth in 0..=bounces {
            let Some(hit) = self.bvh.trace(o, d, 1e-4, 1e4) else {
                for (l, s) in out.iter_mut().zip(&self.skies) {
                    *l += carry * s.radiance(d);
                }
                break;
            };
            let t = &self.tris[hit.tri as usize];
            let facing = t.n.dot(d) < 0.0;
            if depth == 0 {
                first = if facing || t.v[0] == u32::MAX { hit.t } else { -hit.t };
                if first < 0.0 {
                    break;
                }
            } else if !facing {
                break;
            }
            let n = if facing { t.n } else { -t.n };
            let p = o + d * hit.t + n * 1.5e-3;
            let give = carry * t.albedo * (1.0 / PI);
            for time in [DAY, GOLDEN] {
                let s = &self.skies[time];
                let c = n.dot(s.sun);
                if c > 0.0 && self.sees_sun(p, time, g) {
                    out[time] += give * s.sun_light * c;
                }
            }
            if let Some(known) = &self.known {
                if t.v[0] != u32::MAX {
                    let [a, b, c] = t.v.map(|i| self.mesh.verts[i as usize].light);
                    let at = |k: usize| ((1.0 - hit.u - hit.v) * a[k] as f32 + hit.u * b[k] as f32 + hit.v * c[k] as f32) / 65535.0;
                    for (l, e) in out.iter_mut().zip(known.at(at(0), at(1))) {
                        *l += give * e;
                    }
                }
                break;
            }
            if let Some((_, l)) = self.lamp(p, Some(n), g, 6) {
                // Rare, very bright paths would speckle the result.
                let k = 1.0f32.min(6.0 / l.lum().max(1e-6));
                out[NIGHT] += give * l * k;
            }
            carry = carry * t.albedo;
            if depth >= 2 {
                let live = carry.x.max(carry.y).max(carry.z).clamp(0.05, 0.95);
                if g.f() > live {
                    break;
                }
                carry = carry * (1.0 / live);
            }
            o = p;
            d = cosine(n, g.f(), g.f());
        }
        (out, first)
    }

    /// Sunlight thrown back by window glass: the patches of light you see on
    /// the shaded side of a street. Panes are never quite flat, so it swims.
    pub fn glint(&self, p: V3, n: V3, time: usize, g: &mut Rng) -> (V3, V3) {
        let s = &self.skies[time];
        let (mut e, mut from) = (V3::ZERO, V3::ZERO);
        for m in [v3(1.0, 0.0, 0.0), v3(-1.0, 0.0, 0.0), v3(0.0, 0.0, 1.0), v3(0.0, 0.0, -1.0)] {
            let c = s.sun.dot(m);
            if c <= 0.03 {
                continue;
            }
            let w = cone(s.sun - m * (2.0 * c), 0.012, g);
            let face = w.dot(n);
            if face <= 0.0 {
                continue;
            }
            let Some(hit) = self.bvh.trace(p, w, 1e-4, 60.0) else { continue };
            let t = &self.tris[hit.tri as usize];
            if t.kind != Kind::Glass || t.n.dot(m) < 0.99 {
                continue;
            }
            let q = p + w * hit.t;
            let along = if m.x != 0.0 { q.z } else { q.x };
            let swim = sin(along * 9.0 + sin(q.y * 6.0) * 1.7) * sin(q.y * 7.0 + sin(along * 5.0 + 1.0) * 2.0);
            if self.sees_sun(q + m * 2e-3, time, g) {
                let f = 0.04 + 0.96 * pow(1.0 - c, 5.0);
                let two = 2.0 * f / (1.0 + f);
                let l = s.sun_light * (two * face * (0.85 + 0.75 * swim).max(0.0));
                e += l;
                from += w * (l.lum() / face.max(0.1));
            }
        }
        (e, from)
    }
}

impl Guide {
    fn new(lamps: &[Lamp]) -> Guide {
        let (lo, hi) = (v3(-24.0, 0.0, -60.0), v3(24.0, 21.0, 48.0));
        let dims = [((hi.x - lo.x) / CELL) as usize, ((hi.y - lo.y) / CELL) as usize, ((hi.z - lo.z) / CELL) as usize];
        let n = lamps.len();
        let cells = dims[0] * dims[1] * dims[2];
        let mut cdf = vec![0.0f32; cells * n];
        cdf.par_chunks_mut(n.max(1)).enumerate().for_each(|(c, row)| {
            let at = v3((c % dims[0]) as f32 + 0.5, (c / dims[0] % dims[1]) as f32 + 0.5, (c / dims[0] / dims[1]) as f32 + 0.5);
            let p = lo + at * CELL;
            let mut sum = 0.0;
            for (w, l) in row.iter_mut().zip(lamps) {
                let mid = l.a + (l.e + l.f) * (1.0 / 3.0);
                let to = p - mid;
                let d2 = to.dot(to);
                // Lamps that face away still count a little: the cell is wide.
                let turn = (l.n.dot(to) / d2.sqrt().max(0.1) + 0.3).clamp(0.06, 1.0);
                *w = l.emit.lum() * l.area * turn / (d2 + CELL * CELL * 0.35);
                sum += *w;
            }
            let (mut acc, k) = (0.0, 1.0 / sum.max(1e-12));
            for w in row.iter_mut() {
                acc += *w * k;
                *w = acc;
            }
        });
        Guide { lo, dims, cdf, n }
    }
    fn row(&self, p: V3) -> &[f32] {
        let q = (p - self.lo) * (1.0 / CELL);
        let c = |a: f32, n: usize| (a.max(0.0) as usize).min(n - 1);
        let i = (c(q.z, self.dims[2]) * self.dims[1] + c(q.y, self.dims[1])) * self.dims[0] + c(q.x, self.dims[0]);
        &self.cdf[i * self.n..][..self.n]
    }
}

pub fn cosine(n: V3, u: f32, v: f32) -> V3 {
    let (s, t) = n.frame();
    let (r, a) = (u.sqrt(), v * TAU);
    let z = (1.0 - u).max(0.0).sqrt();
    (s * (r * cos(a)) + t * (r * sin(a)) + n * z).norm()
}

/// A direction within `radius` radians of `d`.
pub fn cone(d: V3, radius: f32, g: &mut Rng) -> V3 {
    let (s, t) = d.frame();
    let (r, a) = (radius * g.f().sqrt(), g.f() * TAU);
    (d + s * (r * cos(a)) + t * (r * sin(a))).norm()
}

/// What the light atlas holds, before packing for the browser.
pub struct Atlas {
    /// Light falling on each texel at the three times of day.
    pub light: [Vec<V3>; 3],
    /// Which way it mostly comes from, along the surface.
    pub lean: [Vec<[f32; 2]>; 3],
    pub dirt: Vec<f32>,
    pub open: Vec<f32>,
}

/// Position, normal and tangent at (a, b) of a patch's atlas rectangle, 0 to 1.
pub fn place(m: &Mesh, p: &Patch, a: f32, b: f32) -> (V3, V3, V3) {
    let (u, v) = if p.turned { (b, a) } else { (a, b) };
    let us = &m.cuts[p.cuts as usize..][..p.nu as usize + 1];
    let vs = &m.cuts[p.cuts as usize + p.nu as usize + 1..][..p.nv as usize + 1];
    let find = |c: &[f32], t: f32| {
        let i = c.partition_point(|x| *x <= t).clamp(1, c.len() - 1) - 1;
        (i, ((t - c[i]) / (c[i + 1] - c[i]).max(1e-9)).clamp(0.0, 1.0))
    };
    let ((i, s), (j, t)) = (find(us, u), find(vs, v));
    let row = p.nu as usize + 1;
    let at = |i: usize, j: usize| &m.verts[p.first as usize + j * row + i];
    let q = [at(i, j), at(i + 1, j), at(i, j + 1), at(i + 1, j + 1)];
    let mix = |f: &dyn Fn(&Vertex) -> V3| f(q[0]).lerp(f(q[1]), s).lerp(f(q[2]).lerp(f(q[3]), s), t);
    let small = |c: [i8; 4]| v3(c[0] as f32, c[1] as f32, c[2] as f32) * (1.0 / 127.0);
    let n = mix(&|v| small(v.normal)).norm();
    let tan = mix(&|v| small(v.tangent));
    (mix(&|v| v.pos.into()), n, (tan - n * tan.dot(n)).norm())
}

struct Texel {
    light: [V3; 3],
    /// How uncertain each of those still is, as a share of it.
    noise: [f32; 3],
    lean: [[f32; 2]; 3],
    open: f32,
    buried: f32,
}

impl World {
    fn texel(&self, p: &Patch, i: usize, j: usize, spp: u32, g: &mut Rng) -> Texel {
        let (w, h) = (p.w as f32 - 1.0, p.h as f32 - 1.0);
        let (sa, sb) = if p.turned { (p.size[1], p.size[0]) } else { (p.size[0], p.size[1]) };
        // Stay a few millimetres off the edges, where walls meet.
        let (ea, eb) = ((0.006 / sa).min(0.3), (0.006 / sb).min(0.3));
        let spin = (g.f(), g.f());
        let mut out = Texel { light: [V3::ZERO; 3], noise: [0.0; 3], lean: [[0.0; 2]; 3], open: 0.0, buried: 0.0 };
        let mut flow = [V3::ZERO; 3];
        let mut squares = [0.0f32; 3];
        let mut good = 0.0f32;
        let (_, _, tangent0) = place(&self.mesh, p, (i as f32 / w).clamp(ea, 1.0 - ea), (j as f32 / h).clamp(eb, 1.0 - eb));
        let mut normal0 = V3::ZERO;
        let glints = if spp >= 128 { 4 } else { 1 };
        for s in 0..spp {
            let a = ((i as f32 + (g.f() - 0.5) * 0.9) / w).clamp(ea, 1.0 - ea);
            let b = ((j as f32 + (g.f() - 0.5) * 0.9) / h).clamp(eb, 1.0 - eb);
            let (pos, n, _) = place(&self.mesh, p, a, b);
            normal0 += n;
            let o = pos + n * 2e-3;
            // An even spread of directions (the R2 sequence), spun per texel.
            let u = (spin.0 + s as f32 * 0.754_877_7).fract();
            let v = (spin.1 + s as f32 * 0.569_840_3).fract();
            let d = cosine(n, u, v);
            let (l, dist) = self.arriving(o, d, g, 5);
            if dist < 0.0 {
                out.buried += 1.0;
                continue;
            }
            good += 1.0;
            if dist > 1.2 {
                out.open += 1.0;
            }
            let steep = 1.0 / n.dot(d).max(0.15);
            let before = out.light.map(|l| l.lum());
            for t in 0..3 {
                out.light[t] += l[t] * PI;
                flow[t] += d * (l[t].lum() * PI * steep);
            }
            if let Some((d, e)) = self.lamp(o, Some(n), g, 14) {
                out.light[NIGHT] += e;
                flow[NIGHT] += d * (e.lum() / n.dot(d).max(0.1));
            }
            for t in 0..3 {
                squares[t] += (out.light[t].lum() - before[t]).powi(2);
            }
            // Glints change smoothly, so a few of them say it all.
            if s % glints == 0 {
                for t in [DAY, GOLDEN] {
                    let (e, from) = self.glint(o, n, t, g);
                    out.light[t] += e * glints as f32;
                    flow[t] += from * glints as f32;
                }
            }
        }
        let n = normal0.norm();
        let (t, b) = (tangent0, n.cross(tangent0));
        let k = 1.0 / good.max(1.0);
        for time in 0..3 {
            let lum = out.light[time].lum().max(1e-9);
            // The even spread does better than chance: count half of it.
            let spread = (squares[time] * good / (lum * lum) - 1.0).max(0.0);
            out.noise[time] = 0.5 * (spread * k).sqrt();
            out.light[time] = out.light[time] * k;
            out.lean[time] = [flow[time].dot(t) / lum, flow[time].dot(b) / lum];
        }
        out.open *= k;
        out.buried /= spp as f32;
        out
    }

    /// Rain streaks under ledges, splashes at the foot of walls, dirt in corners.
    fn grime(&self, patch: &Patch, i: usize, j: usize, g: &mut Rng) -> f32 {
        const NEAR: u32 = 64;
        const RUN: u32 = 24;
        let spot = |g: &mut Rng| {
            let at = |k: usize, n: u16, r: f32| ((k as f32 + r - 0.5) / (n as f32 - 1.0)).clamp(0.02, 0.98);
            place(&self.mesh, patch, at(i, patch.w, g.f()), at(j, patch.h, g.f()))
        };
        let mut near = 0.0;
        for _ in 0..NEAR {
            let (p, n, _) = spot(g);
            let d = cosine(n, g.f(), g.f());
            if let Some(h) = self.bvh.trace(p + n * 3e-3, d, 1e-4, 0.35) {
                near += 1.0 - h.t / 0.35;
            }
        }
        let mut dirt = near / NEAR as f32 * 0.75;
        let (p, n, _) = spot(g);
        if n.y.abs() < 0.4 {
            dirt += 0.75 * exp(-(p.y - 0.05).max(0.0) / 0.30);
            // Water that ran off whatever juts out above.
            let mut run = 0.0;
            for k in 0..RUN {
                let (p, n, _) = spot(g);
                let lift = p + n * (0.008 + 0.007 * (k % 6) as f32);
                if let Some(h) = self.bvh.trace(lift, UP, 1e-3, 3.2) {
                    run += exp(-h.t / 0.85);
                }
            }
            dirt += run / RUN as f32 * 0.85;
        }
        dirt.min(1.0)
    }

    /// Lights every surface twice: quickly, following paths through the street,
    /// and then carefully, with paths that end on what the first round found.
    pub fn atlas(&mut self, spp: u32) -> Atlas {
        let first = self.round((spp / 8).clamp(12, 40));
        let light = first.light;
        self.known = Some(Known { w: ATLAS_WIDTH as usize, h: light[0].len() / ATLAS_WIDTH as usize, light });
        self.round(spp)
    }

    fn round(&self, spp: u32) -> Atlas {
        let m = &self.mesh;
        let (w, h) = (ATLAS_WIDTH as usize, m.atlas_height as usize);
        let done: Vec<(usize, Vec<V3>, Vec<V3>, Vec<V3>, [Vec<[f32; 2]>; 3], Vec<f32>, Vec<f32>)> = {
            // Big patches first, so the threads finish together.
            let mut order: Vec<usize> = (0..m.patches.len()).collect();
            order.sort_by_key(|&i| std::cmp::Reverse(m.patches[i].w as u32 * m.patches[i].h as u32));
            order
                .par_iter()
                .with_max_len(1)
                .map(|&k| {
                    let p = &m.patches[k];
                    let (pw, ph) = (p.w as usize, p.h as usize);
                    let texels: Vec<(Texel, f32)> = (0..pw * ph)
                        .into_par_iter()
                        .with_min_len(32)
                        .map(|q| {
                            let mut g = Rng::new((k as u32).wrapping_mul(92821) ^ (q as u32).wrapping_mul(689287499));
                            let (i, j) = (q % pw, q / pw);
                            (self.texel(p, i, j, spp, &mut g), self.grime(p, i, j, &mut g))
                        })
                        .collect();
                    let good: Vec<bool> = texels.iter().map(|(t, _)| t.buried < 0.35).collect();
                    let mut light = [0, 1, 2].map(|t| texels.iter().map(|x| x.0.light[t]).collect::<Vec<V3>>());
                    let mut lean = [0, 1, 2].map(|t| texels.iter().map(|x| x.0.lean[t]).collect::<Vec<[f32; 2]>>());
                    let mut open: Vec<f32> = texels.iter().map(|x| x.0.open).collect();
                    let dirt = soften(pw, ph, &texels.iter().map(|x| x.1).collect::<Vec<f32>>());
                    heal(pw, ph, &good, &mut light, &mut lean, &mut open);
                    for t in 0..3 {
                        let noise = texels.iter().map(|x| x.0.noise[t]).collect();
                        smooth_light(pw, ph, &mut light[t], &mut lean[t], noise);
                    }
                    let [a, b, c] = light;
                    (k, a, b, c, lean, dirt, open)
                })
                .collect()
        };
        let mut out = Atlas {
            light: [0; 3].map(|_| vec![V3::ZERO; w * h]),
            lean: [0; 3].map(|_| vec![[0.0; 2]; w * h]),
            dirt: vec![0.0; w * h],
            open: vec![1.0; w * h],
        };
        for (k, a, b, c, lean, dirt, open) in done {
            let p = &m.patches[k];
            for j in 0..p.h as usize {
                let (to, from) = ((p.y as usize + j) * w + p.x as usize, j * p.w as usize);
                let n = p.w as usize;
                out.light[0][to..to + n].copy_from_slice(&a[from..from + n]);
                out.light[1][to..to + n].copy_from_slice(&b[from..from + n]);
                out.light[2][to..to + n].copy_from_slice(&c[from..from + n]);
                for t in 0..3 {
                    out.lean[t][to..to + n].copy_from_slice(&lean[t][from..from + n]);
                }
                out.dirt[to..to + n].copy_from_slice(&dirt[from..from + n]);
                out.open[to..to + n].copy_from_slice(&open[from..from + n]);
            }
        }
        out
    }

    /// How much of the sun each point sees, at `scale` times the atlas's
    /// resolution: soft shadows, exactly as wide as the real sun makes them.
    pub fn sun_map(&self, time: usize, scale: usize) -> Vec<u8> {
        let m = &self.mesh;
        let w = ATLAS_WIDTH as usize * scale;
        let mut out = vec![0u8; w * m.atlas_height as usize * scale];
        let sun = self.skies[time].sun;
        let mut order: Vec<usize> = (0..m.patches.len()).collect();
        order.sort_by_key(|&i| std::cmp::Reverse(m.patches[i].w as u32 * m.patches[i].h as u32));
        let parts: Vec<(usize, Vec<u8>)> = order
            .par_iter()
            .with_max_len(1)
            .map(|&k| {
                let p = &m.patches[k];
                let (pw, ph) = (p.w as usize * scale, p.h as usize * scale);
                let (sa, sb) = if p.turned { (p.size[1], p.size[0]) } else { (p.size[0], p.size[1]) };
                let (ea, eb) = ((0.004 / sa).min(0.3), (0.004 / sb).min(0.3));
                let s = scale as f32;
                let px = (0..pw * ph)
                    .into_par_iter()
                    .with_min_len(256)
                    .map(|q| {
                        let mut g = Rng::new((k as u32).wrapping_mul(7349) ^ (q as u32).wrapping_mul(2654435761) ^ time as u32);
                        let (i, j) = ((q % pw) as f32, (q / pw) as f32);
                        let ray = |g: &mut Rng, c: usize| {
                            // Four corners of the texel in turn.
                            let (x, y) = ((c & 1) as f32 * 0.5 + g.f() * 0.5, (c >> 1 & 1) as f32 * 0.5 + g.f() * 0.5);
                            let a = ((i + x - s * 0.5) / (s * (p.w as f32 - 1.0))).clamp(ea, 1.0 - ea);
                            let b = ((j + y - s * 0.5) / (s * (p.h as f32 - 1.0))).clamp(eb, 1.0 - eb);
                            let (pos, n, _) = place(m, p, a, b);
                            if n.dot(sun) <= 0.0 {
                                return 0;
                            }
                            self.sees_sun(pos + n * 3e-3, time, g) as u32
                        };
                        let mut hits: u32 = (0..8).map(|c| ray(&mut g, c)).sum();
                        let mut n = 8;
                        if hits > 0 && hits < 8 {
                            hits += (0..32).map(|c| ray(&mut g, c)).sum::<u32>();
                            n = 40;
                        }
                        // Sixteen steps are plenty once the browser smooths them.
                        ((hits * 15 + n / 2) / n * 17) as u8
                    })
                    .collect();
                (k, px)
            })
            .collect();
        for (k, px) in parts {
            let p = &m.patches[k];
            let (pw, ph) = (p.w as usize * scale, p.h as usize * scale);
            for j in 0..ph {
                let to = (p.y as usize * scale + j) * w + p.x as usize * scale;
                out[to..to + pw].copy_from_slice(&px[j * pw..][..pw]);
            }
        }
        out
    }
}

/// Texels that lie inside something else borrow from their neighbours.
fn heal(w: usize, h: usize, good: &[bool], light: &mut [Vec<V3>; 3], lean: &mut [Vec<[f32; 2]>; 3], open: &mut [f32]) {
    if good.iter().all(|g| *g) || good.iter().all(|g| !*g) {
        return;
    }
    let mut good = good.to_vec();
    for _ in 0..w.max(h) {
        let was = good.clone();
        let mut left = false;
        for q in 0..w * h {
            if was[q] {
                continue;
            }
            let (x, y) = ((q % w) as i32, (q / w) as i32);
            let near: Vec<usize> = (-1..=1)
                .flat_map(|dy| (-1..=1).map(move |dx| (x + dx, y + dy)))
                .filter(|(a, b)| *a >= 0 && *b >= 0 && *a < w as i32 && *b < h as i32)
                .map(|(a, b)| b as usize * w + a as usize)
                .filter(|k| was[*k])
                .collect();
            if near.is_empty() {
                left = true;
                continue;
            }
            let k = 1.0 / near.len() as f32;
            for t in 0..3 {
                light[t][q] = near.iter().fold(V3::ZERO, |s, i| s + light[t][*i] * k);
                lean[t][q] = near.iter().fold([0.0; 2], |s, i| [s[0] + lean[t][*i][0] * k, s[1] + lean[t][*i][1] * k]);
            }
            open[q] = near.iter().map(|i| open[*i] * k).sum();
            good[q] = true;
        }
        if !left {
            break;
        }
    }
}

/// One gentle blur within a patch.
fn soften(w: usize, h: usize, a: &[f32]) -> Vec<f32> {
    let one = |a: &[f32], q: usize, step: usize, k: usize, n: usize| {
        let (before, after) = (if k > 0 { a[q - step] } else { a[q] }, if k + 1 < n { a[q + step] } else { a[q] });
        a[q] * 0.5 + (before + after) * 0.25
    };
    let across: Vec<f32> = (0..w * h).map(|q| one(a, q, 1, q % w, w)).collect();
    (0..w * h).map(|q| one(&across, q, w, q / w, h)).collect()
}

/// A single texel that outshines all its neighbours was lucky, not lit: a rare
/// bright path happened to find it. Brings those back in line, dark ones too.
fn despeckle(w: usize, h: usize, light: &mut [V3], noise: &mut [f32]) {
    if w < 3 || h < 3 {
        return;
    }
    let was: Vec<f32> = light.iter().map(|l| l.lum()).collect();
    for q in 0..w * h {
        let (x, y) = (q % w, q / w);
        let mut near = [0.0f32; 8];
        let mut n = 0;
        for v in y.saturating_sub(1)..=(y + 1).min(h - 1) {
            for u in x.saturating_sub(1)..=(x + 1).min(w - 1) {
                if (u, v) != (x, y) {
                    near[n] = was[v * w + u];
                    n += 1;
                }
            }
        }
        let near = &mut near[..n];
        near.sort_by(f32::total_cmp);
        // How far a true value may stand out grows with how unsure it is.
        let slack = 1.0 + 0.5 * noise[q].min(0.6);
        let (lo, hi) = if n == 8 { (near[1], near[6]) } else { (near[0], near[n - 1]) };
        let (lo, hi) = (lo / slack, hi * slack);
        let fair = was[q].clamp(lo, hi);
        if noise[q] > 0.04 && was[q] > 1e-6 && fair != was[q] {
            light[q] = light[q] * (fair / was[q]);
            noise[q] = noise[q].min(0.3);
        }
    }
}

/// Takes the grain out of the traced light without softening its edges: texels
/// are averaged with neighbours that differ by no more than the noise explains.
fn smooth_light(w: usize, h: usize, light: &mut Vec<V3>, lean: &mut Vec<[f32; 2]>, mut noise: Vec<f32>) {
    if w * h < 9 {
        return;
    }
    for _ in 0..2 {
        despeckle(w, h, light, &mut noise);
    }
    const K: [f32; 5] = [0.0625, 0.25, 0.375, 0.25, 0.0625];
    let near = |q: usize, i: usize, j: usize, step: i32| {
        let (u, v) = ((q % w) as i32 + (i as i32 - K.len() as i32 / 2) * step, (q / w) as i32 + (j as i32 - K.len() as i32 / 2) * step);
        (u >= 0 && v >= 0 && u < w as i32 && v < h as i32).then(|| v as usize * w + u as usize)
    };
    for step in [1, 2, 1] {
        let logs: Vec<f32> = light.iter().map(|l| libm::logf(l.lum() + 1e-4)).collect();
        let (a, b, was) = (light.clone(), lean.clone(), noise.clone());
        for q in 0..w * h {
            // One texel's own estimate of its noise is itself noisy.
            let (mut around, mut all) = (0.0, 0.0);
            for (j, kj) in K.iter().enumerate() {
                for (i, ki) in K.iter().enumerate() {
                    if let Some(r) = near(q, i, j, 1) {
                        around += was[r] * ki * kj;
                        all += ki * kj;
                    }
                }
            }
            let tolerance = 0.045 + 1.4 * around / all;
            let k2 = 1.0 / (2.0 * tolerance * tolerance);
            let (mut sum, mut tilt, mut all) = (V3::ZERO, [0.0f32; 2], 0.0f32);
            for (j, kj) in K.iter().enumerate() {
                for (i, ki) in K.iter().enumerate() {
                    let Some(r) = near(q, i, j, step) else { continue };
                    let d = logs[r] - logs[q];
                    let k = ki * kj * exp(-d * d * k2);
                    sum += a[r] * k;
                    tilt = [tilt[0] + b[r][0] * k, tilt[1] + b[r][1] * k];
                    all += k;
                }
            }
            light[q] = sum * (1.0 / all);
            lean[q] = [tilt[0] / all, tilt[1] / all];
            noise[q] = was[q] * 0.5;
        }
    }
}

/// Air inside the street, for haze: how much sun or lamplight passes through.
pub struct Volume {
    /// Sun visibility by day and at golden hour, then lamplight's colour.
    pub sun: [Vec<f32>; 2],
    pub lamp: Vec<V3>,
}


impl World {
    pub fn volume(&self, dims: [usize; 3]) -> Volume {
        let n = dims[0] * dims[1] * dims[2];
        let size = AIR_HI - AIR_LO;
        let cells: Vec<(f32, f32, V3)> = (0..n)
            .into_par_iter()
            .map(|c| {
                let mut g = Rng::new(c as u32 ^ 0x5bd1e995);
                let (mut a, mut b, mut l) = (0.0, 0.0, V3::ZERO);
                let mut inside = 0;
                let tries = 40;
                for _ in 0..tries {
                    let t = v3(
                        ((c % dims[0]) as f32 + g.f()) / dims[0] as f32,
                        ((c / dims[0] % dims[1]) as f32 + g.f()) / dims[1] as f32,
                        ((c / dims[0] / dims[1]) as f32 + g.f()) / dims[2] as f32,
                    );
                    let p = AIR_LO + size * t;
                    // A point inside a building sees the backs of its walls.
                    if let Some(h) = self.bvh.trace(p, v3(0.31, 0.93, 0.19).norm(), 1e-3, 100.0) {
                        let t = &self.tris[h.tri as usize];
                        if t.v[0] != u32::MAX && t.n.dot(v3(0.31, 0.93, 0.19)) > 0.0 {
                            inside += 1;
                            continue;
                        }
                    }
                    a += self.sees_sun(p, DAY, &mut g) as u32 as f32;
                    b += self.sees_sun(p, GOLDEN, &mut g) as u32 as f32;
                    if let Some((_, e)) = self.lamp(p, None, &mut g, 8) {
                        l += e * 1.0f32.min(20.0 / e.lum().max(1e-6));
                    }
                }
                let k = 1.0 / (tries - inside).max(1) as f32;
                (a * k, b * k, l * k)
            })
            .collect();
        Volume {
            sun: [cells.iter().map(|c| c.0).collect(), cells.iter().map(|c| c.1).collect()],
            lamp: cells.iter().map(|c| c.2).collect(),
        }
    }
}

/// Loads every material at one size, in parallel.
pub fn materials(n: usize) -> Vec<Layer> {
    (0..surface::LAYERS as u8).into_par_iter().map(|l| surface::build(l, n)).collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use scene::city::{OPEN, POSTS};

    /// Looks around from everywhere you can stand, through the backs of walls as
    /// the browser does. No ray may reach the void below the horizon, or the
    /// sky through a building.
    #[test]
    fn street_has_no_gaps() {
        let mesh = scene::city::build();
        let shapes: Vec<[V3; 3]> = mesh.index.chunks_exact(3).map(|t| [0, 1, 2].map(|i| mesh.verts[t[i] as usize].pos.into())).collect();
        let bvh = Bvh::new(&shapes);
        let mut holes: Vec<String> = (0..1_500_000u32)
            .into_par_iter()
            .filter_map(|i| {
                let mut g = Rng::new(i.wrapping_mul(2654435761));
                let r = OPEN[i as usize % OPEN.len()];
                let mut o = v3(g.range(r[0], r[2]), 1.62, g.range(r[1], r[3]));
                if POSTS.iter().any(|p| (o - v3(p[0], o.y, p[1])).len() < p[2]) {
                    return None;
                }
                let (yaw, down) = (g.f() * TAU, g.f());
                let y = if i % 2 == 0 { -down } else { down * 0.8 };
                let flat = (1.0 - y * y).sqrt();
                let d = v3(sin(yaw) * flat, y, cos(yaw) * flat);
                let mut back = None;
                while let Some(h) = bvh.trace(o, d, 1e-4, 1e4) {
                    let s = shapes[h.tri as usize];
                    if (s[1] - s[0]).cross(s[2] - s[0]).dot(d) < 0.0 {
                        return None;
                    }
                    o = o + d * (h.t + 1e-4);
                    back = back.or(Some(o));
                }
                if let Some(p) = back {
                    return Some(format!("behind {:.1} {:.1} {:.1}", p.x, p.y, p.z));
                }
                let q = o + d * (-o.y / d.y);
                (y < -0.02).then(|| format!("void {:.1} {:.1}", q.x, q.z))
            })
            .collect();
        holes.sort();
        let total = holes.len();
        holes.dedup();
        // Hairline joints let a ray in fifty thousand through; a real gap, hundreds.
        assert!(total < 50, "{total} rays: {:#?}", holes);
    }
}
