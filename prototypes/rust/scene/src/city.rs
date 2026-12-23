//! The street itself: seven buildings and a parking lot around a small
//! crossing, with plainer buildings closing every view. North is -z.
//!
//! Everything here is invented. No real address, shop or brand is shown.

use crate::math::*;
use crate::mesh::*;
use crate::parts::*;
use crate::surface::*;

/// Half the width of the asphalt, and where the lots begin behind the kerb.
pub const ROAD: f32 = 2.75;
pub const KERB: f32 = 3.32;
/// The crossing street runs between these.
pub const CROSS: [f32; 2] = [-14.6, -9.9];
/// Height of the lots above the road.
const LOT: f32 = 0.10;

/// Where the walk starts: x, z, and the way it looks (0 is north).
pub const SPAWN: [f32; 3] = [0.55, 20.5, 0.03];

/// Places you can stand: x0, z0, x1, z1.
pub const OPEN: [[f32; 4]; 3] = [
    [-3.1, -24.0, 3.1, 23.0],
    [-11.6, -1.9, -2.9, 5.4],
    [-13.0, -14.2, 13.0, -10.3],
];
/// Things in the way: x, z, radius.
pub const POSTS: [[f32; 3]; 5] = [
    [-3.02, 5.9, 0.42],
    [3.02, -8.9, 0.42],
    [-3.02, -16.2, 0.42],
    [-3.05, -9.5, 0.28],
    [3.02, 24.0, 0.42],
];

/// A wall facing east, on the west side. `z` is its south end.
fn west(x: f32, z: f32) -> Frame {
    Frame { o: v3(x, 0.0, z), r: v3(0.0, 0.0, -1.0), n: v3(1.0, 0.0, 0.0) }
}
/// A wall facing west, on the east side. `z` is its north end.
fn east(x: f32, z: f32) -> Frame {
    Frame { o: v3(x, 0.0, z), r: v3(0.0, 0.0, 1.0), n: v3(-1.0, 0.0, 0.0) }
}
/// A wall facing south, `x` its west end.
fn south(x: f32, z: f32) -> Frame {
    Frame { o: v3(x, 0.0, z), r: v3(1.0, 0.0, 0.0), n: v3(0.0, 0.0, 1.0) }
}
/// A wall facing north, `x` its east end.
fn north(x: f32, z: f32) -> Frame {
    Frame { o: v3(x, 0.0, z), r: v3(-1.0, 0.0, 0.0), n: v3(0.0, 0.0, -1.0) }
}

/// The street as the browser and the light bake both see it.
pub fn build() -> Mesh {
    let mut b = Builder::new();
    ground(&mut b);
    b.chunk();
    concrete_house(&mut b);
    b.chunk();
    apartments(&mut b);
    b.chunk();
    old_house(&mut b);
    b.chunk();
    corner_block(&mut b);
    b.chunk();
    brick_offices(&mut b);
    b.chunk();
    shop_house(&mut b);
    b.chunk();
    white_block(&mut b);
    b.chunk();
    parking(&mut b);
    b.chunk();
    furniture(&mut b);
    b.chunk();
    beyond(&mut b);
    b.finish()
}

/// Kerb and gutter along a frame that runs with the kerb and faces the road.
fn gutter(b: &mut Builder, f: &Frame, len: f32, unit: f32, dropped: bool) {
    let pen = Pen::new(CONCRETE, 0xd4d2cb).rough(0.85).grime(200);
    let dark = Pen::new(CONCRETE, 0x2a2927).grime(0);
    let up = if dropped { 0.035 } else { LOT };
    let n = libm::roundf(len / unit).max(1.0) as i32;
    let step = len / n as f32;
    b.finer(0.35, |b| {
        // It reaches under the road and the lots, to back the joints at any angle.
        b.quad(dark, f.at(0.0, -0.034, 1.2), f.at(len, -0.034, 1.2), f.at(0.0, -0.034, -0.6), [[0.0; 2]; 3]);
        b.bx(f, dark, [0.0, -0.03, 0.004], [len, up - 0.006, 0.128], FRONT | TOP);
    });
    for i in 0..n {
        let (x0, x1) = (i as f32 * step + 0.003, (i + 1) as f32 * step - 0.003);
        let mut g = Rng::new(i as u32 + (f.o.x * 10.0) as i32 as u32 + 40);
        let dy = g.range(-0.0015, 0.0015);
        let p = Pen { tint: rgb([0xd4d2cb, 0xcbc9c2, 0xdad8d0, 0xc6c5c0][g.below(4) as usize]), ..pen }.shift(g.f() * 2.0, g.f() * 2.0);
        let uv = |z: f32| [[x0, z], [x1, z], [x0, z + 0.44]];
        // The apron falls away from the road, then the kerb rises.
        b.quad(p, f.at(x0, 0.001 + dy, 0.57), f.at(x1, 0.001 + dy, 0.57), f.at(x0, -0.020 + dy, 0.150), uv(0.0));
        b.finer(0.8, |b| {
            b.quad(p, f.at(x0, -0.020 + dy, 0.150), f.at(x1, -0.020 + dy, 0.150), f.at(x0, up - 0.012 + dy, 0.130), uv(0.42));
            b.quad(p, f.at(x0, up - 0.012 + dy, 0.130), f.at(x1, up - 0.012 + dy, 0.130), f.at(x0, up + dy, 0.115), uv(0.54));
            b.quad(p, f.at(x0, up + dy, 0.115), f.at(x1, up + dy, 0.115), f.at(x0, up + dy, 0.0), uv(0.56));
        });
    }
}

fn ground(b: &mut Builder) {
    let road = Pen::new(ASPHALT, 0xffffff).ground();
    let flat = |b: &mut Builder, pen: Pen, x0: f32, z0: f32, x1: f32, z1: f32, y: f32| {
        b.quad(pen, v3(x0, y, z1), v3(x1, y, z1), v3(x0, y, z0), [[x0, -z1], [x1, -z1], [x0, -z0]]);
    };
    b.density = 11.0;
    flat(b, road, -ROAD, -26.0, ROAD, 26.0, 0.0);
    b.density = 5.0;
    flat(b, road, -ROAD, -58.0, ROAD, -26.0, 0.0);
    flat(b, road, -ROAD, 26.0, ROAD, 48.0, 0.0);
    b.density = 8.0;
    for s in [-1.0f32, 1.0] {
        let (x0, x1) = if s < 0.0 { (-24.0, -ROAD) } else { (ROAD, 24.0) };
        flat(b, road, x0, CROSS[0], x1, CROSS[1], 0.0);
    }
    b.density = 11.0;
    // Kerbs. Each run stops where the crossing street or the parking opens.
    gutter(b, &west(-KERB, 26.0), 19.6, 0.6, false);
    gutter(b, &west(-KERB, 6.4), 9.0, 0.6, true);
    gutter(b, &west(-KERB, -2.6), 7.3 - 0.57, 0.6, false);
    gutter(b, &east(KERB, CROSS[1] + 0.57), 26.0 - CROSS[1] - 0.57, 0.6, false);
    b.density = 6.0;
    gutter(b, &west(-KERB, CROSS[0] - 0.57), 20.0, 1.2, false);
    gutter(b, &east(KERB, CROSS[0] - 20.57), 20.0, 1.2, false);
    gutter(b, &west(-KERB, 46.0), 20.0, 1.2, false);
    gutter(b, &east(KERB, 26.0), 20.0, 1.2, false);
    let (k, side) = (KERB - 0.57, 21.25);
    gutter(b, &north(-k, CROSS[1] + 0.57), side, 1.0, false);
    gutter(b, &north(k + side, CROSS[1] + 0.57), side, 1.0, false);
    gutter(b, &south(-k - side, CROSS[0] - 0.57), side, 1.0, false);
    gutter(b, &south(k, CROSS[0] - 0.57), side, 1.0, false);
    b.density = 3.0;
    gutter(b, &west(-KERB, CROSS[0] - 20.57), 23.0, 2.4, false);
    gutter(b, &east(KERB, CROSS[0] - 43.57), 23.0, 2.4, false);

    // The lots behind the kerbs.
    let slab = Pen::new(CONCRETE, 0xc9c7c0).grime(190);
    for (side, z0, z1) in [(-1.0, 6.4, 26.0), (-1.0, CROSS[1] + 0.57, -2.6), (1.0, CROSS[1] + 0.57, 26.0)] {
        // Fine light along the street, next to none under the buildings.
        for (a, c, density) in [(KERB, 4.5, 11.0), (4.5, 14.0, 1.0)] {
            b.density = density;
            let (x0, x1) = if side < 0.0 { (-c, -a) } else { (a, c) };
            flat(b, slab, x0, z0, x1, z1, LOT);
        }
    }
    b.density = 2.0;
    for s in [-1.0f32, 1.0] {
        let o = |a: f32, c: f32| if s < 0.0 { (-c, -a) } else { (a, c) };
        let (x0, x1) = o(KERB, 26.0);
        flat(b, slab, x0, -58.0, x1, CROSS[0] - 0.57, LOT);
        flat(b, slab, x0, 26.0, x1, 48.0, LOT);
        let (x0, x1) = o(14.0, 26.0);
        flat(b, slab, x0, CROSS[1] + 0.57, x1, 26.0, LOT);
    }

    // The underside of everything that is not street. Only the picture in the
    // wet road looks from below: without it, that would see under the walls.
    b.density = 0.02;
    let (n, m, far) = (CROSS[1] + 0.57, CROSS[0] - 0.57, 70.0);
    for [x0, z0, x1, z1] in [
        [KERB, n, far, far],
        [KERB, -far, far, m],
        [-far, 6.4, -KERB, far],
        [-far, -2.6, -13.6, 6.4],
        [-far, n, -KERB, -2.6],
        [-far, -far, -KERB, m],
        [-KERB, 48.0, KERB, far],
        [-KERB, -far, KERB, -58.0],
        [24.0, m, far, n],
        [-far, m, -24.0, n],
    ] {
        b.quad(BLACK, v3(x0, 0.0, z0), v3(x1, 0.0, z0), v3(x0, 0.0, z1), [[0.0; 2]; 3]);
    }

    // Covers in the road, and two grates in the gutter.
    b.density = 11.0;
    for (x, z, r) in [(0.72, 9.4, 0.33), (-1.1, -6.0, 0.33), (0.9, -12.3, 0.33)] {
        let c = v3(x, 0.004, z);
        let ring = Pen::new(CONCRETE, 0x8d8b86).grime(120);
        b.finer(1.0, |b| {
            b.ring(ring, c - UP * 0.002, UP, r + 0.012, r + 0.075, 36);
            b.ring(BLACK, c - UP * 0.003, UP, r - 0.002, r + 0.012, 36);
            b.disc(Pen::new(IRON, 0xffffff).grime(0).shift(0.35, 0.35), c, UP, r, 36);
        });
    }
    for (x, z) in [(1.75, 14.2), (-1.9, 1.6)] {
        let f = south(x, z);
        b.bx(&f, Pen::new(IRON, 0xd8d8d8).grime(0), [0.0, 0.0, -0.24], [0.36, 0.005, 0.0], TOP);
    }
    for (x, z) in [(-KERB, 12.4), (KERB - 0.57, 3.4), (-KERB, -7.4)] {
        let f = south(x + 0.13, z);
        b.finer(0.4, |b| {
            b.bx(&f, RUBBER, [0.0, -0.02, -0.5], [0.42, 0.001, 0.0], TOP);
            for i in 0..13 {
                let z = -0.5 + 0.02 + i as f32 * 0.039;
                b.bx(&f, STEEL.rough(1.2), [0.0, -0.01, z - 0.006], [0.42, 0.007, z + 0.006], TOP | FRONT | BACK);
            }
            for x in [0.0, 0.40] {
                b.bx(&f, STEEL.rough(1.2), [x, -0.01, -0.5], [x + 0.02, 0.008, 0.0], TOP);
            }
        });
    }
}

/// Side walls, back wall, roof and coping of a plain block.
struct Block {
    f: Frame,
    w: f32,
    d: f32,
    h: f32,
}

impl Block {
    fn close(&self, b: &mut Builder, left: Pen, right: Pen, cap: Pen, holes: [&[Rect]; 2]) {
        let was = b.density;
        b.density = was * 0.55;
        b.wall(&self.f.left(self.d), left, self.d, 0.0, self.h, holes[0]);
        b.wall(&self.f.right(self.w), right, self.d, 0.0, self.h, holes[1]);
        b.density = was * 0.2;
        b.wall(&self.f.back(self.w, self.d), right, self.w, 0.0, self.h, &[]);
        b.bx(&self.f, Pen::new(CONCRETE, 0xb4b2ab), [0.0, self.h - 0.01, -self.d], [self.w, self.h, 0.0], TOP);
        b.density = was;
        let s = 0.16;
        coping(b, &self.f, self.w, self.h, s, cap);
        coping(b, &self.f.left(self.d), self.d, self.h, s, cap);
        coping(b, &self.f.right(self.w), self.d, self.h, s, cap);
    }
}

/// A round lamp set into a ceiling.
fn downlight(b: &mut Builder, p: V3, hex: u32, level: u8) {
    b.finer(0.5, |b| {
        b.ring(ALU, p - UP * 0.003, -UP, 0.045, 0.062, 14);
        b.disc(Pen::new(METAL, hex).glow(level), p - UP * 0.002, -UP, 0.045, 14);
    });
}

/// An entrance cut into a building: floor, walls, ceiling. Returns the frame
/// of its back wall.
fn porch(b: &mut Builder, f: &Frame, r: Rect, depth: f32, wall: Pen, floor: Pen, ceiling: Pen, holes: &[Rect]) -> Frame {
    let (x1, y1) = (r.x + r.w, r.y + r.h);
    b.wall(&Frame { o: f.at(r.x, 0.0, 0.0), r: -f.n, n: f.r }, wall, depth, r.y, y1, &[]);
    b.wall(&Frame { o: f.at(x1, 0.0, -depth), r: f.n, n: -f.r }, wall, depth, r.y, y1, &[]);
    b.bx(f, floor, [r.x, r.y - 0.02, -depth], [x1, r.y, 0.0], TOP | FRONT);
    b.bx(f, ceiling, [r.x, y1, -depth], [x1, y1 + 0.02, 0.0], BOTTOM);
    let back = f.shift(r.x, 0.0, -depth);
    b.wall(&back, wall, r.w, r.y, y1, holes);
    back
}

// East side, from the south.

fn concrete_house(b: &mut Builder) {
    let (w, h) = (9.0, 9.9);
    let f = east(4.05, 15.0);
    let c = Pen::new(PANEL, 0xf2f1ee).grime(120);
    let wood = Pen::new(WOOD, 0xb98a5a).grime(60);
    b.density = 12.0;
    let entry = rect(5.4, 0.12, 2.7, 2.58);
    let slit = rect(0.9, 1.35, 3.6, 0.72);
    let wide = rect(0.9, 3.9, 4.5, 1.8);
    let small = rect(6.75, 4.35, 0.9, 0.9);
    let terrace = rect(2.7, 6.75, 5.4, 2.1);
    b.wall(&f, c, w, 0.0, h, &[entry, slit, wide, small, terrace]);
    let sash = Sash { depth: 0.22, panes: 1, bar: 0.045, pen: BLACK, reveal: c, sill: None };
    window(b, &f, slit, &sash, Room::new(FROSTED, 3, 0.62).lamp(0xffd2a0, 0.62));
    window(b, &f, wide, &Sash { panes: 3, ..sash }, Room::new(ROOM, 8, 0.8).lamp(0xffc894, 0.74));
    window(b, &f, small, &sash, Room::new(LACE, 9, 0.0));

    // The way in: cedar door, a strip of glass beside it.
    let door_r = rect(0.35, 0.12, 1.15, 2.35);
    let side_r = rect(1.75, 0.12, 0.5, 2.35);
    let back = porch(b, &f, entry, 1.7, c, Pen::new(STONE, 0x9d9c99).grime(90), c, &[door_r, side_r]);
    reveal(b, &back, BLACK, door_r, 0.08);
    b.bx(&back, wood, [0.35, 0.12, -0.08], [1.5, 2.47, -0.075], FRONT);
    b.finer(0.4, |b| {
        b.bx(&back, BLACK, [1.36, 0.75, -0.03], [1.385, 1.65, 0.0], ALL);
        b.bx(&back, BLACK, [1.36, 0.80, -0.08], [1.385, 0.83, -0.02], ALL);
        b.bx(&back, BLACK, [1.36, 1.57, -0.08], [1.385, 1.60, -0.02], ALL);
    });
    window(b, &back, side_r, &Sash { depth: 0.08, reveal: BLACK, ..sash }, Room::new(HALL, 4, 0.8).lamp(0xffc890, 0.8));
    downlight(b, f.at(6.1, 2.70, -0.75), 0xffd3a1, 235);
    downlight(b, f.at(7.4, 2.70, -0.75), 0xffd3a1, 235);
    // Letterbox and doorbell.
    b.finer(0.4, |b| {
        b.bx(&f, BLACK, [4.72, 1.0, 0.0], [5.12, 1.28, 0.012], OUT);
        b.bx(&f, STEEL, [4.77, 1.36, 0.0], [4.87, 1.50, 0.015], OUT);
    });

    // A covered terrace on the top floor.
    let inner = rect(0.25, 6.85, 4.9, 1.95);
    let back = porch(b, &f, terrace, 1.9, c, c, wood, &[inner]);
    window(b, &back, inner, &Sash { panes: 3, depth: 0.06, ..sash }, Room::new(DRAPE, 21, 0.0));
    railing(b, &f, 2.72, 8.08, 6.75, 0.95, -0.10, BLACK, false);
    b.finer(0.2, |b| {
        for y in [7.0, 7.17, 7.34, 7.51] {
            b.tube(BLACK, &[f.at(2.72, y, -0.10), f.at(8.08, y, -0.10)], 0.005, 5, false);
        }
    });

    // Lamps in the ground that rake up the concrete.
    for x in [0.75, 2.7, 4.65, 8.55] {
        let p = f.at(x, LOT + 0.004, 0.17);
        b.finer(0.5, |b| {
            b.ring(STEEL, p, UP, 0.045, 0.065, 14);
            b.disc(Pen::new(METAL, 0xffcf98).glow(246), p + UP * 0.001, UP, 0.045, 14);
        });
    }
    Block { f, w, d: 9.5, h }.close(b, c, c, BLACK, [&[], &[]]);
    b.density = 6.0;
    drain(b, &f.left(9.5), 8.9, 0.1, h, 0.045, STEEL);
}

fn apartments(b: &mut Builder) {
    let (w, d) = (11.5, 10.5);
    let (gf, fl, floors) = (3.25f32, 2.85f32, 5);
    let h = gf + fl * floors as f32 + 0.75;
    let f = east(3.95, 3.2);
    let tile = Pen::new(TILE, 0xe3d0b0).grime(150);
    let inner = Pen::new(STUCCO, 0xf0ece2).rough(0.95).grime(120);
    let deck = Pen::new(CONCRETE, 0xbdbcb8).grime(150);
    b.density = 11.0;

    let (deep, thick) = (1.35, 0.16);
    let bays = [(0.45, 4.35), (4.60, 8.55)];
    let mut holes = vec![];
    for k in 0..floors {
        let y = gf + k as f32 * fl;
        for (i, (x0, x1)) in bays.into_iter().enumerate() {
            let open = glazed(k, i);
            let lip = if open { 0.10 } else { 1.10 };
            holes.push(rect(x0, y + lip, x1 - x0, fl - 0.30 - lip));
        }
        holes.push(rect(9.35, y + 1.15, 0.75, 0.95));
    }
    let entry = rect(8.85, 0.14, 2.3, 2.52);
    let slits = [4.5, 5.35, 6.2].map(|x| rect(x, 0.75, 0.36, 1.75));
    let service = rect(0.75, 0.12, 0.88, 2.02);
    let louvre = rect(2.2, 2.0, 1.2, 0.45);
    holes.extend([entry, service, louvre]);
    holes.extend(slits);
    b.wall(&f, tile, w, 0.0, h, &holes);

    fn glazed(floor: i32, bay: usize) -> bool {
        (floor + bay as i32 * 2) % 5 == 3 || (floor == 4 && bay == 1)
    }
    let mut g = Rng::new(5);
    for k in 0..floors {
        let y = gf + k as f32 * fl;
        for (i, (x0, x1)) in bays.into_iter().enumerate() {
            let open = glazed(k, i);
            let lip = if open { 0.10 } else { 1.10 };
            let top = y + fl - 0.30;
            let soffit = y + fl - 0.18;
            let p = |x: f32, y: f32, z: f32| f.at(x, y, z);
            // The parapet's top, back and the beam overhead.
            b.finer(0.7, |b| {
                b.bx(&f, deck, [x0, y - 0.02, -deep], [x1, y, -thick], TOP);
                b.quad(inner, p(x1, y, -thick), p(x0, y, -thick), p(x1, y + lip, -thick), [[-x1, y], [-x0, y], [-x1, y + lip]]);
                b.bx(&f, inner, [x0, top, -thick], [x1, soffit, 0.0], BOTTOM | BACK);
                b.bx(&f, inner, [x0, soffit, -deep], [x1, soffit + 0.02, -thick], BOTTOM);
                b.bx(&f, tile, [x0, y + lip - 0.02, -thick], [x1, y + lip, 0.0], TOP);
            });
            b.wall(&Frame { o: f.at(x0, 0.0, 0.0), r: -f.n, n: f.r }, inner, deep, y, soffit, &[]);
            b.wall(&Frame { o: f.at(x1, 0.0, -deep), r: f.n, n: -f.r }, inner, deep, y, soffit, &[]);
            let back = f.shift(0.0, 0.0, -deep);
            let win = rect(x0 + 0.95, y + 0.06, 2.55, 2.02);
            let seed = 31 + (k * 2) as u32 + i as u32;
            let bf = back.shift(x0, 0.0, 0.0);
            let local = rect(0.95, y + 0.06, 2.55, 2.02);
            b.wall(&bf, inner, x1 - x0, y, soffit, &[local]);
            let s = Sash { depth: 0.09, panes: 2, bar: 0.05, pen: ALU, reveal: inner, sill: None };
            window(b, &back, win, &s, Room::pick(seed, 0.68));
            b.finer(0.3, |b| {
                b.bx(&f, ALU, [x0, y + lip, -thick - 0.02], [x1, y + lip + 0.03, 0.02], ALL);
            });
            if open {
                // Milky glass panels between posts.
                railing(b, &f, x0, x1, y + lip, 1.05, -0.07, ALU, false);
                let n = 4;
                for q in 0..n {
                    let (a, c) = (lerp(x0, x1, q as f32 / n as f32) + 0.035, lerp(x0, x1, (q + 1) as f32 / n as f32) - 0.035);
                    b.finer(0.6, |b| {
                        b.bx(&f, Pen::new(METAL, 0xc9d8d4).rough(0.45).grime(60), [a, y + lip + 0.08, -0.075], [c, y + lip + 0.96, -0.065], ALL);
                    });
                }
            } else {
                b.finer(0.25, |b| {
                    b.tube(ALU, &[p(x0, y + 1.27, -0.08), p(x1, y + 1.27, -0.08)], 0.021, 8, false);
                    for q in 0..5 {
                        let x = lerp(x0 + 0.15, x1 - 0.15, q as f32 / 4.0);
                        b.tube(ALU, &[p(x, y + 1.12, -0.08), p(x, y + 1.27, -0.08)], 0.011, 6, false);
                    }
                });
            }
            // Drying poles, and an air conditioner hung from the ceiling.
            if g.f() < 0.7 {
                b.finer(0.25, |b| {
                    for x in [x0 + 0.8, x1 - 0.8] {
                        b.bx(&f, ALU, [x - 0.015, y + 1.92, -0.72], [x + 0.015, soffit, -0.69], ALL - TOP);
                        b.bx(&f, ALU, [x - 0.015, y + 1.92, -0.72], [x + 0.015, y + 1.95, -0.40], ALL);
                    }
                    b.tube(STEEL, &[p(x0 + 0.35, y + 1.965, -0.48), p(x1 - 0.35, y + 1.965, -0.48)], 0.013, 6, true);
                });
            }
            if g.f() < 0.75 {
                let x = if i == 0 { x0 + 0.06 } else { x1 - 0.90 };
                ac(b, &f, x, y + 1.93, -deep + 0.12, IVORY);
                duct(b, &back, x + 0.4, y + 1.5, y + 1.98, IVORY);
            }
        }
        let bath = rect(9.35, y + 1.15, 0.75, 0.95);
        window(b, &f, bath, &Sash { depth: 0.10, panes: 1, bar: 0.045, pen: ALU, reveal: tile, sill: Some(ALU) }, Room::new(FROSTED, 60 + k as u32, if k % 3 == 1 { 0.45 } else { 0.0 }));
        vent(b, &f, 10.45, y + 2.0, 0.075);
        vent(b, &f, 10.85, y + 2.0, 0.055);
    }

    // Ground floor.
    door(b, &f, service.x, service.y, service.w, service.h, 0.10, Pen::new(METAL, 0x8f8a80).rough(1.2), tile);
    reveal(b, &f, tile, louvre, 0.05);
    b.finer(0.3, |b| {
        for i in 0..9 {
            let y = louvre.y + 0.02 + i as f32 * 0.05;
            b.bx(&f, ALU, [louvre.x, y, -0.05], [louvre.x + louvre.w, y + 0.012, -0.005], FRONT | TOP | BOTTOM);
        }
        b.bx(&f, BLACK, [louvre.x, louvre.y, -0.05], [louvre.x + louvre.w, louvre.y + louvre.h, -0.049], FRONT);
    });
    for (i, s) in slits.into_iter().enumerate() {
        window(b, &f, s, &Sash { depth: 0.12, panes: 1, bar: 0.03, pen: BRONZE, reveal: tile, sill: None }, Room::new(FROSTED, 90 + i as u32, 0.7).lamp(0xffcf96, 0.7));
    }
    let glass_r = rect(0.18, 0.14, 1.94, 2.3);
    let ceiling = Pen::new(METAL, 0xf2efe8).rough(2.0);
    let back = porch(b, &f, entry, 1.9, tile, Pen::new(STONE, 0xb9b3a9).grime(80), ceiling, &[glass_r]);
    window(b, &back, glass_r, &Sash { depth: 0.06, panes: 2, bar: 0.055, pen: STEEL, reveal: STEEL, sill: None }, Room::new(HALL, 17, 0.9).lamp(0xffdcae, 0.95));
    for (x, z) in [(9.45, -0.55), (10.55, -0.55), (9.45, -1.35), (10.55, -1.35)] {
        downlight(b, f.at(x, entry.y + entry.h, z), 0xffdfb4, 220);
    }
    meter(b, &f, 1.85, 1.35);
    drain(b, &f, 8.95, gf - 0.2, h, 0.05, IVORY);
    drain(b, &f, 0.22, 0.12, h, 0.05, IVORY);

    let bl = Block { f, w, d, h };
    let side_holes: Vec<Rect> = (0..4).map(|k| rect(3.4, gf + fl * (k + 1) as f32 + 1.0, 1.1, 1.0)).collect();
    bl.close(b, tile, tile, ALU, [&side_holes, &side_holes]);
    b.density = 5.0;
    for (i, side) in [f.left(d), f.right(w)].iter().enumerate() {
        for (k, r) in side_holes.iter().enumerate() {
            window(b, side, *r, &Sash { depth: 0.09, panes: 2, bar: 0.05, pen: ALU, reveal: tile, sill: Some(ALU) }, Room::pick(300 + (i * 10 + k) as u32, 0.4));
        }
        drain(b, side, 6.4, 0.1, h, 0.055, IVORY);
    }
    rooftop(b, &f, w, d, h, 4);
}

/// Tanks, rails and aerials that show against the sky.
fn rooftop(b: &mut Builder, f: &Frame, w: f32, d: f32, h: f32, seed: u32) {
    let mut g = Rng::new(seed);
    let was = b.density;
    b.density = 3.0;
    let stair = Pen::new(STUCCO, 0xd9d6cd);
    let x = g.range(0.5, w - 3.6);
    b.bx(f, stair, [x, h, -d * 0.55 - 2.6], [x + 3.0, h + 2.5, -d * 0.55], ALL - BOTTOM);
    b.density = 2.0;
    b.finer(0.4, |b| {
        // A television aerial.
        let x = g.range(1.0, w - 1.0);
        let top = h + g.range(3.6, 4.6);
        let z = -g.range(1.0, 2.4);
        b.tube(STEEL, &[f.at(x, h, z), f.at(x, top, z)], 0.018, 5, false);
        let turn = g.range(-0.5, 0.5);
        let (c, s) = (cos(turn), sin(turn));
        for (y, len, n) in [(top - 0.12, 1.5, 11), (top - 0.75, 0.9, 6)] {
            b.tube(STEEL, &[f.at(x - c * len * 0.5, y, z - s * len * 0.5), f.at(x + c * len * 0.5, y, z + s * len * 0.5)], 0.010, 5, false);
            for i in 0..n {
                let t = (i as f32 / (n - 1) as f32 - 0.5) * len;
                let e = 0.16 + 0.10 * (i as f32 / n as f32);
                b.tube(STEEL, &[f.at(x + c * t + s * e, y, z + s * t - c * e), f.at(x + c * t - s * e, y, z + s * t + c * e)], 0.004, 4, false);
            }
        }
    });
    b.density = was;
}

/// A strip of clay roof tiles falling towards the street, `run` metres deep.
fn tiled_roof(b: &mut Builder, f: &Frame, x0: f32, x1: f32, y: f32, z: f32, run: f32, pitch: f32) {
    let pen = Pen::new(METAL, 0x5d6166).rough(1.25).grime(170);
    let col = 0.255;
    let n = libm::roundf((x1 - x0) / col) as usize;
    let col = (x1 - x0) / n as f32;
    let per = 8;
    let course = 0.225;
    let rows = libm::roundf(run / course) as usize;
    let us: Vec<f32> = (0..=n * per).map(|i| i as f32 / per as f32 * col).collect();
    // Each course is a step: the tile's body, then its rounded nose.
    let mut vs = vec![];
    for r in 0..rows {
        vs.extend([r as f32 * course + 0.0005, r as f32 * course + 0.018, (r + 1) as f32 * course]);
    }
    let wave = |x: f32| {
        // A pantile: a shallow trough and a round ridge.
        let t = (x / col).fract();
        if t < 0.62 {
            -0.016 * sin(t / 0.62 * PI)
        } else {
            0.030 * sin((t - 0.62) / 0.38 * PI)
        }
    };
    let lift = |v: f32| {
        let t = (v / course).fract();
        0.020 * (1.0 - t) * smooth(-0.02, 0.09, t + 0.02)
    };
    let slope = libm::atanf(pitch);
    let (c, s) = (cos(slope), sin(slope));
    let place = |x: f32, v: f32, off: f32| f.at(x0 + x, y + v * s + off * c, z - v * c + off * s);
    b.grid(pen, &us, &vs, |_, _| false, |i, j| {
        let (x, v) = (us[i], vs[j]);
        let off = wave(x) + lift(v);
        let e = 0.004;
        let dx = (wave(x + e) - wave((x - e).max(0.0))) / (2.0 * e);
        let n = (f.dir(0.0, c, s) - f.r * dx + f.dir(0.0, -s, c) * if j % 3 == 0 { 0.9 } else { 0.0 }).norm();
        (place(x, v, off), n, f.r, [x, v])
    });
    b.finer(0.4, |b| {
        // Round end caps along the eave.
        for i in 0..n {
            let x = (i as f32 + 0.81) * col;
            let p = place(x, 0.0, 0.018);
            b.disc(pen, p + f.n * 0.004, f.n, 0.040, 12);
            b.lathe(pen, p - f.n * 0.02, f.n, &[[0.040, 0.0], [0.040, 0.024]], 12);
        }
        b.bx(f, pen, [x0, y - 0.045, z - 0.03], [x1, y + 0.012, z - 0.004], OUT);
    });
}

fn old_house(b: &mut Builder) {
    let (w, d) = (6.6, 8.5);
    let f = east(4.35, -3.95);
    let wall = Pen::new(STUCCO, 0xd9cba9).grime(235);
    let board = Pen::new(WOOD, 0x5b4a3b).rough(1.25).grime(160);
    let trim = Pen::new(WOOD, 0x6d553d).grime(140);
    b.density = 12.0;
    let entry = rect(4.35, 0.14, 1.72, 2.02);
    let front = rect(0.85, 0.98, 2.3, 1.15);
    let up = rect(0.85, 3.95, 2.45, 1.40);
    let up2 = rect(4.45, 4.25, 1.55, 1.02);
    let top = 6.05;
    b.wall(&f, wall, w, 0.0, top, &[entry, front, up, up2]);
    // Charred cedar boards below the windows, with battens.
    let skirt = f.shift(0.0, 0.0, 0.022);
    for (x0, x1) in [(0.0, 4.25), (6.17, w)] {
        b.bx(&skirt, board, [x0, 0.10, -0.022], [x1, 0.88, 0.0], FRONT | TOP | LEFT | RIGHT);
        b.finer(0.4, |b| {
            let n = libm::floorf((x1 - x0) / 0.46) as i32;
            for i in 0..=n {
                let x = (x0 + i as f32 * 0.46).min(x1 - 0.03);
                b.bx(&skirt, board, [x, 0.10, 0.0], [x + 0.03, 0.88, 0.016], FRONT | LEFT | RIGHT | TOP);
            }
            b.bx(&skirt, trim, [x0, 0.88, -0.022], [x1, 0.915, 0.035], OUT);
        });
    }
    let sash = Sash { depth: 0.08, panes: 2, bar: 0.045, pen: BRONZE, reveal: trim, sill: Some(BRONZE) };
    window(b, &f, entry, &Sash { sill: None, ..sash }, Room::new(SHOJI, 71, 0.6).lamp(0xffc585, 0.62));
    window(b, &f, front, &sash, Room::new(FROSTED, 72, 0.5).lamp(0xffcb92, 0.55));
    window(b, &f, up, &sash, Room::new(SHOJI, 73, 0.6).lamp(0xffc27e, 0.66));
    window(b, &f, up2, &sash, Room::new(LACE, 74, 0.0));
    b.finer(0.3, |b| {
        // Bars over the kitchen window.
        for i in 0..22 {
            let x = front.x - 0.02 + i as f32 * (front.w + 0.04) / 21.0;
            b.bx(&f, BRONZE, [x - 0.007, front.y - 0.03, 0.055], [x + 0.007, front.y + front.h + 0.03, 0.070], OUT);
        }
        for y in [front.y + 0.08, front.y + front.h - 0.10] {
            b.bx(&f, BRONZE, [front.x - 0.03, y, 0.040], [front.x + front.w + 0.03, y + 0.02, 0.056], ALL);
        }
    });
    // Storm-shutter case and a little rail upstairs.
    b.bx(&f, BRONZE.tint(0x7a6a58), [up.x + up.w + 0.02, up.y - 0.05, 0.0], [up.x + up.w + 0.86, up.y + up.h + 0.05, 0.13], OUT);
    railing(b, &f, up.x - 0.05, up.x + up.w + 0.02, up.y - 0.10, 0.62, 0.24, BRONZE, true);

    // The pent roof between the floors, and the eaves.
    tiled_roof(b, &f, -0.12, w + 0.12, 2.98, 0.78, 0.9, 0.42);
    b.finer(0.6, |b| {
        b.bx(&f, trim, [-0.12, 2.90, 0.0], [w + 0.12, 2.94, 0.74], BOTTOM | FRONT);
        for i in 0..15 {
            let x = -0.05 + i as f32 * (w + 0.06) / 14.0;
            b.bx(&f, trim, [x - 0.02, 2.84, 0.0], [x + 0.02, 2.90, 0.72], ALL - TOP);
        }
    });
    tiled_roof(b, &f, -0.35, w + 0.35, 6.02, 0.62, 4.2, 0.42);
    b.finer(0.6, |b| {
        b.bx(&f, trim, [-0.35, 5.92, -0.05], [w + 0.35, 5.97, 0.58], BOTTOM | FRONT | LEFT | RIGHT);
        for i in 0..16 {
            let x = -0.30 + i as f32 * (w + 0.60) / 15.0;
            b.bx(&f, trim, [x - 0.022, 5.85, 0.0], [x + 0.022, 5.92, 0.56], ALL - TOP);
        }
        // The underside of the roof where it reaches past the end walls.
        for x in [-0.35, w] {
            b.quad(trim, f.at(x + 0.35, 5.96, 0.60), f.at(x, 5.96, 0.60), f.at(x + 0.35, 7.56, -3.25), [[0.0, 0.0], [0.35, 0.0], [0.0, 4.2]]);
            b.quad(trim, f.at(x + 0.35, 7.56, -3.25), f.at(x, 7.56, -3.25), f.at(x + 0.35, 5.96, -d - 0.1), [[0.0, 0.0], [0.35, 0.0], [0.0, 5.5]]);
        }
    });
    // Copper-brown gutters and their pipe.
    let brown = Pen::new(METAL, 0x5a4334).rough(1.2).grime(130);
    for (y, z, over) in [(2.93, 0.86, 0.12), (5.97, 0.70, 0.35)] {
        b.finer(0.5, |b| b.tube(brown, &[f.at(-over, y, z), f.at(w + over, y, z)], 0.052, 10, true));
    }
    b.finer(0.5, |b| {
        b.tube(brown, &[f.at(w - 0.15, 5.93, 0.66), f.at(w - 0.15, 5.72, 0.30), f.at(w - 0.15, 5.60, 0.08), f.at(w - 0.15, 3.42, 0.08)], 0.030, 8, false);
        b.tube(brown, &[f.at(0.12, 2.90, 0.82), f.at(0.12, 2.66, 0.40), f.at(0.12, 2.50, 0.08), f.at(0.12, 0.12, 0.08)], 0.030, 8, false);
    });
    // A lamp by the door.
    b.finer(0.6, |b| {
        b.bx(&f, BRONZE, [4.06, 1.98, 0.0], [4.18, 2.02, 0.12], ALL);
        b.lathe(Pen::new(METAL, 0xffce94).glow(92), f.at(4.12, 1.84, 0.07), UP, &[[0.0, 0.0], [0.045, 0.01], [0.055, 0.07], [0.045, 0.14]], 14);
        b.bx(&f, STEEL, [6.24, 1.25, 0.022], [6.33, 1.37, 0.04], OUT);
    });
    meter(b, &f, 3.55, 1.55);
    b.density = 5.0;
    let tin = Pen::new(SIDING, 0xb7b5a6).rough(1.2).grime(210);
    let sides = |b: &mut Builder, s: Frame| b.wall(&s, tin, d, 0.0, top, &[]);
    sides(b, f.left(d));
    sides(b, f.right(w));
    b.density = 2.0;
    b.wall(&f.back(w, d), wall, w, 0.0, top, &[]);
    // Gables under the ridge.
    let ridge = 6.02 + 4.2 * 0.387 + 0.05;
    for s in [f.left(d), f.right(w)] {
        let rise = ridge - 0.12 - top;
        b.grid(tin, &[0.0, d], &[0.0, rise], |_, _| false, |i, j| {
            let x = if j == 1 { d * 0.5 } else { d * i as f32 };
            (s.at(x, top + rise * j as f32, 0.0), s.n, s.r, [x, rise * j as f32])
        });
    }
    b.bx(&f, trim, [-0.35, top, -d], [w + 0.35, top + 0.02, 0.0], TOP);
    b.quad(Pen::new(METAL, 0x5d6166), f.at(-0.35, ridge, -3.3), f.at(w + 0.35, ridge, -3.3), f.at(-0.35, 6.0, -d - 0.3), [[0.0; 2]; 3]);
}

fn corner_block(b: &mut Builder) {
    let (w, d) = (5.1, 9.0);
    let (gf, fl) = (3.45f32, 2.95f32);
    let h = gf + 3.0 * fl + 0.6;
    let f = east(3.85, -9.33);
    let skin = Pen::new(SIDING, 0x4a5058).grime(90);
    b.density = 11.0;
    let shop = rect(0.45, 0.12, 2.95, 2.62);
    let way = rect(3.75, 0.12, 0.95, 2.2);
    let mut holes = vec![shop, way];
    let wide: Vec<Rect> = (0..3).map(|k| rect(0.7, gf + k as f32 * fl + 0.55, 3.7, 1.75)).collect();
    holes.extend(&wide);
    b.wall(&f, skin, w, 0.0, h, &holes);
    let sash = Sash { depth: 0.16, panes: 3, bar: 0.045, pen: BLACK, reveal: BLACK, sill: None };
    for (k, r) in wide.iter().enumerate() {
        let room = [Room::new(BLIND, 80, 0.8).lamp(0xf3f4ff, 0.82), Room::new(ROOM, 81, 0.0), Room::new(LACE, 84, 0.7).lamp(0xffd9ab, 0.7)][k];
        window(b, &f, *r, &sash, room);
        // A thin steel hood round each window.
        b.finer(0.35, |b| {
            let (x0, y0, x1, y1) = (r.x - 0.02, r.y - 0.02, r.x + r.w + 0.02, r.y + r.h + 0.02);
            b.bx(&f, BLACK, [x0, y1, 0.0], [x1, y1 + 0.02, 0.16], OUT);
            b.bx(&f, BLACK, [x0, y0 - 0.02, 0.0], [x1, y0, 0.16], OUT);
            b.bx(&f, BLACK, [x0 - 0.02, y0 - 0.02, 0.0], [x0, y1 + 0.02, 0.16], OUT);
            b.bx(&f, BLACK, [x1, y0 - 0.02, 0.0], [x1 + 0.02, y1 + 0.02, 0.16], OUT);
        });
    }
    window(b, &f, shop, &Sash { panes: 2, bar: 0.05, ..sash }, Room::new(HALL, 85, 0.9).lamp(0xffe2ba, 0.9));
    door(b, &f, way.x, way.y, way.w, way.h, 0.16, Pen::new(METAL, 0x33363b).rough(1.1), BLACK);
    b.bx(&f, BLACK, [0.25, 2.98, 0.0], [4.85, 3.06, 0.72], ALL - BACK);
    downlight(b, f.at(4.22, 2.98, 0.35), 0xffd9a8, 215);

    // The side on the crossing.
    let s = f.left(d);
    let mut side = vec![];
    for k in 0..3 {
        let y = gf + k as f32 * fl;
        side.push(rect(1.2, y + 0.9, 0.55, 1.4));
        side.push(rect(5.9, y + 0.55, 1.9, 1.75));
    }
    side.push(rect(6.0, 0.9, 2.2, 1.7));
    Block { f, w, d, h }.close(b, skin, skin, BLACK, [&side, &[]]);
    for (i, r) in side.iter().enumerate() {
        let room = if r.w < 1.0 { Room::new(FROSTED, 110 + i as u32, 0.0) } else { Room::pick(110 + i as u32, 0.6) };
        window(b, &s, *r, &Sash { panes: if r.w < 1.0 { 1 } else { 2 }, ..sash }, room);
    }
    drain(b, &s, 8.75, 0.1, h, 0.045, BLACK);
    ac(b, &s, 2.6, LOT, 0.05, IVORY);
    ac(b, &s, 3.6, LOT, 0.05, IVORY);
    duct(b, &s, 3.0, 0.5, 4.6, GREY);
    duct(b, &s, 4.0, 0.5, 7.6, GREY);
    rooftop(b, &f, w, d, h, 9);
}

// West side, from the south.

fn brick_offices(b: &mut Builder) {
    let (w, d) = (10.4, 10.0);
    let (gf, fl) = (3.6f32, 3.3f32);
    let h = gf + 3.0 * fl + 0.95;
    let f = west(-3.9, 24.0);
    let brick = Pen::new(BRICK, 0xb27355).grime(140);
    let band = Pen::new(CONCRETE, 0xd6d0c4).grime(180);
    b.density = 11.0;
    let gate = rect(0.85, 0.10, 4.6, 2.75);
    let entry = rect(6.45, 0.14, 1.9, 2.6);
    let pane = rect(9.0, 1.15, 0.75, 1.45);
    let mut holes = vec![gate, entry, pane];
    let wins: Vec<Rect> = (0..12).map(|i| rect(0.72 + (i % 4) as f32 * 2.36, gf + (i / 4) as f32 * fl + 0.88, 1.88, 1.82)).collect();
    holes.extend(&wins);
    b.wall(&f, brick, w, 0.0, h, &holes);
    let sash = Sash { depth: 0.17, panes: 2, bar: 0.05, pen: BRONZE, reveal: brick, sill: None };
    for (i, r) in wins.iter().enumerate() {
        let lit = [0.0, 0.8, 0.0, 0.0, 0.85, 0.85, 0.0, 0.0, 0.0, 0.0, 0.75, 0.0][i];
        window(b, &f, *r, &sash, Room::new(if i % 5 == 3 { ROOM } else { BLIND }, 130 + i as u32, lit).lamp(0xeef2ff, lit));
        b.finer(0.4, |b| b.bx(&f, band, [r.x - 0.06, r.y - 0.11, -0.12], [r.x + r.w + 0.06, r.y, 0.05], OUT));
    }
    for k in 0..4 {
        let y = gf + k as f32 * fl;
        b.finer(0.6, |b| b.bx(&f, band, [0.0, y - 0.20, 0.0], [w, y, 0.045], FRONT | TOP | BOTTOM | LEFT | RIGHT));
    }
    shutter(b, &f, gate, 0.16, Pen::new(SHUTTER, 0xc9ccca).grime(170), brick);
    window(b, &f, pane, &Sash { panes: 1, ..sash }, Room::new(FROSTED, 150, 0.0));
    let glass_r = rect(0.12, 0.14, 1.66, 2.35);
    let back = porch(b, &f, entry, 1.1, brick, Pen::new(STONE, 0x8f8a84).grime(100), Pen::new(METAL, 0xe9e5dc).rough(2.0), &[glass_r]);
    window(b, &back, glass_r, &Sash { depth: 0.06, bar: 0.06, ..sash }, Room::new(HALL, 151, 0.65).lamp(0xffd9a6, 0.65));
    downlight(b, f.at(7.0, entry.y + entry.h, -0.5), 0xffd9a8, 205);
    downlight(b, f.at(7.8, entry.y + entry.h, -0.5), 0xffd9a8, 205);
    drain(b, &f, 0.24, 0.12, h, 0.05, BRONZE);
    drain(b, &f, 10.12, 0.12, h, 0.05, BRONZE);
    vent(b, &f, 5.85, 2.95, 0.10);
    vent(b, &f, 6.15, 2.95, 0.10);
    let bl = Block { f, w, d, h };
    bl.close(b, brick, brick, BRONZE, [&[], &[]]);
    rooftop(b, &f, w, d, h, 12);
}

fn shop_house(b: &mut Builder) {
    let (w, d) = (6.7, 9.6);
    let (gf, fl) = (3.55f32, 2.85f32);
    let h = gf + 2.0 * fl + 0.75;
    let f = west(-4.05, 13.25);
    let wall = Pen::new(STUCCO, 0xc7cbc6).grime(225);
    let pier = Pen::new(TILE, 0x9fb3ab).grime(170);
    b.density = 12.0;
    let gate = rect(0.45, 0.10, 3.72, 2.42);
    let way = rect(5.62, 0.12, 0.82, 2.0);
    let mut holes = vec![gate, way];
    let wins: Vec<Rect> = (0..4).map(|i| rect(0.65 + (i % 2) as f32 * 3.35, gf + (i / 2) as f32 * fl + 0.80, 1.9, 1.3)).collect();
    b.wall(&f, pier, w, 0.0, 2.78, &holes);
    holes.clear();
    holes.extend(&wins);
    b.wall(&f, wall, w, 2.78, h, &holes);
    let sash = Sash { depth: 0.07, panes: 2, bar: 0.045, pen: ALU, reveal: wall, sill: Some(ALU) };
    let rooms = [Room::new(LACE, 160, 0.72).lamp(0xffd7a4, 0.72), Room::new(DRAPE, 161, 0.0), Room::new(DRAPE, 166, 0.6).lamp(0xffc890, 0.6), Room::new(ROOM, 163, 0.0)];
    for (r, room) in wins.iter().zip(rooms) {
        window(b, &f, *r, &sash, room);
        railing(b, &f, r.x - 0.06, r.x + r.w + 0.06, r.y - 0.16, 0.55, 0.20, ALU, true);
    }
    shutter(b, &f, gate, 0.14, Pen::new(SHUTTER, 0xb9c4bf).grime(210), pier);
    door(b, &f, way.x, way.y, way.w, way.h, 0.08, Pen::new(METAL, 0x6f8078).rough(1.2), pier);
    // The shutter's box, and a sign board with nothing on it.
    b.finer(0.7, |b| {
        b.bx(&f, Pen::new(METAL, 0xc4c9c6).rough(1.3).grime(180), [0.36, 2.52, 0.0], [4.27, 2.76, 0.10], OUT);
        b.bx(&f, Pen::new(METAL, 0x35564c).rough(1.1).grime(150), [0.10, 2.84, 0.0], [w - 0.10, 3.42, 0.09], OUT);
        b.bx(&f, ALU, [0.07, 2.80, 0.0], [w - 0.07, 2.84, 0.105], OUT);
        b.bx(&f, ALU, [0.07, 3.42, 0.0], [w - 0.07, 3.46, 0.105], OUT);
    });
    // The café's lit sign, side-on to the street.
    let y0 = 3.62;
    let side = Frame { o: f.at(6.38, y0, 0.16), r: f.n, n: -f.r };
    b.finer(1.0, |b| {
        let face = Pen::new(SIGN, 0xffffff).glow(30).grime(0);
        b.bx(&side, face, [0.0, 0.0, 0.0], [0.5, 1.5, 0.15], FRONT);
        let other = Frame { o: side.at(0.5, 0.0, 0.0), r: -side.r, n: -side.n };
        b.bx(&other, face, [0.0, 0.0, 0.0], [0.5, 1.5, 0.002], FRONT);
        b.finer(0.5, |b| {
            let trim = BLACK.rough(1.2);
            b.bx(&side, trim, [-0.025, 1.5, -0.01], [0.525, 1.53, 0.16], ALL);
            b.bx(&side, trim, [-0.025, -0.03, -0.01], [0.525, 0.0, 0.16], ALL);
            b.bx(&side, trim, [-0.025, 0.0, -0.01], [0.0, 1.5, 0.16], ALL - TOP - BOTTOM);
            b.bx(&side, trim, [0.5, 0.0, -0.01], [0.525, 1.5, 0.16], ALL - TOP - BOTTOM);
            for y in [0.25, 1.2] {
                b.bx(&side, trim, [-0.17, y, 0.05], [-0.02, y + 0.04, 0.10], ALL);
            }
        });
    });
    vending(b, &f, 4.36);
    for (x, y) in [(2.72, gf + 0.32), (2.72, gf + fl + 0.32)] {
        ac(b, &f, x, y, 0.06, IVORY);
        b.finer(0.3, |b| {
            for dx in [0.12, 0.62] {
                b.bx(&f, STEEL, [x + dx, y - 0.04, 0.0], [x + dx + 0.04, y, 0.38], ALL);
                b.bx(&f, STEEL, [x + dx, y - 0.30, 0.0], [x + dx + 0.04, y - 0.04, 0.03], ALL);
            }
        });
    }
    duct(b, &f, 3.42, gf + 0.95, h - 0.9, IVORY);
    drain(b, &f, 0.14, 0.12, h, 0.045, IVORY);
    meter(b, &f, 4.36 + 1.03, 2.05);

    // The bare flank over the parking lot: tin sheet, pipes, a high window.
    let bl = Block { f, w, d, h };
    let tin = Pen::new(SIDING, 0xaab3b4).rough(1.25).grime(235);
    let high = [rect(2.1, gf + 1.0, 1.2, 0.9), rect(2.1, gf + fl + 1.0, 1.2, 0.9), rect(6.3, 1.3, 0.8, 0.8)];
    bl.close(b, wall, tin, ALU, [&[], &high]);
    let s = f.right(w);
    b.density = 7.0;
    for (i, r) in high.iter().enumerate() {
        window(b, &s, *r, &Sash { reveal: ALU, ..sash }, Room::new(FROSTED, 170 + i as u32, if i == 0 { 0.55 } else { 0.0 }));
    }
    drain(b, &s, 0.35, 0.10, h, 0.05, IVORY);
    ac(b, &s, 3.9, LOT, 0.05, IVORY);
    ac(b, &s, 4.95, LOT, 0.05, IVORY);
    duct(b, &s, 4.35, 0.55, gf + 1.6, IVORY);
    duct(b, &s, 5.4, 0.55, gf + fl + 1.5, IVORY);
    b.finer(0.5, |b| {
        // A gas pipe that wanders along the wall.
        let p = |x: f32, y: f32| s.at(x, y, 0.045);
        b.tube(GREY, &[p(1.2, 0.1), p(1.2, 0.62), p(1.32, 0.74), p(3.3, 0.74), p(3.42, 0.86), p(3.42, 2.6)], 0.018, 7, false);
        b.bx(&s, GREY, [1.35, 0.85, 0.0], [1.62, 1.2, 0.16], OUT);
    });
    rooftop(b, &f, w, d, h, 3);
}

fn white_block(b: &mut Builder) {
    let (w, d) = (6.5, 9.4);
    let (gf, fl) = (3.6f32, 2.9f32);
    let h = gf + 4.0 * fl + 0.8;
    let f = west(-3.9, -2.83);
    let tile = Pen::new(TILE, 0xf4f3ee).grime(170);
    b.density = 11.0;
    let shop = rect(0.55, 0.12, 3.5, 2.72);
    let way = rect(4.55, 0.12, 1.45, 2.35);
    let mut holes = vec![shop, way];
    let wins: Vec<Rect> = (0..8).map(|i| rect(0.75 + (i % 2) as f32 * 3.0, gf + (i / 2) as f32 * fl + 0.85, 1.95, 1.35)).collect();
    holes.extend(&wins);
    b.wall(&f, tile, w, 0.0, h, &holes);
    let sash = Sash { depth: 0.12, panes: 2, bar: 0.045, pen: ALU, reveal: tile, sill: Some(ALU) };
    for (i, r) in wins.iter().enumerate() {
        window(b, &f, *r, &sash, Room::pick(205 + i as u32, 0.5));
        railing(b, &f, r.x - 0.04, r.x + r.w + 0.04, r.y - 0.10, 0.45, 0.14, ALU, true);
        if i % 2 == 0 {
            vent(b, &f, r.x + r.w + 0.42, r.y + 1.0, 0.07);
        }
    }
    window(b, &f, shop, &Sash { panes: 2, bar: 0.06, sill: None, ..sash }, Room::new(BLIND, 215, 0.55).lamp(0xffdcb0, 0.6));
    window(b, &f, way, &Sash { panes: 1, bar: 0.07, sill: None, ..sash }, Room::new(HALL, 216, 0.75).lamp(0xffe0b4, 0.8));
    b.finer(0.6, |b| {
        // A canvas awning over the shop front, rolled halfway out.
        let cloth = Pen::new(METAL, 0x39557a).rough(2.0).grime(190);
        let (x0, x1, y1, y0, z) = (0.35, 4.25, 3.12, 2.72, 0.85);
        b.quad(cloth, f.at(x0, y0, z), f.at(x1, y0, z), f.at(x0, y1, 0.03), [[x0, 0.0], [x1, 0.0], [x0, 0.9]]);
        b.quad(cloth, f.at(x0, y1, 0.02), f.at(x1, y1, 0.02), f.at(x0, y0 - 0.01, z), [[x0, 0.0], [x1, 0.0], [x0, 0.9]]);
        b.bx(&f, cloth, [x0, y0 - 0.20, z - 0.004], [x1, y0, z + 0.004], FRONT | BACK);
        b.finer(0.4, |b| {
            b.bx(&f, ALU, [x0 - 0.02, y0 - 0.02, z - 0.03], [x1 + 0.02, y0 + 0.02, z - 0.006], ALL);
            b.bx(&f, ALU, [x0, y1 - 0.05, 0.0], [x1, y1 + 0.07, 0.09], OUT);
            for x in [x0 + 0.3, x1 - 0.3] {
                b.tube(ALU, &[f.at(x, y1 - 0.32, 0.02), f.at(x, y0 - 0.02, z - 0.03)], 0.012, 6, false);
            }
        });
    });
    let mut side = vec![];
    for k in 0..4 {
        let y = gf + k as f32 * fl;
        side.push(rect(0.9, y + 0.85, 1.6, 1.35));
        side.push(rect(4.4, y + 1.2, 0.6, 0.9));
        side.push(rect(6.6, y + 0.85, 1.6, 1.35));
    }
    side.push(rect(0.8, 0.9, 2.4, 1.7));
    let plain = [rect(5.0, gf + 1.1, 0.6, 0.8), rect(5.0, gf + fl + 1.1, 0.6, 0.8), rect(5.0, gf + 2.0 * fl + 1.1, 0.6, 0.8), rect(5.0, gf + 3.0 * fl + 1.1, 0.6, 0.8)];
    Block { f, w, d, h }.close(b, tile, tile, ALU, [&plain, &side]);
    b.density = 7.0;
    let r_side = f.right(w);
    for (i, r) in side.iter().enumerate() {
        let one = r.w < 1.0;
        let room = if one { Room::new(FROSTED, 230 + i as u32, 0.0) } else { Room::pick(230 + i as u32, 0.5) };
        window(b, &r_side, *r, &Sash { panes: if one { 1 } else { 2 }, ..sash }, room);
    }
    let l_side = f.left(d);
    for (i, r) in plain.iter().enumerate() {
        window(b, &l_side, *r, &Sash { panes: 1, ..sash }, Room::new(FROSTED, 250 + i as u32, if i == 1 { 0.5 } else { 0.0 }));
        vent(b, &l_side, 6.2, r.y + 0.4, 0.07);
    }
    drain(b, &l_side, 9.1, 0.10, h, 0.05, IVORY);
    drain(b, &l_side, 3.6, 0.10, h, 0.05, IVORY);
    drain(b, &r_side, 3.7, 0.10, h, 0.05, IVORY);
    rooftop(b, &f, w, d, h, 15);
}

/// The open lot between the shop-house and the white block.
fn parking(b: &mut Builder) {
    b.density = 9.0;
    let road = Pen::new(ASPHALT, 0xffffff).ground();
    let (x0, x1, z0, z1) = (-13.6, -KERB, -2.6, 6.4);
    b.quad(road, v3(x0, 0.0, z1), v3(x1, 0.0, z1), v3(x0, 0.0, z0), [[x0, -z1], [x1, -z1], [x0, -z0]]);
    // The lots on either side stand a step higher.
    let step = Pen::new(CONCRETE, 0xc9c7c0).grime(200);
    b.quad(step, v3(x0, 0.0, z0), v3(x1, 0.0, z0), v3(x0, LOT, z0), [[x0, 0.0], [x1, 0.0], [x0, LOT]]);
    b.quad(step, v3(x1, 0.0, z1), v3(x0, 0.0, z1), v3(x1, LOT, z1), [[x0, 0.0], [x1, 0.0], [x0, LOT]]);
    let line = Pen::new(CONCRETE, 0xffffff).grime(120).rough(0.8);
    let f = south(0.0, 0.0);
    for i in 0..4 {
        let z = -2.0 + i as f32 * 2.62;
        b.finer(0.5, |b| b.bx(&f, line, [-12.6, 0.0, z - 0.05], [-7.6, 0.004, z + 0.05], TOP));
    }
    for i in 0..3 {
        for k in 0..2 {
            let z = -2.0 + 0.45 + i as f32 * 2.62 + k as f32 * 1.12;
            let c = Pen::new(CONCRETE, 0xd9d7d0).grime(150);
            let g = west(-12.0, z + 0.6);
            b.finer(0.8, |b| {
                // Wheel stops with sloped faces.
                b.quad(c, g.at(0.0, 0.0, 0.17), g.at(0.6, 0.0, 0.17), g.at(0.0, 0.11, 0.12), [[0.0, 0.0], [0.6, 0.0], [0.0, 0.12]]);
                b.quad(c, g.at(0.0, 0.11, 0.12), g.at(0.6, 0.11, 0.12), g.at(0.0, 0.11, 0.05), [[0.0, 0.12], [0.6, 0.12], [0.0, 0.19]]);
                b.quad(c, g.at(0.6, 0.0, 0.0), g.at(0.0, 0.0, 0.0), g.at(0.6, 0.11, 0.05), [[0.0, 0.0], [0.6, 0.0], [0.0, 0.12]]);
                b.bx(&g, c, [0.0, 0.0, 0.03], [0.6, 0.11, 0.14], LEFT | RIGHT);
            });
        }
    }
    // Concrete-block wall along the back.
    let back = west(-13.3, 6.4);
    b.density = 7.0;
    let block = Pen::new(CONCRETE, 0xb9b7b0).grime(230);
    b.finer(0.5, |b| b.bx(&back, block.tint(0x86847e), [0.0, 0.0, -0.12], [9.0, 1.60, -0.006], FRONT | TOP));
    let mut g = Rng::new(8);
    for r in 0..8 {
        for c in 0..23 {
            let x = c as f32 * 0.4 - if r % 2 == 1 { 0.2 } else { 0.0 };
            let (a, e) = (x.max(0.0) + 0.005, (x + 0.4).min(9.0) - 0.005);
            if e - a < 0.05 {
                continue;
            }
            let y = r as f32 * 0.2;
            let t = [0xb9b7b0, 0xb0aea7, 0xc2c0b8, 0xa8a69f][g.below(4) as usize];
            b.finer(0.5, |b| b.bx(&back, block.tint(t).shift(g.f() * 2.0, g.f() * 2.0), [a, y + 0.005, -0.006], [e, y + 0.195, 0.0], FRONT));
        }
    }
    b.finer(0.4, |b| b.bx(&back, block.tint(0xc9c7c0), [-0.02, 1.60, -0.14], [9.02, 1.66, 0.02], ALL));
}

fn furniture(b: &mut Builder) {
    b.density = 10.0;
    let (e, w) = (v3(1.0, 0.0, 0.0), v3(-1.0, 0.0, 0.0));
    let foot = |x: f32, z: f32| v3(x, -0.02, z);
    let p0 = pole(b, foot(3.02, 24.0), w, 0, true);
    let p1 = pole(b, foot(-3.02, 5.9), e, 2, true);
    let p2 = pole(b, foot(3.02, -8.9), w, 1, false);
    let p3 = pole(b, foot(-3.02, -16.2), e, 1, true);
    b.density = 4.0;
    let p4 = pole(b, foot(-3.02, -34.0), e, 1, true);
    let p5 = pole(b, foot(3.02, 41.0), w, 1, true);
    let p6 = pole(b, foot(15.0, -9.3), v3(0.0, 0.0, -1.0), 1, false);
    let p7 = pole(b, foot(-16.0, -9.3), v3(0.0, 0.0, -1.0), 0, true);
    string(b, &p5, &p0);
    string(b, &p0, &p1);
    string(b, &p1, &p2);
    string(b, &p1, &p3);
    string(b, &p3, &p4);
    // Along the crossing street.
    let flip = |p: &Pole| Pole { base: p.base, phone: p.phone, low: [p.low[2], p.low[1], p.low[0]], high: [p.high[2], p.high[1], p.high[0]] };
    string(b, &p2, &flip(&p6));
    string(b, &p2, &p7);
    // Service drops to the houses.
    for (from, to, sag) in [
        (p1.low[0], v3(-4.02, 6.9, 7.4), 0.10),
        (p1.low[1], v3(3.98, 7.6, 5.0), 0.35),
        (p1.low[2], v3(4.32, 5.75, 0.8), 0.40),
        (p1.phone[0], v3(4.32, 5.55, 1.6), 0.30),
        (p1.phone[1], v3(3.98, 6.6, 8.5), 0.28),
        (p1.phone[2], v3(-4.02, 5.6, 8.3), 0.08),
        (p2.low[0], v3(3.86, 8.4, -6.5), 0.08),
        (p2.low[1], v3(-3.88, 8.9, -6.0), 0.35),
        (p2.phone[1], v3(-3.88, 6.2, -5.2), 0.30),
        (p2.phone[2], v3(4.32, 5.6, -2.2), 0.12),
        (p0.low[1], v3(-3.88, 8.0, 19.5), 0.32),
        (p0.phone[2], v3(4.02, 6.2, 21.0), 0.10),
    ] {
        cable(b, from, to, sag, 0.006);
    }
    b.density = 10.0;
    mirror(b, foot(-3.05, -9.5), v3(0.62, -0.10, 0.78).norm());
}

/// A plain building for the edges of the view.
struct Plain {
    f: Frame,
    w: f32,
    d: f32,
    floors: i32,
    cols: i32,
    wall: Pen,
    win: [f32; 2],
    /// Balconies across the front.
    balcony: bool,
    seed: u32,
    lit: f32,
    density: f32,
}

impl Plain {
    fn put(&self, b: &mut Builder) {
        let (gf, fl) = (3.4f32, 2.95f32);
        let h = gf + fl * (self.floors - 1) as f32 + 0.8;
        let f = &self.f;
        b.density = self.density;
        let mut g = Rng::new(self.seed);
        let pitch = self.w / self.cols as f32;
        let mut holes = vec![];
        for k in 1..self.floors {
            for c in 0..self.cols {
                let y = gf + (k - 1) as f32 * fl + if self.balcony { 0.10 } else { 0.85 };
                holes.push(rect((c as f32 + 0.5) * pitch - self.win[0] * 0.5, y, self.win[0], self.win[1]));
            }
        }
        let ups = holes.len();
        // Shop fronts and doors at street level.
        let mut x = 0.5;
        while x + 1.2 < self.w - 0.4 {
            let wide = g.range(1.0, 3.4).min(self.w - 0.5 - x);
            holes.push(rect(x, 0.10, wide, 2.45));
            x += wide + g.range(0.4, 1.0);
        }
        b.wall(f, self.wall, self.w, 0.0, h, &holes);
        for (i, r) in holes.iter().enumerate() {
            let seed = self.seed * 53 + i as u32;
            if i < ups {
                plain_window(b, f, *r, 0.11, if self.seed % 3 == 0 { BRONZE } else { ALU }, self.wall, Room::pick(seed, self.lit));
            } else if g.f() < 0.45 {
                let pen = Pen::new(SHUTTER, [0xc3c7c5, 0xa9b4b0, 0xd2cdbf][g.below(3) as usize]).grime(180);
                reveal(b, f, self.wall, *r, 0.14);
                b.bx(f, pen, [r.x, r.y, -0.14], [r.x + r.w, r.y + r.h, -0.13], FRONT);
            } else {
                let level = if g.f() < 0.6 { g.range(0.5, 0.9) } else { 0.0 };
                plain_window(b, f, *r, 0.16, BLACK, self.wall, Room::new(HALL, seed, level));
            }
        }
        if self.balcony {
            for k in 1..self.floors {
                let y = gf + (k - 1) as f32 * fl;
                b.bx(f, self.wall, [0.0, y - 0.16, 0.0], [self.w, y, 1.0], ALL - BACK);
                if (k + self.seed as i32) % 2 == 0 {
                    b.bx(f, self.wall, [0.0, y, 0.90], [self.w, y + 1.05, 1.0], ALL - BOTTOM);
                } else {
                    railing(b, f, 0.02, self.w - 0.02, y, 1.08, 0.95, ALU, self.density > 4.0);
                }
                for c in 0..=self.cols {
                    let x = (c as f32 * pitch).clamp(0.05, self.w - 0.05);
                    b.bx(f, self.wall, [x - 0.05, y, 0.0], [x + 0.05, y + fl - 0.16, 0.92], LEFT | RIGHT | FRONT);
                }
            }
        }
        Block { f: *f, w: self.w, d: self.d, h }.close(b, self.wall, self.wall, ALU, [&[], &[]]);
        if g.f() < 0.8 {
            rooftop(b, f, self.w, self.d, h, self.seed + 100);
        }
        drain(b, f, 0.16, 0.1, h, 0.05, IVORY);
    }
}

/// Everything past the seven buildings.
fn beyond(b: &mut Builder) {
    let t = |l: u8, c: u32| Pen::new(l, c).grime(180);
    let list = [
        // North of the crossing, west side then east.
        (west(-3.9, -15.4), 8.6, 9.0, 3, 3, t(STUCCO, 0xd8d0bf), [1.9, 1.35], false, 0.5, 6.0),
        (west(-4.1, -24.3), 11.0, 10.0, 6, 3, t(TILE, 0xc9b79c), [2.4, 2.0], true, 0.6, 4.5),
        (west(-3.8, -35.6), 9.5, 9.0, 3, 3, t(SIDING, 0x9aa3a6), [1.7, 1.2], false, 0.4, 3.0),
        (west(-4.0, -45.4), 9.5, 9.0, 5, 3, t(TILE, 0xdedad0), [1.9, 1.4], false, 0.5, 2.5),
        (east(4.0, -25.2), 9.6, 9.0, 4, 3, t(BRICK, 0xa98a70), [2.0, 1.5], false, 0.5, 6.0),
        (east(3.9, -34.9), 9.4, 10.0, 7, 3, t(TILE, 0xe6e2d8), [2.2, 2.0], true, 0.6, 4.5),
        (east(4.1, -44.6), 9.4, 9.0, 3, 3, t(STUCCO, 0xc9c0ae), [1.8, 1.2], false, 0.4, 3.0),
        (east(4.0, -55.0), 10.0, 9.0, 4, 3, t(SIDING, 0x6d7378), [1.8, 1.4], false, 0.5, 2.5),
        // The end of the street.
        (south(-7.5, -58.0), 15.0, 9.0, 2, 5, t(STUCCO, 0xe0d9c8), [1.8, 1.2], false, 0.5, 2.5),
        // Behind the start.
        (west(-4.0, 34.3), 10.0, 9.0, 3, 3, t(STUCCO, 0xd3cdbd), [1.9, 1.35], false, 0.5, 4.0),
        (west(-4.0, 46.0), 11.4, 9.0, 5, 4, t(TILE, 0xb99f86), [1.9, 1.5], false, 0.5, 2.5),
        (east(4.0, 24.4), 10.5, 9.0, 4, 3, t(TILE, 0xd9d5ca), [2.1, 2.0], true, 0.5, 4.0),
        (east(4.0, 35.2), 11.0, 9.0, 3, 4, t(BRICK, 0x9c7a62), [1.8, 1.4], false, 0.5, 2.5),
        (north(8.0, 48.0), 16.0, 9.0, 4, 5, t(STUCCO, 0xd6d2c6), [1.9, 1.4], false, 0.5, 2.0),
        // Along the crossing street.
        (north(23.0, -9.2), 9.4, 9.0, 3, 3, t(STUCCO, 0xcfc8b6), [1.9, 1.3], false, 0.5, 3.0),
        (north(-13.6, -9.2), 10.0, 6.4, 3, 3, t(TILE, 0xbfae98), [1.9, 1.3], false, 0.5, 3.0),
        (south(13.2, -15.3), 10.0, 9.0, 4, 3, t(TILE, 0xe2ded2), [2.0, 1.5], false, 0.5, 3.0),
        (south(-23.4, -15.3), 10.2, 9.0, 3, 3, t(SIDING, 0x858d91), [1.9, 1.3], false, 0.5, 3.0),
        (west(-24.0, -4.0), 16.0, 9.0, 4, 5, t(STUCCO, 0xd9d3c4), [1.8, 1.4], false, 0.5, 2.0),
        (east(24.0, -20.0), 16.0, 9.0, 5, 5, t(TILE, 0xcabca6), [1.8, 1.4], false, 0.5, 2.0),
        // Behind the parking lot.
        (west(-14.2, 9.0), 12.5, 8.0, 2, 4, t(STUCCO, 0xddd6c6), [2.0, 1.5], false, 0.5, 4.5),
    ];
    for (i, (f, w, d, floors, cols, wall, win, balcony, lit, density)) in list.into_iter().enumerate() {
        Plain { f, w, d, floors, cols, wall, win, balcony, seed: 3 + i as u32 * 7, lit, density }.put(b);
        if i % 3 == 2 {
            b.chunk();
        }
    }
    // Taller blocks further off, for the skyline.
    b.chunk();
    for (i, (x, z, w, d, h, c)) in [
        (-31.0, 14.0, 15.0, 14.0, 31.0, 0xb9b6ad),
        (-26.0, -44.0, 12.0, 12.0, 38.0, 0x9fa6aa),
        (17.0, -52.0, 13.0, 12.0, 34.0, 0xc7bda9),
        (22.0, 6.0, 14.0, 12.0, 27.0, 0xb3aa9a),
        (18.0, 40.0, 14.0, 12.0, 33.0, 0xc2beb4),
        (-30.0, -88.0, 14.0, 12.0, 30.0, 0xa7aeb2),
        (9.5, -112.0, 16.0, 12.0, 36.0, 0xbab3a6),
        (-20.0, 62.0, 16.0, 12.0, 36.0, 0xb5b1a8),
    ]
    .into_iter()
    .enumerate()
    {
        b.density = 0.7;
        let wall = Pen::new(TILE, c).grime(120);
        for (k, (f, w)) in [(south(x, z + d), w), (north(x + w, z), w), (west(x + w, z + d), d), (east(x, z), d)].into_iter().enumerate() {
            let cols = libm::floorf(w / 3.0) as i32;
            let rows = libm::floorf((h - 2.0) / 3.1) as i32;
            let pitch = w / cols as f32;
            let mut holes = vec![];
            for r in 0..rows {
                for q in 0..cols {
                    holes.push(rect((q as f32 + 0.5) * pitch - 1.0, 1.6 + r as f32 * 3.1, 2.0, 1.5));
                }
            }
            b.wall(&f, wall, w, 0.0, h, &holes);
            for (j, r) in holes.iter().enumerate() {
                let s = (i * 97 + k * 31 + j) as u32;
                b.finer(0.5, |b| reveal(b, &f, wall, *r, 0.2));
                glass_far(b, &f, *r, Room::pick(s, 0.4));
            }
        }
        b.bx(&south(x, z + d), wall, [0.0, h - 0.01, -d], [w, h, 0.0], TOP);
        b.bx(&south(x, z + d), Pen::new(STUCCO, 0xc9c6bd), [w * 0.3, h, -d * 0.7], [w * 0.7, h + 3.0, -d * 0.3], ALL - BOTTOM);
        if i % 4 == 3 {
            b.chunk();
        }
    }
}

fn glass_far(b: &mut Builder, f: &Frame, r: Rect, room: Room) {
    let pen = Pen {
        kind: Kind::Glass,
        layer: if room.kind == ROOM { DRAPE } else { room.kind },
        rough: (r.w / 0.05) as u8,
        glow: (r.h / 0.05) as u8,
        grime: room.seed,
        tint: room.light,
        shift: [-r.x, -r.y],
    };
    b.quad(pen, f.at(r.x, r.y, -0.2), f.at(r.x + r.w, r.y, -0.2), f.at(r.x, r.y + r.h, -0.2), [[r.x, r.y], [r.x + r.w, r.y], [r.x, r.y + r.h]]);
}
