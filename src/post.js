// The camera. With "Rich effects" ticked in Help (the default) the view renders
// into a multisampled half-float target. Light brighter than a soft threshold
// blooms through a mip chain at half resolution and below, then one last pass
// sets the exposure, applies the filmic curve, grades for the light mode,
// darkens the corners a touch and dithers away banding. Every pass draws
// through renderer.render, so the frame time readout counts it. Unticked, or
// where the browser cannot render to float targets, the view draws straight to
// the canvas with the renderer's own tone mapping, as before.

// One look per light mode: daylight, golden hour, night.
//   exposure     multiplies the ward's renderer.toneMappingExposure
//   threshold    exposed brightness where bloom starts; knee softens the start
//   bloom        strength of the scattered light; scatter (0-1) is its reach
//   balance      white balance, a linear RGB multiplier before the curve
//   contrast     in log space about the pivot brightness, before the curve
//   sharpen      crispness, limited to each pixel's neighbours so it cannot ring
//   saturation   overall; vibrance lifts muted colours; polarizer deepens blue sky
//   lift, gamma, gain    per channel on the display image
//   shadows, highlights  split toning added to dark and bright display tones
//   vignette     darkening towards the corners
const postLooks = [
  {
    exposure: 1.02, threshold: 2.2, knee: 0.5, bloom: 0.04, scatter: 0.6, sharpen: 0.3,
    balance: [1, 1, 1.01], contrast: 1.06, pivot: 0.18, saturation: 1.05, vibrance: 0.16, polarizer: 0.35,
    lift: [-0.016, -0.014, -0.01], gamma: [1, 1, 1], gain: [1.01, 1.01, 1.01],
    shadows: [-0.004, 0, 0.006], highlights: [0.006, 0.003, -0.003], vignette: 0.16,
  },
  {
    exposure: 1, threshold: 1.5, knee: 0.5, bloom: 0.16, scatter: 0.72, sharpen: 0.25,
    balance: [1.05, 1, 0.92], contrast: 1.1, pivot: 0.14, saturation: 1.06, vibrance: 0.1, polarizer: 0.12,
    lift: [0.002, -0.004, -0.012], gamma: [1.02, 1, 0.97], gain: [1.03, 1, 0.96],
    shadows: [-0.008, 0, 0.012], highlights: [0.028, 0.01, -0.018], vignette: 0.2,
  },
  {
    exposure: 1.04, threshold: 0.75, knee: 0.5, bloom: 0.62, scatter: 0.8, sharpen: 0.15,
    balance: [0.95, 1.01, 0.98], contrast: 1.06, pivot: 0.02, saturation: 1.02, vibrance: 0.08, polarizer: 0,
    lift: [-0.004, -0.002, 0.004], gamma: [0.98, 1, 1.02], gain: [1.02, 1, 0.98],
    shadows: [-0.014, 0.01, 0.022], highlights: [0.03, 0.012, -0.016], vignette: 0.2,
  },
];
// Practical lights burn brighter at golden hour and night with the effects
// on, which gives the bloom its light: a multiplier per light mode for the
// emissive materials whose names match. The direct render keeps the ward's
// own levels.
const postPractical = [
  [/^lantern/, [1, 1.3, 1.45]],
  [/^(sign|shop|wares)/, [1, 1.12, 1.3]],
  [/^glow$/, [1, 1.15, 1.35]],
];
// The tone curve from three.js: ACESFilmic, AgX or Neutral.
const postCurve = 'ACESFilmic';
const postFx = {
  scene: new T.Scene(),
  camera: new T.OrthographicCamera(-1, 1, 1, -1, 0, 1),
  size: new T.Vector2(),
  view: null,
  down: [],
  up: [],
  passes: [],
  failed: false,
  // The first view, drawn ahead by the loader up to its last pass.
  held: null,
  shared: {
    exposure: { value: 1 },
    threshold: { value: 1 },
    knee: { value: 0.5 },
    scatter: { value: 0.65 },
  },
};
const postVertex = 'varying vec2 vUv;\nvoid main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';
// 13 taps in the pattern from the Call of Duty bloom: a centre box weighted
// one half and four corner boxes one eighth each. The first pass weights each
// box by 1/(1+luma) so a single hot pixel cannot flicker, then keeps only
// light above the soft threshold.
const postDownShader = `
uniform sampler2D source;uniform vec2 texel;uniform float exposure,threshold,knee;
varying vec2 vUv;
vec3 tap(float x,float y){return texture2D(source,vUv+vec2(x,y)*texel).rgb;}
float weight(vec3 c){return 1./(1.+dot(c,vec3(.2126,.7152,.0722))*exposure);}
void main(){
  vec3 a=tap(-2.,2.),b=tap(0.,2.),c=tap(2.,2.),d=tap(-2.,0.),e=tap(0.,0.),f=tap(2.,0.);
  vec3 g=tap(-2.,-2.),h=tap(0.,-2.),i=tap(2.,-2.),j=tap(-1.,1.),k=tap(1.,1.),l=tap(-1.,-1.),m=tap(1.,-1.);
#ifdef PREFILTER
  vec3 b0=(j+k+l+m)*.25,b1=(a+b+d+e)*.25,b2=(b+c+e+f)*.25,b3=(d+e+g+h)*.25,b4=(e+f+h+i)*.25;
  float w0=.5*weight(b0),w1=.125*weight(b1),w2=.125*weight(b2),w3=.125*weight(b3),w4=.125*weight(b4);
  vec3 s=(b0*w0+b1*w1+b2*w2+b3*w3+b4*w4)/(w0+w1+w2+w3+w4);
  float bright=max(s.r,max(s.g,s.b))*exposure;
  float soft=clamp(bright-threshold+knee,0.,2.*knee);
  soft=soft*soft/(4.*knee+1e-4);
  s*=max(soft,bright-threshold)/max(bright,1e-4);
#else
  vec3 s=e*.125+(a+c+g+i)*.03125+(b+d+f+h)*.0625+(j+k+l+m)*.125;
#endif
  gl_FragColor=vec4(s,1.);
}`;
// A 3x3 tent reads the smaller level; the result blends with this level's own
// downsample by the scatter, so the weights of all levels sum to one.
const postUpShader = `
uniform sampler2D source,base;uniform vec2 texel;uniform float scatter;
varying vec2 vUv;
vec3 tap(float x,float y){return texture2D(source,vUv+vec2(x,y)*texel).rgb;}
void main(){
  vec3 s=(tap(-1.,1.)+tap(1.,1.)+tap(-1.,-1.)+tap(1.,-1.)+2.*(tap(0.,1.)+tap(-1.,0.)+tap(1.,0.)+tap(0.,-1.))+4.*tap(0.,0.))/16.;
  gl_FragColor=vec4(mix(texture2D(base,vUv).rgb,s,scatter),1.);
}`;
const postFinalShader = `
#include <tonemapping_pars_fragment>
uniform sampler2D view,bloom;uniform vec2 viewTexel,bloomTexel;
uniform float strength,trim,sharpen,contrast,pivot,saturation,vibrance,polarizer,vignette,aspect;
uniform vec3 balance,lift,gamma,gain,shadows,highlights;
varying vec2 vUv;
float luma(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
void main(){
  vec3 c=texture2D(view,vUv).rgb;
  vec3 up=texture2D(view,vUv+vec2(0.,viewTexel.y)).rgb,dn=texture2D(view,vUv-vec2(0.,viewTexel.y)).rgb;
  vec3 rt=texture2D(view,vUv+vec2(viewTexel.x,0.)).rgb,lf=texture2D(view,vUv-vec2(viewTexel.x,0.)).rgb;
  c=clamp(c+(c-(up+dn+rt+lf)*.25)*sharpen,min(c,min(min(up,dn),min(rt,lf))),max(c,max(max(up,dn),max(rt,lf))));
  vec2 o=bloomTexel*.5;
  vec3 b=texture2D(bloom,vUv+vec2(-o.x,-o.y)).rgb+texture2D(bloom,vUv+vec2(o.x,-o.y)).rgb
    +texture2D(bloom,vUv+vec2(-o.x,o.y)).rgb+texture2D(bloom,vUv+o).rgb;
  c+=b*.25*strength;
  // A lens loses a little light towards the corners.
  vec2 d=(vUv-.5)*vec2(aspect,1.)/length(vec2(aspect,1.)*.5);
  c*=1.-vignette*smoothstep(.15,1.,dot(d,d));
  c*=balance*trim;
  c=pivot*pow(max(c,0.)/pivot,vec3(contrast));
  float top=max(c.r,max(c.g,c.b)),y=luma(c);
  float muted=1.-(top-min(c.r,min(c.g,c.b)))/max(top,1e-4);
  float sky=polarizer*smoothstep(.18,.5,(c.b-max(c.r,c.g))/max(c.b,1e-4));
  c=max(mix(vec3(y),c,saturation+vibrance*muted+sky),0.)*(1.-.45*sky);
  gl_FragColor=vec4(CURVE(c),1.);
  #include <colorspace_fragment>
  vec3 v=gl_FragColor.rgb;
  float l=luma(v);
  v+=shadows*(1.-smoothstep(0.,.5,l))+highlights*smoothstep(.4,1.,l);
  v=pow(max(gain*(v+lift*(1.-v)),0.),1./gamma);
  // Interleaved gradient noise of under one code value hides banding.
  float ign=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  gl_FragColor=vec4(v+(ign-.5)/255.,1.);
}`;
function postPass(fragmentShader, uniforms, defines = {}) {
  return new T.ShaderMaterial({
    vertexShader: postVertex,
    fragmentShader,
    uniforms,
    defines,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
}
function postTarget(w, h, extra = {}) {
  return new T.WebGLRenderTarget(w, h, {
    type: T.HalfFloatType,
    depthBuffer: false,
    generateMipmaps: false,
    minFilter: T.LinearFilter,
    magFilter: T.LinearFilter,
    ...extra,
  });
}
// Build the targets and passes on first use. Returns false where float
// targets cannot be drawn into, and the view then draws directly.
function postSetup() {
  if (postFx.view) return true;
  if (postFx.failed) return false;
  const gl = renderer.getContext();
  if (!['EXT_color_buffer_float', 'EXT_color_buffer_half_float'].some((e) => renderer.extensions.has(e))) {
    postFx.failed = true;
    return false;
  }
  let samples = 0;
  try {
    const list = gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES);
    samples = Math.min(4, renderer.capabilities.maxSamples, list && list.length ? list[0] : 0);
  } catch {}
  renderer.getDrawingBufferSize(postFx.size);
  const { x: w, y: h } = postFx.size;
  postFx.view = postTarget(w, h, { depthBuffer: true, samples });
  renderer.setRenderTarget(postFx.view);
  const complete = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
  renderer.setRenderTarget(null);
  if (!complete) {
    postFx.view.dispose();
    postFx.view = null;
    postFx.failed = true;
    return false;
  }
  for (let i = 0; i < 6; i++) {
    postFx.down.push(postTarget(1, 1));
    if (i < 5) postFx.up.push(postTarget(1, 1));
  }
  postFx.width = 0; // postResize() sizes the targets and points the passes at them
  if (postFx.passes.length) return true; // rebuilt after postRelease(): the passes remain
  const s = postFx.shared;
  // Each pass keeps its own material, so its textures and texel size are set
  // only when the view changes size. Passes with the same shader share a program.
  postFx.passes.push(
    postPass(postDownShader, { source: { value: null }, texel: { value: new T.Vector2() }, ...s }, { PREFILTER: '' }),
  );
  for (let i = 1; i < 6; i++)
    postFx.passes.push(postPass(postDownShader, { source: { value: null }, texel: { value: new T.Vector2() }, ...s }));
  for (let i = 4; i >= 0; i--)
    postFx.passes.push(
      postPass(postUpShader, { source: { value: null }, base: { value: null }, texel: { value: new T.Vector2() }, ...s }),
    );
  const uniforms = {
    view: { value: null },
    bloom: { value: null },
    viewTexel: { value: new T.Vector2() },
    bloomTexel: { value: new T.Vector2() },
  };
  for (const k of ['strength', 'trim', 'sharpen', 'contrast', 'pivot', 'saturation', 'vibrance', 'polarizer', 'vignette', 'aspect'])
    uniforms[k] = { value: 1 };
  for (const k of ['balance', 'lift', 'gamma', 'gain', 'shadows', 'highlights']) uniforms[k] = { value: new T.Vector3() };
  postFx.final = postPass(postFinalShader, uniforms, { CURVE: postCurve + 'ToneMapping' });
  postFx.passes.push(postFx.final);
  const triangle = new T.BufferGeometry();
  triangle.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  triangle.setAttribute('uv', new T.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
  postFx.screen = new T.Mesh(triangle, postFx.final);
  postFx.screen.frustumCulled = false;
  postFx.scene.add(postFx.screen);
  return true;
}
// With Rich effects off, free the view and bloom targets (the largest
// buffers, a multisampled float view among them) on the first direct draw.
// The passes, their uniforms and the screen mesh stay, so turning effects on
// again only rebuilds the targets. Returns whether anything was released.
function postRelease() {
  if (!postFx.view) return false;
  for (const t of [postFx.view, ...postFx.down, ...postFx.up]) t.dispose();
  postFx.view = null;
  postFx.down.length = 0;
  postFx.up.length = 0;
  // Drop references to the freed textures until postResize() sets new ones.
  for (const pass of postFx.passes)
    for (const k of ['source', 'base', 'view', 'bloom']) if (pass.uniforms[k]) pass.uniforms[k].value = null;
  postFx.width = postFx.height = 0;
  postFx.held = null;
  return true;
}
// Match the targets to the drawing buffer, which fit() sizes with its pixel
// ratio cap. The bloom chain starts at half resolution.
function postResize() {
  renderer.getDrawingBufferSize(postFx.size);
  const { x: w, y: h } = postFx.size;
  if (w === postFx.width && h === postFx.height) return;
  postFx.width = w;
  postFx.height = h;
  postFx.view.setSize(w, h);
  let source = postFx.view;
  postFx.down.forEach((t, i) => {
    t.setSize(Math.max(1, Math.round(w / 2 ** (i + 1))), Math.max(1, Math.round(h / 2 ** (i + 1))));
    const u = postFx.passes[i].uniforms;
    u.source.value = source.texture;
    u.texel.value.set(1 / source.width, 1 / source.height);
    source = t;
  });
  // Upsample from the smallest level back to half resolution.
  for (let i = 4; i >= 0; i--) {
    const t = postFx.up[i],
      u = postFx.passes[6 + 4 - i].uniforms;
    t.setSize(postFx.down[i].width, postFx.down[i].height);
    u.source.value = source.texture;
    u.base.value = postFx.down[i].texture;
    u.texel.value.set(1 / source.width, 1 / source.height);
    source = t;
  }
  const f = postFx.final.uniforms;
  f.view.value = postFx.view.texture;
  f.viewTexel.value.set(1 / w, 1 / h);
  f.bloom.value = source.texture;
  f.bloomTexel.value.set(1 / source.width, 1 / source.height);
  f.aspect.value = w / h;
}
function postGrade(look) {
  const s = postFx.shared,
    f = postFx.final.uniforms;
  s.exposure.value = renderer.toneMappingExposure * look.exposure;
  s.threshold.value = look.threshold;
  s.knee.value = look.threshold * look.knee;
  s.scatter.value = look.scatter;
  f.strength.value = look.bloom;
  f.trim.value = look.exposure;
  for (const k of ['sharpen', 'contrast', 'pivot', 'saturation', 'vibrance', 'polarizer', 'vignette']) f[k].value = look[k];
  for (const k of ['balance', 'lift', 'gamma', 'gain', 'shadows', 'highlights']) f[k].value.fromArray(look[k]);
}
// three.js mixes fog in after the tone curve when it draws to the canvas but
// before it when it draws into a target, which would turn the haze paler and
// the distance washed out. For the view, swap in the fog colour that leaves the
// curve as bright as the canvas shows it, found by iterating the ACES fit.
function postAces([r, g, b], e) {
  const k = e / 0.6,
    v = [
      (0.59719 * r + 0.35458 * g + 0.04823 * b) * k,
      (0.076 * r + 0.90834 * g + 0.01566 * b) * k,
      (0.0284 * r + 0.13383 * g + 0.83777 * b) * k,
    ].map((x) => (x * (x + 0.0245786) - 0.000090537) / (x * (0.983729 * x + 0.432951) + 0.238081));
  return [
    1.60475 * v[0] - 0.53108 * v[1] - 0.07367 * v[2],
    -0.10208 * v[0] + 1.10813 * v[1] - 0.00605 * v[2],
    -0.00327 * v[0] - 0.07276 * v[1] + 1.07602 * v[2],
  ].map((x) => clamp(x, 0, 1));
}
function postFog(color, exposure) {
  const key = color.r + ',' + color.g + ',' + color.b + ',' + exposure;
  if (postFx.fogKey === key) return postFx.fog;
  // The canvas shows the linear fog values as display values.
  const want = [color.r, color.g, color.b].map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)),
    x = want.slice();
  for (let i = 0; i < 40; i++) {
    const got = postAces(x, exposure);
    for (let c = 0; c < 3; c++) x[c] = Math.min(16, x[c] * clamp(want[c] / Math.max(got[c], 1e-5), 0.6, 1.6));
  }
  // Keep the hue of the fog and match only its brightness: mixing the full
  // inverse in before the curve tints nearby fogged walls too strongly.
  const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2],
    k = lum(x) / Math.max(lum([color.r, color.g, color.b]), 1e-5);
  postFx.fogKey = key;
  postFx.fog = new T.Color().setRGB(color.r * k, color.g * k, color.b * k);
  return postFx.fog;
}
// Draw the player's view: through the effects when they are on and
// available, otherwise straight to the canvas.
// The loader draws the first view ahead (ahead = true): every pass but the
// last, which stays in the targets while the GPU catches up behind the
// loading card. The next call only adds the last pass, if the camera, the
// size and the light are still the same; the draw counts of the held passes
// are added back so the frame time readout sees one whole frame.
function renderView(ahead = false) {
  if (!look.rich || !postSetup()) {
    if (!look.rich) postRelease();
    if (!ahead) renderer.render(scene, camera);
    return;
  }
  postResize();
  postGrade(postLooks[mode]);
  const count = renderer.info.render,
    sign = [camera.position.toArray(), camera.quaternion.toArray(), camera.projectionMatrix.elements, postFx.width, postFx.height, mode].join(),
    held = postFx.held?.sign === sign && postFx.held;
  postFx.held = null;
  if (held) for (const k of ['calls', 'triangles', 'points', 'lines']) count[k] += held[k];
  else {
    const fog = scene.fog && postCurve === 'ACESFilmic' ? scene.fog.color : null,
      haze = fog && fog.clone();
    if (fog) fog.copy(postFog(haze, renderer.toneMappingExposure * postLooks[mode].exposure));
    renderer.setRenderTarget(postFx.view);
    renderer.render(scene, camera);
    if (fog) fog.copy(haze);
  }
  const targets = [...postFx.down, ...postFx.up.slice().reverse()];
  postFx.passes.forEach((pass, i) => {
    if ((held && targets[i]) || (ahead && !targets[i])) return;
    postFx.screen.material = pass;
    renderer.setRenderTarget(targets[i] || null);
    renderer.render(postFx.scene, postFx.camera);
  });
  if (!ahead) return;
  renderer.setRenderTarget(null);
  postFx.held = { sign, calls: count.calls, triangles: count.triangles, points: count.points, lines: count.lines };
}
// Compiles the programs that the next renderView() draws with, each for the
// target it draws into, without drawing. Resolves when three.js can tell they
// are ready; where the browser cannot report that, the loader waits for the
// GPU instead. The shadow map's own programs still compile on first use.
function compileView() {
  const rich = look.rich && postSetup();
  if (rich) postResize();
  renderer.setRenderTarget(rich ? postFx.view : null);
  const ready = renderer.compileAsync ? renderer.compileAsync(scene, camera) : renderer.compile(scene, camera);
  if (rich) {
    const targets = [...postFx.down, ...postFx.up.slice().reverse()];
    postFx.passes.forEach((pass, i) => {
      postFx.screen.material = pass;
      renderer.setRenderTarget(targets[i] || null);
      renderer.compile(postFx.scene, postFx.camera);
    });
  }
  renderer.setRenderTarget(null);
  return ready;
}
// Called by setLight() after the ward sets its levels. Several keys can share
// one material, so each is scaled once.
function postLights(n) {
  if (!look.rich) return;
  const seen = new Set();
  for (const [k, m] of Object.entries(materials)) {
    const rule = postPractical.find(([test]) => test.test(k));
    if (!rule || seen.has(m) || !m.emissiveIntensity) continue;
    seen.add(m);
    m.emissiveIntensity *= rule[1][n];
  }
}
