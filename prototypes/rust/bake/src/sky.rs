//! Three skies: clear day, low sun, and blue hour. Light is scattered through
//! a real atmosphere (air, haze, ozone) and marched through volumetric clouds.

use rayon::prelude::*;
use scene::math::*;

pub const WIDTH: usize = 2048;
pub const HEIGHT: usize = 512;

pub struct Time {
    pub name: &'static str,
    /// Compass bearing of the sun from north, and its height, in degrees.
    pub bearing: f32,
    pub height: f32,
    /// Brings the light into the scene's units.
    pub scale: f32,
    /// Three wavelengths are too few for twilight, which comes out purple.
    /// These pull it back to the blue the eye sees, over a glow from the city.
    pub grade: V3,
    pub blue: V3,
    pub town: V3,
    pub haze: f32,
    pub cover: f32,
    pub cirrus: f32,
    pub drift: V3,
}

pub const TIMES: [Time; 3] = [
    Time { name: "day", bearing: 35.0, height: 44.0, scale: 1.0, grade: v3(1.0, 1.0, 1.0), blue: V3::ZERO, town: V3::ZERO, haze: 1.0, cover: 0.46, cirrus: 0.35, drift: v3(300.0, 0.0, 2100.0) },
    Time { name: "golden", bearing: -5.5, height: 11.0, scale: 1.0, grade: v3(1.07, 0.98, 0.88), blue: V3::ZERO, town: V3::ZERO, haze: 1.7, cover: 0.40, cirrus: 0.9, drift: v3(5200.0, 0.0, 900.0) },
    Time { name: "night", bearing: -14.0, height: -4.2, scale: 26.0, grade: v3(0.62, 1.0, 1.25), blue: v3(0.016, 0.050, 0.150), town: v3(0.075, 0.062, 0.060), haze: 1.2, cover: 0.43, cirrus: 0.6, drift: v3(1500.0, 0.0, 6400.0) },
];

impl Time {
    pub fn sun(&self) -> V3 {
        let (b, h) = (self.bearing / 180.0 * PI, self.height / 180.0 * PI);
        v3(sin(b) * cos(h), sin(h), -cos(b) * cos(h))
    }
}

pub struct Sky {
    pub px: Vec<V3>,
    pub sun: V3,
    /// Light from the sun on a surface facing it, at street level.
    pub sun_light: V3,
    /// Average colour of the whole dome, for the haze.
    pub mean: V3,
}

/// Elevation is stored as a square root: more detail near the horizon.
pub fn texel(d: V3) -> (f32, f32) {
    let u = libm::atan2f(d.x, -d.z) / TAU + 0.5;
    let e = libm::asinf(d.y.clamp(0.0, 1.0)) / (PI * 0.5);
    (u, e.sqrt())
}

impl Sky {
    pub fn radiance(&self, d: V3) -> V3 {
        let (u, v) = texel(d);
        let (x, y) = (u * WIDTH as f32 - 0.5, (v * HEIGHT as f32 - 0.5).clamp(0.0, HEIGHT as f32 - 1.001));
        let (i, j) = (x.floor(), y.floor());
        let at = |i: i32, j: usize| self.px[j.min(HEIGHT - 1) * WIDTH + i.rem_euclid(WIDTH as i32) as usize];
        let (i0, j0, tx, ty) = (i as i32, j as usize, x - i, y - j);
        let c = at(i0, j0).lerp(at(i0 + 1, j0), tx).lerp(at(i0, j0 + 1).lerp(at(i0 + 1, j0 + 1), tx), ty);
        // Below the horizon there is only hazy ground.
        if d.y < 0.0 {
            c * (0.35 + 0.65 * exp(d.y * 14.0))
        } else {
            c
        }
    }
}

const GROUND: f32 = 6360e3;
const TOP: f32 = 6460e3;
const AIR: V3 = v3(5.802e-6, 13.558e-6, 33.1e-6);
const OZONE: V3 = v3(0.650e-6, 1.881e-6, 0.085e-6);
const SUN: V3 = v3(20.0, 19.4, 18.6);

struct Air {
    haze: f32,
    /// Sunlight left at a height, for a sun elevation.
    through: Vec<V3>,
    /// Light that has bounced around the air many times.
    many: Vec<V3>,
}

const TH: usize = 64;
const TM: usize = 256;
const MH: usize = 24;
const MM: usize = 64;

fn mie(h: f32) -> f32 {
    3.996e-6 * exp(-h / 1200.0)
}
fn rayleigh(h: f32) -> V3 {
    AIR * exp(-h / 8000.0)
}
fn phase_mie(c: f32, g: f32) -> f32 {
    let g2 = g * g;
    3.0 / (8.0 * PI) * (1.0 - g2) * (1.0 + c * c) / ((2.0 + g2) * pow(1.0 + g2 - 2.0 * g * c, 1.5))
}

impl Air {
    fn new(haze: f32) -> Air {
        let mut a = Air { haze, through: vec![], many: vec![] };
        a.through = (0..TH * TM)
            .into_par_iter()
            .map(|i| {
                let h = ((i / TM) as f32 / (TH - 1) as f32).powi(2) * (TOP - GROUND);
                let m = Air::mu((i % TM) as f32 / (TM - 1) as f32);
                a.depth(h, m)
            })
            .collect();
        a.many = (0..MH * MM)
            .into_par_iter()
            .map(|i| {
                let h = (i / MM) as f32 / (MH - 1) as f32 * (TOP - GROUND) * 0.98 + 10.0;
                let m = (i % MM) as f32 / (MM - 1) as f32 * 2.0 - 1.0;
                a.bounce(h, m)
            })
            .collect();
        a
    }

    /// Sun elevations are spread so that twilight gets most of the table.
    fn mu(t: f32) -> f32 {
        let s = t * 2.0 - 1.0;
        s * s.abs()
    }

    fn extinction(&self, h: f32) -> V3 {
        let ozone = OZONE * (1.0 - (h - 25e3).abs() / 15e3).max(0.0);
        rayleigh(h) + ozone + V3::splat(mie(h) * self.haze * 2.1)
    }

    /// Transmittance from height `h` out to space; zero if the Earth is in the way.
    fn depth(&self, h: f32, mu: f32) -> V3 {
        let r = (GROUND + h) as f64;
        let mu = mu as f64;
        let b = r * mu;
        let ground = b * b - (r * r - (GROUND as f64).powi(2));
        if mu < 0.0 && ground > 0.0 {
            return V3::ZERO;
        }
        let far = -b + (b * b - (r * r - (TOP as f64).powi(2))).sqrt();
        let n = 64;
        let mut sum = V3::ZERO;
        for i in 0..n {
            let t = (i as f64 + 0.5) / n as f64 * far;
            let hh = ((r * r + t * t + 2.0 * t * b).sqrt() - GROUND as f64) as f32;
            sum += self.extinction(hh.max(0.0));
        }
        let s = sum * (far / n as f64) as f32;
        v3(exp(-s.x), exp(-s.y), exp(-s.z))
    }

    fn sunlight(&self, h: f32, mu: f32) -> V3 {
        let y = (h.max(0.0) / (TOP - GROUND)).sqrt().min(1.0) * (TH - 1) as f32;
        let x = (0.5 + 0.5 * mu.abs().sqrt().copysign(mu)) * (TM - 1) as f32;
        let (i, j) = ((x as usize).min(TM - 2), (y as usize).min(TH - 2));
        let at = |i: usize, j: usize| self.through[j * TM + i];
        at(i, j).lerp(at(i + 1, j), x - i as f32).lerp(at(i, j + 1).lerp(at(i + 1, j + 1), x - i as f32), y - j as f32)
    }

    fn scattered(&self, h: f32, mu: f32) -> V3 {
        if self.many.is_empty() {
            return V3::ZERO;
        }
        let y = ((h - 10.0) / ((TOP - GROUND) * 0.98)).clamp(0.0, 1.0) * (MH - 1) as f32;
        let x = (mu * 0.5 + 0.5).clamp(0.0, 1.0) * (MM - 1) as f32;
        let (i, j) = ((x as usize).min(MM - 2), (y as usize).min(MH - 2));
        let at = |i: usize, j: usize| self.many[j * MM + i];
        at(i, j).lerp(at(i + 1, j), x - i as f32).lerp(at(i, j + 1).lerp(at(i + 1, j + 1), x - i as f32), y - j as f32)
    }

    /// Second-order light and the share that keeps scattering, after Hillaire.
    fn bounce(&self, h: f32, mu: f32) -> V3 {
        let sun = v3(f32::sqrt(1.0 - mu * mu), mu, 0.0);
        let (mut second, mut keep) = (V3::ZERO, V3::ZERO);
        let n = 64;
        for i in 0..n {
            let y = 1.0 - 2.0 * (i as f32 + 0.5) / n as f32;
            let a = i as f32 * 2.399963;
            let r = f32::sqrt(1.0 - y * y);
            let d = v3(r * cos(a), y, r * sin(a));
            let (l, k) = self.march(h, d, sun, 24, true);
            second += l * (1.0 / n as f32);
            keep += k * (1.0 / n as f32);
        }
        v3(second.x / (1.0 - keep.x), second.y / (1.0 - keep.y), second.z / (1.0 - keep.z))
    }

    /// Light arriving along `d`. With `even`, scattering has no direction and
    /// the second result is the fraction scattered.
    fn march(&self, h: f32, d: V3, sun: V3, steps: usize, even: bool) -> (V3, V3) {
        let r = (GROUND + h) as f64;
        let mu = d.y as f64;
        let b = r * mu;
        let g = b * b - (r * r - (GROUND as f64).powi(2));
        let hits = mu < 0.0 && g > 0.0;
        let far = if hits { -b - g.sqrt() } else { -b + (b * b - (r * r - (TOP as f64).powi(2))).sqrt() };
        let c = d.dot(sun);
        let (pr, pm) = if even { (0.25 / PI, 0.25 / PI) } else { (3.0 / (16.0 * PI) * (1.0 + c * c), phase_mie(c, 0.78)) };
        let (mut light, mut kept, mut left) = (V3::ZERO, V3::ZERO, V3::splat(1.0));
        let mut last = 0.0f64;
        for i in 0..steps {
            let next = ((i + 1) as f64 / steps as f64).powi(2) * far;
            let t = (last + next) * 0.5;
            let dt = (next - last) as f32;
            last = next;
            let rr = (r * r + t * t + 2.0 * t * b).sqrt();
            let hh = ((rr - GROUND as f64) as f32).max(0.0);
            // The sun's height as seen from this point on the round Earth.
            let ms = ((r * sun.y as f64 + t * c as f64) / rr) as f32;
            let (sr, sm) = (rayleigh(hh), mie(hh) * self.haze);
            let ext = self.extinction(hh);
            let step = v3(exp(-ext.x * dt), exp(-ext.y * dt), exp(-ext.z * dt));
            let whole = |s: V3| v3(s.x * (1.0 - step.x) / ext.x, s.y * (1.0 - step.y) / ext.y, s.z * (1.0 - step.z) / ext.z);
            let single = (sr * pr + V3::splat(sm * pm)) * self.sunlight(hh, ms) * if even { V3::splat(1.0) } else { SUN };
            let multi = (sr + V3::splat(sm)) * self.scattered(hh, ms) * if even { V3::splat(1.0) } else { SUN };
            light += left * whole(single + multi);
            kept += left * whole(sr + V3::splat(sm));
            left = left * step;
        }
        if hits {
            let ms = sun.y;
            light += left * self.sunlight(0.0, ms) * (0.3 / PI * ms.max(0.0)) * if even { V3::splat(1.0) } else { SUN };
        }
        (light, kept)
    }
}

/// A block of noise that repeats in every direction.
struct Vol {
    n: usize,
    d: Vec<f32>,
}

fn hash(x: i32, y: i32, z: i32, s: u32) -> u32 {
    let mut h = (x as u32).wrapping_mul(0x8da6b343) ^ (y as u32).wrapping_mul(0xd8163841) ^ (z as u32).wrapping_mul(0xcb1ab31f) ^ s.wrapping_mul(0x9e3779b9);
    h = (h ^ (h >> 15)).wrapping_mul(0x2c1b3c6d);
    h = (h ^ (h >> 12)).wrapping_mul(0x297a2d39);
    h ^ (h >> 15)
}

/// 1 at scattered points, falling to 0 between them.
fn worley(p: V3, f: i32, s: u32) -> f32 {
    let q = p * f as f32;
    let (x, y, z) = (q.x.floor() as i32, q.y.floor() as i32, q.z.floor() as i32);
    let mut best = 9.0f32;
    for dz in -1..=1 {
        for dy in -1..=1 {
            for dx in -1..=1 {
                let (cx, cy, cz) = (x + dx, y + dy, z + dz);
                let h = hash(cx.rem_euclid(f), cy.rem_euclid(f), cz.rem_euclid(f), s);
                let at = v3(
                    cx as f32 + (h & 1023) as f32 / 1023.0,
                    cy as f32 + (h >> 10 & 1023) as f32 / 1023.0,
                    cz as f32 + (h >> 20 & 1023) as f32 / 1023.0,
                );
                let e = at - q;
                best = best.min(e.dot(e));
            }
        }
    }
    (1.0 - best.sqrt()).clamp(0.0, 1.0)
}

fn perlin(p: V3, f: i32, s: u32) -> f32 {
    let q = p * f as f32;
    let (x, y, z) = (q.x.floor(), q.y.floor(), q.z.floor());
    let t = v3(q.x - x, q.y - y, q.z - z);
    let fade = |t: f32| t * t * t * (t * (t * 6.0 - 15.0) + 10.0);
    let g = |i: i32, j: i32, k: i32| {
        let h = hash((x as i32 + i).rem_euclid(f), (y as i32 + j).rem_euclid(f), (z as i32 + k).rem_euclid(f), s);
        let v = v3((h & 1023) as f32 / 511.5 - 1.0, (h >> 10 & 1023) as f32 / 511.5 - 1.0, (h >> 20 & 1023) as f32 / 511.5 - 1.0);
        v.dot(v3(t.x - i as f32, t.y - j as f32, t.z - k as f32))
    };
    let (u, v, w) = (fade(t.x), fade(t.y), fade(t.z));
    let a = |j, k| lerp(g(0, j, k), g(1, j, k), u);
    lerp(lerp(a(0, 0), a(1, 0), v), lerp(a(0, 1), a(1, 1), v), w)
}

impl Vol {
    fn new(n: usize, f: impl Fn(V3) -> f32 + Sync) -> Vol {
        let k = 1.0 / n as f32;
        Vol {
            n,
            d: (0..n * n * n)
                .into_par_iter()
                .map(|i| f(v3((i % n) as f32 * k, (i / n % n) as f32 * k, (i / n / n) as f32 * k)))
                .collect(),
        }
    }
    /// `p` in repeats.
    fn at(&self, p: V3) -> f32 {
        let n = self.n as f32;
        let wrap = |a: f32| (a - a.floor()) * n;
        let (x, y, z) = (wrap(p.x), wrap(p.y), wrap(p.z));
        let (i, j, k) = (x as usize, y as usize, z as usize);
        let (tx, ty, tz) = (x - i as f32, y - j as f32, z - k as f32);
        let m = self.n;
        let g = |i: usize, j: usize, k: usize| self.d[((k % m) * m + j % m) * m + i % m];
        let row = |j, k| lerp(g(i, j, k), g(i + 1, j, k), tx);
        lerp(lerp(row(j, k), row(j + 1, k), ty), lerp(row(j, k + 1), row(j + 1, k + 1), ty), tz)
    }
}

/// Builds the three skies, or reads back the ones built last time.
pub fn all() -> Vec<Sky> {
    let key = include_bytes!("sky.rs").iter().fold(0u64, |h, b| (h ^ *b as u64).wrapping_mul(0x100000001b3).rotate_left(7));
    let path = format!("{}/../target/skies-{key:016x}.bin", env!("CARGO_MANIFEST_DIR"));
    let floats = |v: &V3| [v.x, v.y, v.z].map(|f| f.to_le_bytes()).concat();
    if let Ok(raw) = std::fs::read(&path) {
        let all: Vec<V3> = raw
            .chunks_exact(12)
            .map(|c| {
                let f = |i: usize| f32::from_le_bytes([c[i], c[i + 1], c[i + 2], c[i + 3]]);
                v3(f(0), f(4), f(8))
            })
            .collect();
        return all
            .chunks_exact(WIDTH * HEIGHT + 3)
            .map(|c| Sky { sun: c[0], sun_light: c[1], mean: c[2], px: c[3..].to_vec() })
            .collect();
    }
    let noise = Noise::new();
    let skies: Vec<Sky> = TIMES.iter().map(|t| build(t, &noise)).collect();
    let raw: Vec<u8> = skies.iter().flat_map(|s| [s.sun, s.sun_light, s.mean].iter().chain(&s.px).flat_map(floats).collect::<Vec<u8>>()).collect();
    let _ = std::fs::write(path, raw);
    skies
}

pub struct Noise {
    base: Vol,
    detail: Vol,
}

impl Noise {
    pub fn new() -> Noise {
        Noise {
            base: Vol::new(96, |p| {
                let mut a = 0.0;
                let mut k = 0.55;
                for o in 0..5 {
                    a += k * perlin(p, 4 << o, 7 + o);
                    k *= 0.52;
                }
                let billow = worley(p, 4, 1) * 0.60 + worley(p, 8, 2) * 0.27 + worley(p, 16, 3) * 0.13;
                // Billows eat into the soft noise, which gives cauliflower heads.
                let soft = (a * 1.25 + 0.5).clamp(0.0, 1.0);
                (soft * 0.45 + billow * 0.75 - 0.08).clamp(0.0, 1.0)
            }),
            detail: Vol::new(64, |p| worley(p, 4, 11) * 0.55 + worley(p, 8, 12) * 0.30 + worley(p, 16, 13) * 0.15),
        }
    }
}

const BASE: f32 = 1150.0;
const THICK: f32 = 1500.0;

fn density(n: &Noise, t: &Time, p: V3, fine: bool) -> f32 {
    let h = (p.y - BASE) / THICK;
    if !(0.0..1.0).contains(&h) {
        return 0.0;
    }
    let q = p + t.drift;
    let field = n.base.at(v3(q.x / 21000.0, 0.31, q.z / 21000.0)) * 0.62 + n.base.at(v3(q.x / 8300.0, 0.77, q.z / 8300.0)) * 0.38;
    let cover = smooth(0.0, 1.0, (field - (1.0 - t.cover)) * 3.2 + 0.42);
    if cover < 0.02 {
        return 0.0;
    }
    // Flat undersides, rounded tops that rise where the cover is thick.
    let shape = smooth(0.0, 0.07, h) * smooth(1.0, 0.12, h / (0.22 + 0.78 * cover));
    let b = n.base.at(q * (1.0 / 3400.0));
    let mut d = (b * shape * 1.45 - (1.0 - cover * 0.80)) / 0.55;
    if d <= 0.0 {
        return 0.0;
    }
    if fine {
        let e = n.detail.at(q * (1.0 / 640.0)) * 0.7 + n.detail.at(q * (1.0 / 210.0)) * 0.3;
        d -= (1.0 - e) * 0.42 * (1.0 - smooth(0.0, 0.9, d));
    }
    d.clamp(0.0, 1.0)
}

fn henyey(c: f32, g: f32) -> f32 {
    (1.0 - g * g) / (4.0 * PI * pow(1.0 + g * g - 2.0 * g * c, 1.5))
}

pub fn build(t: &Time, noise: &Noise) -> Sky {
    let air = Air::new(t.haze);
    let sun = t.sun();
    let sun_at = |h: f32| {
        // At cloud height the sun is still up a little after sunset.
        let dip = libm::acosf(GROUND / (GROUND + h));
        let m = sin(libm::asinf(sun.y) + dip * 0.35);
        air.sunlight(h, m) * SUN * t.grade
    };
    let clear = |d: V3| {
        let up = d.y.max(0.0);
        air.march(60.0, d, sun, 56, false).0 * t.grade + (t.blue * (1.0 - 0.45 * up) + t.town * exp(-up * 9.0)) * (1.0 / t.scale)
    };
    let zenith = clear(v3(0.2, 0.95, -0.1).norm());
    let level = clear(v3(-sun.x, 0.12, -sun.z).norm());
    let sigma = 0.030;
    let px: Vec<V3> = (0..WIDTH * HEIGHT)
        .into_par_iter()
        .with_min_len(256)
        .map(|i| {
            let (x, y) = ((i % WIDTH) as f32 + 0.5, (i / WIDTH) as f32 + 0.5);
            let v = y / HEIGHT as f32;
            let e = v * v * PI * 0.5;
            let a = (x / WIDTH as f32 - 0.5) * TAU;
            let d = v3(sin(a) * cos(e), sin(e), -cos(a) * cos(e));
            let back = clear(d);
            let c = d.dot(sun);
            let mut col = back;
            // High, thin ice cloud, drawn out by the wind.
            if t.cirrus > 0.0 && d.y > 0.02 {
                let r = 7600.0 / d.y;
                let p = v3(d.x * r, 0.0, d.z * r) + t.drift * 3.0;
                let along = v3(p.x * 0.8 + p.z * 0.6, 0.0, p.z * 0.8 - p.x * 0.6);
                let bend = noise.base.at(v3(p.x / 60000.0, 0.2, p.z / 60000.0)) - 0.5;
                let s = |k: f32, y: f32| noise.base.at(v3(along.x / (k * 5.5) + bend * 0.5, y, along.z / k + bend * 0.9));
                let f = s(15000.0, 0.1) * 0.55 + s(5200.0, 0.4) * 0.30 + s(1900.0, 0.8) * 0.15;
                let thin = smooth(0.40, 0.78, f) * t.cirrus * 0.42 * smooth(0.02, 0.16, d.y);
                let glow = sun_at(7600.0) * (henyey(c, 0.72) * 0.75 + 0.045) + zenith * 0.35;
                col = col.lerp(glow * 1.15, thin.min(0.9));
            }
            // Fair-weather heaps.
            if d.y > 0.015 {
                let near = BASE / d.y;
                let far = ((BASE + THICK) / d.y).min(near + 16000.0);
                let n = 110;
                let dt = (far - near) / n as f32;
                let (mut lit, mut left, mut depth, mut weight) = (V3::ZERO, 1.0f32, 0.0f32, 0.0f32);
                let sunlit = sun_at(BASE + THICK * 0.5);
                let mut i = 0;
                while i < n {
                    let r = near + (i as f32 + 0.5) * dt;
                    let p = d * r;
                    let den = density(noise, t, p, true);
                    i += 1;
                    if den <= 0.0 {
                        continue;
                    }
                    let h = (p.y - BASE) / THICK;
                    // How much cloud lies between here and the sun.
                    let to = if sun.y > 0.03 { sun } else { v3(sun.x, 0.05, sun.z).norm() };
                    let (mut thick, mut s, mut ds) = (0.0, 0.0, 45.0);
                    for _ in 0..7 {
                        thick += density(noise, t, p + to * (s + ds * 0.5), false) * ds;
                        s += ds;
                        ds *= 1.65;
                    }
                    let mut direct = 0.0;
                    let (mut a, mut b, mut g) = (1.0, 1.0, 1.0);
                    for _ in 0..4 {
                        direct += a * (henyey(c, 0.80 * g) * 0.65 + henyey(c, -0.18 * g) * 0.35) * exp(-thick * sigma * b);
                        a *= 0.55;
                        b *= 0.34;
                        g *= 0.55;
                    }
                    let powder = 1.0 - 0.55 * exp(-den * 7.0);
                    let fill = zenith * (0.30 + 0.75 * h) + level * 0.32;
                    let source = sunlit * (direct * 2.6 * powder) + fill * (0.55 + 0.45 * exp(-den * 2.0));
                    let step = exp(-den * sigma * dt);
                    lit += source * (left * (1.0 - step));
                    depth += r * left * (1.0 - step);
                    weight += left * (1.0 - step);
                    left *= step;
                    if left < 0.01 {
                        break;
                    }
                }
                if weight > 0.0 {
                    let away = exp(-(depth / weight) / 26000.0);
                    let cloud = lit * away + back * ((1.0 - left) * (1.0 - away));
                    col = cloud + col * left;
                }
            }
            col * t.scale
        })
        .collect();
    let mut mean = V3::ZERO;
    let mut all = 0.0;
    for j in (0..HEIGHT).step_by(4) {
        let v = (j as f32 + 0.5) / HEIGHT as f32;
        let e = v * v * PI * 0.5;
        let w = cos(e) * v;
        for i in (0..WIDTH).step_by(8) {
            mean += px[j * WIDTH + i] * w;
            all += w;
        }
    }
    let up = if sun.y > 0.0 { air.sunlight(40.0, sun.y) * SUN * t.grade * t.scale } else { V3::ZERO };
    Sky { px, sun, sun_light: up, mean: mean * (1.0 / all) }
}
