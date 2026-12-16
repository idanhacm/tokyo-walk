// The camera. With "Rich effects" ticked in Help (the default) the view renders
// into a multisampled half-float target whose depth is resolved into a
// texture. Ambient occlusion is estimated from that depth at half resolution
// and smoothed with a depth-aware blur; light shafts stream from a visible sun
// through gaps in the skyline at quarter resolution. Light brighter than a
// soft threshold blooms through a mip chain at half resolution and below, then
// one last pass darkens creases by the occlusion, adds the shafts, sets the
// exposure, applies the filmic curve, grades for the light mode, darkens the
// corners a touch and dithers away banding. Every pass draws through
// renderer.render, so the frame time readout counts it. Unticked, or where the
// browser cannot render to float targets, the view draws straight to the
// canvas with the renderer's own tone mapping, as before.
// While the player moves on a GPU that cannot keep up, the view may draw into
// the lower left part of its target at a smaller scale (renderView's scale,
// chosen in walk.js): the passes that read the view and its depth map the
// screen onto that part (viewScale) and never read past its drawn edge
// (viewLimit). The targets keep their size, so nothing is reallocated.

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
//   ao           strength of the ambient occlusion; aoRadius its reach in metres
//   shafts       strength of the light shafts from a sun in or near the view
const postLooks = [
  {
    exposure: 1.02, threshold: 2.2, knee: 0.5, bloom: 0.04, scatter: 0.6, sharpen: 0.35,
    balance: [1.01, 1, 0.995], contrast: 1.11, pivot: 0.18, saturation: 1.08, vibrance: 0.18, polarizer: 0.35,
    lift: [-0.02, -0.018, -0.012], gamma: [1, 1, 1], gain: [1.015, 1.01, 1.005],
    shadows: [-0.006, 0, 0.008], highlights: [0.012, 0.006, -0.004], vignette: 0.17,
    ao: 1.2, aoRadius: 1.5, shafts: 0.22,
  },
  {
    exposure: 1, threshold: 1.5, knee: 0.5, bloom: 0.16, scatter: 0.72, sharpen: 0.25,
    balance: [1.05, 1, 0.92], contrast: 1.1, pivot: 0.14, saturation: 1.06, vibrance: 0.1, polarizer: 0.12,
    lift: [0.002, -0.004, -0.012], gamma: [1.02, 1, 0.97], gain: [1.03, 1, 0.96],
    shadows: [-0.008, 0, 0.012], highlights: [0.028, 0.01, -0.018], vignette: 0.2,
    ao: 1.15, aoRadius: 1.5, shafts: 0.7,
  },
  {
    exposure: 1.04, threshold: 0.75, knee: 0.5, bloom: 0.62, scatter: 0.8, sharpen: 0.15,
    balance: [0.95, 1.01, 0.98], contrast: 1.06, pivot: 0.02, saturation: 1.02, vibrance: 0.08, polarizer: 0,
    lift: [-0.004, -0.002, 0.004], gamma: [0.98, 1, 1.02], gain: [1.02, 1, 0.98],
    shadows: [-0.014, 0.01, 0.022], highlights: [0.03, 0.012, -0.016], vignette: 0.2,
    ao: 1, aoRadius: 1.2, shafts: 0,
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
  // Occlusion (two half-resolution targets) and shafts (two at a quarter),
  // each pair drawn back and forth; freed with the view by postRelease().
  extra: [],
  failed: false,
  sun: new T.Vector3(),
  // The first view, drawn ahead by the loader up to its last pass.
  held: null,
  shared: {
    exposure: { value: 1 },
    threshold: { value: 1 },
    knee: { value: 0.5 },
    scatter: { value: 0.65 },
    // The drawn part of the view target as a fraction of it, and the centre
    // of its last drawn texel: (1, 1) and the target's edge at full scale.
    viewScale: { value: new T.Vector2(1, 1) },
    viewLimit: { value: new T.Vector2(1, 1) },
  },
};
// The scale the next renderView() draws the scene at; walk.js sets it for a
// frame in which the view moves and puts it back to 1 after.
let postScale = 1;
const postVertex = 'varying vec2 vUv;\nvoid main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';
// 13 taps in the pattern from the Call of Duty bloom: a centre box weighted
// one half and four corner boxes one eighth each. The first pass weights each
// box by 1/(1+luma) so a single hot pixel cannot flicker, then keeps only
// light above the soft threshold.
const postDownShader = `
uniform sampler2D source;uniform vec2 texel;uniform float exposure,threshold,knee;
varying vec2 vUv;
#ifdef PREFILTER
uniform vec2 viewScale,viewLimit;
vec3 tap(float x,float y){return texture2D(source,min((vUv+vec2(x,y)*texel)*viewScale,viewLimit)).rgb;}
#else
vec3 tap(float x,float y){return texture2D(source,vUv+vec2(x,y)*texel).rgb;}
#endif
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
// Ambient occlusion from the resolved depth, at half resolution. Each pixel
// rebuilds its position and, from the nearer neighbour on each axis, its
// normal; then a spiral of taps within a disc of aoRadius metres counts how
// much of the hemisphere nearby surfaces cover. A 4 × 4 pattern turns the
// spiral from pixel to pixel and the blur below averages it out. The result
// fades with distance and keeps the pixel's depth for the blur and upsample.
const postAoShader = `
uniform sampler2D depth;uniform vec2 depthTexel,proj,clip,viewScale,viewLimit;uniform vec4 ao;
varying vec2 vUv;
float postViewZ(float d){return clip.x*clip.y/((clip.y-clip.x)*d-clip.y);}
vec3 postViewPos(vec2 uv,float d){float z=postViewZ(d);return vec3((uv*2.-1.)*-z/proj,z);}
float postDepth(vec2 uv){return texture2D(depth,min(uv*viewScale,viewLimit)).r;}
vec3 postTap(vec2 uv){return postViewPos(uv,postDepth(uv));}
void main(){
  float d=postDepth(vUv);
  if(d>=1.){gl_FragColor=vec4(1.,0.,0.,1.);return;}
  vec3 P=postViewPos(vUv,d);
  float rz=-P.z;
  if(rz>ao.w){gl_FragColor=vec4(1.,rz,0.,1.);return;}
  // Neighbours one drawn depth texel away, on screen.
  vec2 px=depthTexel/viewScale;
  vec3 r=postTap(vUv+vec2(px.x,0.))-P,l=P-postTap(vUv-vec2(px.x,0.));
  vec3 u=postTap(vUv+vec2(0.,px.y))-P,b=P-postTap(vUv-vec2(0.,px.y));
  vec3 N=normalize(cross(abs(r.z)<abs(l.z)?r:l,abs(u.z)<abs(b.z)?u:b));
  vec2 disk=ao.x*.5*proj/rz;
  disk*=min(1.,.11/disk.y);
  ivec2 q=ivec2(gl_FragCoord.xy)&3;
  int x=q.x^q.y;
  float spin=6.2831853*(float(8*(x&1)+4*(q.y&1)+2*((x>>1)&1)+((q.y>>1)&1))+.5)/16.;
  float sum=0.,r2=ao.x*ao.x;
  for(int i=0;i<AO_TAPS;i++){
    float a=(float(i)+.6)/float(AO_TAPS),t=a*AO_TURNS+spin;
    vec3 v=postTap(vUv+vec2(cos(t),sin(t))*a*disk)-P;
    float vv=dot(v,v);
    sum+=max(dot(v,N)*inversesqrt(vv+1e-4)-.1,0.)*max(1.-vv/r2,0.);
  }
  float occ=clamp(1.-ao.y*sum/float(AO_TAPS),0.,1.);
  gl_FragColor=vec4(mix(occ,1.,smoothstep(ao.z,ao.w,rz)),rz,0.,1.);
}`;
// Five taps in one direction, weighted .5 1 1 1 .5 so a pattern that repeats
// every 4 pixels averages out exactly, and only across similar depths, so
// occlusion does not bleed over silhouettes.
const postAoBlurShader = `
uniform sampler2D source;uniform vec2 texel;
varying vec2 vUv;
void main(){
  vec2 c=texture2D(source,vUv).rg;
  if(c.g<=0.){gl_FragColor=vec4(1.,0.,0.,1.);return;}
  float sum=c.r,w=1.,k=1./(c.g*.025+.03);
  for(int i=-2;i<=2;i++){
    if(i==0)continue;
    vec2 s=texture2D(source,vUv+texel*float(i)).rg;
    float q=(i==2||i==-2?.5:1.)*max(1.-abs(s.g-c.g)*k,0.);
    sum+=s.r*q;w+=q;
  }
  gl_FragColor=vec4(sum/w,c.g,0.,1.);
}`;
// Light shafts: the open sky around the sun, everything else black...
const postShaftMaskShader = `
uniform sampler2D view,depth;uniform vec2 sun,viewScale,viewLimit;uniform float aspect;
varying vec2 vUv;
void main(){
  vec2 at=min(vUv*viewScale,viewLimit);
  float sky=step(1.,texture2D(depth,at).r);
  vec2 o=(vUv-sun)*vec2(aspect,1.);
  gl_FragColor=vec4(min(texture2D(view,at).rgb,vec3(6.))*sky*exp(-dot(o,o)*5.),1.);
}`;
// ...smeared towards the sun with decaying weights: a long pass, then a short
// one that fills the gaps between its taps.
const postShaftShader = `
uniform sampler2D source;uniform vec2 sun;uniform float span;
varying vec2 vUv;
void main(){
  vec2 stride=(sun-vUv)*span/float(SHAFT_TAPS),uv=vUv;
  vec3 sum=vec3(0.);float w=1.,total=0.;
  for(int i=0;i<SHAFT_TAPS;i++){sum+=texture2D(source,uv).rgb*w;total+=w;w*=.93;uv+=stride;}
  gl_FragColor=vec4(sum/total,1.);
}`;
const postFinalShader = `
#include <tonemapping_pars_fragment>
uniform sampler2D view,bloom,depth,occlusion,shafts;uniform vec2 viewTexel,bloomTexel,occlusionTexel,clip,viewScale,viewLimit;
uniform float strength,trim,sharpen,contrast,pivot,saturation,vibrance,polarizer,vignette,aspect,exposure,occlude;
uniform vec3 balance,lift,gamma,gain,shadows,highlights,shaftTint;
varying vec2 vUv;
float luma(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
vec3 viewTap(vec2 uv){return texture2D(view,min(uv*viewScale,viewLimit)).rgb;}
void main(){
  vec3 c=viewTap(vUv);
  vec3 up=viewTap(vUv+vec2(0.,viewTexel.y)),dn=viewTap(vUv-vec2(0.,viewTexel.y));
  vec3 rt=viewTap(vUv+vec2(viewTexel.x,0.)),lf=viewTap(vUv-vec2(viewTexel.x,0.));
  c=clamp(c+(c-(up+dn+rt+lf)*.25)*sharpen,min(c,min(min(up,dn),min(rt,lf))),max(c,max(max(up,dn),max(rt,lf))));
  // Occlusion, upsampled from the four nearest half-resolution pixels by how
  // close their depth is to this one's. Practical lights and the brightest
  // sunlit surfaces keep their light; the sky has none to lose.
  float zd=texture2D(depth,min(vUv*viewScale,viewLimit)).r;
  if(zd<1.&&occlude>0.){
    float rz=clip.x*clip.y/(clip.y-(clip.y-clip.x)*zd);
    vec2 t=vUv/occlusionTexel-.5,f=fract(t),o=(floor(t)+.5)*occlusionTexel;
    vec2 a=texture2D(occlusion,o).rg,e=texture2D(occlusion,o+vec2(occlusionTexel.x,0.)).rg;
    vec2 g=texture2D(occlusion,o+vec2(0.,occlusionTexel.y)).rg,h=texture2D(occlusion,o+occlusionTexel).rg;
    vec4 w=vec4((1.-f.x)*(1.-f.y),f.x*(1.-f.y),(1.-f.x)*f.y,f.x*f.y)/(abs(vec4(a.y,e.y,g.y,h.y)-rz)/rz*60.+.02);
    float ao=dot(w,vec4(a.x,e.x,g.x,h.x))/max(dot(w,vec4(1.)),1e-6);
    c*=mix(1.,ao,occlude*(1.-.75*smoothstep(.55,2.6,luma(c)*exposure)));
  }
  c+=texture2D(shafts,vUv).rgb*shaftTint;
  // The bloom is smooth enough at half resolution for one filtered tap.
  c+=texture2D(bloom,vUv).rgb*strength;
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
  // The depth resolves with the colour into a texture for the occlusion and
  // shaft passes.
  postFx.view = postTarget(w, h, { depthBuffer: true, samples, depthTexture: new T.DepthTexture(w, h) });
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
  for (let i = 0; i < 4; i++) postFx.extra.push(postTarget(1, 1));
  postFx.width = 0; // postResize() sizes the targets and points the passes at them
  if (postFx.passes.length) return true; // rebuilt after postRelease(): the passes remain
  const s = postFx.shared,
    scaled = { viewScale: s.viewScale, viewLimit: s.viewLimit };
  // Occlusion, its two blur directions, the shaft mask and two shaft passes.
  const depthUniforms = () => ({ depth: { value: null }, clip: { value: new T.Vector2() }, ...scaled });
  postFx.ao = postPass(
    postAoShader,
    { ...depthUniforms(), depthTexel: { value: new T.Vector2() }, proj: { value: new T.Vector2() }, ao: { value: new T.Vector4() } },
    { AO_TAPS: 10, AO_TURNS: '19.5' },
  );
  postFx.blur = [0, 1].map(() => postPass(postAoBlurShader, { source: { value: null }, texel: { value: new T.Vector2() } }));
  postFx.sunUv = { value: new T.Vector2() };
  postFx.mask = postPass(postShaftMaskShader, {
    ...depthUniforms(),
    view: { value: null },
    sun: postFx.sunUv,
    aspect: { value: 1 },
  });
  postFx.shaft = [1, 1 / 12].map((span) =>
    postPass(postShaftShader, { source: { value: null }, sun: postFx.sunUv, span: { value: span } }, { SHAFT_TAPS: 12 }),
  );
  // Each pass keeps its own material, so its textures and texel size are set
  // only when the view changes size. Passes with the same shader share a program.
  postFx.passes.push(
    postPass(postDownShader, { source: { value: null }, texel: { value: new T.Vector2() }, ...s, ...scaled }, { PREFILTER: '' }),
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
    depth: { value: null },
    occlusion: { value: null },
    shafts: { value: null },
    viewTexel: { value: new T.Vector2() },
    bloomTexel: { value: new T.Vector2() },
    occlusionTexel: { value: new T.Vector2() },
    clip: { value: new T.Vector2() },
    exposure: s.exposure,
    ...scaled,
  };
  for (const k of ['strength', 'trim', 'sharpen', 'contrast', 'pivot', 'saturation', 'vibrance', 'polarizer', 'vignette', 'aspect', 'occlude'])
    uniforms[k] = { value: 1 };
  for (const k of ['balance', 'lift', 'gamma', 'gain', 'shadows', 'highlights', 'shaftTint']) uniforms[k] = { value: new T.Vector3() };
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
  // Disposing the view also frees its depth texture.
  for (const t of [postFx.view, ...postFx.down, ...postFx.up, ...postFx.extra]) t.dispose();
  postFx.view = null;
  postFx.down.length = 0;
  postFx.up.length = 0;
  postFx.extra.length = 0;
  // Drop references to the freed textures until postResize() sets new ones.
  for (const pass of postEffectPasses())
    for (const k of ['source', 'base', 'view', 'bloom', 'depth', 'occlusion', 'shafts'])
      if (pass.uniforms[k]) pass.uniforms[k].value = null;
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
  // Occlusion at half resolution: estimate into the first target, blur
  // across into the second and back down into the first. Shafts at a quarter.
  const [occA, occB, shaftA, shaftB] = postFx.extra,
    depth = postFx.view.depthTexture,
    hw = Math.max(1, Math.round(w / 2)),
    hh = Math.max(1, Math.round(h / 2));
  occA.setSize(hw, hh);
  occB.setSize(hw, hh);
  shaftA.setSize(Math.max(1, Math.round(w / 4)), Math.max(1, Math.round(h / 4)));
  shaftB.setSize(shaftA.width, shaftA.height);
  // Allocate now: the shaft targets are drawn only while the sun is in view,
  // and the effects should hold the same buffers whichever way you face.
  for (const t of postFx.extra) renderer.initRenderTarget(t);
  const a = postFx.ao.uniforms;
  a.depth.value = depth;
  a.depthTexel.value.set(1 / w, 1 / h);
  postFx.blur[0].uniforms.source.value = occA.texture;
  postFx.blur[0].uniforms.texel.value.set(1 / hw, 0);
  postFx.blur[1].uniforms.source.value = occB.texture;
  postFx.blur[1].uniforms.texel.value.set(0, 1 / hh);
  const m = postFx.mask.uniforms;
  m.depth.value = depth;
  m.view.value = postFx.view.texture;
  m.aspect.value = w / h;
  postFx.shaft[0].uniforms.source.value = shaftA.texture;
  postFx.shaft[1].uniforms.source.value = shaftB.texture;
  f.depth.value = depth;
  f.occlusion.value = occA.texture;
  f.occlusionTexel.value.set(1 / hw, 1 / hh);
  f.shafts.value = shaftA.texture;
}
// Every pass material, for compiling and for dropping freed textures.
function postEffectPasses() {
  return postFx.ao ? [postFx.ao, ...postFx.blur, postFx.mask, ...postFx.shaft, ...postFx.passes] : postFx.passes;
}
// The passes of one frame in order, each with the target it draws into (null
// for the canvas). Shafts are drawn only while the sun is in or near the view.
function postSteps(all = false) {
  const [occA, occB, shaftA, shaftB] = postFx.extra,
    steps = [
      [postFx.ao, occA],
      [postFx.blur[0], occB],
      [postFx.blur[1], occA],
    ];
  if (all || postFx.final.uniforms.shaftTint.value.lengthSq() > 0)
    steps.push([postFx.mask, shaftA], [postFx.shaft[0], shaftB], [postFx.shaft[1], shaftA]);
  const targets = [...postFx.down, ...postFx.up.slice().reverse()];
  postFx.passes.forEach((pass, i) => steps.push([pass, targets[i] || null]));
  return steps;
}
// The sun's place on screen for the shafts, and how strongly they show: they
// fade out as the sun leaves the view and are off behind the camera.
function postSun(look) {
  const f = postFx.final.uniforms,
    tint = f.shaftTint.value.set(0, 0, 0);
  if (!look.shafts || typeof skyHaze !== 'object') return;
  const v = postFx.sun.set(skyHaze.sun.x, skyHaze.sun.y, skyHaze.sun.z).transformDirection(camera.matrixWorldInverse),
    e = camera.projectionMatrix.elements,
    w = -v.z;
  if (w < 0.05) return;
  const x = ((e[0] * v.x + e[4] * v.y + e[8] * v.z) / w) * 0.5 + 0.5,
    y = ((e[1] * v.x + e[5] * v.y + e[9] * v.z) / w) * 0.5 + 0.5,
    off = Math.max(Math.abs(x - 0.5), Math.abs(y - 0.5)),
    seen = look.shafts * clamp(1.6 - 1.4 * off, 0, 1) * clamp((w - 0.05) * 4, 0, 1);
  if (seen < 0.01) return;
  postFx.sunUv.value.set(x, y);
  tint.set(sun.color.r, sun.color.g, sun.color.b).multiplyScalar(seen);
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
  f.occlude.value = look.ao;
  const near = camera.near,
    far = camera.far,
    e = camera.projectionMatrix.elements;
  for (const pass of [postFx.ao, postFx.mask, postFx.final]) pass.uniforms.clip.value.set(near, far);
  postFx.ao.uniforms.proj.value.set(e[0], e[5]);
  // Radius, strength, and the distances over which the occlusion fades out.
  postFx.ao.uniforms.ao.value.set(look.aoRadius, look.ao > 0 ? 3.6 : 0, 70, 150);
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
// With postScale below 1 the scene draws with that share of the pixels on
// each axis and the passes after it at their usual size. Returns the scale
// drawn: 1 without the effects, which always draw directly at full size.
function renderView(ahead = false) {
  const scale = postScale;
  if (!look.rich || !postSetup()) {
    if (!look.rich) postRelease();
    if (!ahead) renderer.render(scene, camera);
    return 1;
  }
  postResize();
  postGrade(postLooks[mode]);
  const view = postFx.view,
    { width: w, height: h } = postFx,
    vw = scale < 1 ? Math.max(1, Math.round(w * scale)) : w,
    vh = scale < 1 ? Math.max(1, Math.round(h * scale)) : h,
    count = renderer.info.render,
    sign = [camera.position.toArray(), camera.quaternion.toArray(), camera.projectionMatrix.elements, w, h, vw, vh, mode].join(),
    held = postFx.held?.sign === sign && postFx.held;
  postFx.held = null;
  postFx.shared.viewScale.value.set(vw / w, vh / h);
  postFx.shared.viewLimit.value.set((vw - 0.5) / w, (vh - 0.5) / h);
  if (held) for (const k of ['calls', 'triangles', 'points', 'lines']) count[k] += held[k];
  else {
    const fog = scene.fog && postCurve === 'ACESFilmic' ? scene.fog.color : null,
      haze = fog && fog.clone();
    if (fog) fog.copy(postFog(haze, renderer.toneMappingExposure * postLooks[mode].exposure));
    view.viewport.set(0, 0, vw, vh);
    renderer.setRenderTarget(view);
    // The target is bound and allocated at its full size; for the draw it
    // reports the drawn part, so the multisample resolve at the end of the
    // render copies only that part. Its clear still covers the whole
    // target, which a tiled GPU does for free.
    view.width = vw;
    view.height = vh;
    try {
      renderer.render(scene, camera);
    } finally {
      view.width = w;
      view.height = h;
      view.viewport.set(0, 0, w, h);
    }
    if (fog) fog.copy(haze);
  }
  // After the view is drawn, so the camera's matrices are current.
  postSun(postLooks[mode]);
  for (const [pass, target] of postSteps()) {
    if ((held && target) || (ahead && !target)) continue;
    postFx.screen.material = pass;
    renderer.setRenderTarget(target);
    renderer.render(postFx.scene, postFx.camera);
  }
  if (!ahead) return vw === w && vh === h ? 1 : scale;
  renderer.setRenderTarget(null);
  postFx.held = { sign, calls: count.calls, triangles: count.triangles, points: count.points, lines: count.lines };
  return vw === w && vh === h ? 1 : scale;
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
  if (rich)
    for (const [pass, target] of postSteps(true)) {
      postFx.screen.material = pass;
      renderer.setRenderTarget(target);
      renderer.compile(postFx.scene, postFx.camera);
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
