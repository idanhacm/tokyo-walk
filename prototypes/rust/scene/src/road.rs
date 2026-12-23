//! What is painted, patched and cracked on this particular road, drawn into
//! one map so the ground shader can read it all at once.

use crate::math::*;
use crate::surface::glyph;

/// The part of the ground the map covers: x0, z0, x1, z1.
pub const MAP: [f32; 4] = [-6.0, -40.0, 6.0, 24.0];
pub const WIDTH: usize = 384;
pub const HEIGHT: usize = 2048;

/// Distance to the edge of a rectangle, positive inside.
fn inside(x: f32, z: f32, r: [f32; 4]) -> f32 {
    let dx = (r[0] - x).max(x - r[2]);
    let dz = (r[1] - z).max(z - r[3]);
    if dx > 0.0 && dz > 0.0 {
        -libm::hypotf(dx, dz)
    } else {
        -dx.max(dz)
    }
}

/// Lines and lettering: x0, z0, x1, z1.
const LINES: [[f32; 4]; 7] = [
    [-2.36, -9.1, -2.21, 30.0],
    [2.21, -9.1, 2.36, 30.0],
    [-2.36, -45.0, -2.21, -15.4],
    [2.21, -45.0, 2.36, -15.4],
    // Stop line for traffic heading north, which keeps left.
    [-2.10, -8.75, -0.10, -8.30],
    // The cross that marks the middle of a small junction.
    [-0.075, -13.05, 0.075, -11.45],
    [-0.80, -12.325, 0.80, -12.175],
];

/// Where the road was dug up and filled in again.
const TRENCHES: [[f32; 4]; 5] = [
    [0.86, -8.2, 1.94, 12.6],
    [-2.75, 10.7, 0.86, 11.75],
    [-1.95, -3.6, -0.75, -2.1],
    [-0.4, 17.4, 0.75, 40.0],
    [-1.3, -34.0, -0.2, -17.0],
];

/// Red: distance to paint. Green: cracks and seams. Blue: how new the
/// asphalt is. Alpha: how low it lies, for puddles.
pub fn map() -> Vec<u8> {
    let (sx, sz) = ((MAP[2] - MAP[0]) / WIDTH as f32, (MAP[3] - MAP[1]) / HEIGHT as f32);
    let mut out = vec![0u8; WIDTH * HEIGHT * 4];
    let unit = |v: f32| (v.clamp(0.0, 1.0) * 255.0 + 0.5) as u8;
    for j in 0..HEIGHT {
        let z = MAP[1] + (j as f32 + 0.5) * sz;
        for i in 0..WIDTH {
            let x = MAP[0] + (i as f32 + 0.5) * sx;
            let mut paint = LINES.iter().fold(-1.0f32, |m, r| m.max(inside(x, z, *r)));
            for c in 0..3 {
                // 止まれ, stretched along the road as drivers need it.
                let (w, h) = (0.70, 2.3);
                let gx = (x + 2.18 - c as f32 * 0.69) / w;
                let gy = (-5.2 - z) / h;
                paint = paint.max(glyph(c, gx, gy) * w * 1.6 - 0.004);
            }
            let (mut seam, mut fresh) = (0.0f32, 0.5f32);
            for (k, r) in TRENCHES.iter().enumerate() {
                let wob = 0.012 * sin(z * 7.0 + k as f32) + 0.008 * sin(z * 17.0 + x * 11.0);
                let d = inside(x, z, *r) + wob;
                seam = seam.max(1.0 - d.abs() / 0.045);
                if d > 0.0 {
                    fresh = [0.86, 0.74, 0.93, 0.70, 0.8][k];
                }
            }
            // Wheel tracks and the strip beside the gutter sit a little low.
            let track = exp(-(x.abs() - 0.95) * (x.abs() - 0.95) / 0.10);
            let side = smooth(2.0, 2.8, x.abs());
            let low = 0.30 + 0.34 * track + 0.42 * side - if fresh > 0.5 { 0.10 } else { 0.0 };
            let o = &mut out[(j * WIDTH + i) * 4..][..4];
            o[0] = unit(0.5 + paint * 2.0);
            o[1] = unit(seam);
            o[2] = unit(fresh);
            o[3] = unit(low);
        }
    }
    // Cracks wander, and now and then fork.
    let mut g = Rng::new(17);
    let mut runs: Vec<(f32, f32, f32, i32)> = (0..15)
        .map(|_| (g.range(-2.6, 2.6), g.range(-16.0, 23.0), if g.f() < 0.65 { PI * 0.5 } else { 0.0 } + g.range(-0.4, 0.4), 18 + g.below(50) as i32))
        .collect();
    while let Some((mut x, mut z, mut a, mut n)) = runs.pop() {
        while n > 0 {
            n -= 1;
            a += g.range(-0.55, 0.55);
            a = lerp(a, libm::roundf(a / (PI * 0.5)) * PI * 0.5, 0.10);
            let (nx, nz) = (x + cos(a) * 0.075, z + sin(a) * 0.075);
            let (lo_i, hi_i) = (((x.min(nx) - 0.06 - MAP[0]) / sx) as i32, ((x.max(nx) + 0.06 - MAP[0]) / sx) as i32);
            let (lo_j, hi_j) = (((z.min(nz) - 0.06 - MAP[1]) / sz) as i32, ((z.max(nz) + 0.06 - MAP[1]) / sz) as i32);
            for j in lo_j.max(0)..=hi_j.min(HEIGHT as i32 - 1) {
                for i in lo_i.max(0)..=hi_i.min(WIDTH as i32 - 1) {
                    let (px, pz) = (MAP[0] + (i as f32 + 0.5) * sx - x, MAP[1] + (j as f32 + 0.5) * sz - z);
                    let (dx, dz) = (nx - x, nz - z);
                    let t = ((px * dx + pz * dz) / (dx * dx + dz * dz)).clamp(0.0, 1.0);
                    let d = libm::hypotf(px - dx * t, pz - dz * t);
                    let o = &mut out[(j as usize * WIDTH + i as usize) * 4 + 1];
                    *o = (*o).max(unit((1.0 - d / 0.045) * 0.92));
                }
            }
            x = nx;
            z = nz;
            if n > 8 && g.f() < 0.035 {
                runs.push((x, z, a + if g.f() < 0.5 { 1.1 } else { -1.1 }, n / 2));
            }
        }
    }
    out
}
