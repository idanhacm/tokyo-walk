# A Tokyo back street in Rust

A small prototype, separate from the main game: seven buildings, a parking lot
and a wet road, drawn as close to a photograph as we could get while asking
very little of the graphics card. No people, traffic or clutter yet.

Everything is code. There are no models, textures or photos: the buildings, the
materials, the sky and the light are all worked out in Rust. The street is
invented, and so are its shop and its signs.

## How it stays fast

The expensive part, following light through the street, happens once, ahead of
time. A path tracer (`bake`) follows sunlight, sky light, lamps and their
bounces, and stores what falls on every surface for three times of day. The
browser only looks the result up, so a frame is a few dozen draw calls. When
nothing moves, the picture sharpens for a moment and then drawing stops
altogether.

| Crate   | Runs                 | Does                                                  |
| ------- | -------------------- | ----------------------------------------------------- |
| `scene` | both sides           | Builds the street and paints its materials            |
| `bake`  | on your machine      | Traces the light into `light.bin`                     |
| `walk`  | in the browser       | Draws the street with WebGL 2 and lets you walk in it |
| `pack`  | on your machine      | Puts everything into one page, `street.html`          |

## Build

    rustup target add wasm32-unknown-unknown
    cargo run --release -p pack

Then open `street.html`. It needs no server and works offline.

After changing the street itself (anything in `scene` that moves a wall), trace
its light again first. This takes several minutes on four cores:

    RUSTFLAGS="-C target-cpu=native" cargo run --release -p bake -- light

A quick, grainy version for trying things out: `-- light 32`.

To compare the browser's picture with an exact one, let the path tracer take a
photo from any spot:

    cargo run --release -p bake -- photo out.png 0.55 20.5 0.03 0.03 night 1280 720 64

## Controls

W A S D or arrow keys to walk, Shift to hurry, drag (or click to capture the
mouse) to look. N changes the time of day, I shows the frame time. On a phone
the left thumb walks and the right thumb looks around.

## Notes

- `scene` must give exactly the same street on both sides, so all of its
  trigonometry goes through `libm`. A fingerprint of the geometry is stored with
  the light, and the page refuses light traced for another version.
- `scene/src/glyphs.bin` holds distance fields for five characters (止まれ喫茶),
  measured from the IPA Gothic font.
