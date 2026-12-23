//! Writes everything the browser needs into light.bin.

use crate::light::{Atlas, Volume, World};
use rayon::prelude::*;
use scene::mesh::ATLAS_WIDTH;
use scene::pack::*;

fn span(values: impl Iterator<Item = f32>, depth: f32) -> [f32; 2] {
    let top = values.fold(1e-6f32, f32::max);
    let hi = libm::log2f(top) + 0.01;
    [hi - depth, hi]
}

fn byte(t: f32) -> u8 {
    (t.clamp(0.0, 1.0) * 255.0 + 0.5) as u8
}

pub fn write(path: &str, world: &World, atlas: &Atlas, suns: &[Vec<u8>; 2], air: &Volume) {
    let m = &world.mesh;
    let w = ATLAS_WIDTH as usize;
    let mut moments = vec![];
    let mut planes: Vec<(String, Vec<u8>)> = vec![];
    for t in 0..3 {
        let s = &world.skies[t];
        let light = &atlas.light[t];
        // Lamps can be blinding right at the bulb; the scale stops short of that.
        let mut all: Vec<f32> = light.iter().map(|c| c.x + c.y + c.z).filter(|s| *s > 0.0).collect();
        all.sort_by(f32::total_cmp);
        let top = all[(all.len() as f64 * 0.9995) as usize];
        let light_span = span([top].into_iter(), 11.0);
        let sky_span = span(s.px.iter().map(|c| c.x + c.y + c.z), 9.0);
        let air_span = span(air.lamp.iter().map(|c| c.x + c.y + c.z), 9.0);
        moments.push(Moment { sun: s.sun.arr(), sun_light: s.sun_light.arr(), sky_mean: s.mean.arr(), light: light_span, sky: sky_span, air: air_span });
        let parts: Vec<(f32, f32, f32)> = light.par_iter().map(|c| split(*c)).collect();
        let lean = |v: f32| byte(libm::roundf((v / LEAN * 0.5 + 0.5).clamp(0.0, 1.0) * 63.0) / 63.0);
        planes.push((format!("light {t} brightness"), encode_atlas(m, 1, |x, y| byte(squeeze(parts[y * w + x].0, light_span)))));
        planes.push((format!("light {t} red"), encode_atlas(m, 1, |x, y| byte(parts[y * w + x].1))));
        planes.push((format!("light {t} blue"), encode_atlas(m, 1, |x, y| byte(parts[y * w + x].2))));
        planes.push((format!("light {t} lean x"), encode_atlas(m, 1, |x, y| lean(atlas.lean[t][y * w + x][0]))));
        planes.push((format!("light {t} lean y"), encode_atlas(m, 1, |x, y| lean(atlas.lean[t][y * w + x][1]))));
        let bright = s.px.par_iter().map(|c| (squeeze(c.x + c.y + c.z, sky_span) * 2047.0 + 0.5) as i32).collect::<Vec<i32>>();
        planes.push((format!("sky {t} brightness"), encode_deep(&bright, SKY[0])));
        let half = SKY[0] / 2;
        let colours: Vec<(f32, f32, f32)> = (0..half * SKY[1] / 2)
            .map(|k| {
                let q = k / half * 2 * SKY[0] + k % half * 2;
                split(s.px[q] + s.px[q + 1] + s.px[q + SKY[0]] + s.px[q + SKY[0] + 1])
            })
            .collect();
        planes.push((format!("sky {t} red"), encode_deep(&colours.iter().map(|p| (p.1 * 511.0 + 0.5) as i32).collect::<Vec<i32>>(), half)));
        planes.push((format!("sky {t} blue"), encode_deep(&colours.iter().map(|p| (p.2 * 511.0 + 0.5) as i32).collect::<Vec<i32>>(), half)));
    }
    let steps = |v: f32| byte(libm::roundf(v * 31.0) / 31.0);
    planes.push(("dirt".into(), encode_atlas(m, 1, |x, y| steps(atlas.dirt[y * w + x]))));
    planes.push(("open".into(), encode_atlas(m, 1, |x, y| steps(atlas.open[y * w + x]))));
    for (t, s) in suns.iter().enumerate() {
        planes.push((format!("sun {t}"), encode_atlas(m, SUN_SCALE, |x, y| s[y * w * SUN_SCALE + x] / 17)));
    }
    let row = AIR[0];
    let flat = |f: &dyn Fn(usize) -> f32| encode_deep(&(0..air.lamp.len()).map(|i| (f(i) * 255.0 + 0.5) as i32).collect::<Vec<i32>>(), row);
    planes.push(("air day".into(), flat(&|i| air.sun[0][i])));
    planes.push(("air golden".into(), flat(&|i| air.sun[1][i])));
    let lamp: Vec<(f32, f32, f32)> = air.lamp.iter().map(|c| split(*c)).collect();
    planes.push(("air lamps".into(), flat(&|i| squeeze(lamp[i].0, moments[2].air))));
    planes.push(("air red".into(), flat(&|i| lamp[i].1)));
    planes.push(("air blue".into(), flat(&|i| lamp[i].2)));

    let packed: Vec<Vec<u8>> = planes.par_iter().map(|(_, p)| miniz_oxide::deflate::compress_to_vec(p, 9)).collect();
    let mut out: Vec<u8> = vec![];
    for v in [MAGIC, m.hash(), m.atlas_height, planes.len() as u32] {
        out.extend(v.to_le_bytes());
    }
    for k in &moments {
        k.words().iter().for_each(|f| out.extend(f.to_le_bytes()));
    }
    for (p, c) in planes.iter().zip(&packed) {
        out.extend((p.1.len() as u32).to_le_bytes());
        out.extend((c.len() as u32).to_le_bytes());
    }
    for ((name, raw), c) in planes.iter().zip(&packed) {
        eprintln!("  {name}: {} KB from {} KB", c.len() / 1024, raw.len() / 1024);
        out.extend(c);
    }
    std::fs::write(path, &out).unwrap();
    eprintln!("{path}: {} KB", out.len() / 1024);
}
