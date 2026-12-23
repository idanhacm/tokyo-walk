//! Keys, mouse and touch, and the legs they move.

use crate::view::Camera;
use scene::city::{OPEN, POSTS, SPAWN};
use scene::math::*;

const EYES: f32 = 1.62;
const WALK: f32 = 1.75;
const HURRY: f32 = 3.9;
/// Half a person's width.
const BODY: f32 = 0.24;

/// A finger or mouse button that is down.
pub struct Touch {
    pub id: i32,
    pub from: [f32; 2],
    pub at: [f32; 2],
    /// Fingers on the left walk; everything else looks around.
    pub walks: bool,
    pub moved: bool,
}

#[derive(Default)]
pub struct Input {
    pub keys: Vec<String>,
    pub touches: Vec<Touch>,
    /// Radians to turn and tilt, not yet applied.
    pub turn: [f32; 2],
}

impl Input {
    fn held(&self, names: &[&str]) -> f32 {
        self.keys.iter().any(|k| names.contains(&k.as_str())) as u32 as f32
    }
}

pub struct Walker {
    pub at: [f32; 2],
    pub yaw: f32,
    pub pitch: f32,
    speed: [f32; 2],
    stride: f32,
    sway: f32,
}

fn open(x: f32, z: f32) -> bool {
    OPEN.iter().any(|r| x > r[0] && x < r[2] && z > r[1] && z < r[3]) && POSTS.iter().all(|p| long_side(x - p[0], z - p[1]) > p[2] + BODY)
}

fn long_side(a: f32, b: f32) -> f32 {
    (a * a + b * b).sqrt()
}

impl Walker {
    pub fn new() -> Walker {
        Walker { at: [SPAWN[0], SPAWN[1]], yaw: SPAWN[2], pitch: 0.02, speed: [0.0; 2], stride: 0.0, sway: 0.0 }
    }

    /// Moves for `dt` seconds. True while anything is still in motion.
    pub fn step(&mut self, input: &mut Input, dt: f32) -> bool {
        let [turn, tilt] = std::mem::take(&mut input.turn);
        let spin = input.held(&["ArrowRight", "KeyE"]) - input.held(&["ArrowLeft", "KeyQ"]);
        self.yaw = (self.yaw + turn + spin * dt * 1.5 + PI).rem_euclid(TAU) - PI;
        self.pitch = (self.pitch + tilt).clamp(-1.35, 1.35);

        let mut push = [
            input.held(&["KeyD"]) - input.held(&["KeyA"]),
            input.held(&["KeyW", "ArrowUp"]) - input.held(&["KeyS", "ArrowDown"]),
        ];
        if let Some(t) = input.touches.iter().find(|t| t.walks) {
            push = [(t.at[0] - t.from[0]) / 46.0, (t.from[1] - t.at[1]) / 46.0];
        }
        let long = long_side(push[0], push[1]);
        if long > 1.0 {
            push = push.map(|v| v / long);
        }
        let pace = lerp(WALK, HURRY, input.held(&["ShiftLeft", "ShiftRight"]));
        let (s, c) = (sin(self.yaw), cos(self.yaw));
        let want = [(push[0] * c + push[1] * s) * pace, (push[0] * s - push[1] * c) * pace];
        let ease = 1.0 - exp(-dt * 9.0);
        for k in 0..2 {
            self.speed[k] += (want[k] - self.speed[k]) * ease;
            if long == 0.0 && self.speed[k].abs() < 0.02 {
                self.speed[k] = 0.0;
            }
            // One axis at a time, so a wall is slid along instead of stuck to.
            let mut next = self.at;
            next[k] += self.speed[k] * dt;
            if open(next[0], next[1]) || !open(self.at[0], self.at[1]) {
                self.at = next;
            } else {
                self.speed[k] = 0.0;
            }
        }
        let going = long_side(self.speed[0], self.speed[1]);
        self.stride += going * dt * 4.4;
        self.sway += ((going / WALK).min(1.4) - self.sway) * ease;
        if going == 0.0 && self.sway < 0.01 {
            self.sway = 0.0;
        }
        turn != 0.0 || tilt != 0.0 || spin != 0.0 || going > 0.0 || self.sway > 0.0
    }

    pub fn camera(&self) -> Camera {
        let (s, c) = (sin(self.stride), cos(self.stride * 0.5));
        let (up, side) = (s * 0.010 * self.sway, c * 0.009 * self.sway);
        Camera {
            eye: v3(self.at[0] + cos(self.yaw) * side, EYES + up, self.at[1] + sin(self.yaw) * side),
            yaw: self.yaw,
            pitch: self.pitch,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn starts_somewhere_open() {
        assert!(open(SPAWN[0], SPAWN[1]));
    }

    #[test]
    fn walks_the_whole_street_and_stops_at_its_end() {
        let mut w = Walker::new();
        let mut input = Input { keys: vec!["KeyW".into()], ..Input::default() };
        w.yaw = 0.0;
        for _ in 0..60 * 40 {
            w.step(&mut input, 1.0 / 60.0);
            assert!(open(w.at[0], w.at[1]));
        }
        assert!(w.at[1] < -23.5, "{:?}", w.at);
        input.keys.clear();
        let mut last = true;
        for _ in 0..60 * 3 {
            last = w.step(&mut input, 1.0 / 60.0);
        }
        assert!(!last, "it never comes to rest");
    }
}
