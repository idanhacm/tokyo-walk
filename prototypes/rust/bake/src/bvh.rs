//! An eight-wide bounding volume hierarchy. The inner loops work on fixed
//! arrays of eight, which the compiler turns into vector instructions.

use scene::math::*;

const WIDE: usize = 8;
const LEAF: u32 = 0x8000_0000;
const NONE: u32 = u32::MAX;

#[repr(C, align(32))]
struct Node {
    lo: [[f32; WIDE]; 3],
    hi: [[f32; WIDE]; 3],
    /// An inner node, or `LEAF | first block << 3 | blocks`.
    child: [u32; WIDE],
}

/// Four triangles, stored by component.
#[repr(C, align(16))]
#[derive(Clone, Copy)]
struct Block {
    v: [[f32; 4]; 3],
    e: [[f32; 4]; 3],
    f: [[f32; 4]; 3],
    id: [u32; 4],
}

pub struct Bvh {
    nodes: Vec<Node>,
    blocks: Vec<Block>,
}

#[derive(Clone, Copy)]
pub struct Hit {
    pub t: f32,
    pub tri: u32,
    pub u: f32,
    pub v: f32,
}

#[derive(Clone, Copy)]
struct Aabb {
    lo: V3,
    hi: V3,
}

impl Aabb {
    const EMPTY: Aabb = Aabb { lo: v3(f32::MAX, f32::MAX, f32::MAX), hi: v3(f32::MIN, f32::MIN, f32::MIN) };
    fn add(&mut self, o: &Aabb) {
        self.lo = self.lo.min(o.lo);
        self.hi = self.hi.max(o.hi);
    }
    fn area(&self) -> f32 {
        let d = self.hi - self.lo;
        if d.x < 0.0 {
            0.0
        } else {
            d.x * d.y + d.y * d.z + d.z * d.x
        }
    }
}

struct Two {
    bounds: Aabb,
    /// Children, or a range of triangles when `right` is `NONE`.
    left: u32,
    right: u32,
    count: u32,
}

impl Bvh {
    pub fn new(tris: &[[V3; 3]]) -> Bvh {
        let boxes: Vec<Aabb> = tris
            .iter()
            .map(|t| Aabb { lo: t[0].min(t[1]).min(t[2]), hi: t[0].max(t[1]).max(t[2]) })
            .collect();
        let mids: Vec<[f32; 3]> = boxes.iter().map(|b| ((b.lo + b.hi) * 0.5).arr()).collect();
        let mut order: Vec<u32> = (0..tris.len() as u32).collect();
        let mut two = vec![];
        split(&boxes, &mids, &mut order, 0, &mut two);
        let mut out = Bvh { nodes: vec![], blocks: vec![] };
        out.widen(&two, 0, tris, &order);
        out
    }

    fn widen(&mut self, two: &[Two], at: usize, tris: &[[V3; 3]], order: &[u32]) -> u32 {
        // Open the biggest boxes until eight are side by side.
        let mut kids = vec![at];
        while kids.len() < WIDE {
            let Some(k) = (0..kids.len())
                .filter(|&k| two[kids[k]].right != NONE)
                .max_by(|&a, &b| two[kids[a]].bounds.area().total_cmp(&two[kids[b]].bounds.area()))
            else {
                break;
            };
            let n = &two[kids[k]];
            kids[k] = n.left as usize;
            kids.push(n.right as usize);
        }
        let me = self.nodes.len();
        self.nodes.push(Node { lo: [[f32::MAX; 8]; 3], hi: [[f32::MIN; 8]; 3], child: [NONE; 8] });
        for (k, &kid) in kids.iter().enumerate() {
            let n = &two[kid];
            let child = if n.right == NONE {
                let first = self.blocks.len() as u32;
                let ids = &order[n.left as usize..][..n.count as usize];
                for group in ids.chunks(4) {
                    let mut b = Block { v: [[0.0; 4]; 3], e: [[0.0; 4]; 3], f: [[0.0; 4]; 3], id: [NONE; 4] };
                    for (i, &id) in group.iter().enumerate() {
                        let t = tris[id as usize];
                        let (v, e, f) = (t[0].arr(), (t[1] - t[0]).arr(), (t[2] - t[0]).arr());
                        for a in 0..3 {
                            b.v[a][i] = v[a];
                            b.e[a][i] = e[a];
                            b.f[a][i] = f[a];
                        }
                        b.id[i] = id;
                    }
                    self.blocks.push(b);
                }
                LEAF | first << 3 | (self.blocks.len() as u32 - first)
            } else {
                self.widen(two, kid, tris, order)
            };
            let node = &mut self.nodes[me];
            let (lo, hi) = (n.bounds.lo.arr(), n.bounds.hi.arr());
            for a in 0..3 {
                node.lo[a][k] = lo[a] - 1e-4;
                node.hi[a][k] = hi[a] + 1e-4;
            }
            node.child[k] = child;
        }
        me as u32
    }

    pub fn trace(&self, o: V3, d: V3, tmin: f32, tmax: f32) -> Option<Hit> {
        let mut hit = Hit { t: tmax, tri: NONE, u: 0.0, v: 0.0 };
        self.walk::<false>(o, d, tmin, &mut hit);
        (hit.tri != NONE).then_some(hit)
    }

    pub fn blocked(&self, o: V3, d: V3, tmin: f32, tmax: f32) -> bool {
        let mut hit = Hit { t: tmax, tri: NONE, u: 0.0, v: 0.0 };
        self.walk::<true>(o, d, tmin, &mut hit);
        hit.tri != NONE
    }

    #[inline(always)]
    fn walk<const ANY: bool>(&self, o: V3, d: V3, tmin: f32, hit: &mut Hit) {
        let safe = |a: f32| 1.0 / if a.abs() < 1e-9 { 1e-9f32.copysign(a) } else { a };
        let inv = [safe(d.x), safe(d.y), safe(d.z)];
        let org = o.arr();
        let mut stack = [(0u32, 0.0f32); 96];
        let mut top = 1;
        while top > 0 {
            top -= 1;
            let (at, near) = stack[top];
            if near > hit.t {
                continue;
            }
            if at & LEAF != 0 {
                let (first, n) = ((at & !LEAF) >> 3, at & 7);
                for b in &self.blocks[first as usize..(first + n) as usize] {
                    b.test(o, d, tmin, hit);
                }
                if ANY && hit.tri != NONE {
                    return;
                }
                continue;
            }
            let n = &self.nodes[at as usize];
            let (mut t0, mut t1) = ([tmin; WIDE], [hit.t; WIDE]);
            for a in 0..3 {
                // Picking near and far planes by sign keeps the loop branch-free.
                let (p, q) = if inv[a] >= 0.0 { (&n.lo[a], &n.hi[a]) } else { (&n.hi[a], &n.lo[a]) };
                for k in 0..WIDE {
                    let (x, y) = ((p[k] - org[a]) * inv[a], (q[k] - org[a]) * inv[a]);
                    t0[k] = if x > t0[k] { x } else { t0[k] };
                    t1[k] = if y < t1[k] { y } else { t1[k] };
                }
            }
            let base = top;
            for k in 0..WIDE {
                if t0[k] <= t1[k] && n.child[k] != NONE {
                    // Nearest child ends up on top of the stack.
                    let mut i = top;
                    if !ANY {
                        while i > base && stack[i - 1].1 < t0[k] {
                            stack[i] = stack[i - 1];
                            i -= 1;
                        }
                    }
                    stack[i] = (n.child[k], t0[k]);
                    top += 1;
                }
            }
        }
    }
}

impl Block {
    #[inline(always)]
    fn test(&self, o: V3, d: V3, tmin: f32, hit: &mut Hit) {
        let (mut t, mut u, mut v, mut ok) = ([0.0f32; 4], [0.0f32; 4], [0.0f32; 4], [false; 4]);
        for i in 0..4 {
            let (ex, ey, ez) = (self.e[0][i], self.e[1][i], self.e[2][i]);
            let (fx, fy, fz) = (self.f[0][i], self.f[1][i], self.f[2][i]);
            let (px, py, pz) = (d.y * fz - d.z * fy, d.z * fx - d.x * fz, d.x * fy - d.y * fx);
            let det = ex * px + ey * py + ez * pz;
            let inv = 1.0 / det;
            let (sx, sy, sz) = (o.x - self.v[0][i], o.y - self.v[1][i], o.z - self.v[2][i]);
            let (qx, qy, qz) = (sy * ez - sz * ey, sz * ex - sx * ez, sx * ey - sy * ex);
            u[i] = (sx * px + sy * py + sz * pz) * inv;
            v[i] = (d.x * qx + d.y * qy + d.z * qz) * inv;
            t[i] = (fx * qx + fy * qy + fz * qz) * inv;
            ok[i] = (det != 0.0) & (u[i] >= 0.0) & (v[i] >= 0.0) & (u[i] + v[i] <= 1.0) & (t[i] > tmin);
        }
        for i in 0..4 {
            if ok[i] && t[i] < hit.t && self.id[i] != NONE {
                *hit = Hit { t: t[i], tri: self.id[i], u: u[i], v: v[i] };
            }
        }
    }
}

fn split(boxes: &[Aabb], mids: &[[f32; 3]], order: &mut [u32], first: u32, out: &mut Vec<Two>) -> u32 {
    let (mut bounds, mut centre) = (Aabb::EMPTY, Aabb::EMPTY);
    for &i in order.iter() {
        bounds.add(&boxes[i as usize]);
        let m: V3 = mids[i as usize].into();
        centre.add(&Aabb { lo: m, hi: m });
    }
    let me = out.len();
    let n = order.len();
    out.push(Two { bounds, left: first, right: NONE, count: n as u32 });
    if n <= 4 {
        return me as u32;
    }
    const BINS: usize = 24;
    let (lo, hi) = (centre.lo.arr(), centre.hi.arr());
    let (mut best, mut cut) = (f32::MAX, None);
    for a in 0..3 {
        let span = hi[a] - lo[a];
        if span < 1e-6 {
            continue;
        }
        let k = BINS as f32 / span;
        let mut bins = [(Aabb::EMPTY, 0u32); BINS];
        for &i in order.iter() {
            let b = (((mids[i as usize][a] - lo[a]) * k) as usize).min(BINS - 1);
            bins[b].0.add(&boxes[i as usize]);
            bins[b].1 += 1;
        }
        let mut right = [0.0f32; BINS];
        let (mut acc, mut count) = (Aabb::EMPTY, 0);
        for b in (1..BINS).rev() {
            acc.add(&bins[b].0);
            count += bins[b].1;
            right[b] = acc.area() * count as f32;
        }
        let (mut acc, mut count) = (Aabb::EMPTY, 0);
        for b in 0..BINS - 1 {
            acc.add(&bins[b].0);
            count += bins[b].1;
            let cost = acc.area() * count as f32 + right[b + 1];
            if count > 0 && count < n as u32 && cost < best {
                best = cost;
                cut = Some((a, lo[a], k, b));
            }
        }
    }
    if n <= 12 && best >= bounds.area() * n as f32 {
        return me as u32;
    }
    let mut mid = n / 2;
    if let Some((a, lo, k, b)) = cut {
        let mut i = 0;
        let mut j = n;
        while i < j {
            if (((mids[order[i] as usize][a] - lo) * k) as usize).min(BINS - 1) <= b {
                i += 1;
            } else {
                j -= 1;
                order.swap(i, j);
            }
        }
        mid = i;
    } else if n <= 24 {
        return me as u32;
    }
    let (l, r) = order.split_at_mut(mid);
    let left = split(boxes, mids, l, first, out);
    let right = split(boxes, mids, r, first + mid as u32, out);
    out[me].left = left;
    out[me].right = right;
    out[me].count = 0;
    me as u32
}
