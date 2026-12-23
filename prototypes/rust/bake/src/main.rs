//! Lights the street ahead of time.
//!
//!     cargo run --release -p bake -- light [samples]
//!     cargo run --release -p bake -- photo out.png x z yaw pitch day|golden|night [width height samples exposure]
//!     cargo run --release -p bake -- sky folder [exposure]

mod bvh;
mod camera;
mod file;
mod light;
mod sky;

use scene::math::*;
use std::time::Instant;

pub fn save_png(path: &str, w: usize, h: usize, rgb: &[u8]) {
    let file = std::fs::File::create(path).unwrap();
    let mut e = png::Encoder::new(std::io::BufWriter::new(file), w as u32, h as u32);
    e.set_color(png::ColorType::Rgb);
    e.set_depth(png::BitDepth::Eight);
    e.set_compression(png::Compression::Fast);
    e.write_header().unwrap().write_image_data(rgb).unwrap();
}

fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let num = |i: usize, d: f32| args.get(i).and_then(|s| s.parse().ok()).unwrap_or(d);
    let clock = Instant::now();
    let mesh = scene::city::build();
    let texels: u64 = mesh.patches.iter().map(|p| p.w as u64 * p.h as u64).sum();
    eprintln!(
        "{} vertices, {} triangles, {} patches, atlas 1024 x {} ({:.0}% used)",
        mesh.verts.len(),
        mesh.index.len() / 3,
        mesh.patches.len(),
        mesh.atlas_height,
        texels as f64 / 10.24 / mesh.atlas_height as f64
    );
    let skies = sky::all();
    eprintln!("skies {:?}", clock.elapsed());
    for (t, s) in sky::TIMES.iter().zip(&skies) {
        eprintln!("  {}: sun {:?} mean sky {:?}", t.name, s.sun_light, s.mean);
    }
    match args.first().map(|s| s.as_str()) {
        Some("sky") => {
            for (t, s) in sky::TIMES.iter().zip(&skies) {
                let k = num(2, 0.5);
                let rgb: Vec<u8> = (0..sky::HEIGHT)
                    .rev()
                    .flat_map(|y| (0..sky::WIDTH).map(move |x| (x, y)))
                    .flat_map(|(x, y)| {
                        let c = camera::film(s.px[y * sky::WIDTH + x] * k);
                        [to_srgb(c.x), to_srgb(c.y), to_srgb(c.z)]
                    })
                    .collect();
                save_png(&format!("{}/sky-{}.png", args[1], t.name), sky::WIDTH, sky::HEIGHT, &rgb);
            }
        }
        Some("photo") => {
            let res = 1024;
            let world = light::World::new(mesh, skies, light::materials(res), res);
            eprintln!("world {:?}, {} lamp triangles", clock.elapsed(), world.lamp_count());
            let time = args.get(6).map_or(0, |t| sky::TIMES.iter().position(|x| x.name == t).unwrap());
            let v = camera::View { eye: v3(num(2, 0.55), 1.62, num(3, 20.5)), yaw: num(4, 0.0), pitch: num(5, 0.0), fov: 58.0 };
            let (w, h, spp) = (num(7, 960.0) as usize, num(8, 540.0) as usize, num(9, 24.0) as u32);
            let rgb = world.photo(&v, time, w, h, spp, num(10, [0.30, 0.55, 0.60][time]), res);
            save_png(&args[1], w, h, &rgb);
            eprintln!("photo {:?}", clock.elapsed());
        }
        Some("light") => {
            let spp = num(1, 192.0) as u32;
            let mut world = light::World::new(mesh, skies, light::materials(512), 512);
            eprintln!("world {:?}, {} lamp triangles", clock.elapsed(), world.lamp_count());
            let atlas = world.atlas(spp);
            eprintln!("light {:?}", clock.elapsed());
            let suns = [light::DAY, light::GOLDEN].map(|t| world.sun_map(t, scene::pack::SUN_SCALE));
            eprintln!("shadows {:?}", clock.elapsed());
            let air = world.volume(scene::pack::AIR);
            eprintln!("air {:?}", clock.elapsed());
            let path = concat!(env!("CARGO_MANIFEST_DIR"), "/../light.bin");
            file::write(path, &world, &atlas, &suns, &air);
            eprintln!("done {:?}", clock.elapsed());
        }
        _ => eprintln!("say light, photo or sky"),
    }
}
