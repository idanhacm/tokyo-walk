//! Every material is generated here: no photographs, no files. Heights are in
//! metres, so the relief in the normal maps has its true steepness.

use crate::math::*;

pub const ASPHALT: u8 = 0;
pub const CONCRETE: u8 = 1;
/// Fair-faced concrete with formwork joints and tie holes.
pub const PANEL: u8 = 2;
/// 95 × 45 mm glazed wall tile.
pub const TILE: u8 = 3;
/// Long, rough brown wall tile.
pub const BRICK: u8 = 4;
pub const STUCCO: u8 = 5;
/// Ribbed metal cladding.
pub const SIDING: u8 = 6;
pub const SHUTTER: u8 = 7;
pub const WOOD: u8 = 8;
/// Smooth painted metal.
pub const METAL: u8 = 9;
/// A cast manhole cover.
pub const IRON: u8 = 10;
pub const STONE: u8 = 11;
/// Lettering for the café sign.
pub const SIGN: u8 = 12;
pub const LAYERS: usize = 13;

/// Metres covered by one repeat of each layer.
pub const SIZE: [[f32; 2]; LAYERS] = [
    [1.2, 1.2],
    [2.0, 2.0],
    [1.8, 1.8],
    [1.0, 1.0],
    [0.94, 0.98],
    [1.2, 1.2],
    [0.9, 0.9],
    [1.0, 0.96],
    [0.96, 1.92],
    [0.6, 0.6],
    [0.7, 0.7],
    [1.2, 1.2],
    [1.6, 1.6],
];

/// Two RGBA images. `albedo` holds sRGB colour and roughness; `normal` holds
/// the tangent-space slope, how open each point is to the air, and height.
pub struct Layer {
    pub albedo: Vec<u8>,
    pub normal: Vec<u8>,
}

/// A square single-channel image that repeats at its edges.
#[derive(Clone)]
struct Img {
    n: usize,
    d: Vec<f32>,
}

fn spline(t: f32) -> [f32; 4] {
    let s = 1.0 - t;
    [
        s * s * s / 6.0,
        (3.0 * t * t * t - 6.0 * t * t + 4.0) / 6.0,
        (3.0 * s * s * s - 6.0 * s * s + 4.0) / 6.0,
        t * t * t / 6.0,
    ]
}

impl Img {
    fn new(n: usize, v: f32) -> Img {
        Img { n, d: vec![v; n * n] }
    }

    /// Adds one octave of smooth noise: `fx` by `fy` bumps across the image.
    fn octave(&mut self, fx: usize, fy: usize, amp: f32, seed: u32) {
        let n = self.n;
        let mut r = Rng::new(seed);
        let lattice: Vec<f32> = (0..fx * fy).map(|_| r.f() * 2.0 - 1.0).collect();
        let cell = |k: usize, f: usize| {
            let p = k as f32 * f as f32 / n as f32;
            let i = p as usize;
            (i, spline(p - i as f32))
        };
        let cols: Vec<(usize, [f32; 4])> = (0..n).map(|x| cell(x, fx)).collect();
        let mut line = vec![0.0f32; fx + 3];
        // The spline flattens the lattice values; this brings them back to ±1.
        let amp = amp * 2.4;
        for y in 0..n {
            let (j, w) = cell(y, fy);
            line[1..=fx].fill(0.0);
            for (k, w) in w.iter().enumerate() {
                let row = &lattice[(j + k + fy - 1) % fy * fx..][..fx];
                for (l, v) in line[1..=fx].iter_mut().zip(row) {
                    *l += w * v;
                }
            }
            line[0] = line[fx];
            line[fx + 1] = line[1];
            line[fx + 2] = line[2];
            for (o, (i, c)) in self.d[y * n..][..n].iter_mut().zip(&cols) {
                let l = &line[*i..*i + 4];
                *o += amp * (c[0] * l[0] + c[1] * l[1] + c[2] * l[2] + c[3] * l[3]);
            }
        }
    }

    /// Fractal noise, roughly -1 to 1.
    fn noise(n: usize, fx: usize, fy: usize, octaves: u32, gain: f32, seed: u32) -> Img {
        let mut m = Img::new(n, 0.0);
        let (mut a, mut sum, mut fx, mut fy) = (1.0, 0.0, fx, fy);
        for o in 0..octaves {
            if fx > n / 2 || fy > n / 2 {
                break;
            }
            m.octave(fx, fy, a, seed.wrapping_mul(31).wrapping_add(o));
            sum += a * a;
            a *= gain;
            fx *= 2;
            fy *= 2;
        }
        let k = 1.0 / f32::sqrt(sum);
        m.d.iter_mut().for_each(|v| *v *= k);
        m
    }

    /// Box blur, run twice for a rounder kernel.
    fn blur(&self, r: usize) -> Img {
        let n = self.n;
        let k = 1.0 / (2 * r + 1) as f32;
        let mut a = self.clone();
        for _ in 0..2 {
            let mut b = Img::new(n, 0.0);
            for y in 0..n {
                let row = &a.d[y * n..][..n];
                let mut s: f32 = (0..=2 * r).map(|i| row[(i + n - r) % n]).sum();
                for x in 0..n {
                    b.d[y * n + x] = s * k;
                    s += row[(x + r + 1) % n] - row[(x + n - r) % n];
                }
            }
            let mut c = Img::new(n, 0.0);
            let mut s = vec![0.0f32; n];
            for i in 0..=2 * r {
                let row = &b.d[(i + n - r) % n * n..][..n];
                s.iter_mut().zip(row).for_each(|(s, v)| *s += v);
            }
            for y in 0..n {
                for x in 0..n {
                    c.d[y * n + x] = s[x] * k;
                    s[x] += b.d[(y + r + 1) % n * n + x] - b.d[(y + n - r) % n * n + x];
                }
            }
            a = c;
        }
        a
    }
}

/// A material while it is being made.
struct Work {
    n: usize,
    size: [f32; 2],
    rgb: [Img; 3],
    rough: Img,
    /// Metres.
    height: Img,
    /// Slope added on top of the height's own: tilted tiles, bent sheets.
    lean: [Img; 2],
}

impl Work {
    fn new(n: usize, layer: u8, albedo: f32, rough: f32) -> Work {
        let i = |v| Img::new(n, v);
        Work {
            n,
            size: SIZE[layer as usize],
            rgb: [i(albedo), i(albedo), i(albedo)],
            rough: i(rough),
            height: i(0.0),
            lean: [i(0.0), i(0.0)],
        }
    }
    /// Visits every texel with its index and position in metres.
    fn each(&mut self, mut f: impl FnMut(&mut Work, usize, f32, f32)) {
        let n = self.n;
        let (sx, sy) = (self.size[0] / n as f32, self.size[1] / n as f32);
        for y in 0..n {
            for x in 0..n {
                f(self, y * n + x, (x as f32 + 0.5) * sx, (y as f32 + 0.5) * sy);
            }
        }
    }
    fn tone(&mut self, k: usize, m: f32) {
        self.rgb.iter_mut().for_each(|c| c.d[k] *= m);
    }
    fn set(&mut self, k: usize, c: [f32; 3]) {
        self.rgb.iter_mut().zip(c).for_each(|(i, v)| i.d[k] = v);
    }
    /// Visits the texels around a point, in metres from it.
    fn around(&mut self, cx: f32, cy: f32, r: f32, mut f: impl FnMut(&mut Work, usize, f32, f32)) {
        let n = self.n as i32;
        let (sx, sy) = (self.size[0] / n as f32, self.size[1] / n as f32);
        let (px, py) = (cx / sx - 0.5, cy / sy - 0.5);
        let (rx, ry) = (r / sx, r / sy);
        for y in libm::ceilf(py - ry) as i32..=libm::floorf(py + ry) as i32 {
            for x in libm::ceilf(px - rx) as i32..=libm::floorf(px + rx) as i32 {
                let k = y.rem_euclid(n) * n + x.rem_euclid(n);
                f(self, k as usize, (x as f32 - px) * sx, (y as f32 - py) * sy);
            }
        }
    }
    /// Small pits left by air bubbles.
    fn pits(&mut self, per_m2: f32, r0: f32, r1: f32, seed: u32) {
        let mut g = Rng::new(seed);
        for _ in 0..(per_m2 * self.size[0] * self.size[1]) as u32 {
            let (x, y) = (g.f() * self.size[0], g.f() * self.size[1]);
            let f = g.f();
            let r = r0 + (r1 - r0) * f * f * f;
            let squash = g.range(0.6, 1.0);
            self.around(x, y, r * 1.6, |w, k, dx, dy| {
                let d = libm::hypotf(dx, dy / squash) / r;
                let t = 1.0 - smooth(0.6, 1.3, d);
                w.height.d[k] -= t * r * 0.7;
                w.tone(k, 1.0 - 0.45 * t);
            });
        }
    }

    fn finish(self, openness: f32) -> Layer {
        let n = self.n;
        let (sx, sy) = (self.size[0] / n as f32, self.size[1] / n as f32);
        let soft = self.height.blur((n / 170).max(1));
        let (mut lo, mut hi) = (f32::MAX, f32::MIN);
        self.height.d.iter().for_each(|h| {
            lo = lo.min(*h);
            hi = hi.max(*h);
        });
        let span = 1.0 / (hi - lo).max(1e-6);
        // Encoding through a table is much quicker than a power per texel.
        let table: Vec<u8> = (0..4096).map(|i| to_srgb(i as f32 / 4095.0)).collect();
        let enc = |l: f32| table[(l.clamp(0.0, 1.0) * 4095.0 + 0.5) as usize];
        let unit = |v: f32| (v.clamp(0.0, 1.0) * 255.0 + 0.5) as u8;
        let mut out = Layer { albedo: Vec::with_capacity(n * n * 4), normal: Vec::with_capacity(n * n * 4) };
        for y in 0..n {
            let (up, down) = ((y + 1) % n * n, (y + n - 1) % n * n);
            for x in 0..n {
                let k = y * n + x;
                let (e, w) = (y * n + (x + 1) % n, y * n + (x + n - 1) % n);
                let gx = (self.height.d[e] - self.height.d[w]) / (2.0 * sx) - self.lean[0].d[k];
                let gy = (self.height.d[up + x] - self.height.d[down + x]) / (2.0 * sy) - self.lean[1].d[k];
                let l = 1.0 / f32::sqrt(gx * gx + gy * gy + 1.0);
                let open = 1.0 - ((soft.d[k] - self.height.d[k]) * openness).clamp(0.0, 0.85);
                out.albedo.extend([
                    enc(self.rgb[0].d[k]),
                    enc(self.rgb[1].d[k]),
                    enc(self.rgb[2].d[k]),
                    unit(self.rough.d[k]),
                ]);
                out.normal.extend([
                    unit(-gx * l * 0.5 + 0.5),
                    unit(-gy * l * 0.5 + 0.5),
                    unit(open),
                    unit((self.height.d[k] - lo) * span),
                ]);
            }
        }
        out
    }
}

/// Paints one material, `n` by `n`. The noise needs at least 512.
pub fn build(layer: u8, n: usize) -> Layer {
    assert!(n >= 512);
    match layer {
        ASPHALT => asphalt(n),
        CONCRETE => concrete(n),
        PANEL => panel(n),
        TILE => tile(n),
        BRICK => brick(n),
        STUCCO => stucco(n),
        SIDING => siding(n),
        SHUTTER => shutter(n),
        WOOD => wood(n),
        METAL => metal(n),
        IRON => iron(n),
        STONE => stone(n),
        _ => sign(n),
    }
}

/// Distance to the outline of a character in the unit square, in fractions of
/// its size: positive inside. 0 to 4 are 止 ま れ 喫 茶.
pub fn glyph(which: usize, x: f32, y: f32) -> f32 {
    const S: usize = 48;
    static DATA: &[u8] = include_bytes!("glyphs.bin");
    if !(0.0..1.0).contains(&x) || !(0.0..1.0).contains(&y) {
        return -0.13;
    }
    let (fx, fy) = ((x * S as f32 - 0.5).max(0.0), (y * S as f32 - 0.5).max(0.0));
    let (i, j) = (fx as usize, fy as usize);
    let at = |i: usize, j: usize| DATA[(which * S + j.min(S - 1)) * S + i.min(S - 1)] as f32;
    let (tx, ty) = (fx - i as f32, fy - j as f32);
    let v = lerp(lerp(at(i, j), at(i + 1, j), tx), lerp(at(i, j + 1), at(i + 1, j + 1), tx), ty);
    (v - 128.0) / 20.0 / S as f32
}

/// Two characters, one above the other, on a cream acrylic panel 0.5 m wide.
fn sign(n: usize) -> Layer {
    let mut w = Work::new(n, SIGN, 0.8, 0.22);
    let dust = Img::noise(n, 6, 6, 5, 0.6, 131);
    w.each(|w, k, x, y| {
        let a = glyph(3, (x - 0.06) / 0.38, (y - 0.80) / 0.42);
        let b = glyph(4, (x - 0.06) / 0.38, (y - 0.30) / 0.42);
        let ink = smooth(-0.004, 0.004, a.max(b));
        let t = 1.0 + 0.03 * dust.d[k];
        let paper = [0.86 * t, 0.76 * t, 0.56 * t];
        let dye = [0.075, 0.022, 0.012];
        w.set(k, [0, 1, 2].map(|c| lerp(paper[c], dye[c], ink)));
        w.rough.d[k] = 0.22 + 0.05 * dust.d[k];
    });
    w.finish(100.0)
}

fn asphalt(n: usize) -> Layer {
    let mut w = Work::new(n, ASPHALT, 0.045, 0.94);
    let fine = Img::noise(n, 150, 150, 2, 0.7, 11);
    let wide = Img::noise(n, 5, 5, 5, 0.55, 12);
    w.each(|w, k, _, _| {
        w.height.d[k] = 0.00045 * wide.d[k] + 0.00016 * fine.d[k];
        w.tone(k, 1.0 + 0.22 * fine.d[k] + 0.10 * wide.d[k]);
    });
    // Crushed stone, pressed into the binder and worn flat on top.
    let mut g = Rng::new(13);
    let area = w.size[0] * w.size[1];
    let mut top = Img::new(n, -1.0);
    for _ in 0..(area * 30000.0) as u32 {
        let (cx, cy) = (g.f() * w.size[0], g.f() * w.size[1]);
        let f = g.f();
        let r = 0.0015 + 0.0040 * f * f;
        let mut sides = [(0.0, 0.0, 0.0); 6];
        let turn = g.f() * TAU;
        for (i, s) in sides.iter_mut().enumerate() {
            let a = turn + (i as f32 + g.range(-0.3, 0.3)) / 6.0 * TAU;
            *s = (cos(a), sin(a), 1.0 / (r * g.range(0.72, 1.12)));
        }
        let sunk = g.range(-0.9, 0.5) * 0.0012;
        let pick = g.f();
        let tone = if pick < 0.62 {
            g.range(0.07, 0.13)
        } else if pick < 0.93 {
            g.range(0.13, 0.22)
        } else {
            g.range(0.24, 0.36)
        };
        let warm = g.range(-0.05, 0.09);
        let tilt = (g.range(-0.12, 0.12), g.range(-0.12, 0.12));
        w.around(cx, cy, r * 1.15, |w, k, dx, dy| {
            let d = sides.iter().fold(0.0f32, |m, s| m.max((dx * s.0 + dy * s.1) * s.2));
            if d >= 1.0 {
                return;
            }
            let dome = r * 0.55 * (1.0 - d * d * d) + dx * tilt.0 + dy * tilt.1;
            let h = f32::min(sunk + dome, 0.0011 + 0.0002 * fine.d[k]);
            if h > w.height.d[k] {
                w.height.d[k] = h;
                top.d[k] = h;
                let t = tone * (0.86 + 0.14 * fine.d[k] + 0.10 * (1.0 - d));
                w.set(k, [t * (1.0 + warm), t, t * (1.0 - warm)]);
                w.rough.d[k] = 0.82;
            }
        });
    }
    w.finish(620.0)
}

fn concrete(n: usize) -> Layer {
    let mut w = Work::new(n, CONCRETE, 0.36, 0.86);
    let cloud = Img::noise(n, 3, 3, 7, 0.62, 21);
    let sand = Img::noise(n, 230, 230, 2, 0.8, 22);
    let stain = Img::noise(n, 6, 4, 5, 0.6, 23);
    w.each(|w, k, _, _| {
        w.height.d[k] = 0.0006 * cloud.d[k] + 0.00022 * sand.d[k];
        let t = 1.0 + 0.13 * cloud.d[k] + 0.09 * sand.d[k] - 0.16 * smooth(0.35, 1.0, stain.d[k]);
        let warm = 0.018 + 0.016 * stain.d[k];
        w.set(k, [0.36 * t * (1.0 + warm), 0.36 * t, 0.36 * t * (1.0 - warm * 1.6)]);
    });
    w.pits(900.0, 0.0008, 0.0042, 24);
    w.finish(420.0)
}

fn panel(n: usize) -> Layer {
    let mut w = Work::new(n, PANEL, 0.40, 0.55);
    let cloud = Img::noise(n, 3, 4, 7, 0.6, 31);
    let pour = Img::noise(n, 40, 3, 4, 0.6, 32);
    let fine = Img::noise(n, 220, 220, 2, 0.8, 33);
    let wave = Img::noise(n, 5, 5, 2, 0.4, 34);
    w.each(|w, k, x, y| {
        let row = (y / 0.9) as i32;
        let to_edge = f32::min(x.min(1.8 - x), (y - row as f32 * 0.9).min((row + 1) as f32 * 0.9 - y));
        let shade = if row == 0 { 1.035 } else { 0.965 };
        let halo = 1.0 - 0.07 * exp(-to_edge / 0.03);
        let t = shade * halo * (1.0 + 0.10 * cloud.d[k] + 0.045 * pour.d[k] + 0.03 * fine.d[k]);
        let warm = 0.012 + 0.018 * cloud.d[k];
        w.set(k, [0.40 * t * (1.0 + warm), 0.40 * t, 0.40 * t * (1.0 - 1.5 * warm)]);
        let seam = 1.0 - smooth(0.0006, 0.0028, to_edge);
        w.height.d[k] = 0.0011 * wave.d[k] + 0.00005 * fine.d[k] - 0.0014 * seam;
        w.tone(k, 1.0 - 0.45 * seam);
        w.rough.d[k] = 0.50 + 0.08 * cloud.d[k] + 0.15 * seam;
    });
    w.pits(420.0, 0.0006, 0.0034, 35);
    for (i, x) in [0.3f32, 0.9, 1.5].into_iter().enumerate() {
        for (j, y) in [0.225f32, 0.675, 1.125, 1.575].into_iter().enumerate() {
            let tone = 0.80 + 0.06 * ((i * 7 + j * 3) % 5) as f32 / 4.0;
            w.around(x, y, 0.03, |w, k, dx, dy| {
                let d = libm::hypotf(dx, dy);
                let dish = 1.0 - smooth(0.0115, 0.0150, d);
                w.height.d[k] -= 0.0075 * dish;
                w.tone(k, lerp(1.0, tone, dish) * (1.0 - 0.10 * exp(-(d - 0.014).max(0.0) / 0.006)));
                w.rough.d[k] += 0.25 * dish;
            });
        }
    }
    w.finish(260.0)
}

/// Lays rows of tiles and calls `f` with each texel's tile number, distance
/// from the tile's edge, and offset from its centre.
fn tiles(w: &mut Work, cols: usize, rows: usize, shift: f32, joint: f32, mut f: impl FnMut(&mut Work, usize, usize, f32, f32, f32)) {
    let (tw, th) = (w.size[0] / cols as f32, w.size[1] / rows as f32);
    w.each(|w, k, x, y| {
        let row = ((y / th) as usize).min(rows - 1);
        let sx = x + shift * tw * (row % 2) as f32;
        let col = (sx / tw) as usize;
        let (lx, ly) = (sx - (col as f32 + 0.5) * tw, y - (row as f32 + 0.5) * th);
        let edge = f32::min(tw * 0.5 - lx.abs(), th * 0.5 - ly.abs()) - joint * 0.5;
        f(w, k, row * cols + col % cols, edge, lx, ly);
    });
}

fn tile(n: usize) -> Layer {
    let mut w = Work::new(n, TILE, 0.5, 0.8);
    let fine = Img::noise(n, 180, 180, 2, 0.8, 41);
    let wave = Img::noise(n, 26, 40, 2, 0.5, 42);
    let mut g = Rng::new(43);
    let each: Vec<[f32; 5]> = (0..200)
        .map(|_| [g.range(-1.0, 1.0), g.range(-1.0, 1.0), g.range(-1.0, 1.0), g.range(-1.0, 1.0), g.f()])
        .collect();
    tiles(&mut w, 10, 20, 0.5, 0.0052, |w, k, id, edge, _, _| {
        let e = each[id];
        if edge > 0.0 {
            let round = smooth(-0.0002, 0.0026, edge);
            w.height.d[k] = 0.0012 + 0.0011 * round + 0.00006 * wave.d[k];
            let t = 0.74 * (1.0 + 0.055 * e[0] + 0.035 * fine.d[k]) * lerp(0.86, 1.0, round);
            let warm = 0.012 * e[1];
            w.set(k, [t * (1.0 + warm), t, t * (1.0 - warm)]);
            w.rough.d[k] = 0.20 + 0.13 * e[4] + 0.05 * fine.d[k].abs();
            w.lean[0].d[k] = 0.011 * e[2];
            w.lean[1].d[k] = 0.011 * e[3];
        } else {
            w.height.d[k] = 0.0004 + 0.00025 * fine.d[k];
            let t = 0.40 * (1.0 + 0.12 * fine.d[k]);
            w.set(k, [t * 1.02, t, t * 0.96]);
        }
    });
    w.finish(330.0)
}

fn brick(n: usize) -> Layer {
    let mut w = Work::new(n, BRICK, 0.4, 0.9);
    let drag = Img::noise(n, 14, 150, 3, 0.7, 51);
    let fine = Img::noise(n, 170, 170, 2, 0.8, 52);
    let mut g = Rng::new(53);
    let each: Vec<[f32; 4]> = (0..56).map(|_| [g.f(), g.range(-1.0, 1.0), g.range(-1.0, 1.0), g.range(-1.0, 1.0)]).collect();
    tiles(&mut w, 4, 14, 0.5, 0.0075, |w, k, id, edge, _, _| {
        let e = each[id];
        let wobble = 0.0009 * fine.d[k];
        if edge + wobble > 0.0 {
            let round = smooth(-0.0004, 0.0034, edge + wobble);
            w.height.d[k] = 0.0016 + 0.0024 * round + 0.00055 * drag.d[k] + 0.00012 * fine.d[k];
            let dark = if e[0] < 0.22 { 0.66 } else { 1.0 };
            let t = 0.62 * dark * (1.0 + 0.13 * e[1] + 0.13 * drag.d[k] + 0.06 * fine.d[k]);
            let red = 0.05 * e[2];
            w.set(k, [t * (1.0 + red), t, t * (1.0 - red)]);
            w.rough.d[k] = 0.62 + 0.10 * drag.d[k];
            w.lean[0].d[k] = 0.008 * e[3];
        } else {
            w.height.d[k] = 0.0003 * fine.d[k];
            let t = 0.24 * (1.0 + 0.15 * fine.d[k]);
            w.set(k, [t, t, t]);
        }
    });
    w.finish(170.0)
}

fn stucco(n: usize) -> Layer {
    let mut w = Work::new(n, STUCCO, 0.78, 0.92);
    let cloud = Img::noise(n, 4, 4, 6, 0.6, 61);
    let fine = Img::noise(n, 190, 190, 2, 0.8, 62);
    w.each(|w, k, _, _| w.height.d[k] = 0.0005 * cloud.d[k]);
    // Sprayed mortar: overlapping blobs.
    let mut g = Rng::new(63);
    let base = w.height.clone();
    for _ in 0..(w.size[0] * w.size[1] * 42000.0) as u32 {
        let (x, y) = (g.f() * w.size[0], g.f() * w.size[1]);
        let f = g.f();
        let r = 0.0012 + 0.0032 * f * f;
        let squash = g.range(0.75, 1.0);
        w.around(x, y, r, |w, k, dx, dy| {
            let d2 = (dx * dx + dy * dy / (squash * squash)) / (r * r);
            if d2 < 1.0 {
                let h = base.d[k] + 0.55 * r * (1.0 - d2);
                w.height.d[k] = w.height.d[k].max(h);
            }
        });
    }
    w.each(|w, k, _, _| {
        let lift = (w.height.d[k] - base.d[k]) / 0.0022;
        w.tone(k, 0.86 + 0.14 * lift.min(1.0) + 0.05 * cloud.d[k] + 0.03 * fine.d[k]);
    });
    w.finish(280.0)
}

fn siding(n: usize) -> Layer {
    let mut w = Work::new(n, SIDING, 0.78, 0.42);
    let streak = Img::noise(n, 90, 2, 3, 0.6, 71);
    let dent = Img::noise(n, 7, 3, 3, 0.5, 72);
    let fine = Img::noise(n, 200, 200, 2, 0.8, 73);
    w.each(|w, k, x, _| {
        let u = (x / 0.09).fract() * 0.09;
        let d = (u - 0.045).abs();
        let rib = smooth(0.0135, 0.0195, d);
        w.height.d[k] = 0.0085 * rib + 0.00035 * dent.d[k];
        w.tone(k, (1.0 + 0.05 * streak.d[k] + 0.02 * fine.d[k]) * lerp(0.80, 1.0, rib));
        w.rough.d[k] = 0.42 + 0.08 * streak.d[k] + 0.04 * fine.d[k];
    });
    w.finish(70.0)
}

fn shutter(n: usize) -> Layer {
    let mut w = Work::new(n, SHUTTER, 0.74, 0.48);
    let dent = Img::noise(n, 5, 9, 4, 0.55, 81);
    let run = Img::noise(n, 70, 3, 4, 0.6, 82);
    let fine = Img::noise(n, 200, 200, 2, 0.8, 83);
    w.each(|w, k, _, y| {
        let u = (y / 0.08).fract() * 0.08;
        // A shallow curl, then the hook where one slat hangs from the next.
        let curl = sin((u - 0.010).max(0.0) / 0.070 * PI);
        let hook = 1.0 - smooth(0.003, 0.0085, (u - 0.005).abs());
        w.height.d[k] = 0.0042 * f32::sqrt(curl.max(0.0)) - 0.0024 * hook + 0.0007 * dent.d[k];
        let dirt = smooth(0.1, 1.2, run.d[k]) * 0.16 + hook * 0.35;
        let t = 0.74 * (1.0 - dirt) * (1.0 + 0.025 * fine.d[k]);
        let rust = hook * smooth(0.2, 1.0, run.d[k] + 0.5 * fine.d[k]);
        w.set(k, [t * (1.0 + 0.10 * rust), t * (1.0 - 0.16 * rust), t * (1.0 - 0.34 * rust)]);
        w.rough.d[k] = 0.42 + 0.22 * dirt + 0.05 * fine.d[k];
    });
    w.finish(150.0)
}

fn wood(n: usize) -> Layer {
    let mut w = Work::new(n, WOOD, 0.5, 0.7);
    let warp = Img::noise(n, 4, 3, 4, 0.5, 91);
    let fibre = Img::noise(n, 200, 6, 3, 0.7, 92);
    let mut g = Rng::new(93);
    let each: Vec<[f32; 3]> = (0..8).map(|_| [g.range(-1.0, 1.0), g.range(0.0, 40.0), g.range(0.7, 1.4)]).collect();
    w.each(|w, k, x, _| {
        let b = ((x / 0.12) as usize).min(7);
        let e = each[b];
        let u = x - (b as f32 + 0.5) * 0.12;
        let edge = 0.06 - u.abs();
        let rings = sin((u * 95.0 * e[2] + warp.d[k] * 5.5 + e[1]) * 2.2);
        let grain = 0.5 + 0.5 * rings;
        let gap = 1.0 - smooth(0.0012, 0.0030, edge);
        let t = 0.60 * (1.0 + 0.13 * e[0]) * (0.80 + 0.24 * grain + 0.11 * fibre.d[k]);
        w.set(k, [t, t * (0.93 + 0.03 * grain), t * (0.84 + 0.05 * grain)]);
        w.tone(k, 1.0 - 0.8 * gap);
        w.height.d[k] = 0.00025 * grain + 0.00016 * fibre.d[k] - 0.004 * gap;
        w.rough.d[k] = 0.66 - 0.08 * grain + 0.06 * fibre.d[k];
    });
    w.finish(130.0)
}

fn metal(n: usize) -> Layer {
    let mut w = Work::new(n, METAL, 0.80, 0.36);
    let peel = Img::noise(n, 60, 60, 2, 0.5, 101);
    let dust = Img::noise(n, 5, 5, 6, 0.6, 102);
    let fine = Img::noise(n, 220, 220, 1, 0.8, 103);
    w.each(|w, k, _, _| {
        w.height.d[k] = 0.000035 * peel.d[k];
        w.tone(k, 1.0 + 0.045 * dust.d[k] + 0.015 * fine.d[k]);
        w.rough.d[k] = 0.36 + 0.09 * dust.d[k] + 0.03 * fine.d[k];
    });
    w.finish(100.0)
}

fn iron(n: usize) -> Layer {
    let mut w = Work::new(n, IRON, 0.10, 0.6);
    let fine = Img::noise(n, 120, 120, 3, 0.7, 111);
    let wear = Img::noise(n, 5, 5, 4, 0.6, 112);
    w.each(|w, k, x, y| {
        let (dx, dy) = (x - 0.35, y - 0.35);
        let d = libm::hypotf(dx, dy);
        // Raised pads laid like basket weave, inside a plain rim.
        let (cx, cy) = (libm::floorf(x / 0.05), libm::floorf(y / 0.05));
        let (u, v) = (x - (cx + 0.5) * 0.05, y - (cy + 0.5) * 0.05);
        let turn = (cx as i32 + cy as i32) % 2 == 0;
        let (a, b) = if turn { (u, v) } else { (v, u) };
        let bar = f32::min(0.021 - a.abs(), 0.0065 - (b.abs() - 0.0115).abs());
        let mut pad = smooth(0.0, 0.0028, bar);
        if d > 0.285 {
            pad = smooth(0.292, 0.296, d);
        }
        if d < 0.062 {
            pad = smooth(0.0, 0.003, 0.055 - d) - smooth(0.0, 0.003, 0.006 - (d - 0.032).abs());
        }
        let polish = pad * smooth(-0.6, 0.6, wear.d[k]);
        w.height.d[k] = 0.0042 * pad + 0.00018 * fine.d[k];
        let t = lerp(0.055, 0.15, polish) * (1.0 + 0.2 * fine.d[k]);
        let rust = (1.0 - polish) * 0.35;
        w.set(k, [t * (1.0 + rust), t, t * (1.0 - rust)]);
        w.rough.d[k] = lerp(0.78, 0.34, polish);
    });
    w.finish(160.0)
}

fn stone(n: usize) -> Layer {
    let mut w = Work::new(n, STONE, 0.42, 0.62);
    let mut g = Rng::new(121);
    let fine = Img::noise(n, 180, 180, 2, 0.8, 122);
    // Crystals of quartz, feldspar and mica.
    for _ in 0..(w.size[0] * w.size[1] * 60000.0) as u32 {
        let (x, y) = (g.f() * w.size[0], g.f() * w.size[1]);
        let r = g.range(0.0010, 0.0032);
        let pick = g.f();
        let t = if pick < 0.42 {
            g.range(0.44, 0.62)
        } else if pick < 0.80 {
            g.range(0.26, 0.42)
        } else {
            g.range(0.05, 0.14)
        };
        let pink = g.range(0.0, 0.05);
        let (c, s) = (cos(x * 900.0), sin(x * 900.0));
        w.around(x, y, r, |w, k, dx, dy| {
            let (a, b) = (dx * c + dy * s, (dy * c - dx * s) * 1.5);
            if a.abs() + b.abs() < r {
                w.set(k, [t * (1.0 + pink), t, t * (1.0 - pink)]);
                w.height.d[k] = t * 0.0006;
            }
        });
    }
    let slab: Vec<f32> = (0..8).map(|_| g.range(0.93, 1.07)).collect();
    tiles(&mut w, 2, 4, 0.0, 0.004, |w, k, id, edge, _, _| {
        w.height.d[k] += 0.00015 * fine.d[k];
        if edge < 0.0 {
            w.height.d[k] = -0.002;
            w.set(k, [0.16, 0.155, 0.15]);
            w.rough.d[k] = 0.9;
        } else {
            w.tone(k, slab[id] * lerp(0.9, 1.0, smooth(0.0, 0.004, edge)));
        }
    });
    w.finish(300.0)
}

/// Slow noise that breaks up the repeats: two clouds, vertical runs, ripples.
pub fn weather(n: usize) -> Vec<u8> {
    let a = Img::noise(n, 4, 4, 6, 0.55, 201);
    let b = Img::noise(n, 7, 7, 5, 0.6, 202);
    let runs = Img::noise(n, 48, 2, 4, 0.7, 203);
    let swell = Img::noise(n, 9, 9, 2, 0.45, 204);
    let q = |v: f32| ((v * 0.36 + 0.5).clamp(0.0, 1.0) * 255.0 + 0.5) as u8;
    (0..n * n).flat_map(|k| [q(a.d[k]), q(b.d[k]), q(runs.d[k]), q(swell.d[k])]).collect()
}

impl Layer {
    /// Averages the colour down to a small square, for the light bake.
    pub fn small(&self, n: usize, to: usize) -> Vec<V3> {
        let step = n / to;
        let mut out = vec![V3::ZERO; to * to];
        for y in 0..n {
            for x in 0..n {
                let c = &self.albedo[(y * n + x) * 4..];
                out[y / step * to + x / step] += v3(to_linear(c[0]), to_linear(c[1]), to_linear(c[2]));
            }
        }
        let k = 1.0 / (step * step) as f32;
        out.iter_mut().for_each(|v| *v = *v * k);
        out
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn materials_keep_their_colour_at_every_size() {
        for layer in 0..LAYERS as u8 {
            let [a, b] = [512, 1024].map(|n| build(layer, n).small(n, 1)[0]);
            assert!(a.lum() > 0.02 && (a - b).len() < 0.02 * b.len(), "layer {layer}: {a:?} {b:?}");
        }
    }
}
