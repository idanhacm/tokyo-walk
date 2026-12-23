//! How the baked light travels: each picture is split into planes, each value
//! is replaced by its difference from a guess, and the rest is left to deflate.

use crate::math::*;
use crate::mesh::*;

pub const MAGIC: u32 = 0x3157_4b54;
/// Sun shadows are this much finer than the rest of the light.
pub const SUN_SCALE: usize = 4;
/// The sky's brightness has this many pixels; its colour has half as many each way.
pub const SKY: [usize; 2] = [2048, 512];
pub const AIR: [usize; 3] = [46, 22, 122];
/// The box of air whose light is baked for the haze.
pub const AIR_LO: V3 = v3(-13.5, 0.0, -44.0);
pub const AIR_HI: V3 = v3(13.5, 13.0, 28.0);
/// Largest sideways pull stored in the lean map.
pub const LEAN: f32 = 2.0;

/// One time of day.
#[derive(Clone, Copy, Default, Debug)]
pub struct Moment {
    pub sun: [f32; 3],
    pub sun_light: [f32; 3],
    pub sky_mean: [f32; 3],
    /// Darkest and brightest stored light, as powers of two.
    pub light: [f32; 2],
    pub sky: [f32; 2],
    pub air: [f32; 2],
}

impl Moment {
    pub const WORDS: usize = 15;
    pub fn words(&self) -> [f32; Self::WORDS] {
        let (a, b, c) = (self.sun, self.sun_light, self.sky_mean);
        [a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2], self.light[0], self.light[1], self.sky[0], self.sky[1], self.air[0], self.air[1]]
    }
    pub fn from_words(w: &[f32]) -> Moment {
        Moment {
            sun: [w[0], w[1], w[2]],
            sun_light: [w[3], w[4], w[5]],
            sky_mean: [w[6], w[7], w[8]],
            light: [w[9], w[10]],
            sky: [w[11], w[12]],
            air: [w[13], w[14]],
        }
    }
}

/// The usual guess for a pixel from its left, upper and upper-left neighbours.
fn guess(left: i32, up: i32, corner: i32) -> i32 {
    if corner >= left.max(up) {
        left.min(up)
    } else if corner <= left.min(up) {
        left.max(up)
    } else {
        left + up - corner
    }
}

/// Runs over an image held in rows, handing each value its guess.
fn scan(data: &mut [i32], w: usize, h: usize, seed: i32, mut f: impl FnMut(i32, &mut i32)) {
    for j in 0..h {
        for i in 0..w {
            let k = j * w + i;
            let g = match (i, j) {
                (0, 0) => seed,
                (_, 0) => data[k - 1],
                (0, _) => data[k - w],
                _ => guess(data[k - 1], data[k - w], data[k - w - 1]),
            };
            f(g, &mut data[k]);
        }
    }
}

/// Encodes one byte plane of the atlas, patch by patch. `get` reads (x, y).
pub fn encode_atlas(m: &Mesh, scale: usize, get: impl Fn(usize, usize) -> u8) -> Vec<u8> {
    let mut out = vec![];
    let mut seed = 0;
    for p in &m.patches {
        let (w, h) = (p.w as usize * scale, p.h as usize * scale);
        let (x, y) = (p.x as usize * scale, p.y as usize * scale);
        let raw: Vec<i32> = (0..w * h).map(|k| get(x + k % w, y + k / w) as i32).collect();
        let mut copy = raw.clone();
        scan(&mut copy, w, h, seed, |g, v| out.push((*v - g) as u8));
        seed = raw[0];
    }
    out
}

/// Undoes `encode_atlas`, calling `put` with x, y and a row of values.
pub fn decode_atlas(m: &Mesh, scale: usize, data: &[u8], mut put: impl FnMut(usize, usize, &[u8])) {
    let mut at = 0;
    let mut seed = 0u8;
    let (mut row, mut up) = (vec![], vec![]);
    for p in &m.patches {
        let (w, h) = (p.w as usize * scale, p.h as usize * scale);
        let (x, y) = (p.x as usize * scale, p.y as usize * scale);
        row.resize(w, 0u8);
        up.resize(w, 0u8);
        let mut first = 0;
        for j in 0..h {
            let line = &data[at..at + w];
            at += w;
            if j == 0 {
                let mut left = seed;
                for (r, d) in row.iter_mut().zip(line) {
                    left = left.wrapping_add(*d);
                    *r = left;
                }
                first = row[0];
            } else {
                row[0] = up[0].wrapping_add(line[0]);
                for i in 1..w {
                    let g = guess(row[i - 1] as i32, up[i] as i32, up[i - 1] as i32);
                    row[i] = (g as u8).wrapping_add(line[i]);
                }
            }
            put(x, y + j, &row);
            std::mem::swap(&mut row, &mut up);
        }
        seed = first;
    }
}

/// A whole picture with up to 16 bits a value: low bytes, then high bytes.
pub fn encode_deep(data: &[i32], w: usize) -> Vec<u8> {
    let h = data.len() / w;
    let (mut lo, mut hi) = (Vec::with_capacity(data.len() * 2), Vec::with_capacity(data.len()));
    let mut copy = data.to_vec();
    scan(&mut copy, w, h, 0, |g, v| {
        let d = *v - g;
        let z = ((d << 1) ^ (d >> 31)) as u32;
        lo.push(z as u8);
        hi.push((z >> 8) as u8);
    });
    lo.append(&mut hi);
    lo
}

pub fn decode_deep(data: &[u8], w: usize) -> Vec<i32> {
    let n = data.len() / 2;
    let mut out = vec![0; n];
    let mut k = 0;
    scan(&mut out, w, n / w, 0, |g, v| {
        let z = data[k] as u32 | (data[n + k] as u32) << 8;
        k += 1;
        *v = g + ((z >> 1) as i32 ^ -((z & 1) as i32));
    });
    out
}

/// Splits a colour into brightness and two shares that sum to at most one.
pub fn split(c: V3) -> (f32, f32, f32) {
    let s = (c.x + c.y + c.z).max(1e-9);
    (s, c.x / s, c.z / s)
}

pub fn join(s: f32, r: f32, b: f32) -> V3 {
    v3(s * r, s * (1.0 - r - b).max(0.0), s * b)
}

/// Reads a picture of `w` by `h` at pixel (x, y) of one twice its size. It
/// wraps around sideways, as the sky does.
pub fn halfway(small: &[i32], w: usize, h: usize, x: usize, y: usize) -> f32 {
    let (i, j) = ((x + 2 * w - 1) / 2, (y + 1) / 2);
    let (s, t) = (if x % 2 == 0 { 0.75 } else { 0.25 }, if y % 2 == 0 { 0.75 } else { 0.25 });
    let at = |i: usize, j: usize| small[j.clamp(1, h) * w - w + i % w] as f32;
    lerp(lerp(at(i, j), at(i + 1, j), s), lerp(at(i, j + 1), at(i + 1, j + 1), s), t)
}

/// Brightness to 0..1 on a logarithmic scale between `span` powers of two.
pub fn squeeze(s: f32, span: [f32; 2]) -> f32 {
    ((libm::log2f(s.max(1e-9)) - span[0]) / (span[1] - span[0])).clamp(0.0, 1.0)
}
pub fn stretch(t: f32, span: [f32; 2]) -> f32 {
    libm::exp2f(span[0] + t * (span[1] - span[0]))
}

/// Packs a colour into the GPU's shared-exponent format.
pub fn rgb9e5(c: V3) -> u32 {
    let c = c.max(V3::ZERO).min(V3::splat(65408.0));
    let top = c.x.max(c.y).max(c.z).max(1e-7);
    let mut e = (((top.to_bits() >> 23) as i32) - 127).max(-16) + 1 + 15;
    let mut k = f32::from_bits(((24 - e + 127) as u32) << 23);
    if (top * k + 0.5) as u32 >= 512 {
        e += 1;
        k *= 0.5;
    }
    let q = |v: f32| ((v * k + 0.5) as u32).min(511);
    q(c.x) | q(c.y) << 9 | q(c.z) << 18 | (e as u32) << 27
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn deep_round_trip() {
        let data: Vec<i32> = (0..64 * 20).map(|i| (i * i * 7) % 4096).collect();
        assert_eq!(decode_deep(&encode_deep(&data, 64), 64), data);
    }

    #[test]
    fn atlas_round_trip() {
        let m = crate::city::build();
        let w = ATLAS_WIDTH as usize;
        let value = |x: usize, y: usize| ((x * 31) ^ (y * 17)) as u8;
        let data = encode_atlas(&m, 1, value);
        let mut n = 0;
        decode_atlas(&m, 1, &data, |x, y, row| {
            assert!(x + row.len() <= w && y < m.atlas_height as usize);
            row.iter().enumerate().for_each(|(i, v)| assert_eq!(*v, value(x + i, y)));
            n += row.len();
        });
        assert_eq!(n, data.len());
    }

    #[test]
    fn halfway_follows_a_slope() {
        let (w, h) = (16, 8);
        let small: Vec<i32> = (0..w * h).map(|k| (k % w * 10 + k / w * 100) as i32).collect();
        for y in 2..2 * h - 2 {
            for x in 2..2 * w - 2 {
                let want = (x as f32 - 0.5) * 5.0 + (y as f32 - 0.5) * 50.0;
                assert!((halfway(&small, w, h, x, y) - want).abs() < 1e-3, "{x} {y}");
            }
        }
        assert_eq!(halfway(&small, w, h, 0, 0), 150.0 * 0.25);
    }

    #[test]
    fn patches_do_not_overlap() {
        let m = crate::city::build();
        let w = ATLAS_WIDTH as usize;
        let mut used = vec![false; w * m.atlas_height as usize];
        for p in &m.patches {
            for y in 0..p.h as usize {
                for x in 0..p.w as usize {
                    let k = (p.y as usize + y) * w + p.x as usize + x;
                    assert!(!std::mem::replace(&mut used[k], true));
                }
            }
        }
    }

    #[test]
    fn shared_exponent_keeps_colour() {
        for c in [v3(0.001, 0.02, 0.3), v3(1.0, 1.0, 1.0), v3(40.0, 3.0, 0.5), V3::ZERO] {
            let p = rgb9e5(c);
            let k = libm::exp2f((p >> 27) as f32 - 24.0);
            let back = v3((p & 511) as f32 * k, (p >> 9 & 511) as f32 * k, (p >> 18 & 511) as f32 * k);
            let top = c.x.max(c.y).max(c.z);
            assert!((back - c).len() <= top * 0.004 + 1e-5, "{c:?} {back:?}");
        }
    }
}
