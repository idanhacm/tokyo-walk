//! Cameras and matrices. Matrices are column by column, as the GPU wants them.

use scene::math::*;

pub type Mat = [f32; 16];

pub fn mul(a: &Mat, b: &Mat) -> Mat {
    std::array::from_fn(|i| (0..4).map(|k| a[k * 4 + i % 4] * b[i / 4 * 4 + k]).sum())
}

/// `k` is the tangent of half the view's height; `shift` moves the picture by
/// a fraction of itself, for smoothing still frames.
pub fn lens(k: f32, aspect: f32, near: f32, far: f32, shift: [f32; 2]) -> Mat {
    let d = 1.0 / (near - far);
    [1.0 / (k * aspect), 0.0, 0.0, 0.0, 0.0, 1.0 / k, 0.0, 0.0, -shift[0], -shift[1], (far + near) * d, -1.0, 0.0, 0.0, 2.0 * far * near * d, 0.0]
}

/// World to camera, from where the camera is and its own three axes.
pub fn place(eye: V3, right: V3, up: V3, ahead: V3) -> Mat {
    let (r, u, a) = (right, up, ahead);
    [r.x, u.x, -a.x, 0.0, r.y, u.y, -a.y, 0.0, r.z, u.z, -a.z, 0.0, -r.dot(eye), -u.dot(eye), a.dot(eye), 1.0]
}

/// Turns the world upside down, the way a wet road shows it.
pub const FLIP: Mat = [1.0, 0.0, 0.0, 0.0, 0.0, -1.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 1.0];

pub fn invert(m: &Mat) -> Mat {
    let mut a = [[0f64; 8]; 4];
    for r in 0..4 {
        for c in 0..4 {
            a[r][c] = m[c * 4 + r] as f64;
        }
        a[r][4 + r] = 1.0;
    }
    for c in 0..4 {
        let best = (c..4).max_by(|&i, &j| a[i][c].abs().total_cmp(&a[j][c].abs())).unwrap();
        a.swap(c, best);
        let k = 1.0 / a[c][c];
        a[c].iter_mut().for_each(|v| *v *= k);
        let row = a[c];
        for r in (0..4).filter(|r| *r != c) {
            let k = a[r][c];
            a[r].iter_mut().zip(row).for_each(|(v, w)| *v -= w * k);
        }
    }
    std::array::from_fn(|i| a[i % 4][4 + i / 4] as f32)
}

/// The sides of what a camera sees. Points inside have a positive distance.
pub fn sides(m: &Mat) -> [[f32; 4]; 5] {
    let row = |r: usize| [m[r], m[4 + r], m[8 + r], m[12 + r]];
    let (x, y, z, w) = (row(0), row(1), row(2), row(3));
    let add = |a: [f32; 4], k: f32| std::array::from_fn(|i| w[i] + a[i] * k);
    [add(x, 1.0), add(x, -1.0), add(y, 1.0), add(y, -1.0), add(z, 1.0)]
}

/// False only when a box is surely out of sight.
pub fn in_sight(sides: &[[f32; 4]; 5], lo: V3, hi: V3) -> bool {
    sides.iter().all(|s| {
        let pick = |k: f32, a: f32, b: f32| if k > 0.0 { k * b } else { k * a };
        pick(s[0], lo.x, hi.x) + pick(s[1], lo.y, hi.y) + pick(s[2], lo.z, hi.z) + s[3] > 0.0
    })
}

/// How far a point is from a box.
pub fn away(p: V3, lo: V3, hi: V3) -> f32 {
    (p - p.max(lo).min(hi)).len()
}

/// The six pictures of a probe, as the GPU orders them: right, up, ahead.
pub const FACES: [[V3; 3]; 6] = [
    [v3(0.0, 0.0, -1.0), v3(0.0, -1.0, 0.0), v3(1.0, 0.0, 0.0)],
    [v3(0.0, 0.0, 1.0), v3(0.0, -1.0, 0.0), v3(-1.0, 0.0, 0.0)],
    [v3(1.0, 0.0, 0.0), v3(0.0, 0.0, 1.0), v3(0.0, 1.0, 0.0)],
    [v3(1.0, 0.0, 0.0), v3(0.0, 0.0, -1.0), v3(0.0, -1.0, 0.0)],
    [v3(1.0, 0.0, 0.0), v3(0.0, -1.0, 0.0), v3(0.0, 0.0, 1.0)],
    [v3(-1.0, 0.0, 0.0), v3(0.0, -1.0, 0.0), v3(0.0, 0.0, -1.0)],
];

#[derive(Clone, Copy, PartialEq, Debug)]
pub struct Camera {
    pub eye: V3,
    /// 0 looks north; positive turns right.
    pub yaw: f32,
    pub pitch: f32,
}

impl Camera {
    /// Right, up and ahead.
    pub fn axes(&self) -> [V3; 3] {
        let ahead = v3(sin(self.yaw) * cos(self.pitch), sin(self.pitch), -cos(self.yaw) * cos(self.pitch));
        let right = v3(cos(self.yaw), 0.0, sin(self.yaw));
        [right, right.cross(ahead), ahead]
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn inverse_undoes_a_camera() {
        let c = Camera { eye: v3(0.5, 1.6, 20.0), yaw: 0.7, pitch: -0.2 };
        let [r, u, a] = c.axes();
        let m = mul(&lens(0.55, 1.7, 0.06, 600.0, [0.001, -0.002]), &place(c.eye, r, u, a));
        let one = mul(&m, &invert(&m));
        for (i, v) in one.iter().enumerate() {
            assert!((v - (i % 5 == 0) as u32 as f32).abs() < 2e-3, "{one:?}");
        }
    }

    #[test]
    fn camera_sees_what_is_ahead() {
        let c = Camera { eye: v3(0.0, 1.6, 0.0), yaw: 0.0, pitch: 0.0 };
        let [r, u, a] = c.axes();
        let s = sides(&mul(&lens(0.55, 1.7, 0.06, 600.0, [0.0; 2]), &place(c.eye, r, u, a)));
        assert!(in_sight(&s, v3(-1.0, 1.0, -11.0), v3(1.0, 2.0, -10.0)));
        assert!(!in_sight(&s, v3(-1.0, 1.0, 10.0), v3(1.0, 2.0, 11.0)));
        assert!(!in_sight(&s, v3(40.0, 1.0, -11.0), v3(41.0, 2.0, -10.0)));
    }
}
