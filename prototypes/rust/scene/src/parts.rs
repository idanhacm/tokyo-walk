//! Windows, doors, pipes, poles: the pieces the buildings are put together from.

use crate::math::*;
use crate::mesh::*;
use crate::surface::*;

pub const ALU: Pen = Pen::new(METAL, 0xb9bab8).rough(0.9).grime(60);
pub const BRONZE: Pen = Pen::new(METAL, 0x4a4038).rough(0.9).grime(60);
pub const BLACK: Pen = Pen::new(METAL, 0x26272a).rough(1.0).grime(50);
pub const IVORY: Pen = Pen::new(METAL, 0xd8d2c0).rough(1.3).grime(150);
pub const GREY: Pen = Pen::new(METAL, 0x8d9092).rough(1.3).grime(130);
pub const STEEL: Pen = Pen::new(METAL, 0xa9abad).rough(0.75).grime(90);
pub const RUBBER: Pen = Pen::new(METAL, 0x1c1c1d).rough(1.9).grime(60);

/// What the glass shader paints behind a pane.
pub const LACE: u8 = 0;
pub const DRAPE: u8 = 1;
pub const ROOM: u8 = 2;
pub const BLIND: u8 = 3;
pub const FROSTED: u8 = 4;
pub const SHOJI: u8 = 5;
pub const HALL: u8 = 6;

/// Light behind a window at night: `(level / 255)² × WINDOW_GLOW × colour`.
pub const WINDOW_GLOW: f32 = 14.0;

/// How bright each kind of room looks from the street, on average, and how
/// much daylight its curtains send back out.
pub const ROOM_GLOW: [f32; 7] = [0.55, 0.32, 0.24, 0.42, 0.45, 0.55, 0.40];
pub const ROOM_ALBEDO: [f32; 7] = [0.42, 0.30, 0.07, 0.34, 0.36, 0.50, 0.08];

#[derive(Clone, Copy)]
pub struct Room {
    pub kind: u8,
    pub seed: u8,
    /// Colour of the lamp and, last, how bright it is.
    pub light: [u8; 4],
}

impl Room {
    /// Picks curtains and whether anybody is home.
    pub fn pick(seed: u32, lit: f32) -> Room {
        let mut g = Rng::new(seed.wrapping_mul(7919));
        let k = g.f();
        let kind = if k < 0.42 { LACE } else if k < 0.72 { DRAPE } else { ROOM };
        Room::new(kind, seed, if g.f() < lit { g.range(0.55, 1.0) } else { 0.0 })
    }
    pub fn new(kind: u8, seed: u32, level: f32) -> Room {
        let mut g = Rng::new(seed.wrapping_mul(104729).wrapping_add(5));
        let c = [[255, 196, 128, 0], [255, 214, 160, 0], [255, 232, 200, 0], [236, 240, 255, 0], [255, 205, 145, 0]][g.below(5) as usize];
        Room { kind, seed: g.below(256) as u8, light: [c[0], c[1], c[2], (level * 255.0) as u8] }
    }
    pub fn lamp(mut self, hex: u32, level: f32) -> Room {
        let c = rgb(hex);
        self.light = [c[0], c[1], c[2], (level * 255.0) as u8];
        self
    }
}

#[derive(Clone, Copy)]
pub struct Sash {
    /// How far the frame sits back from the wall.
    pub depth: f32,
    pub panes: u32,
    pub bar: f32,
    pub pen: Pen,
    /// The sides of the opening.
    pub reveal: Pen,
    pub sill: Option<Pen>,
}

fn glass(b: &mut Builder, f: &Frame, win: Rect, pane: Rect, z: f32, room: Room) {
    let pen = Pen {
        kind: Kind::Glass,
        layer: room.kind,
        rough: (win.w / 0.05).min(255.0) as u8,
        glow: (win.h / 0.05).min(255.0) as u8,
        grime: room.seed,
        tint: room.light,
        shift: [-win.x, -win.y],
    };
    let (x0, y0, x1, y1) = (pane.x, pane.y, pane.x + pane.w, pane.y + pane.h);
    b.quad(pen, f.at(x0, y0, z), f.at(x1, y0, z), f.at(x0, y1, z), [[x0, y0], [x1, y0], [x0, y1]]);
}

/// The four sides of an opening cut `depth` into a wall.
pub fn reveal(b: &mut Builder, f: &Frame, pen: Pen, r: Rect, depth: f32) {
    let (x0, y0, x1, y1) = (r.x, r.y, r.x + r.w, r.y + r.h);
    let p = |x, y, z| f.at(x, y, z);
    b.quad(pen, p(x0, y0, 0.0), p(x0, y0, -depth), p(x0, y1, 0.0), [[0.0, y0], [depth, y0], [0.0, y1]]);
    b.quad(pen, p(x1, y0, -depth), p(x1, y0, 0.0), p(x1, y1, -depth), [[depth, y0], [0.0, y0], [depth, y1]]);
    b.quad(pen, p(x0, y1, -depth), p(x1, y1, -depth), p(x0, y1, 0.0), [[x0, 0.0], [x1, 0.0], [x0, depth]]);
    b.quad(pen, p(x0, y0, 0.0), p(x1, y0, 0.0), p(x0, y0, -depth), [[x0, 0.0], [x1, 0.0], [x0, depth]]);
}

/// A sliding window in an opening the wall already has.
pub fn window(b: &mut Builder, f: &Frame, r: Rect, s: &Sash, room: Room) {
    let (x0, y0, x1, y1) = (r.x, r.y, r.x + r.w, r.y + r.h);
    let (z, m) = (-s.depth, s.bar);
    b.finer(0.7, |b| reveal(b, f, s.reveal, r, s.depth));
    b.finer(0.3, |b| {
        let p = s.pen;
        b.bx(f, p, [x0, y0, z], [x0 + m, y1, z + 0.055], FRONT | RIGHT);
        b.bx(f, p, [x1 - m, y0, z], [x1, y1, z + 0.055], FRONT | LEFT);
        b.bx(f, p, [x0 + m, y1 - m, z], [x1 - m, y1, z + 0.055], FRONT | BOTTOM);
        b.bx(f, p, [x0 + m, y0, z], [x1 - m, y0 + m, z + 0.065], FRONT | TOP);
        if let Some(sill) = s.sill {
            b.bx(f, sill, [x0 - 0.02, y0 - 0.035, -0.01], [x1 + 0.02, y0 + 0.002, 0.04], OUT);
        }
    });
    let n = s.panes.max(1);
    let (ix0, ix1, iy0, iy1) = (x0 + m, x1 - m, y0 + m, y1 - m);
    let pw = (ix1 - ix0) / n as f32;
    for i in 0..n {
        // Right-hand panels run in the outer track, as Japanese windows do.
        let zi = if n > 1 && i % 2 == 0 { z + 0.006 } else { z + 0.028 };
        let lap = if n > 1 { m * 0.5 } else { 0.0 };
        let a = ix0 + pw * i as f32 - if i > 0 { lap } else { 0.0 };
        let c = ix0 + pw * (i + 1) as f32 + if i + 1 < n { lap } else { 0.0 };
        let k = m * 0.9;
        if n > 1 {
            b.finer(0.3, |b| {
                let p = s.pen;
                b.bx(f, p, [a, iy0, zi], [a + k, iy1, zi + 0.02], FRONT | RIGHT | LEFT);
                b.bx(f, p, [c - k, iy0, zi], [c, iy1, zi + 0.02], FRONT | LEFT | RIGHT);
                b.bx(f, p, [a + k, iy1 - k, zi], [c - k, iy1, zi + 0.02], FRONT | BOTTOM);
                b.bx(f, p, [a + k, iy0, zi], [c - k, iy0 + k * 1.3, zi + 0.02], FRONT | TOP);
            });
            glass(b, f, r, rect(a + k, iy0 + k * 1.3, c - a - 2.0 * k, iy1 - iy0 - k * 2.3), zi + 0.008, room);
        } else {
            glass(b, f, r, rect(a, iy0, c - a, iy1 - iy0), zi, room);
        }
    }
}

/// One big fixed pane, for windows far away.
pub fn plain_window(b: &mut Builder, f: &Frame, r: Rect, depth: f32, frame: Pen, side: Pen, room: Room) {
    let (x0, y0, x1, y1) = (r.x, r.y, r.x + r.w, r.y + r.h);
    b.finer(0.5, |b| reveal(b, f, side, r, depth));
    glass(b, f, r, r, -depth, room);
    b.finer(0.2, |b| {
        let (z, m) = (-depth, 0.05);
        b.bx(f, frame, [x0, y0, z], [x1, y0 + m, z + 0.04], FRONT | TOP);
        b.bx(f, frame, [x0, y1 - m, z], [x1, y1, z + 0.04], FRONT | BOTTOM);
        let c = (x0 + x1) * 0.5;
        b.bx(f, frame, [c - m * 0.5, y0, z], [c + m * 0.5, y1, z + 0.04], FRONT | LEFT | RIGHT);
    });
}

/// A steel door with its frame, handle and closer.
pub fn door(b: &mut Builder, f: &Frame, x: f32, y: f32, w: f32, h: f32, depth: f32, pen: Pen, side: Pen) {
    reveal(b, f, side, rect(x, y, w, h), depth);
    b.finer(0.6, |b| {
        let z = -depth;
        b.bx(f, pen, [x + 0.04, y, z], [x + w - 0.04, y + h - 0.04, z + 0.02], FRONT);
        b.finer(0.4, |b| {
            b.bx(f, pen, [x, y, z], [x + 0.04, y + h, z + 0.05], FRONT | RIGHT);
            b.bx(f, pen, [x + w - 0.04, y, z], [x + w, y + h, z + 0.05], FRONT | LEFT);
            b.bx(f, pen, [x + 0.04, y + h - 0.04, z], [x + w - 0.04, y + h, z + 0.05], FRONT | BOTTOM);
            let hx = x + w - 0.13;
            b.bx(f, STEEL, [hx - 0.025, y + 0.92, z + 0.02], [hx + 0.025, y + 1.12, z + 0.028], OUT);
            b.tube(STEEL, &[f.at(hx, y + 1.02, z + 0.028), f.at(hx, y + 1.02, z + 0.07), f.at(hx - 0.11, y + 1.02, z + 0.07)], 0.009, 6, true);
        });
    });
}

/// A roll-up shutter with its rails and box.
pub fn shutter(b: &mut Builder, f: &Frame, r: Rect, depth: f32, pen: Pen, side: Pen) {
    reveal(b, f, side, r, depth);
    let (x0, y0, x1, y1) = (r.x, r.y, r.x + r.w, r.y + r.h);
    let z = -depth;
    b.bx(f, pen, [x0, y0 + 0.08, z], [x1, y1, z + 0.01], FRONT);
    b.finer(0.4, |b| {
        b.bx(f, ALU, [x0, y0, z], [x0 + 0.05, y1, z + 0.05], FRONT | RIGHT);
        b.bx(f, ALU, [x1 - 0.05, y0, z], [x1, y1, z + 0.05], FRONT | LEFT);
        b.bx(f, ALU, [x0 + 0.05, y0 + 0.005, z], [x1 - 0.05, y0 + 0.09, z + 0.035], FRONT | TOP);
        let n = libm::floorf((x1 - x0) / 2.4) as i32;
        for i in 1..=n {
            let c = x0 + (x1 - x0) * i as f32 / (n + 1) as f32;
            b.bx(f, ALU, [c - 0.035, y0, z], [c + 0.035, y1, z + 0.045], FRONT | LEFT | RIGHT);
        }
        // Lock plate and lifting handles.
        let c = x0 + (x1 - x0) * 0.25;
        b.bx(f, STEEL, [c - 0.05, y0 + 0.78, z + 0.01], [c + 0.05, y0 + 0.86, z + 0.018], OUT);
    });
}

/// Post-and-rail balustrade along x at height `y`.
pub fn railing(b: &mut Builder, f: &Frame, x0: f32, x1: f32, y: f32, h: f32, z: f32, pen: Pen, bars: bool) {
    b.finer(0.25, |b| {
        b.bx(f, pen, [x0, y + h - 0.045, z - 0.03], [x1, y + h, z + 0.03], ALL);
        if bars {
            b.bx(f, pen, [x0, y + 0.08, z - 0.015], [x1, y + 0.11, z + 0.015], ALL);
        }
        let n = libm::roundf((x1 - x0) / 0.95).max(1.0) as i32;
        for i in 0..=n {
            let c = lerp(x0 + 0.02, x1 - 0.02, i as f32 / n as f32);
            b.bx(f, pen, [c - 0.02, y, z - 0.02], [c + 0.02, y + h - 0.045, z + 0.02], ALL - TOP - BOTTOM);
        }
        if bars {
            let n = libm::roundf((x1 - x0) / 0.115) as i32;
            for i in 1..n {
                let c = lerp(x0, x1, i as f32 / n as f32);
                b.bx(f, pen, [c - 0.007, y + 0.11, z - 0.012], [c + 0.007, y + h - 0.045, z + 0.012], ALL - TOP - BOTTOM);
            }
        }
    });
}

/// An air conditioner's outdoor unit, standing at `y`.
pub fn ac(b: &mut Builder, f: &Frame, x: f32, y: f32, z: f32, pen: Pen) {
    let (w, h, d) = (0.78, 0.55, 0.29);
    b.finer(0.8, |b| b.bx(f, pen, [x, y + 0.05, z], [x + w, y + 0.05 + h, z + d], ALL));
    b.finer(0.25, |b| {
        b.bx(f, RUBBER, [x + 0.08, y, z + 0.02], [x + 0.16, y + 0.05, z + d], ALL - TOP - BOTTOM);
        b.bx(f, RUBBER, [x + w - 0.16, y, z + 0.02], [x + w - 0.08, y + 0.05, z + d], ALL - TOP - BOTTOM);
        let c = |dz: f32| f.at(x + 0.30, y + 0.05 + h * 0.5, z + d + dz);
        b.disc(BLACK.rough(1.6), c(0.002), f.n, 0.225, 20);
        for i in 0..6 {
            let r = 0.225 - i as f32 * 0.036;
            b.ring(pen, c(0.014), f.n, r - 0.009, r, 20);
        }
        b.disc(pen, c(0.015), f.n, 0.045, 12);
        let (cx, cy) = (x + 0.30, y + 0.05 + h * 0.5);
        b.bx(f, pen, [cx - 0.22, cy - 0.006, z + d + 0.003], [cx + 0.22, cy + 0.006, z + d + 0.012], FRONT | TOP | BOTTOM);
        b.bx(f, pen, [cx - 0.006, cy - 0.22, z + d + 0.003], [cx + 0.006, cy + 0.22, z + d + 0.012], FRONT | LEFT | RIGHT);
        // The cover over the pipe joints.
        b.bx(f, pen, [x + w, y + 0.12, z + 0.06], [x + w + 0.05, y + 0.42, z + d - 0.05], ALL);
    });
}

/// A drainpipe with its clips, from `y1` down to `y0`.
pub fn drain(b: &mut Builder, f: &Frame, x: f32, y0: f32, y1: f32, r: f32, pen: Pen) {
    let z = r + 0.035;
    b.finer(0.6, |b| {
        b.tube(pen, &[f.at(x, y0, z), f.at(x, y1, z)], r, 10, false);
        b.finer(0.4, |b| {
            let n = ((y1 - y0) / 1.4) as i32;
            for i in 0..=n {
                let y = y0 + 0.35 + i as f32 * 1.4;
                if y < y1 {
                    b.tube(STEEL, &[f.at(x, y, z), f.at(x, y + 0.03, z)], r + 0.004, 10, false);
                    b.bx(f, STEEL, [x - 0.012, y, 0.0], [x + 0.012, y + 0.03, z - r], LEFT | RIGHT | TOP | BOTTOM);
                }
                let j = y0 + 1.1 + i as f32 * 2.8;
                if j < y1 {
                    b.tube(pen, &[f.at(x, j, z), f.at(x, j + 0.08, z)], r + 0.006, 10, true);
                }
            }
        });
    });
}

/// The boxed run that hides an air conditioner's pipes.
pub fn duct(b: &mut Builder, f: &Frame, x: f32, y0: f32, y1: f32, pen: Pen) {
    b.finer(0.5, |b| b.bx(f, pen, [x - 0.035, y0, 0.0], [x + 0.035, y1, 0.055], OUT));
}

/// Round stainless vent hood.
pub fn vent(b: &mut Builder, f: &Frame, x: f32, y: f32, r: f32) {
    b.finer(0.3, |b| {
        b.lathe(STEEL, f.at(x, y, 0.0), f.n, &[[r, 0.0], [r, 0.018], [r * 0.82, 0.05], [r * 0.45, 0.075], [0.0, 0.082]], 14);
    });
}

/// Electricity meter in its grey case.
pub fn meter(b: &mut Builder, f: &Frame, x: f32, y: f32) {
    b.finer(0.4, |b| {
        b.bx(f, GREY, [x, y, 0.0], [x + 0.17, y + 0.30, 0.11], OUT);
        b.disc(BLACK.rough(0.4), f.at(x + 0.085, y + 0.20, 0.112), f.n, 0.055, 14);
        b.tube(GREY, &[f.at(x + 0.085, y - 0.9, 0.03), f.at(x + 0.085, y, 0.03)], 0.014, 6, false);
    });
}

/// Metal cap along the top of a wall.
pub fn coping(b: &mut Builder, f: &Frame, w: f32, y: f32, thick: f32, pen: Pen) {
    b.finer(0.4, |b| {
        b.bx(f, pen, [-0.03, y, -thick - 0.03], [w + 0.03, y + 0.045, 0.035], ALL);
    });
}

/// Hangs a cable between two points, `sag` metres deep in the middle.
pub fn cable(b: &mut Builder, a: V3, c: V3, sag: f32, radius: f32) {
    let n = 18;
    let points = (0..=n)
        .map(|i| {
            let t = i as f32 / n as f32;
            let mut p = a.lerp(c, t);
            p.y -= 4.0 * sag * t * (1.0 - t);
            p
        })
        .collect();
    b.mesh.wires.push(Wire { points, radius });
}

/// Where the lines on a utility pole hang from, lowest first.
pub struct Pole {
    pub base: V3,
    pub phone: [V3; 3],
    pub low: [V3; 3],
    pub high: [V3; 3],
}

/// A concrete utility pole. `side` points from the pole to the road.
pub fn pole(b: &mut Builder, base: V3, side: V3, transformers: u32, lamp: bool) -> Pole {
    let along = UP.cross(side);
    let f = Frame { o: base, r: along, n: side };
    let h = 11.6;
    let r = |y: f32| lerp(0.175, 0.105, y / h);
    let body = Pen::new(CONCRETE, 0xdedcd6).grime(110);
    b.finer(1.0, |b| {
        let cuts = [0.0, 2.9, 5.8, 8.7, h];
        for w in cuts.windows(2) {
            let points = [[r(w[0]), w[0]], [r(w[1]), w[1]]];
            b.lathe(body, base, UP, &points, 20);
        }
        b.lathe(body, base, UP, &[[r(h), h], [0.0, h]], 12);
    });
    // The black and yellow guard at bumper height.
    b.finer(0.8, |b| {
        let (y0, y1, turns) = (0.35f32, 2.05f32, 9);
        let rise = 0.42;
        for k in 0..turns {
            let pen = Pen::new(METAL, if k % 2 == 0 { 0xd9a514 } else { 0x1f1f20 }).rough(1.5).grime(170);
            let base_y = y0 - rise + k as f32 * (y1 - y0 + rise) / turns as f32;
            let step = (y1 - y0 + rise) / turns as f32;
            let n = 20;
            let us: Vec<f32> = (0..=n).map(|i| i as f32 / n as f32 * TAU * 0.18).collect();
            b.grid(pen, &us, &[0.0, step], |_, _| false, |i, j| {
                let a = i as f32 / n as f32 * TAU;
                let out = side * cos(a) + along * sin(a);
                let wave = rise * (0.5 - 0.5 * cos(a));
                let y = (base_y + wave + j as f32 * step).clamp(y0, y1);
                (base + out * (r(y) + 0.006) + UP * y, out, UP.cross(out), [us[i], y])
            });
        }
        for y in [y0, y1 - 0.03] {
            b.lathe(STEEL, base, UP, &[[r(y) + 0.010, y], [r(y) + 0.010, y + 0.03]], 20);
        }
    });
    b.finer(0.25, |b| {
        // Steps for the line crew.
        for i in 0..14 {
            let y = 3.0 + i as f32 * 0.45;
            let s = if i % 2 == 0 { 1.0 } else { -1.0 };
            b.tube(STEEL, &[f.at(s * r(y), y, 0.0), f.at(s * (r(y) + 0.13), y, 0.0)], 0.009, 5, true);
        }
        // Number plates.
        for (y, hgt, c) in [(2.55, 0.36, 0xe8e6de), (3.0, 0.12, 0x2f5fa8)] {
            b.bx(&f, Pen::new(METAL, c).rough(1.0), [-0.07, y, r(y) - 0.004], [0.07, y + hgt, r(y) + 0.004], OUT);
        }
    });
    let arm = |b: &mut Builder, y: f32, half: f32| {
        b.finer(0.3, |b| {
            b.bx(&f, STEEL, [-half, y, 0.11], [half, y + 0.075, 0.185], ALL);
            b.bx(&f, STEEL, [-0.16, y - 0.02, -0.14], [0.16, y + 0.09, 0.13], ALL);
        });
    };
    let insulator = |b: &mut Builder, x: f32, y: f32| {
        b.finer(0.2, |b| {
            let p = f.at(x, y, 0.148);
            b.lathe(Pen::new(METAL, 0xe9e7e0).rough(0.5), p, UP, &[[0.018, 0.0], [0.045, 0.03], [0.022, 0.06], [0.048, 0.085], [0.020, 0.12], [0.036, 0.14], [0.0, 0.165]], 10);
        });
        f.at(x, y + 0.165, 0.148)
    };
    arm(b, 10.9, 0.95);
    arm(b, 9.2, 0.75);
    let high = [-0.85, 0.35, 0.85].map(|x| insulator(b, x, 10.975));
    let low = [-0.65, 0.30, 0.65].map(|x| insulator(b, x, 9.275));
    for i in 0..transformers {
        let x = if transformers == 1 { 0.0 } else { (i as f32 - 0.5) * 0.92 };
        let o = f.at(x, 7.35, 0.52);
        let can = Pen::new(METAL, 0x9aa0a2).rough(1.3).grime(150);
        b.finer(0.8, |b| {
            b.lathe(can, o, UP, &[[0.0, 0.0], [0.24, 0.0], [0.24, 0.92], [0.26, 0.92], [0.26, 0.97], [0.10, 1.03], [0.0, 1.03]], 22);
        });
        b.finer(0.25, |b| {
            // Cooling fins down the sides, and the bushings on the lid.
            for k in 0..22 {
                let a = k as f32 / 22.0 * TAU;
                let out = side * cos(a) + along * sin(a);
                let fin = Frame { o: o + out * 0.24, r: UP.cross(out), n: out };
                b.bx(&fin, can, [-0.004, 0.10, 0.0], [0.004, 0.80, 0.045], OUT);
            }
            for dx in [-0.10, 0.10] {
                let p = o + along * dx + UP * 1.0;
                b.lathe(Pen::new(METAL, 0x6e3b28).rough(0.5), p, UP, &[[0.03, 0.0], [0.05, 0.03], [0.03, 0.06], [0.05, 0.09], [0.03, 0.12], [0.045, 0.15], [0.0, 0.2]], 10);
            }
            b.bx(&f, STEEL, [x - 0.05, 7.27, 0.10], [x + 0.05, 7.35, 0.78], ALL);
            b.bx(&f, STEEL, [x - 0.05, 8.05, 0.10], [x + 0.05, 8.13, 0.30], ALL);
        });
        cable(b, o + UP * 1.2 + along * 0.1, high[1] - UP * 0.05, -0.12, 0.007);
        cable(b, o + UP * 1.2 - along * 0.1, high[0] - UP * 0.05, -0.12, 0.007);
    }
    if lamp {
        let (y, reach) = (5.0, 1.15);
        b.finer(0.4, |b| {
            b.tube(GREY, &[f.at(0.0, y - 0.35, 0.10), f.at(0.0, y - 0.05, 0.45), f.at(0.0, y + 0.08, reach)], 0.024, 8, true);
            b.bx(&f, STEEL, [-0.15, y - 0.42, -0.16], [0.15, y - 0.36, 0.17], ALL);
        });
        b.finer(1.0, |b| {
            let g = f.shift(0.0, y + 0.06, reach - 0.05);
            b.bx(&g, GREY.tint(0xc9cccd), [-0.115, 0.0, 0.0], [0.115, 0.07, 0.56], ALL - BOTTOM);
            b.bx(&g, Pen::new(METAL, 0xfff1dd).glow(230), [-0.09, -0.004, 0.07], [0.09, 0.0, 0.52], BOTTOM);
            b.finer(0.3, |b| b.bx(&g, GREY, [-0.115, -0.006, 0.0], [0.115, 0.0, 0.07], BOTTOM | FRONT));
        });
    }
    let phone = [(0.0, 6.35), (0.05, 5.95), (-0.05, 5.65)].map(|(x, y)| {
        b.finer(0.25, |b| b.bx(&f, STEEL, [x - 0.03, y, r(y) - 0.02], [x + 0.03, y + 0.06, r(y) + 0.07], OUT));
        f.at(x, y + 0.03, r(y) + 0.08)
    });
    Pole { base, phone, low, high }
}

/// Runs the power and telephone lines from one pole to the next.
pub fn string(b: &mut Builder, p: &Pole, q: &Pole) {
    let d = (p.base - q.base).len();
    for i in 0..3 {
        cable(b, p.high[i], q.high[i], d * 0.012 + 0.02 * i as f32, 0.007);
        cable(b, p.low[i], q.low[i], d * 0.016 + 0.03 * i as f32, 0.009);
    }
    // The telephone bundle is the thick one.
    cable(b, p.phone[0], q.phone[0], d * 0.017, 0.021);
    cable(b, p.phone[1], q.phone[1], d * 0.021, 0.016);
    cable(b, p.phone[2], q.phone[2], d * 0.024, 0.011);
}

/// A drinks machine, its back to the wall at z = 0.
pub fn vending(b: &mut Builder, f: &Frame, x: f32) {
    let (w, h, d) = (1.02, 1.83, 0.67);
    let body = Pen::new(METAL, 0xe9e8e4).rough(0.9).grime(70);
    let g = f.shift(x, 0.10, 0.04);
    // The case, leaving the display window open.
    let show = rect(0.07, 0.80, w - 0.14, 0.90);
    let front = g.shift(0.0, 0.0, d);
    b.wall(&front, body, w, 0.06, h, &[show, rect(0.18, 0.20, 0.52, 0.17)]);
    b.bx(&g, body, [0.0, 0.06, 0.0], [w, h, d], LEFT | RIGHT | TOP);
    b.finer(0.5, |b| {
        b.bx(&g, BLACK, [0.04, 0.0, 0.04], [w - 0.04, 0.06, d - 0.04], FRONT | LEFT | RIGHT);
        reveal(b, &front, body, show, 0.13);
        reveal(b, &front, BLACK, rect(0.18, 0.20, 0.52, 0.17), 0.12);
        b.bx(&front, BLACK, [0.18, 0.20, -0.12], [0.70, 0.37, -0.11], FRONT);
        b.bx(&front, STEEL, [0.17, 0.355, 0.0], [0.71, 0.375, 0.02], OUT);
        // Coin slot, note slot and return lever.
        b.bx(&front, STEEL, [w - 0.25, 0.52, 0.0], [w - 0.08, 0.76, 0.008], OUT);
        b.bx(&front, BLACK, [w - 0.22, 0.70, 0.008], [w - 0.11, 0.73, 0.011], FRONT);
        b.bx(&front, Pen::new(METAL, 0x64ff8a).glow(60), [w - 0.22, 0.62, 0.008], [w - 0.15, 0.645, 0.010], FRONT);
        // A plain colour band where the maker's name would go.
        b.bx(&front, Pen::new(METAL, 0x1f58a6).rough(0.8), [0.0, 0.40, 0.0], [w, 0.50, 0.003], FRONT);
    });
    let panel = Pen::new(METAL, 0xf4f7ff).glow(36);
    b.bx(&front, panel, [show.x, show.y, -0.13], [show.x + show.w, show.y + show.h, -0.125], FRONT);
    let cans = [0xb3202a, 0xe8e4da, 0x1d6b3c, 0x20418f, 0xe0a21a, 0x5a3a22, 0xd9d9dc, 0x7fb6d9, 0xc6552a, 0x2b2b2e];
    let mut r = Rng::new(77);
    for row in 0..3 {
        let y = show.y + 0.055 + row as f32 * 0.292;
        b.finer(0.5, |b| {
            b.bx(&front, ALU, [show.x, y - 0.05, -0.125], [show.x + show.w, y - 0.006, -0.012], FRONT | TOP | BOTTOM);
        });
        for i in 0..10 {
            let cx = show.x + 0.045 + i as f32 * 0.0888;
            let tall = if row == 0 { 0.205 } else if i % 3 == 0 { 0.168 } else { 0.122 };
            let rad = if row == 0 { 0.032 } else { 0.028 };
            let pen = Pen::new(METAL, cans[r.below(10) as usize]).rough(0.7).grime(0);
            let o = front.at(cx, y, -0.070);
            b.finer(0.6, |b| {
                b.lathe(pen, o, UP, &[[rad, 0.0], [rad, tall * 0.55]], 10);
                b.lathe(pen.tint(cans[r.below(10) as usize]), o, UP, &[[rad, tall * 0.55], [rad, tall * 0.86], [rad * 0.72, tall], [0.0, tall]], 10);
                // The button under each one.
                b.bx(&front, Pen::new(METAL, 0x9fd0ff).glow(48), [cx - 0.024, y - 0.040, -0.012], [cx + 0.024, y - 0.018, -0.008], FRONT);
            });
        }
    }
}

/// A round traffic mirror on an orange post.
pub fn mirror(b: &mut Builder, base: V3, face: V3) {
    let orange = Pen::new(METAL, 0xd8631c).rough(1.1).grime(130);
    b.finer(0.6, |b| {
        b.tube(orange, &[base, base + UP * 3.3], 0.038, 12, true);
    });
    let c = base + UP * 2.95 + face * 0.12;
    b.finer(1.0, |b| {
        b.lathe(orange, c, face, &[[0.0, -0.05], [0.33, -0.05], [0.40, 0.0], [0.42, 0.02], [0.40, 0.045], [0.385, 0.03]], 28);
        // The mirror bulges, so it takes in the whole crossing.
        let mirror = Pen::new(METAL, 0xffffff).rough(0.0).grime(0);
        b.lathe(mirror, c, face, &[[0.385, 0.030], [0.30, 0.049], [0.20, 0.064], [0.10, 0.073], [0.0, 0.076]], 28);
        b.bx(&Frame { o: c, r: UP.cross(face), n: face }, orange, [-0.03, -0.35, -0.12], [0.03, 0.35, -0.05], ALL);
    });
}
