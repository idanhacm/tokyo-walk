// The camera. With "Rich effects" ticked in Help (the default) the view renders
// into a multisampled half-float target whose depth is resolved into a
// texture. Ambient occlusion is estimated from that depth at half resolution
// and smoothed with a depth-aware blur; light shafts stream from a visible sun
// through gaps in the skyline at quarter resolution. A small share of all the
// light scatters through a mip chain at half resolution and below, as a lens
// spreads it, then one last pass softens hard edges and crisps fine detail,
// shifts red and blue apart toward the edges of the frame, darkens creases by
// the occlusion, adds the shafts and the scattered light, darkens the corners
// as a lens does, sets the exposure and the white balance, applies the
// photographic curve (postToneCurve), grades for the light mode and adds a
// fine grain that also hides banding. The exposure follows the eye: a meter
// carried down the bloom chain measures each frame's brightness, and the
// exposure moves toward what the view asks for within a range about the
// light's own, as eyes adapt to a dark lane or a bright sky (postEye). Every
// pass draws through
// renderer.render, so the frame time readout counts it. Unticked, or where the
// browser cannot render to float targets, the view draws straight to the
// canvas through the same curve (renderer.toneMapping), without the grade.
// While the player moves on a GPU that cannot keep up, the view may draw into
// the lower left part of its target at a smaller scale (renderView's scale,
// chosen in walk.js): the passes that read the view and its depth map the
// screen onto that part (viewScale) and never read past its drawn edge
// (viewLimit). The targets keep their size, so nothing is reallocated.

// One look per light mode: daylight, golden hour, night.
//   exposure     multiplies the ward's renderer.toneMappingExposure
//   threshold    exposed brightness where the scattered light starts (0: all
//                light scatters, as in a lens); knee softens the start
//   bloom        share of the light scattered; scatter (0-1) is its reach;
//                glow tints it (the wide scatter of a lens runs a little red)
//   balance      white balance, a linear RGB multiplier before the curve
//   contrast     in log space about the pivot brightness, before the curve
//   sharpen      crispness of fine, low-contrast detail; soften blurs hard,
//                high-contrast edges a touch, as a lens does. Both stay within
//                each pixel's neighbours, so neither can ring
//   fringe       lateral colour: red and blue shift apart by this share of
//                the distance from the centre
//   saturation   overall; vibrance lifts muted colours; polarizer deepens blue sky
//   lift, gamma, gain    per channel on the display image
//   shadows, highlights  split toning added to dark and bright display tones
//   vignette     light lost towards the corners, falling off as a lens does
//   grain        amplitude of the sensor grain on mid tones, in display units
//   ao           strength of the ambient occlusion; aoRadius its reach in metres
//   shafts       strength of the light shafts from a sun in or near the view
// The eye adapts to the light it sees (postEye): it measures the view's
// brightness each frame and moves the exposure toward it.
//   meter        the band of brightness (log2 of the scene's light before
//                exposure, as the eye measures it) in which the eye holds the
//                base exposure: it spans the map stops in this light, so they
//                keep their look within a fifth of a stop
//   adapt        the share of a difference beyond the band that the eye makes
//                up, opening up in a darker view and closing down in a brighter
//   range        lowest and highest EV the exposure moves from its base
const postLooks = [
  {
    exposure: 1, threshold: 0, knee: 0.5, bloom: 0.015, scatter: 0.62, glow: [1.04, 1, 0.94],
    sharpen: 0.3, soften: 0.14, fringe: 0.0011,
    balance: [1, 1, 1], contrast: 1, pivot: 0.18, saturation: 1.04, vibrance: 0.04, polarizer: 0.04,
    lift: [0, 0, 0.001], gamma: [1, 1, 1], gain: [1, 1, 1],
    shadows: [-0.004, 0, 0.006], highlights: [0.006, 0.003, -0.004], vignette: 0.16, grain: 0.007,
    ao: 0.9, aoRadius: 1, shafts: 0.2,
    meter: [-3.25, -2.6], adapt: [0.6, 0.8], range: [-1, 1.2],
  },
  {
    exposure: 1, threshold: 0, knee: 0.5, bloom: 0.035, scatter: 0.7, glow: [1.06, 1, 0.9],
    sharpen: 0.25, soften: 0.14, fringe: 0.0011,
    balance: [1.03, 1, 0.95], contrast: 1, pivot: 0.14, saturation: 1.03, vibrance: 0.04, polarizer: 0.02,
    lift: [0.001, 0, 0], gamma: [1, 1, 1], gain: [1, 1, 1],
    shadows: [-0.006, -0.002, 0.01], highlights: [0.012, 0.004, -0.008], vignette: 0.18, grain: 0.009,
    ao: 0.9, aoRadius: 1, shafts: 0.6,
    meter: [-4.25, -2.95], adapt: [0.6, 0.8], range: [-1, 1.2],
  },
  {
    exposure: 1, threshold: 0.75, knee: 0.55, bloom: 0.44, scatter: 0.58, glow: [1.08, 1, 0.88],
    sharpen: 0.15, soften: 0.16, fringe: 0.0011,
    balance: [1, 1, 1], contrast: 1, pivot: 0.05, saturation: 1.02, vibrance: 0.03, polarizer: 0,
    lift: [0.004, 0.004, 0.005], gamma: [1, 1, 1], gain: [1, 1, 1],
    shadows: [-0.004, 0, 0.006], highlights: [0.008, 0.003, -0.006], vignette: 0.18, grain: 0.016,
    ao: 0.85, aoRadius: 0.9, shafts: 0,
    meter: [-6.75, -4.8], adapt: [0.6, 0.8], range: [-0.8, 1.2],
  },
];
// Seconds the eye takes to come most of the way (1 - 1/e) to a brighter view
// and to a darker one: it closes down quickly and opens up slowly.
const POST_EYE_BRIGHTER = 0.45,
  POST_EYE_DARKER = 1.1;
// Practical lights burn brighter at golden hour and night with the effects
// on, which gives the scattered light its source: a multiplier per light mode
// for the emissive materials whose names match. The direct render keeps the
// ward's own levels. At night the lens scatters nearly half of the light
// above the threshold, mostly close by: lamps, lanterns and signs get a soft
// halo as in a photograph, while lit walls, below the threshold, stay clean.
const postPractical = [
  [/^lantern/, [1, 1.3, 1.45]],
  [/^(sign|shop|wares)/, [1, 1.12, 1.45]],
  [/^glow$/, [1, 1.15, 1.35]],
];
// The look's values that the last pass takes as they are.
const postScalars = ['sharpen', 'soften', 'fringe', 'contrast', 'pivot', 'saturation', 'vibrance', 'polarizer', 'vignette', 'grain'],
  postColors = ['balance', 'lift', 'gamma', 'gain', 'shadows', 'highlights', 'glow'];
// The tone curve, the same with the effects and without them (three.js's
// CustomToneMapping, replaced below before any material compiles). A
// photographic response, x^a / (x^(a*d)*b + c) from Timothy Lottes's
// "Advanced Techniques and Optimization of HDR Color Pipelines" (GDC 2016):
// contrast a about middle grey, a shoulder that rolls highlights off over
// several stops up to white at hdrMax, and a toe that keeps shadows readable.
// It maps the brightest channel and scales the others with it, so hues keep
// their place instead of reds running orange and blues cyan as they brighten,
// with the channels spread a little further apart (saturation), as a camera's
// curve on each channel does to colours in the mid tones; near white the
// channels bleed into each other (cross talk), so a very bright light still
// turns white at its core, as on a sensor or film. Green, between the other
// two in the spectrum, takes their light first (greenLead), so a bright red
// lantern burns through orange to white rather than through pink.
const postToneCurve = { hdrMax: 8, contrast: 1.6, shoulder: 1, midIn: 0.18, midOut: 0.18, saturation: 1.25, crossTalk: 7, greenLead: 0.65, crossSaturation: 16 };
(() => {
  const { hdrMax: m, contrast: a, shoulder: d, midIn: i, midOut: o } = postToneCurve,
    // b and c put middle grey at midOut and hdrMax at white.
    c = (m ** (a * d) * i ** a - m ** a * i ** (a * d) * o) / (m ** (a * d) * o - i ** (a * d) * o),
    b = (i ** a - o * c) / (i ** (a * d) * o);
  Object.assign(postToneCurve, { b, c });
  // Runs for every fragment when the effects are off, so the powers go
  // through one log2 each and the last one, a power of two, by squaring.
  const { saturation, crossTalk, greenLead, crossSaturation: n } = postToneCurve,
    f = (v) => v.toFixed(7),
    squares = Math.log2(n),
    spread = Number.isInteger(squares) ? 'ratio *= ratio; '.repeat(squares) : `ratio = pow( ratio, vec3( ${f(n)} ) );`,
    stub = 'vec3 CustomToneMapping( vec3 color ) { return color; }',
    chunk = T.ShaderChunk.tonemapping_pars_fragment;
  postToneCurve.ready = chunk.includes(stub);
  T.ShaderChunk.tonemapping_pars_fragment = chunk.replace(
    stub,
    `vec3 CustomToneMapping( vec3 color ) {
	color = max( color * toneMappingExposure, 0. );
	float peak = max( max( color.r, color.g ), max( color.b, 1e-6 ) );
	float z = pow( peak, ${f(a)} );
	float y = min( z / ( ${d === 1 ? 'z' : `pow( z, ${f(d)} )`} * ${f(b)} + ${f(c)} ), 1. );
	vec3 ratio = exp2( log2( max( color / peak, 1e-30 ) ) * ${f(saturation / n)} );
	float bleed = log2( max( y, 1e-6 ) ) * ${f(crossTalk)};
	ratio = mix( ratio, vec3( 1. ), exp2( vec3( bleed, bleed * ${f(greenLead)}, bleed ) ) );
	${spread}
	return y * ratio;
}`,
  );
})();
// The same curve on the brightest channel, for postFog().
function postToneMap(x) {
  const { contrast: a, shoulder: d, b, c } = postToneCurve,
    z = Math.max(x, 0) ** a;
  return Math.min(1, z / (z ** d * b + c));
}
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
// The eye's adaptation. Its state lives on the GPU, in two single-pixel
// targets drawn in turn (postEyeShader), so no frame waits to read it back:
// only on a fast device is it read back, a frame or two late, to tell when
// a view that has come to rest has finished adapting (postSettling).
const postEye = {
  state: [],
  front: 0,
  // The next frame takes the exposure its view asks for at once: after a
  // load, a travel or a change of light.
  snap: true,
  // When the effects last drew a frame and where the eye stood then; since
  // when the view has not moved.
  drawn: 0,
  at: new T.Vector3(Infinity, 0, 0),
  turn: new T.Quaternion(),
  still: 0,
  // The interval between frames drawn back to back, and when the last frame
  // asked (as in skySettling).
  pace: 0,
  asked: 0,
  // EV between the exposure and its goal when last read back, a read in
  // flight, and a count of snaps that tells a stale read.
  gap: 0,
  reading: false,
  snaps: 0,
  unreadable: false,
};
// The scale the next renderView() draws the scene at; walk.js sets it for a
// frame in which the view moves and puts it back to 1 after.
let postScale = 1;
const postVertex = 'varying vec2 vUv;\nvoid main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';
// 13 taps in the pattern from the Call of Duty bloom: a centre box weighted
// one half and four corner boxes one eighth each. The first pass weights each
// box by 1/(1+luma/4) so a single hot pixel cannot flicker, yet a lamp a few
// pixels wide still spreads its light, then keeps only light above the soft
// threshold. Alpha carries the log2 of the brightness before the threshold
// down the chain, for the eye's meter: an average of logs, as a camera's
// meter takes.
const postDownShader = `
uniform sampler2D source;uniform vec2 texel;uniform float exposure,threshold,knee;
varying vec2 vUv;
#ifdef PREFILTER
#define TAP vec3
uniform vec2 viewScale,viewLimit;
// One invalid HDR sample at a grazing angle would propagate across all
// six bloom levels. Limit it here before it reaches the exposure meter.
vec3 tap(float x,float y){
  vec3 c=texture2D(source,min((vUv+vec2(x,y)*texel)*viewScale,viewLimit)).rgb;
  return any(isnan(c)) ? vec3(0.) : clamp(c,0.,4096.);
}
#else
#define TAP vec4
vec4 tap(float x,float y){return texture2D(source,vUv+vec2(x,y)*texel);}
#endif
float weight(vec3 c){return 1./(1.+dot(c,vec3(.2126,.7152,.0722))*exposure*.25);}
void main(){
  TAP a=tap(-2.,2.),b=tap(0.,2.),c=tap(2.,2.),d=tap(-2.,0.),e=tap(0.,0.),f=tap(2.,0.);
  TAP g=tap(-2.,-2.),h=tap(0.,-2.),i=tap(2.,-2.),j=tap(-1.,1.),k=tap(1.,1.),l=tap(-1.,-1.),m=tap(1.,-1.);
#ifdef PREFILTER
  vec3 b0=(j+k+l+m)*.25,b1=(a+b+d+e)*.25,b2=(b+c+e+f)*.25,b3=(d+e+g+h)*.25,b4=(e+f+h+i)*.25;
  float w0=.5*weight(b0),w1=.125*weight(b1),w2=.125*weight(b2),w3=.125*weight(b3),w4=.125*weight(b4);
  vec3 s=(b0*w0+b1*w1+b2*w2+b3*w3+b4*w4)/(w0+w1+w2+w3+w4);
  // A single non-finite HDR highlight would spread across hundreds of
  // pixels through the bloom chain, then poison the eye adaptation.
  if(any(isnan(s)) || any(isinf(s))) s=vec3(0.);
  float meter=log2(max(dot(s,vec3(.2126,.7152,.0722)),1e-5));
  float bright=max(s.r,max(s.g,s.b))*exposure;
  float soft=clamp(bright-threshold+knee,0.,2.*knee);
  soft=soft*soft/(4.*knee+1e-4);
  s*=max(soft,bright-threshold)/max(bright,1e-4);
  gl_FragColor=vec4(s,meter);
#else
  gl_FragColor=e*.125+(a+c+g+i)*.03125+(b+d+f+h)*.0625+(j+k+l+m)*.125;
#endif
}`;
// The eye's meter and its adaptation, in one pass drawn into a single pixel.
// It reads the log brightness on a grid over a small level of the bloom chain,
// weighted toward the middle of the view and a little below it, where the
// street is, sorts it into a histogram and averages all but the darkest and
// brightest few percent. A view that measures within the light's band keeps
// the base exposure; beyond it, after a soft knee, the eye makes up part of
// the difference, within the range. Then the exposure moves from last
// frame's toward that goal, quickly toward a brighter view and slowly toward
// a darker one, or snaps to it (pace.w). Writes the exposure in EV from the
// base, the goal and the measure.
const postEyeShader = `
uniform sampler2D source,previous;uniform vec4 meter,range,pace;
varying vec2 vUv;
void main(){
  float hw[EYE_BINS],hx[EYE_BINS];
  for(int i=0;i<EYE_BINS;i++){hw[i]=0.;hx[i]=0.;}
  float total=0.;
  for(int y=0;y<EYE_ROWS;y++)for(int x=0;x<EYE_COLS;x++){
    vec2 uv=(vec2(x,y)+.5)/vec2(EYE_COLS,EYE_ROWS),o=(uv-vec2(.5,.44))*vec2(1.3,1.7);
    float w=exp(-2.*dot(o,o)),l=clamp(texture2D(source,uv).a,EYE_LOW,EYE_LOW+float(EYE_BINS)*EYE_STEP);
    int b=int(clamp((l-EYE_LOW)/EYE_STEP,0.,float(EYE_BINS-1)));
    hw[b]+=w;hx[b]+=w*l;total+=w;
  }
  float lo=total*EYE_TRIM,hi=total-lo,run=0.,sw=0.,sx=0.;
  for(int i=0;i<EYE_BINS;i++){
    float keep=max(min(run+hw[i],hi)-max(run,lo),0.);
    sw+=keep;sx+=keep*hx[i]/max(hw[i],1e-9);
    run+=hw[i];
  }
  // EV below the band (positive) or above it (negative).
  float L=sx/max(sw,1e-9),x=max(meter.x-L,0.)-max(L-meter.y,0.);
  float goal=clamp(sign(x)*(sqrt(x*x+EYE_KNEE*EYE_KNEE)-EYE_KNEE)*(x>0.?range.z:range.w),range.x,range.y),ev=goal;
  float was=texelFetch(previous,ivec2(0),0).r;
  if(pace.w<.5&&abs(was)<16.){
    float gap=goal-was,rate=1.-exp(-pace.x/(gap<0.?pace.y:pace.z));
    // At least .15 EV a second, so the last of the way does not drag on.
    ev=was+sign(gap)*min(abs(gap),max(abs(gap)*rate,.15*pace.x));
  }
  gl_FragColor=vec4(ev,goal,L,1.);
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
// The last pass runs on every pixel of the screen, so what does not change
// from pixel to pixel is worked out before it: the exposure the eye chose
// (read once per vertex, not per pixel), the corner and fringe offsets
// (linear across the screen), and on the CPU the constants of a light
// (kneeScale, bloomTint). Its terms that are the same in every light (a
// contrast and a gamma of 1) compile out (POST_CONTRAST, POST_GAMMA). At full
// scale (VIEW_EXACT) every read of the view, its depth and the occlusion
// lands on a texel's centre, so it fetches that texel without filtering; a
// view drawn at a smaller scale is read filtered, as it is stretched.
const postFinalVertex = `
uniform sampler2D eye;uniform vec3 balance;uniform float trim,grain,aspect,fringe;uniform vec2 viewTexel;
varying vec2 vUv,vCorner,vFringe;
flat varying vec4 vExpose;
void main(){
  vUv=uv;
  vCorner=(uv-.5)*vec2(aspect,1.)/length(vec2(aspect,1.)*.5);
  vFringe=(uv-.5)*fringe/viewTexel;
  float ev=texelFetch(eye,ivec2(0),0).r;
  ev=abs(ev)<8.?ev:0.;
  vExpose=vec4(balance*trim*exp2(ev),grain*exp2(.5*max(ev,0.)));
  gl_Position=vec4(position.xy,0.,1.);
}`;
const postFinalShader = `
#include <tonemapping_pars_fragment>
uniform float nearFocus;
uniform sampler2D view,bloom,depth,occlusion,shafts;uniform vec2 viewTexel,occlusionTexel,clip,viewScale,viewLimit;
uniform float strength,threshold,knee,kneeScale,sharpen,soften,contrast,pivot,saturation,vibrance,polarizer,vignette,exposure,occlude,seed;
uniform vec3 lift,gamma,gain,shadows,highlights,shaftTint,bloomTint;
varying vec2 vUv,vCorner,vFringe;
flat varying vec4 vExpose;
float luma(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
#ifdef VIEW_EXACT
#define VIEW_AT(dx,dy) texelFetch(view,clamp(p+ivec2(dx,dy),ivec2(0),last),0).rgb
#else
vec3 viewTap(vec2 uv){return texture2D(view,min(uv*viewScale,viewLimit)).rgb;}
#endif
float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
void main(){
#ifdef VIEW_EXACT
  // The texel under the pixel and its neighbours, clamped at the edges as
  // the filtered reads clamp.
  ivec2 p=ivec2(gl_FragCoord.xy),last=textureSize(view,0)-1;
  vec3 c=texelFetch(view,p,0).rgb,up=VIEW_AT(0,1),dn=VIEW_AT(0,-1),rt=VIEW_AT(1,0),lf=VIEW_AT(-1,0);
  float zd=texelFetch(depth,p,0).r;
#else
  vec3 c=viewTap(vUv);
  vec3 up=viewTap(vUv+vec2(0.,viewTexel.y)),dn=viewTap(vUv-vec2(0.,viewTexel.y));
  vec3 rt=viewTap(vUv+vec2(viewTexel.x,0.)),lf=viewTap(vUv-vec2(viewTexel.x,0.));
  float zd=texture2D(depth,min(vUv*viewScale,viewLimit)).r;
#endif
  if(any(isnan(c)) || any(isinf(c)))c=vec3(0.);
  vec3 lo=min(c,min(min(up,dn),min(rt,lf))),hi=max(c,max(max(up,dn),max(rt,lf)));
  // A lens resolves fine, faint detail but cannot draw a hard edge between
  // light and dark as crisply as a renderer: sharpen where the neighbours
  // differ little and blur a touch where they differ a lot.
  float edge=smoothstep(.12,.55,(luma(hi)-luma(lo))/(luma(hi)+luma(lo)+.02));
  c=clamp(c+(c-(up+dn+rt+lf)*.25)*mix(sharpen,-soften,edge),lo,hi);
  // Lateral colour: the red image is a little larger than the blue, so
  // toward the edges red comes from nearer the centre and blue from further
  // out, read along the local slope of each channel.
  vec3 gx=(rt-lf)*.5,gy=(up-dn)*.5;
  c.r=clamp(c.r-vFringe.x*gx.r-vFringe.y*gy.r,lo.r,hi.r);
  c.b=clamp(c.b+vFringe.x*gx.b+vFringe.y*gy.b,lo.b,hi.b);
  // Close inspection. A disk of taps approximates a circular aperture.
  // Gather only beyond the focal plane so the silhouette stays crisp.
  if(nearFocus>.001){
    float range=clip.x*clip.y/(clip.y-(clip.y-clip.x)*zd);
    float coc=nearFocus*smoothstep(.34,1.6,range);
    if(coc>.01){
      vec2 center=vUv*viewScale;
      vec2 radius=vec2(viewTexel.x/viewTexel.y,1.)*viewScale*.007*coc;
      vec3 disk=c;
      float weight=1.;
      vec2 dir=vec2(.985,.174);
      for(int i=0;i<16;i++){
        dir=mat2(-.73737,.67549,-.67549,-.73737)*dir;
        vec2 uv=clamp(center+dir*radius*sqrt((float(i)+.5)/16.),vec2(0.),viewLimit);
        float tap=textureLod(depth,uv,0.).r;
        float z=clip.x*clip.y/(clip.y-(clip.y-clip.x)*tap);
        float valid=smoothstep(.34,.65,z);
        disk+=textureLod(view,uv,0.).rgb*valid;
        weight+=valid;
      }
      c=mix(c,disk/weight,smoothstep(.0,.26,coc));
    }
  }
  // Occlusion, upsampled from the four nearest half-resolution pixels by how
  // close their depth is to this one's. It shades the light from the sky and
  // the surroundings, so practical lights and sunlit surfaces, which owe
  // most of their light to the lamp or the sun, keep most of theirs; the sky
  // has none to lose. The four are read whole, clamped at the edges.
  if(zd<1.&&occlude>0.){
    float rz=clip.x*clip.y/(clip.y-(clip.y-clip.x)*zd);
    vec2 t=vUv/occlusionTexel-.5,f=fract(t);
    ivec2 i0=ivec2(floor(t)),i1=min(i0+1,textureSize(occlusion,0)-1);
    i0=max(i0,ivec2(0));
    vec2 a=texelFetch(occlusion,i0,0).rg,e=texelFetch(occlusion,ivec2(i1.x,i0.y),0).rg;
    vec2 g=texelFetch(occlusion,ivec2(i0.x,i1.y),0).rg,h=texelFetch(occlusion,i1,0).rg;
    vec4 w=vec4((1.-f.x)*(1.-f.y),f.x*(1.-f.y),(1.-f.x)*f.y,f.x*f.y)/(abs(vec4(a.y,e.y,g.y,h.y)-rz)/rz*60.+.02);
    float ao=dot(w,vec4(a.x,e.x,g.x,h.x))/max(dot(w,vec4(1.)),1e-6);
    c*=mix(1.,ao,occlude*(1.-.7*smoothstep(.25,1.2,luma(c)*exposure)));
  }
  // The shafts are drawn only while the sun is in or near the view.
  if(shaftTint!=vec3(0.))c+=texture2D(shafts,vUv).rgb*shaftTint;
  // The lens scatters a share of the light wide: of all of it by day, a
  // faint veil, and at night of the light above the threshold, a broad low
  // glow round lamps and signs. Each pixel gives up the share it scatters,
  // so the glow makes no light. Smooth enough at half resolution for one
  // filtered tap.
  float bright=max(c.r,max(c.g,c.b))*exposure,soft=clamp(bright-threshold+knee,0.,2.*knee);
  soft=soft*soft*kneeScale;
  c=c*(1.-strength*max(soft,bright-threshold)/max(bright,1e-4))+texture2D(bloom,vUv).rgb*bloomTint;
  // Natural vignetting: light falls off toward the corners as cos^4 of the
  // angle off the axis would, scaled down to a gentle half stop or so. The
  // eye's adaptation sets the exposure, in EV from the light's base, with
  // the white balance (vExpose).
  float k=1.+vignette*dot(vCorner,vCorner);
  c*=vExpose.rgb/(k*k);
#ifdef POST_CONTRAST
  c=pivot*pow(max(c,0.)/pivot,vec3(contrast));
#else
  c=max(c,0.);
#endif
  float top=max(c.r,max(c.g,c.b)),y=luma(c);
  float muted=1.-(top-min(c.r,min(c.g,c.b)))/max(top,1e-4);
  float sky=polarizer*smoothstep(.18,.5,(c.b-max(c.r,c.g))/max(c.b,1e-4));
  c=max(mix(vec3(y),c,saturation+vibrance*muted+sky),0.)*(1.-.45*sky);
  gl_FragColor=vec4(CustomToneMapping(c),1.);
  #include <colorspace_fragment>
  vec3 v=gl_FragColor.rgb;
  float l=luma(v);
  v+=shadows*(1.-smoothstep(0.,.5,l))+highlights*smoothstep(.4,1.,l);
#ifdef POST_GAMMA
  v=pow(max(gain*(v+lift*(1.-v)),0.),1./gamma);
#else
  v=max(v+lift*(1.-v),0.);
#endif
  // Grain: strongest in the shadows, fading toward white where a sensor's
  // noise is smallest against the signal, and stronger as the exposure opens
  // up in the dark, as a camera's at a higher sensitivity. Two hashes make it
  // roughly Gaussian; it changes only when a frame is drawn. With the
  // interleaved gradient noise it also hides banding.
  vec2 q=gl_FragCoord.xy+seed;
  float n=hash(q)+hash(q.yx+17.17)-1.;
  float ign=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  gl_FragColor=vec4(v+n*vExpose.a*(1.-.65*smoothstep(.45,1.,l))+(ign-.5)/255.,1.);
}`;
function postPass(fragmentShader, uniforms, defines = {}, vertexShader = postVertex) {
  return new T.ShaderMaterial({
    vertexShader,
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
    if (look.quality === "high") samples = Math.min(4, renderer.capabilities.maxSamples, list && list.length ? list[0] : 0);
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
  // The eye's state, read only as whole texels: exact floats where they can
  // be drawn into.
  const exact = renderer.extensions.has('EXT_color_buffer_float') ? T.FloatType : T.HalfFloatType;
  for (let i = 0; i < 2; i++)
    postEye.state.push(postTarget(1, 1, { type: exact, minFilter: T.NearestFilter, magFilter: T.NearestFilter }));
  postEye.snap = true;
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
  // The eye: a grid of 20 × 12 readings, sorted into bins of half an EV from
  // 2^-15, trimmed by 4% at either end; a knee of a quarter of a stop.
  postFx.eye = postPass(
    postEyeShader,
    {
      source: { value: null },
      previous: { value: null },
      meter: { value: new T.Vector4() },
      range: { value: new T.Vector4() },
      pace: { value: new T.Vector4() },
    },
    { EYE_COLS: 20, EYE_ROWS: 12, EYE_BINS: 44, EYE_LOW: '-15.', EYE_STEP: '.5', EYE_TRIM: '.04', EYE_KNEE: '.25' },
  );
  const uniforms = {
    view: { value: null },
    bloom: { value: null },
    depth: { value: null },
    occlusion: { value: null },
    nearFocus: { value: 0 },
    shafts: { value: null },
    eye: { value: null },
    viewTexel: { value: new T.Vector2() },
    occlusionTexel: { value: new T.Vector2() },
    clip: { value: new T.Vector2() },
    exposure: s.exposure,
    threshold: s.threshold,
    knee: s.knee,
    ...scaled,
  };
  for (const k of [...postScalars, 'strength', 'trim', 'aspect', 'occlude', 'seed', 'kneeScale']) uniforms[k] = { value: 1 };
  for (const k of [...postColors, 'shaftTint', 'bloomTint']) uniforms[k] = { value: new T.Vector3() };
  // Two programs of the last pass share these uniforms: one for a view drawn
  // at full scale, one for a smaller one. Terms that every light leaves at
  // 1 stay out of both.
  const defines = {};
  if (postLooks.some((l) => l.contrast !== 1)) defines.POST_CONTRAST = '';
  if (postLooks.some((l) => l.gamma.some((v) => v !== 1) || l.gain.some((v) => v !== 1))) defines.POST_GAMMA = '';
  postFx.final = postPass(postFinalShader, uniforms, { ...defines, VIEW_EXACT: '' }, postFinalVertex);
  postFx.finalScaled = postPass(postFinalShader, uniforms, defines, postFinalVertex);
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
  for (const t of [postFx.view, ...postFx.down, ...postFx.up, ...postFx.extra, ...postEye.state]) t.dispose();
  postFx.view = null;
  postFx.down.length = 0;
  postFx.up.length = 0;
  postFx.extra.length = 0;
  postEye.state.length = 0;
  // Drop references to the freed textures until postResize() sets new ones.
  for (const pass of postEffectPasses())
    for (const k of ['source', 'base', 'view', 'bloom', 'depth', 'occlusion', 'shafts', 'previous', 'eye'])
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
  f.aspect.value = w / h;
  // The eye reads the bloom chain at a thirty-second of the view.
  postFx.eye.uniforms.source.value = postFx.down[4].texture;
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
  return postFx.ao ? [postFx.ao, ...postFx.blur, postFx.mask, ...postFx.shaft, postFx.eye, ...postFx.passes, postFx.finalScaled] : postFx.passes;
}
// The passes of one frame in order, each with the target it draws into (null
// for the canvas). Shafts are drawn only while the sun is in or near the view.
// The eye adapts after the bloom chain and before the last pass, whose
// program depends on the scale the view was drawn at (all: both).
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
  const scaled = postFx.shared.viewScale.value;
  postFx.passes.forEach((pass, i) => {
    if (pass === postFx.final) {
      steps.push([postFx.eye, postEye.state[1 - postEye.front]]);
      if (all) steps.push([postFx.finalScaled, null]);
      else if (scaled.x < 1 || scaled.y < 1) pass = postFx.finalScaled;
    }
    steps.push([pass, targets[i] || null]);
  });
  return steps;
}
// Sets up this frame's step of the eye (spec: the light's look) and returns
// the target it draws into. It snaps to the view's exposure after a load, a
// travel (a jump of over 20 m) or a change of light, and always on a device
// whose frames take over 50 ms (or not yet known): there no frame is drawn
// just to finish adapting, so a view at rest shows its own exposure.
function postAdapt(spec) {
  const e = postEye,
    u = postFx.eye.uniforms,
    now = performance.now(),
    fast = e.pace > 0 && e.pace <= 50 && !e.unreadable,
    snap = e.snap || !fast || camera.position.distanceTo(e.at) > 20;
  if (snap || !camera.position.equals(e.at) || !camera.quaternion.equals(e.turn)) e.still = now;
  e.at.copy(camera.position);
  e.turn.copy(camera.quaternion);
  u.meter.value.set(spec.meter[0], spec.meter[1], 0, 0);
  // At a covered threshold the bright street and a dark shelf can
  // alternate within a single step. Limit the eye's gain progressively.
  const room=typeof marketShade==='function' ? marketShade(camera.position.x,camera.position.z) : 0;
  u.range.value.set(spec.range[0], spec.range[1]-.52*room, spec.adapt[0]-.2*room, spec.adapt[1]-.22*room);
  // At most a tenth of a second a frame: a frame after a pause (or a photo)
  // goes on from the exposure shown before it.
  u.pace.value.set(clamp((now - e.drawn) / 1000, 0, 0.1), POST_EYE_BRIGHTER, POST_EYE_DARKER, snap ? 1 : 0);
  e.drawn = now;
  if (snap) {
    e.snap = false;
    e.gap = 0;
    e.snaps++;
  }
  u.previous.value = e.state[e.front].texture;
  return e.state[1 - e.front];
}
// Reads the eye's state back without waiting for the GPU, on a fast device,
// so postSettling() knows how far the exposure still has to go.
function postEyeRead(target) {
  const e = postEye;
  if (e.reading || !(e.pace > 0 && e.pace <= 50) || e.unreadable) return;
  const half = target.texture.type === T.HalfFloatType,
    buffer = half ? new Uint16Array(4) : new Float32Array(4),
    snaps = e.snaps;
  e.reading = true;
  const read = renderer.readRenderTargetPixelsAsync(target, 0, 0, 1, 1, buffer),
    gl = renderer.getContext();
  // The read is queued into a pixel buffer, which three.js leaves bound while
  // it waits for the GPU: unbind it, so a readPixels meanwhile still works.
  gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
  read
    .then(
      (px) => {
        const ev = half ? T.DataUtils.fromHalfFloat(px[0]) : px[0],
          goal = half ? T.DataUtils.fromHalfFloat(px[1]) : px[1];
        if (snaps === e.snaps) e.gap = Math.abs(goal - ev);
      },
      // Where the state cannot be read, the eye snaps as on a slow device.
      () => {
        e.unreadable = true;
        e.gap = 0;
      },
    )
    .finally(() => (e.reading = false));
}
// Called at the end of every drawn frame (walk.js): true while the eye is
// still adapting to a view at rest, on a device that draws a frame within
// 50 ms, for at most 4 s after the view came to rest. steady: the previous
// tick drew a frame too.
function postSettling(steady) {
  const e = postEye,
    now = performance.now(),
    dt = now - e.asked;
  e.asked = now;
  if (steady) e.pace = !e.pace || dt > e.pace ? dt : e.pace * 0.9 + dt * 0.1;
  return postEnabled() && !!postFx.view && e.pace > 0 && e.pace <= 50 && !e.unreadable && e.gap > 0.02 && now - e.still < 4000;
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
  f.bloomTint.value.fromArray(look.glow).multiplyScalar(look.bloom);
  f.kneeScale.value = 1 / (4 * s.knee.value + 1e-4);
  f.trim.value = look.exposure;
  f.occlude.value = look.ao;
  f.nearFocus.value = typeof closeFocus === 'function' ? closeFocus() : 0;
  const near = camera.near,
    far = camera.far,
    e = camera.projectionMatrix.elements;
  for (const pass of [postFx.ao, postFx.mask, postFx.final]) pass.uniforms.clip.value.set(near, far);
  postFx.ao.uniforms.proj.value.set(e[0], e[5]);
  // Radius, strength, and the distances over which the occlusion fades out.
  postFx.ao.uniforms.ao.value.set(look.aoRadius, look.ao > 0 ? 3.6 : 0, 70, 150);
  for (const k of postScalars) f[k].value = look[k];
  for (const k of postColors) f[k].value.fromArray(look[k]);
}
// The aerial perspective of src/sky.js mixes the haze into the lit colour
// before the tone curve, in the view target as on the canvas, so the view
// takes the fog colour as it is and hazed towers melt into the sky behind
// them. Three.js's own fog (a ward without that haze) mixes in after the
// curve on the canvas but before it in a target, which would turn the haze
// paler and the distance washed out: for that fog, swap in the colour that
// leaves the curve as bright as the canvas shows it.
function postFogAfterCurve() {
  if (postFx.fogAfter === undefined) postFx.fogAfter = !T.ShaderChunk.opaque_fragment.includes('hazeMix');
  return postFx.fogAfter;
}
function postFog(color, exposure) {
  const key = color.r + ',' + color.g + ',' + color.b + ',' + exposure;
  if (postFx.fogKey === key) return postFx.fog;
  // The canvas shows the linear fog values as display values. The curve
  // scales every channel with the brightest one, so match the brightness on
  // that channel and keep the hue of the fog.
  const rgb = [color.r, color.g, color.b],
    lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2],
    peak = Math.max(...rgb, 1e-5),
    goal = Math.min(0.999, (lum(rgb.map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))) * peak) / Math.max(lum(rgb), 1e-5));
  let lo = 0,
    hi = 4 * postToneCurve.hdrMax;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (postToneMap(mid) < goal) lo = mid;
    else hi = mid;
  }
  const k = (lo + hi) / 2 / (peak * exposure);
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
// Performance keeps live shop glass and room depth but skips the
// half-float scene, bloom pyramid, shafts, occlusion and exposure passes.
function postEnabled() {
  return look.rich && look.quality !== 'speed';
}
function renderView(ahead = false) {
  const scale = postScale;
  if (!postEnabled() || !postSetup()) {
    if (!postEnabled()) postRelease();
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
    const fog = scene.fog && postFogAfterCurve() ? scene.fog.color : null,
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
  // Fresh grain for each frame drawn; standing still draws none.
  if (!ahead) postFx.final.uniforms.seed.value = (postFx.final.uniforms.seed.value + 61.7) % 1987;
  // The eye adapts in every frame that draws the passes before the last; a
  // held frame shows what the loader's frame settled on.
  const eye = held ? null : postAdapt(postLooks[mode]);
  postFx.final.uniforms.eye.value = (eye || postEye.state[postEye.front]).texture;
  for (const [pass, target] of postSteps()) {
    if ((held && target) || (ahead && !target)) continue;
    postFx.screen.material = pass;
    renderer.setRenderTarget(target);
    renderer.render(postFx.scene, postFx.camera);
  }
  if (eye) {
    postEye.front = 1 - postEye.front;
    if (!ahead) postEyeRead(eye);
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
  const rich = postEnabled() && postSetup();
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
// Called by setLight() after the ward sets its levels. The direct draw takes
// the same curve as the effects. Several keys can share one material, so
// each is scaled once.
function postLights(n) {
  if (postToneCurve.ready) renderer.toneMapping = T.CustomToneMapping;
  // A new light: the eye takes its exposure at once.
  postEye.snap = true;
  if (!postEnabled()) return;
  const seen = new Set();
  for (const [k, m] of Object.entries(materials)) {
    const rule = postPractical.find(([test]) => test.test(k));
    if (!rule || seen.has(m) || !m.emissiveIntensity) continue;
    seen.add(m);
    m.emissiveIntensity *= rule[1][n];
  }
}
