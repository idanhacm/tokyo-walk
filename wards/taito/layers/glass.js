// Street glass. Look out from the reflected eye through an off-axis frustum
// whose near plane is the wall itself. This clips the building behind the
// window and leaves the real street, including objects behind the walker.
// Two windows into one atlas cost a single sampler, irrespective of how many
// floors, rooms and shop panes share the two most visible wall planes.
const glazing = {
  fronts: [],
  revision: 0,
  tilts: { value: [new T.Vector3(), new T.Vector3()] },
  image: { value: null },
  depths: { value: null },
  rain: { value: new T.Vector3() },
  view: null,
  planes: { value: [new T.Vector4(), new T.Vector4()] },
  crops: { value: [new T.Vector4(), new T.Vector4()] },
  eyes: { value: [new T.Vector3(), new T.Vector3()] },
  slots: [null, null],
  camera: new T.PerspectiveCamera(),
  target: null,
  updates: 0,
  lastFrame: null,
};
function glassFront(width, height, z, door = null) {
  const a = world(-width / 2, z), b = world(width / 2, z);
  glazing.fronts.push([...a, ...b, height, door]);
  if (door) glazing.fronts.push([...b, ...a, height, door]);
}
function sameGlass(a, b) {
  return a && b && a.nx * b.nx + a.nz * b.nz > 0.99996 &&
    Math.abs((a.x - b.x) * b.nx + (a.z - b.z) * b.nz) < 0.07;
}
// Cast a sparse screen grid against the nearby vertical walls. Only the first
// surface on a ray gets a vote. The grid also bounds the visible part of a
// very long block, so a nearby pane uses the full resolution of its capture.
function visibleGlass() {
  const { x, y, z } = camera.position, faces = [];
  const forward = camera.getWorldDirection(new T.Vector3());
  function add([a, b, c, d, h], sill = 0, opening = 0) {
    if (x < Math.min(a, c) - 48 || x > Math.max(a, c) + 48 ||
        z < Math.min(b, d) - 48 || z > Math.max(b, d) + 48) return;
    const len = Math.hypot(c - a, d - b), nx = (b - d) / len, nz = (c - a) / len;
    const depth = (x - a) * nx + (z - b) * nz;
    if (depth <= 0.09 || depth > 48) return;
    const start = (x - a) * nz - (z - b) * nx;
    // Yaw the virtual camera towards the reflected view. A head-on
    // frustum would squeeze a whole block into a few hundred pixels when
    // walking parallel to the shops. Keep pitch in the off-axis crop.
    const angle = Math.atan2(forward.z * nx - forward.x * nz, -forward.x * nx - forward.z * nz);
    const tilt = Math.max(-1.32, Math.min(1.32, angle));
    faces.push({ x: a, z: b, nx, nz, len, h, sill, opening, start, depth, score: 0,
      cos: Math.cos(tilt), sin: Math.sin(tilt),
      left: Infinity, right: -Infinity, bottom: Infinity, top: -Infinity });
  }
  for (const s of loaded) {
    if (!s.details || Math.hypot(s.x - x, s.z - z) >= 130) continue;
    for (const face of s.details) add(face);
    for (const pane of s.details.insideGlass || []) add(pane, pane[5]);
  }
  for (const front of glazing.fronts) add(front, 0, (front[5]?.open || 0) * .91);
  const v = new T.Vector3(), H = Math.tan(camera.fov * PI / 360), W = H * camera.aspect;
  // Performance mode uses 91 rays for the smaller capture instead of
  // 171. Scale the crop padding and voting weights with the cell area.
  const fast = typeof look === 'object' && look.quality === 'speed';
  const cols = fast ? 6 : 9, rows = fast ? 3 : 4;
  const weight = 171 / ((2*cols+1)*(2*rows+1));
  for (let i = -cols; i <= cols; i++) for (let j = -rows; j <= rows; j++) {
    v.set(i * W / cols, j * H / rows, -1).applyQuaternion(camera.quaternion);
    let hit, distance = 52, along, height;
    for (const f of faces) {
      const toward = -v.x * f.nx - v.z * f.nz;
      if (toward * distance <= f.depth) continue;
      const t = f.depth / toward, u = f.start + (v.x * f.nz - v.z * f.nx) * t;
      if (u < 0 || u > f.len || y + t * v.y < f.sill || y + t * v.y > f.h) continue;
      if (f.opening && Math.abs(u - f.len / 2) < f.opening && y + t*v.y < 2.25) continue;
      hit = f;
      distance = t;
      along = f.start - u; // right in the mirror camera
      height = t * v.y;
    }
    if (!hit) continue;
    const f = hit, { depth, cos, sin } = f;
    const range = depth * cos + along * sin;
    if (range <= .01) continue;
    const scale = depth / range;
    const u = (cos * along - sin * depth) * scale, v0 = height * scale;
    const margin = .09 + distance * scale * W / (cols-2);
    const pad = .09 + distance * scale * H / (rows-1);
    f.left = Math.min(f.left, u - margin);
    f.right = Math.max(f.right, u + margin);
    f.bottom = Math.min(f.bottom, v0 - pad);
    f.top = Math.max(f.top, v0 + pad);
    f.score += weight * (1.45 - 0.45 * Math.abs(i) / cols) / (1 + distance * 0.05);
  }
  const visible = [];
  for (const f of faces) {
    if (!f.score) continue;
    const existing = visible.find((a) => sameGlass(a, f));
    if (!existing) visible.push(f);
    else {
      existing.score += f.score;
      existing.left = Math.min(existing.left, f.left);
      existing.right = Math.max(existing.right, f.right);
      existing.bottom = Math.min(existing.bottom, f.bottom);
      existing.top = Math.max(existing.top, f.top);
    }
  }
  // A little hysteresis keeps adjacent walls from trading places on each step.
  for (const f of visible) if (glazing.slots.some((s) => sameGlass(s, f))) f.score *= 1.24;
  return visible.filter((f) => f.score > 1.6).sort((a, b) => b.score - a.score).slice(0, 2);
}
function glassWidth() {
  const quality = typeof look === 'object' && look.quality;
  const cap = quality === 'high' ? 1024 : quality === 'speed' ? 384 : 640;
  return Math.min(cap, Math.max(384, Math.round(innerWidth * .8)));
}
function captureGlass(f, index, now) {
  const g = glazing, eye = g.camera, { x, y, z } = camera.position, { nx, nz, depth } = f;
  if (!g.target) {
    // Keep distant lettering legible without allocating a full display per mirror.
    const w = glassWidth();
    g.target = new T.WebGLRenderTarget(w * 2, Math.round(w * 0.75), {
      type: renderer.extensions.has('EXT_color_buffer_float') ? T.HalfFloatType : T.UnsignedByteType,
      depthTexture: new T.DepthTexture(w * 2, Math.round(w * .75), T.UnsignedIntType),
      generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter,
    });
    g.target.scissorTest = true;
  }
  const rt = g.target, w = rt.width / 2;
  rt.viewport.set(index * w, 0, w, rt.height);
  rt.scissor.copy(rt.viewport);
  eye.position.set(x - 2 * depth * nx, y, z - 2 * depth * nz);
  const { cos = 1, sin = 0 } = f;
  eye.lookAt(eye.position.x + nx * cos - nz * sin, y, eye.position.z + nz * cos + nx * sin);
  eye.near = depth + 0.075;
  eye.far = depth + 155;
  const scale = eye.near / depth;
  eye.projectionMatrix.makePerspective(f.left * scale, f.right * scale, f.top * scale,
    f.bottom * scale, eye.near, eye.far);
  // Oblique near plane in eye space: -sin*X - cos*Z = near.
  // Map it to clip z = -w and the opposite far corner to z = w.
  // Store the same coefficient for depth reprojection in paneSample.
  const edge = (sin > 0 ? f.left : f.right) / depth;
  const span = cos - sin * edge - eye.near / eye.far;
  const m = eye.projectionMatrix.elements;
  m[2] = -2 * sin / span;
  m[10] = 1 - 2 * cos / span;
  m[14] = -2 * eye.near / span;
  eye.projectionMatrixInverse.copy(eye.projectionMatrix).invert();
  eye.updateMatrixWorld();
  // Do not bind the atlas for reading while writing it, even in an untaken
  // shader branch. Preserve pending shadow work for the primary camera.
  const old = renderer.getRenderTarget(), shadowUpdate = renderer.shadowMap.needsUpdate;
  const enabled = g.planes.value.map((p) => p.w);
  const cars = typeof traffic === 'object' && traffic.cars.length;
  g.image.value = g.depths.value = null;
  for (const p of g.planes.value) p.w = 0;
  renderer.shadowMap.needsUpdate = false;
  try {
    if (cars) trafficDraw(eye);
    renderer.setRenderTarget(rt);
    renderer.render(scene, eye);
  } finally {
    renderer.setRenderTarget(old);
    renderer.shadowMap.needsUpdate = shadowUpdate;
    g.image.value = rt.texture;
    g.depths.value = rt.depthTexture;
    g.planes.value.forEach((p, i) => p.w = enabled[i]);
    if (cars) trafficDraw();
  }
  g.tilts.value[index].set(cos, sin, span);
  g.planes.value[index].set(nx, nz, nx * f.x + nz * f.z, 1);
  g.crops.value[index].set(f.left, f.bottom, 1 / (f.right - f.left), 1 / (f.top - f.bottom));
  g.eyes.value[index].copy(eye.position);
  g.slots[index] = { ...f, px: x, py: y, pz: z, yaw: player.yaw, pitch: player.pitch,
    aspect: camera.aspect, fov: camera.fov, revision: g.revision, wet: g.rain.value.x, mode, now, life: typeof lifeTime === 'undefined' ? 0 : lifeTime.value };
  g.updates++;
}
// Draw at most one auxiliary view per frame. A still scene needs no timer.
// Return true only when another plane is waiting to be drawn.
function reflectGlass(now) {
  const g = glazing;
  const { x, y, z } = camera.position, q = camera.quaternion;
  const time = typeof lifeTime === 'undefined' ? 0 : lifeTime.value;
  if (typeof rainState !== 'undefined') {
    const w = rainState.weather;
    g.rain.value.set(Math.max(w.rain, .38 * surfaceWet.value), w.rain, reduced ? 0 : time);
  }
  const off = typeof look === "object" && !look.rich;
  if (off || (g.target && g.target.width !== 2 * glassWidth())) {
    if (g.target) g.target.dispose();
    g.view = g.target = g.image.value = g.depths.value = null;
    g.slots.fill(null);
    g.lastFrame = null;
    g.planes.value.forEach((p) => p.w = 0);
    if (off) return false;
  }
  // With a stationary observer, vehicles, rain and opening doors move but
  // the screen coverage of the wall planes does not. Reuse the vote.
  const quality = typeof look === 'object' && look.quality;
  const v = g.view;
  if (!v || x !== v.x || y !== v.y || z !== v.z || !v.q.equals(q) ||
      camera.aspect !== v.aspect || camera.fov !== v.fov || v.size !== loaded.size ||
      v.quality !== quality || v.fronts !== g.fronts.length) {
    g.view = { quality, x, y, z, q: q.clone(), aspect: camera.aspect, fov: camera.fov,
      size: loaded.size, fronts: g.fronts.length, faces: visibleGlass() };
  }
  const faces = g.view.faces, chosen = [null, null], pending = [];
  // A third visible wall may overtake the current pair as the walker
  // turns. Ease through each wall's own fallback, never through another
  // wall's picture. Keep a still camera awake only during the transition.
  const dt = g.lastFrame === null ? 0 : Math.max(0, now - g.lastFrame);
  g.lastFrame = now;
  const fade = reduced || dt > 350 ? 1 : Math.min(1, dt / 125);
  let fading = false;
  const period = quality === 'speed' ? 150 : quality === 'high' ? 32 : 88;
  const slow = typeof life === 'object' && life.pace > 42;
  for (const f of faces) {
    const i = g.slots.findIndex((s) => sameGlass(s, f));
    if (i >= 0) chosen[i] = f;
  }
  for (const f of faces) if (!chosen.includes(f)) chosen[chosen.indexOf(null)] = f;
  for (let i = 0; i < 2; i++) {
    const s = g.slots[i], f = chosen[i];
    const plane = g.planes.value[i];
    const current = s && s.mode === mode && camera.aspect === s.aspect && camera.fov === s.fov;
    const shift = current ? Math.hypot(x - s.px, y - s.py, z - s.pz) : Infinity;
    const fresh = current && sameGlass(s, f);
    // A cut, travel or change of light invalidates the old view immediately.
    const continuous = shift < .65 && !reduced;
    if (!fresh) {
      if (continuous && plane.w > fade) {
        plane.w -= fade;
        fading = true;
        continue;
      }
      plane.w = 0;
      if (!f) { g.slots[i] = null; continue; }
    } else if (plane.w < 1) {
      plane.w = continuous ? Math.min(1, plane.w + fade) : 1;
      if (plane.w < 1) fading = true;
    }
    const weight = fresh ? plane.w : continuous ? Math.max(.04, fade) : 1;
    const turn = fresh ? Math.max(Math.abs(player.yaw - s.yaw), Math.abs(player.pitch - s.pitch)) : Infinity;
    const live = fresh && time - s.life > (slow ? .28 : .09);
    const moved = !fresh || s.revision !== g.revision || Math.abs(g.rain.value.x - s.wet) > .04 ||
      shift > (slow ? .105 : .035) || turn > (slow ? .11 : .065);
    // Doors can change every tick. In Performance mode coalesce scene
    // changes within one capture interval, reprojecting the same wall.
    // Request a settling frame so the last movement always appears.
    if (fresh && (quality === 'speed' || s.revision === g.revision) &&
        shift < .32 && turn < .24 && now - s.now < period) {
      if (moved) fading = true;
      continue;
    }
    if (moved || live)
      pending.push({ f, i, moved, weight, priority: fresh ? now - s.now : 1e6 + f.score });
  }
  pending.sort((a, b) => b.priority - a.priority);
  if (pending.length) {
    const { f, i, weight } = pending[0];
    captureGlass(f, i, now);
    g.planes.value[i].w = weight;
    if (weight < 1) fading = true;
  }
  return fading || (pending.length > 1 && pending[1].moved);
}

function glassUniforms(shader) {
  Object.assign(shader.uniforms, {
    paneImage: glazing.image, paneDepth: glazing.depths, paneRain: glazing.rain,
    panePlanes: glazing.planes, paneCrops: glazing.crops, paneEyes: glazing.eyes, paneTilts: glazing.tilts,
  });
}
// The ray offset shifts the sample for the slight bow of each pane, and
// corrects small changes of eye position between updates at street depth.
const glassGlsl = `
uniform sampler2D paneImage, paneDepth;
uniform vec3 paneRain; // retained water, current precipitation, time in seconds
uniform vec4 panePlanes[2], paneCrops[2];
uniform vec3 paneEyes[2], paneTilts[2];
// Unpolarized light at the front and rear interfaces of a single pane.
// cosT follows Snell's law. Sum successive internal reflections as an
// incoherent geometric series. Coatings are handled by the facade shader.
float floatGlass(float cosI){
  const float ior=1.52;
  float c=clamp(cosI,0.,1.);
  float t=sqrt(1.-(1.-c*c)/(ior*ior));
  vec2 f=(vec2(c,t)-ior*vec2(t,c))/(vec2(c,t)+ior*vec2(t,c));
  vec2 R=f*f;
  return dot(R/(1.+R),vec2(1.));
}
// Droplets live on the pane, in metres. A random subset starts sliding in
// rain, leaving a thin trail. Light refracts through the thick lower edge.
// No sine-of-a-large-number hash (distant world positions lose precision).
vec3 beadHash(vec2 id){
  vec3 h=fract(id.xyx*vec3(.1031,.1030,.0973));
  h+=dot(h,h.yxz+33.33);
  return fract((h.xxy+h.yzz)*h.zyx);
}
vec4 paneWater(vec2 metres, float dist){
  float weight=paneRain.x*(1.-smoothstep(1.8,6.,dist));
  if(weight<.01) return vec4(0.);
  vec2 cell=metres*vec2(30.,16.);
  vec3 salt=beadHash(floor(cell));
  vec2 q=fract(cell)-.5;
  float run=step(.8,salt.y)*paneRain.y;
  float cycle=fract(paneRain.z*(.13+.17*salt.y)+salt.z);
  float offset=mix(.54*(salt.z-.5),.31-.62*smoothstep(.08,.89,cycle),run);
  q-=vec2((salt.x-.5)*.68,offset);
  q.y*=1.875;
  float radius=.045+.085*salt.y;
  float aa=.016+.024*dist;
  float body=1.-smoothstep(radius-aa,radius+aa,length(q*vec2(1.,.79)));
  float trail=run*(1.-smoothstep(.0,.025+aa,abs(q.x)))*smoothstep(.05,.14,q.y)
    *(1.-smoothstep(.12,.38,q.y))*(1.-smoothstep(.30,.50,abs(fract(cell.y)-.5)));
  float glint=1.-smoothstep(.0,.055+aa,length(q-vec2(-.03,-.058)));
  return vec4(q*body/radius, body+.28*trail, glint*body)*weight;
}
// Reproject the current ray through the depth of the previous capture.
// The near and far distances match captureGlass. The depth of the next
// building differs from that of a passing taxi or a reflected cloud.
vec2 paneProject(vec2 wall, float d, vec3 tilt, vec4 crop){
  float w=tilt.x*d+tilt.y*wall.x;
  if(w<=.001) return vec2(-1.);
  return (vec2(tilt.x*wall.x-tilt.y*d,wall.y)*(d/w)-crop.xy)*crop.zw;
}
vec4 paneSample(vec3 p, vec3 normalW, vec3 ray, float blur, vec4 bead) {
  if (dot(ray,normalW)<=.0) return vec4(0.);
  for (int i=0; i<2; i++) {
    vec4 plane=panePlanes[i];
    if (plane.w<.001 || dot(plane.xy,normalW.xz)<.99996) continue;
    float gap=dot(p.xz,plane.xy)-plane.z;
    if (abs(gap)>.075) continue;
    vec2 right=vec2(-plane.y,plane.x);
    vec3 delta=p-paneEyes[i];
    vec2 atPane=vec2(dot(delta.xz,right),delta.y);
    float depth=dot(delta.xz,plane.xy)-gap;
    vec2 slope=vec2(dot(ray.xz,right),ray.y)/max(.04,dot(ray.xz,plane.xy));
    slope+=bead.xy*.055;
    vec2 origin=atPane-gap*slope;
    vec4 crop=paneCrops[i];
    vec2 drift=slope*depth-origin;
    vec3 tilt=paneTilts[i];
    vec2 guess=paneProject(origin+drift*(11./(depth+11.)),depth,tilt,crop);
    if(max(abs(guess.x-.5),abs(guess.y-.5))>.54) continue;
    // Keep the depth probe and every filtered mip footprint inside
    // this half of the atlas. Neighbouring slots can face opposite ways.
    vec2 halfPixel=vec2(1.,.5)/vec2(textureSize(paneDepth,0));
    vec2 tc=clamp(guess,halfPixel,1.-halfPixel);
    tc.x=(tc.x+float(i))*.5;
    float z=textureLod(paneDepth,tc,0.).r;
    float xSlope=(crop.x+guess.x/crop.z)/depth;
    float facing=tilt.x-tilt.y*xSlope;
    float invZ=max(0.,1.-z*tilt.z/max(.0001,facing))/(depth+.075);
    vec2 uv=paneProject(origin+drift*(1.-depth*invZ),depth,tilt,crop);
    vec2 border=min(uv,1.-uv);
    float a=smoothstep(.008,.055,min(border.x,border.y));
    if(a<.001) continue;
    float lod=blur+.85*bead.z;
    vec2 guard=halfPixel*exp2(ceil(lod)+1.);
    uv=clamp(uv,guard,1.-guard);
    uv.x=(uv.x+float(i))*.5;
    vec3 light=textureLod(paneImage,uv,lod).rgb;
    light*=1.-.24*bead.z;
    light+=bead.w*(.15+max(light.r,max(light.g,light.b)));
    return vec4(light,a*plane.w);
  }
  return vec4(0.);
}
vec4 streetImage(vec3 p, vec3 normalW, vec3 ray, float blur) {
  vec2 m=vec2(dot(p.xz,vec2(normalW.z,-normalW.x)),p.y);
  return paneSample(p,normalW,ray,blur,paneWater(m,distance(p,cameraPosition)));
}
`;

// Clear panes on real geometry, e.g. a sliding door. The reflected radiance
// is composited over the room with the pane's angular reflectance as alpha.
function clearGlass() {
  const m = new T.MeshBasicMaterial({
    color: 0xffffff, side: T.DoubleSide, transparent: true, depthWrite: false, forceSinglePass: true,
  });
  m.userData.noShadow = true;
  m.customProgramCacheKey = () => 'clearStreetGlass';
  m.onBeforeCompile = (shader) => {
    glassUniforms(shader);
    shader.uniforms.lampPower = localLighting.amount;
    shader.uniforms.paneCover = rainState.cover;
    shader.uniforms.paneCoverFrame = rainState.coverFrame;
    shader.uniforms.paneCovered = rainState.covered;
    shader.vertexShader = 'varying vec3 paneSite, paneN, paneLocal; varying vec2 paneUV;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\n paneLocal=transformed; paneUV=uv; paneSite=(modelMatrix*vec4(transformed,1.)).xyz; paneN=mat3(modelMatrix)*normal;',
    );
    shader.fragmentShader = glassGlsl +
      'varying vec3 paneSite, paneN, paneLocal; varying vec2 paneUV;uniform float lampPower, paneCovered; uniform vec3 paneCoverFrame; uniform sampler2D paneCover;\n' +
      roomStreetGlsl +
      shader.fragmentShader.replace('#include <opaque_fragment>', `
        vec3 V=normalize(paneSite-cameraPosition), N=normalize(paneN);
        float cosV=abs(dot(V,N));
        float distanceM=distance(paneSite,cameraPosition);
        vec2 m=vec2(dot(paneLocal.xz,vec2(N.z,-N.x)),paneLocal.y);
        vec2 edge=min(paneUV,1.-paneUV);
        float seal=1.-smoothstep(.005,.043,min(edge.x,edge.y*1.8));
        vec3 salt=beadHash(floor(m*vec2(35.,2.)));
        float streak=sin(38.*m.x+1.8*sin(17.*m.x+.8*m.y));
        float closeUp=1.-smoothstep(2.,9.,distanceM);
        float dust=closeUp*seal*(.42+.38*salt.x+.2*streak);
        // Look just outside the pane, avoiding the wall itself in the
        // shelter map. Rain only splashes the sill under a deep awning.
        vec4 bead=paneWater(m,distanceM);
        float damp=paneRain.x*closeUp;
        if(paneCovered>0. && damp>0.){
          vec2 sampleAt=(paneSite.xz+.42*N.xz-paneCoverFrame.xy)*paneCoverFrame.z+.5;
          float roof=textureLod(paneCover,sampleAt,0.).r*32.;
          float under=smoothstep(.08,.35,roof-paneSite.y);
          bead*=1.-under*smoothstep(.06,.5,paneSite.y);
        }
        // Strain at a gasket bows the glass. Keep normal displacement
        // pinned to leaf coordinates as the whole door slides.
        vec3 tangent=vec3(N.z,0.,-N.x);
        vec2 bow=sin((paneUV-.5)*3.14159)*vec2(.0022,.0011);
        vec3 ray=reflect(V,normalize(N+tangent*bow.x+vec3(0.,bow.y,0.)));
        float mist=damp*seal*(.6+.4*streak);
        bool inside=dot(V,N)>0.;
        if(inside) N=-N;
        vec4 reflected=paneSample(paneSite,N,ray,.18+1.75*dust+mist,bead);
        vec3 sky=mix(vec3(.19,.26,.29),vec3(.74,.87,1.),smoothstep(-.2,.55,ray.y));
        float daylight=1.-clamp(lampPower,0.,1.);
        vec3 fallback=sky*mix(.055,1.,daylight);
        if(reflected.a<.999 && !inside){
          vec4 street=roomStreet(ray,paneSite,N,vec3(.06+.65*daylight),vec3(0.));
          fallback=mix(fallback,street.rgb,street.a);
        }
        if(inside)fallback=vec3(.18,.12,.075);
        vec3 tint=mix(vec3(.94,.995,.976),vec3(.76,.91,.86),pow(1.-cosV,2.));
        outgoingLight=mix(fallback,reflected.rgb,reflected.a)*tint;
        outgoingLight+=vec3(.19,.175,.15)*(.18+.82*daylight)*(dust+.65*mist);
        // Two layers of shop glazing. Sum their transmitted reflections.
        float R=floatGlass(cosV);
        diffuseColor.a=min(.99,2.*R/(1.+R)+.18*bead.z+.14*dust+.12*mist);
        #include <opaque_fragment>`);
  };
  return m;
}
