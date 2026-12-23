//! A walk down a small Tokyo back street, in the browser.
//!
//! `scene` builds the street, `bake` traced its light, and this crate draws it
//! with WebGL 2 and lets you walk around.

mod gl;
mod load;
mod render;
mod view;
mod walker;

use gl::Gl;
use load::Pack;
use render::Renderer;
use scene::mesh::Mesh;
use scene::surface;
use std::cell::{Cell, RefCell};
use walker::{Input, Touch, Walker};
use wasm_bindgen::prelude::*;
use wasm_bindgen_futures::JsFuture;
use web_sys::{Document, HtmlCanvasElement, HtmlElement, KeyboardEvent, PointerEvent, Window};

/// Still frames are averaged this many times, then nothing is drawn at all
/// until something moves.
const SETTLED: u32 = 96;
const FADE: f32 = 0.9;
const NAMES: [&str; 3] = ["day", "golden", "night"];
/// Render sizes to step through when a device can't keep up.
const SCALES: [f32; 5] = [1.0, 0.85, 0.72, 0.6, 0.5];

struct App {
    window: Window,
    page: Document,
    canvas: HtmlCanvasElement,
    renderer: Renderer,
    pack: Pack,
    mesh: Mesh,
    walker: Walker,
    input: Input,
    time: usize,
    /// The time of day asked for, while it is being unpacked.
    wanted: usize,
    still: u32,
    fade: f32,
    last: f64,
    /// Milliseconds between frames and spent in this code, smoothed.
    pace: f32,
    work: f32,
    slow: u32,
    scale: usize,
    small: bool,
    timer: Timer,
    /// Tests stop the loop and ask for each frame themselves.
    held: bool,
}

thread_local! {
    static APP: RefCell<Option<App>> = const { RefCell::new(None) };
    static WAITING: Cell<bool> = const { Cell::new(false) };
    static TICK: RefCell<Option<Closure<dyn FnMut(f64)>>> = const { RefCell::new(None) };
}

/// Asks the GPU how long a frame took, where the browser allows it.
#[derive(Default)]
struct Timer {
    allowed: bool,
    query: Option<web_sys::WebGlQuery>,
    pending: bool,
    ms: f32,
}

const TIME_ELAPSED: u32 = 0x88BF;

impl Timer {
    fn begin(&mut self, gl: &Gl) -> bool {
        if !self.allowed {
            return false;
        }
        if self.pending {
            let q = self.query.as_ref().unwrap();
            if !gl.get_query_parameter(q, Gl::QUERY_RESULT_AVAILABLE).is_truthy() {
                return false;
            }
            let ms = gl.get_query_parameter(q, Gl::QUERY_RESULT).as_f64().unwrap_or(0.0) as f32 / 1e6;
            self.ms = if self.ms == 0.0 { ms } else { self.ms + (ms - self.ms) * 0.2 };
            self.pending = false;
        }
        if self.query.is_none() {
            self.query = gl.create_query();
        }
        gl.begin_query(TIME_ELAPSED, self.query.as_ref().unwrap());
        self.pending = true;
        true
    }
}

impl App {
    fn element(&self, id: &str) -> Option<HtmlElement> {
        self.page.get_element_by_id(id)?.dyn_into().ok()
    }

    fn now(&self) -> f64 {
        self.window.performance().map_or(0.0, |p| p.now())
    }

    /// Fits the picture to the window. True if anything changed.
    fn fit(&mut self) -> bool {
        let r = self.canvas.get_bounding_client_rect();
        let dots = self.window.device_pixel_ratio().min(if self.small { 2.0 } else { 3.0 });
        let (mut w, mut h) = (r.width() * dots, r.height() * dots);
        if w < 2.0 || h < 2.0 {
            return false;
        }
        // Beyond this many pixels the eye gains nothing.
        let most = if self.small { 1.9e6 } else { 4.2e6 };
        let k = (most / (w * h)).sqrt().min(1.0);
        w *= k;
        h *= k;
        let (cw, ch) = (w as u32, h as u32);
        let mut changed = false;
        if self.canvas.width() != cw || self.canvas.height() != ch {
            self.canvas.set_width(cw);
            self.canvas.set_height(ch);
            changed = true;
        }
        let k = SCALES[self.scale];
        changed | self.renderer.resize((cw as f32 * k) as i32, (ch as f32 * k) as i32)
    }

    fn tick(&mut self, now: f64) -> Result<bool, JsValue> {
        let gap = (now - self.last) as f32;
        self.last = now;
        let moving = self.walker.step(&mut self.input, (gap / 1000.0).clamp(0.001, 0.05));
        if self.fit() || moving {
            self.still = 0;
        }
        if self.wanted != self.time {
            self.switch()?;
        }
        if self.fade > 0.0 {
            self.fade = (self.fade - gap / 1000.0 / FADE).max(0.0);
            self.still = 0;
        }
        self.draw();
        if moving {
            self.keep_up(gap);
        }
        self.still += 1;
        Ok(moving || self.fade > 0.0 || self.still < SETTLED || !self.input.keys.is_empty())
    }

    fn draw(&mut self) {
        let start = self.now();
        let timed = self.timer.begin(&self.renderer.gl);
        let f = self.fade;
        self.renderer.draw(&self.walker.camera(), [self.canvas.width() as i32, self.canvas.height() as i32], self.still, f * f * (3.0 - 2.0 * f));
        if timed {
            self.renderer.gl.end_query(TIME_ELAPSED);
        }
        self.work += ((self.now() - start) as f32 - self.work) * 0.1;
    }

    /// Lowers the render size a step when frames keep coming late.
    fn keep_up(&mut self, gap: f32) {
        if gap > 200.0 {
            return;
        }
        self.pace += (gap - self.pace) * 0.08;
        let late = if self.timer.ms > 0.0 { self.timer.ms > 14.5 } else { self.pace > 21.0 };
        self.slow = if late { self.slow + 1 } else { 0 };
        if self.slow > 40 && self.scale + 1 < SCALES.len() {
            self.scale += 1;
            self.slow = 0;
            self.timer.ms = 0.0;
        }
    }

    fn switch(&mut self) -> Result<(), JsValue> {
        let t = self.wanted;
        self.renderer.remember(self.still);
        if !self.renderer.ready(t) {
            self.renderer.prepare(&self.pack, &self.mesh, t)?;
        }
        self.renderer.show(t);
        self.time = t;
        self.fade = 1.0;
        self.still = 0;
        self.last = self.now();
        Ok(())
    }

    fn report(&self) {
        let Some(e) = self.element("numbers") else { return };
        let s = self.renderer.stats;
        let gpu = if self.timer.ms > 0.0 { format!("{:.1} ms GPU · ", self.timer.ms) } else { String::new() };
        e.set_text_content(Some(&format!(
            "{:.0} fps · {gpu}{:.1} ms Rust · {} draw calls · {} k triangles · {}×{}",
            1000.0 / self.pace.max(1.0),
            self.work,
            s.calls,
            s.triangles / 1000,
            s.width,
            s.height
        )));
    }
}

fn with<T>(f: impl FnOnce(&mut App) -> T) -> Option<T> {
    APP.with(|a| a.try_borrow_mut().ok().and_then(|mut a| a.as_mut().map(f)))
}

/// Schedules a frame, unless one is on its way.
fn wake() {
    if WAITING.get() || with(|a| a.held) != Some(false) {
        return;
    }
    WAITING.set(true);
    TICK.with(|t| {
        let mut t = t.borrow_mut();
        let f = t.get_or_insert_with(|| Closure::new(frame));
        let _ = web_sys::window().unwrap().request_animation_frame(f.as_ref().unchecked_ref());
    });
}

fn frame(now: f64) {
    WAITING.set(false);
    let more = with(|a| {
        let more = a.tick(now).unwrap_or_else(|e| {
            web_sys::console::error_1(&e);
            false
        });
        if a.page.body().is_some_and(|b| b.class_list().contains("measured")) {
            a.report();
        }
        // While nothing moves, get the other times of day ready.
        if !more {
            if let Some(t) = (0..3).find(|t| !a.renderer.ready(*t)) {
                let _ = a.renderer.prepare(&a.pack, &a.mesh, t);
                a.last = a.now();
                return true;
            }
        }
        more
    });
    if more == Some(true) {
        wake();
    }
}

/// Goes to one of the three times of day.
fn choose(time: usize) {
    with(|a| {
        a.wanted = time % 3;
        a.still = 0;
        if let Some(b) = a.page.body() {
            NAMES.iter().for_each(|n| {
                let _ = b.class_list().remove_1(n);
            });
            let _ = b.class_list().add_1(NAMES[a.wanted]);
        }
        for (i, n) in NAMES.iter().enumerate() {
            if let Some(e) = a.element(n) {
                let _ = e.set_attribute("aria-pressed", if i == a.wanted { "true" } else { "false" });
            }
        }
    });
    wake();
}

fn listen<E: wasm_bindgen::convert::FromWasmAbi + 'static>(target: &web_sys::EventTarget, name: &str, f: impl FnMut(E) + 'static) {
    let c = Closure::<dyn FnMut(E)>::new(f);
    let options = web_sys::AddEventListenerOptions::new();
    options.set_passive(false);
    let _ = target.add_event_listener_with_callback_and_add_event_listener_options(name, c.as_ref().unchecked_ref(), &options);
    c.forget();
}

fn toggle(class: &str) {
    with(|a| a.page.body().map(|b| b.class_list().toggle(class)));
    wake();
}

fn controls(window: &Window, page: &Document, canvas: &HtmlCanvasElement) {
    listen(window, "keydown", |e: KeyboardEvent| {
        if e.ctrl_key() || e.meta_key() || e.alt_key() {
            return;
        }
        let code = e.code();
        match code.as_str() {
            "KeyN" if !e.repeat() => choose(with(|a| a.wanted).unwrap_or(0) + 1),
            "KeyI" if !e.repeat() => toggle("measured"),
            "KeyW" | "KeyA" | "KeyS" | "KeyD" | "KeyQ" | "KeyE" | "ArrowUp" | "ArrowDown" | "ArrowLeft" | "ArrowRight" | "ShiftLeft" | "ShiftRight" => {
                e.prevent_default();
                with(|a| {
                    if !a.input.keys.contains(&code) {
                        a.input.keys.push(code);
                    }
                    walked(a);
                });
                wake();
            }
            _ => {}
        }
    });
    listen(window, "keyup", |e: KeyboardEvent| {
        with(|a| a.input.keys.retain(|k| *k != e.code()));
    });
    listen(window, "blur", |_: JsValue| {
        with(|a| {
            a.input.keys.clear();
            a.input.touches.clear();
        });
    });
    listen(window, "resize", |_: JsValue| wake());

    let view = canvas.clone();
    listen(canvas, "pointerdown", move |e: PointerEvent| {
        let _ = view.set_pointer_capture(e.pointer_id());
        with(|a| {
            let at = [e.client_x() as f32, e.client_y() as f32];
            let left = at[0] < view.client_width() as f32 * 0.42;
            let walks = e.pointer_type() == "touch" && left && !a.input.touches.iter().any(|t| t.walks);
            a.input.touches.push(Touch { id: e.pointer_id(), from: at, at, walks, moved: false });
            if walks {
                stick(a, Some((at, at)));
                walked(a);
            }
        });
        wake();
    });
    listen(canvas, "pointermove", |e: PointerEvent| {
        let woke = with(|a| {
            let by = [e.movement_x() as f32, e.movement_y() as f32];
            // A locked mouse turns the head without a button held.
            if a.page.pointer_lock_element().is_some() {
                a.input.turn[0] += by[0] * 0.0021;
                a.input.turn[1] -= by[1] * 0.0021;
                return true;
            }
            let high = a.canvas.client_height().max(320) as f32;
            let Some(t) = a.input.touches.iter_mut().find(|t| t.id == e.pointer_id()) else { return false };
            let at = [e.client_x() as f32, e.client_y() as f32];
            let by = [at[0] - t.at[0], at[1] - t.at[1]];
            t.at = at;
            t.moved |= (at[0] - t.from[0]).abs() + (at[1] - t.from[1]).abs() > 5.0;
            let (walks, from) = (t.walks, t.from);
            if walks {
                stick(a, Some((from, at)));
            } else {
                // The street follows the finger.
                let k = 1.15 / high * if e.pointer_type() == "touch" { 2.0 } else { 1.4 };
                a.input.turn[0] -= by[0] * k;
                a.input.turn[1] += by[1] * k;
            }
            true
        });
        if woke == Some(true) {
            wake();
        }
    });
    for name in ["pointerup", "pointercancel"] {
        listen(canvas, name, |e: PointerEvent| {
            with(|a| {
                let Some(i) = a.input.touches.iter().position(|t| t.id == e.pointer_id()) else { return };
                let t = a.input.touches.remove(i);
                if t.walks {
                    stick(a, None);
                }
            });
            wake();
        });
    }
    // A plain click takes the mouse, where the browser allows it.
    let view = canvas.clone();
    let moved = std::rc::Rc::new(Cell::new([0i32; 2]));
    let from = moved.clone();
    listen(canvas, "mousedown", move |e: web_sys::MouseEvent| from.set([e.client_x(), e.client_y()]));
    listen(canvas, "click", move |e: web_sys::MouseEvent| {
        let d = moved.get();
        let page = web_sys::window().unwrap().document().unwrap();
        if (e.client_x() - d[0]).abs() + (e.client_y() - d[1]).abs() < 5 && page.pointer_lock_element().is_none() && !touching() {
            view.request_pointer_lock();
        }
    });

    for (i, name) in NAMES.iter().enumerate() {
        if let Some(b) = page.get_element_by_id(name) {
            listen(&b, "click", move |_: JsValue| choose(i));
        }
    }
    if let Some(b) = page.get_element_by_id("measure") {
        listen(&b, "click", |_: JsValue| toggle("measured"));
    }
    if let Some(b) = page.get_element_by_id("whole") {
        listen(&b, "click", |_: JsValue| {
            let page = web_sys::window().unwrap().document().unwrap();
            if page.fullscreen_element().is_some() {
                page.exit_fullscreen();
            } else if let Some(e) = page.document_element() {
                let _ = e.request_fullscreen();
            }
        });
    }
}

fn touching() -> bool {
    web_sys::window().unwrap().match_media("(pointer: coarse)").ok().flatten().is_some_and(|m| m.matches())
}

/// The hint has done its job once someone walks.
fn walked(a: &App) {
    if let Some(b) = a.page.body() {
        let _ = b.class_list().add_1("walked");
    }
}

/// Shows where the walking finger went down and which way it pulls.
fn stick(a: &App, at: Option<([f32; 2], [f32; 2])>) {
    let Some(e) = a.element("stick") else { return };
    let style = e.style();
    match at {
        Some((from, to)) => {
            let d = [to[0] - from[0], to[1] - from[1]];
            let k = (46.0 / (d[0] * d[0] + d[1] * d[1]).sqrt().max(1.0)).min(1.0);
            let _ = style.set_property("transform", &format!("translate({}px,{}px)", from[0], from[1]));
            let _ = style.set_property("--x", &format!("{}px", d[0] * k));
            let _ = style.set_property("--y", &format!("{}px", d[1] * k));
            let _ = style.set_property("opacity", "1");
        }
        None => {
            let _ = style.set_property("opacity", "0");
        }
    }
}

/// Lets the browser paint before going on.
async fn breathe() {
    let wait = js_sys::Promise::new(&mut |done, _| {
        let _ = web_sys::window().unwrap().set_timeout_with_callback_and_timeout_and_arguments_0(&done, 0);
    });
    let _ = JsFuture::from(wait).await;
}

/// Builds the street and starts the walk. `first` is the time of day to open on.
#[wasm_bindgen]
pub async fn start(light: Vec<u8>, first: usize, held: bool) -> Result<(), JsValue> {
    let window = web_sys::window().ok_or("no window")?;
    let page = window.document().ok_or("no page")?;
    let canvas: HtmlCanvasElement = page.get_element_by_id("view").ok_or("no canvas")?.dyn_into()?;
    let bar: Option<HtmlElement> = page.get_element_by_id("bar").and_then(|e| e.dyn_into().ok());
    let progress = |k: f32| {
        if let Some(b) = &bar {
            let _ = b.style().set_property("transform", &format!("scaleX({k:.3})"));
        }
    };

    let options = web_sys::WebGlContextAttributes::new();
    options.set_alpha(false);
    options.set_antialias(false);
    options.set_depth(false);
    options.set_stencil(false);
    options.set_power_preference(web_sys::WebGlPowerPreference::HighPerformance);
    let gl: Gl = canvas.get_context_with_context_options("webgl2", &options)?.ok_or("This browser has no WebGL 2.")?.dyn_into()?;

    let small = touching();
    let mut mesh = scene::city::build();
    let pack = Pack::open(light, &mesh)?;
    let mut renderer = Renderer::new(gl, &mut mesh, small)?;
    // Only the light's layout is needed from here on.
    mesh.verts = vec![];
    mesh.index = vec![];
    for layer in 0..surface::LAYERS as u8 {
        progress(0.05 + 0.65 * layer as f32 / surface::LAYERS as f32);
        breathe().await;
        renderer.material(layer)?;
    }
    progress(0.72);
    breathe().await;
    renderer.maps()?;
    progress(0.80);
    breathe().await;
    renderer.finish()?;
    renderer.prepare(&pack, &mesh, first)?;
    renderer.show(first);
    progress(1.0);
    breathe().await;

    let allowed = renderer.gl.get_extension("EXT_disjoint_timer_query_webgl2").ok().flatten().is_some();
    let app = App {
        window: window.clone(),
        page: page.clone(),
        canvas: canvas.clone(),
        renderer,
        pack,
        mesh,
        walker: Walker::new(),
        input: Input::default(),
        time: first,
        wanted: first,
        still: 0,
        fade: 0.0,
        last: window.performance().map_or(0.0, |p| p.now()),
        pace: 16.7,
        work: 0.0,
        slow: 0,
        scale: 0,
        small,
        timer: Timer { allowed, ..Timer::default() },
        held,
    };
    APP.with(|a| *a.borrow_mut() = Some(app));
    controls(&window, &page, &canvas);
    choose(first);
    if let Some(b) = page.body() {
        let _ = b.class_list().add_1("ready");
    }
    wake();
    Ok(())
}

/// For tests: stands somewhere, at a time of day, and draws that many frames.
/// Returns milliseconds spent here, draw calls and triangles.
#[wasm_bindgen]
pub fn shoot(x: f32, z: f32, yaw: f32, pitch: f32, time: usize, frames: u32) -> Vec<f32> {
    with(|a| {
        a.fit();
        a.walker.at = [x, z];
        a.walker.yaw = yaw;
        a.walker.pitch = pitch;
        if !a.renderer.ready(time) {
            let _ = a.renderer.prepare(&a.pack, &a.mesh, time);
        }
        a.renderer.show(time);
        a.time = time;
        a.wanted = time;
        a.fade = 0.0;
        for i in 0..frames.max(1) {
            // One frame is what you see while walking; more is standing still.
            a.still = if frames > 1 { i + 1 } else { 0 };
            a.draw();
        }
        let s = a.renderer.stats;
        vec![a.work, s.calls as f32, s.triangles as f32]
    })
    .unwrap_or_default()
}
