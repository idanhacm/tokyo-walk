//! Opens light.bin: the light, shadows, skies and haze traced by `bake`.

use scene::math::*;
use scene::mesh::{Mesh, ATLAS_WIDTH};
use scene::pack::*;

struct Plane {
    at: usize,
    packed: usize,
    raw: usize,
}

pub struct Pack {
    data: Vec<u8>,
    planes: Vec<Plane>,
    pub moments: [Moment; 3],
}

impl Pack {
    pub fn open(data: Vec<u8>, mesh: &Mesh) -> Result<Pack, String> {
        let word = |i: usize| u32::from_le_bytes(data[i * 4..i * 4 + 4].try_into().unwrap());
        if data.len() < 16 || word(0) != MAGIC {
            return Err("this is not a light file".into());
        }
        if word(1) != mesh.hash() || word(2) != mesh.atlas_height {
            return Err("the light was traced for another version of the street: run `bake light`".into());
        }
        let count = word(3) as usize;
        let moments = [0, 1, 2].map(|t| {
            let w: Vec<f32> = (0..Moment::WORDS).map(|i| f32::from_bits(word(4 + t * Moment::WORDS + i))).collect();
            Moment::from_words(&w)
        });
        let table = 4 + 3 * Moment::WORDS;
        let mut at = (table + count * 2) * 4;
        let planes = (0..count)
            .map(|i| {
                let p = Plane { at, raw: word(table + i * 2) as usize, packed: word(table + i * 2 + 1) as usize };
                at += p.packed;
                p
            })
            .collect();
        if at != data.len() {
            return Err("the light file is cut short".into());
        }
        Ok(Pack { data, planes, moments })
    }

    fn plane(&self, i: usize) -> Vec<u8> {
        let p = &self.planes[i];
        miniz_oxide::inflate::decompress_to_vec_with_limit(&self.data[p.at..p.at + p.packed], p.raw).expect("a damaged light file")
    }

    /// One byte of each pixel of a picture laid out like the light atlas.
    fn spread(&self, m: &Mesh, plane: usize, scale: usize, step: usize, offset: usize, out: &mut [u8]) {
        let w = ATLAS_WIDTH as usize * scale;
        decode_atlas(m, scale, &self.plane(plane), |x, y, row| {
            let at = (y * w + x) * step + offset;
            out[at..].iter_mut().step_by(step).zip(row).for_each(|(o, v)| *o = *v);
        });
    }

    /// Light falling on every surface.
    pub fn light(&self, m: &Mesh, t: usize) -> Vec<u32> {
        let n = (ATLAS_WIDTH * m.atlas_height) as usize;
        let mut raw = vec![0u8; n * 3];
        for c in 0..3 {
            self.spread(m, t * 8 + c, 1, 3, c, &mut raw);
        }
        let bright: Vec<f32> = (0..256).map(|i| stretch(i as f32 / 255.0, self.moments[t].light)).collect();
        raw.chunks_exact(3).map(|c| rgb9e5(join(bright[c[0] as usize], c[1] as f32 / 255.0, c[2] as f32 / 255.0))).collect()
    }

    /// Where the light leans from, dirt, openness.
    pub fn lean(&self, m: &Mesh, t: usize) -> Vec<u8> {
        let mut out = vec![0u8; (ATLAS_WIDTH * m.atlas_height * 4) as usize];
        for (c, plane) in [t * 8 + 3, t * 8 + 4, 24, 25].into_iter().enumerate() {
            self.spread(m, plane, 1, 4, c, &mut out);
        }
        out
    }

    /// The share of the sun each point sees. There is none at night.
    pub fn shadow(&self, m: &Mesh, t: usize) -> Vec<u8> {
        let mut out = vec![0u8; ATLAS_WIDTH as usize * m.atlas_height as usize * SUN_SCALE * SUN_SCALE];
        self.spread(m, 26 + t, SUN_SCALE, 1, 0, &mut out);
        out.iter_mut().for_each(|v| *v *= 17);
        out
    }

    pub fn sky(&self, t: usize) -> Vec<u32> {
        let (w, h) = (SKY[0] / 2, SKY[1] / 2);
        let bright = decode_deep(&self.plane(t * 8 + 5), SKY[0]);
        let [red, blue] = [6, 7].map(|c| decode_deep(&self.plane(t * 8 + c), w));
        let scale: Vec<f32> = (0..2048).map(|i| stretch(i as f32 / 2047.0, self.moments[t].sky)).collect();
        (0..bright.len())
            .map(|i| {
                let share = |c: &[i32]| halfway(c, w, h, i % SKY[0], i / SKY[0]) / 511.0;
                rgb9e5(join(scale[bright[i] as usize], share(&red), share(&blue)))
            })
            .collect()
    }

    /// Light in the air itself: the share of the sun by day, lamps by night.
    pub fn air(&self, t: usize) -> Vec<u32> {
        let get = |i: usize| decode_deep(&self.plane(i), AIR[0]);
        if t < 2 {
            return get(28 + t).iter().map(|v| rgb9e5(V3::splat(*v as f32 / 255.0))).collect();
        }
        let [s, r, b] = [30, 31, 32].map(get);
        (0..s.len())
            .map(|i| rgb9e5(join(stretch(s[i] as f32 / 255.0, self.moments[2].air), r[i] as f32 / 255.0, b[i] as f32 / 255.0) * (0.25 / PI)))
            .collect()
    }
}
