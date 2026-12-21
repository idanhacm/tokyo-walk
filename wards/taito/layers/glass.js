// Street glass. Look out from the reflected eye through an off-axis frustum
// whose near plane is the wall itself. This clips the building behind the
// window and leaves the real street, including objects behind the walker.
// Two windows into one atlas cost a single sampler, irrespective of how many
// floors, rooms and shop panes share the two most visible wall planes.
const glazing = {
  fronts: [],
  image: { value: null },
  planes: { value: [new T.Vector4(), new T.Vector4()] },
  crops: { value: [new T.Vector4(), new T.Vector4()] },
  eyes: { value: [new T.Vector3(), new T.Vector3()] },
  slots: [null, null],
  camera: new T.PerspectiveCamera(),
  target: null,
  updates: 0,
};
function glassFront(width, height, z) {
  glazing.fronts.push([...world(-width / 2, z), ...world(width / 2, z), height]);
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
  function add([a, b, c, d, h]) {
    if (x < Math.min(a, c) - 48 || x > Math.max(a, c) + 48 ||
        z < Math.min(b, d) - 48 || z > Math.max(b, d) + 48) return;
    const len = Math.hypot(c - a, d - b), nx = (b - d) / len, nz = (c - a) / len;
    const depth = (x - a) * nx + (z - b) * nz;
    if (depth <= 0.09 || depth > 48) return;
    const start = (x - a) * nz - (z - b) * nx;
    faces.push({ x: a, z: b, nx, nz, len, h, start, depth, score: 0,
      left: Infinity, right: -Infinity, bottom: Infinity, top: -Infinity });
  }
  for (const s of loaded) {
    if (s.details && Math.hypot(s.x - x, s.z - z) < 130) s.details.forEach(add);
  }
  glazing.fronts.forEach(add);
  const v = new T.Vector3(), H = Math.tan(camera.fov * PI / 360), W = H * camera.aspect;
  for (let i = -9; i <= 9; i++) for (let j = -4; j <= 4; j++) {
    v.set(i * W / 9, j * H / 4, -1).applyQuaternion(camera.quaternion);
    let hit, distance = 52, along, height;
    for (const f of faces) {
      const toward = -v.x * f.nx - v.z * f.nz;
      if (toward * distance <= f.depth) continue;
      const t = f.depth / toward, u = f.start + (v.x * f.nz - v.z * f.nx) * t;
      if (u < 0 || u > f.len || y + t * v.y < 0 || y + t * v.y > f.h) continue;
      hit = f;
      distance = t;
      along = f.start - u; // right in the mirror camera
      height = t * v.y;
    }
    if (!hit) continue;
    const f = hit, margin = Math.min(6, distance / f.depth) * distance * W / 8 + 0.12;
    f.left = Math.min(f.left, along - margin);
    f.right = Math.max(f.right, along + margin);
    f.bottom = Math.min(f.bottom, height - distance * H / 3 - 0.12);
    f.top = Math.max(f.top, height + distance * H / 3 + 0.12);
    f.score += (1.45 - 0.05 * Math.abs(i)) / (1 + distance * 0.05);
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
function captureGlass(f, index, now) {
  const g = glazing, eye = g.camera, { x, y, z } = camera.position, { nx, nz, depth } = f;
  if (!g.target) {
    const w = Math.min(768, Math.max(384, Math.round(innerWidth * 0.55)));
    g.target = new T.WebGLRenderTarget(w * 2, Math.round(w * 0.75), {
      type: renderer.extensions.has('EXT_color_buffer_float') ? T.HalfFloatType : T.UnsignedByteType,
      generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter,
    });
    g.target.scissorTest = true;
  }
  const rt = g.target, w = rt.width / 2;
  rt.viewport.set(index * w, 0, w, rt.height);
  rt.scissor.copy(rt.viewport);
  eye.position.set(x - 2 * depth * nx, y, z - 2 * depth * nz);
  eye.lookAt(eye.position.x + nx, y, eye.position.z + nz);
  eye.near = depth + 0.075;
  eye.far = depth + 155;
  const scale = eye.near / depth;
  eye.projectionMatrix.makePerspective(f.left * scale, f.right * scale, f.top * scale,
    f.bottom * scale, eye.near, eye.far);
  eye.projectionMatrixInverse.copy(eye.projectionMatrix).invert();
  eye.updateMatrixWorld();
  // Do not bind the atlas for reading while writing it, even in an untaken
  // shader branch. Preserve pending shadow work for the primary camera.
  const old = renderer.getRenderTarget(), shadowUpdate = renderer.shadowMap.needsUpdate;
  const enabled = g.planes.value.map((p) => p.w);
  g.image.value = null;
  for (const p of g.planes.value) p.w = 0;
  renderer.shadowMap.needsUpdate = false;
  try {
    renderer.setRenderTarget(rt);
    renderer.render(scene, eye);
  } finally {
    renderer.setRenderTarget(old);
    renderer.shadowMap.needsUpdate = shadowUpdate;
    g.image.value = rt.texture;
    g.planes.value.forEach((p, i) => p.w = enabled[i]);
  }
  g.planes.value[index].set(nx, nz, nx * f.x + nz * f.z, 1);
  g.crops.value[index].set(f.left, f.bottom, 1 / (f.right - f.left), 1 / (f.top - f.bottom));
  g.eyes.value[index].copy(eye.position);
  g.slots[index] = { ...f, px: x, py: y, pz: z, yaw: player.yaw, pitch: player.pitch,
    aspect: camera.aspect, mode, now, life: typeof lifeTime === 'undefined' ? 0 : lifeTime.value };
  g.updates++;
}
// Draw at most one auxiliary view per frame. A still scene needs no timer.
// Return true only when another plane is waiting to be drawn.
function reflectGlass(now) {
  const g = glazing;
  if (typeof look === "object" && !look.rich) {
    if (g.target) g.target.dispose();
    g.target = g.image.value = null;
    g.slots.fill(null);
    g.planes.value.forEach((p) => p.w = 0);
    return false;
  }
  const faces = visibleGlass(), chosen = [null, null], pending = [];
  for (const f of faces) {
    const i = g.slots.findIndex((s) => sameGlass(s, f));
    if (i >= 0) chosen[i] = f;
  }
  for (const f of faces) if (!chosen.includes(f)) chosen[chosen.indexOf(null)] = f;
  const { x, y, z } = camera.position;
  for (let i = 0; i < 2; i++) {
    const s = g.slots[i], f = chosen[i];
    const fresh = sameGlass(s, f) && s.mode === mode && camera.aspect === s.aspect;
    if (!fresh) {
      g.planes.value[i].w = 0;
      g.slots[i] = null;
    }
    if (!f) continue;
    const shift = fresh ? Math.hypot(x - s.px, y - s.py, z - s.pz) : Infinity;
    const turn = fresh ? Math.max(Math.abs(player.yaw - s.yaw), Math.abs(player.pitch - s.pitch)) : Infinity;
    const live = fresh && typeof lifeTime !== 'undefined' && lifeTime.value - s.life > .11;
    const moved = shift > .045 || turn > .095;
    if (moved || live)
      pending.push({ f, i, moved, priority: fresh ? now - s.now : 1e6 + f.score });
  }
  pending.sort((a, b) => b.priority - a.priority);
  if (pending.length) captureGlass(pending[0].f, pending[0].i, now);
  return pending.length > 1 && pending[1].moved;
}

function glassUniforms(shader) {
  Object.assign(shader.uniforms, {
    paneImage: glazing.image, panePlanes: glazing.planes, paneCrops: glazing.crops, paneEyes: glazing.eyes,
  });
}
// The ray offset shifts the sample for the slight bow of each pane, and
// corrects small changes of eye position between updates at street depth.
const glassGlsl = `
uniform sampler2D paneImage;
uniform vec4 panePlanes[2], paneCrops[2];
uniform vec3 paneEyes[2];
vec4 streetImage(vec3 p, vec3 normalW, vec3 ray, float blur) {
  if (dot(ray,normalW)<=.0) return vec4(0.);
  for (int i=0; i<2; i++) {
    vec4 plane=panePlanes[i];
    if (plane.w<.5 || dot(plane.xy,normalW.xz)<.9998) continue;
    float gap=dot(p.xz,plane.xy)-plane.z;
    if (abs(gap)>.13) continue;
    vec2 right=vec2(-plane.y,plane.x);
    vec3 delta=p-paneEyes[i];
    vec2 atPane=vec2(dot(delta.xz,right),delta.y);
    float depth=dot(delta.xz,plane.xy)-gap;
    vec2 slope=vec2(dot(ray.xz,right),ray.y)/max(.04,dot(ray.xz,plane.xy));
    vec2 projected=(atPane-gap*slope)*(depth/(depth+11.))+slope*depth*(11./(depth+11.));
    vec4 crop=paneCrops[i];
    vec2 uv=(projected-crop.xy)*crop.zw;
    vec2 border=min(uv,1.-uv);
    float a=smoothstep(.008,.055,min(border.x,border.y));
    if(a<.001) continue;
    uv.x=(uv.x+float(i))*.5;
    return vec4(textureLod(paneImage,uv,blur).rgb,a);
  }
  return vec4(0.);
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
    shader.uniforms.glassLamp = localLighting.amount;
    shader.vertexShader = 'varying vec3 paneSite, paneN;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\n paneSite=(modelMatrix*vec4(transformed,1.)).xyz; paneN=mat3(modelMatrix)*normal;',
    );
    shader.fragmentShader = glassGlsl +
      'varying vec3 paneSite, paneN;uniform float glassLamp;\n' +
      shader.fragmentShader.replace('#include <opaque_fragment>', `
        vec3 V=normalize(paneSite-cameraPosition), N=normalize(paneN);
        float cosV=abs(dot(V,N));
        vec3 ray=reflect(V,N);
        vec4 reflected=streetImage(paneSite,N,ray,.25);
        vec3 tint=mix(vec3(.19,.26,.29),vec3(.74,.87,1.),smoothstep(-.2,.55,ray.y));
        tint*=mix(1.,.12,min(1.,glassLamp*.7));
        outgoingLight=mix(tint,reflected.rgb,reflected.a)*vec3(.92,.99,.97);
        diffuseColor.a=.115+.86*pow(1.-cosV,5.);
        #include <opaque_fragment>`);
  };
  return m;
}
