// Capture the scene above street level. Reproject the same image between small
// steps. A wider field of view gives the reflection room to move during a turn.
// Reprojection is exact for a turn but not for a step: the old capture was
// seen from elsewhere, so reflected lights drag behind and then jump. A device
// that draws faster than 20 frames a second therefore captures again after
// every 5 cm and shows each capture at once; slower ones (software rendering)
// keep the steps of 62 cm and the cross-fade below.
// Two low-resolution targets alternate: after each refresh the new image fades
// in over the old one, so a refresh never pops. The capture leads the turn
// direction so the edge being revealed is already covered. Travel, a lighting
// change or a new aspect ratio replaces both images at once.
// Streets show the capture only when wet or lamplit; dry daylight streets
// skip its lookups, and by day the capture is taken only while open water is
// in view (it is taken afresh when water comes back into view).
const reflection = {
  camera: new T.PerspectiveCamera(),
  matrix: { value: new T.Matrix4() },
  matrixOld: { value: new T.Matrix4() },
  strength: { value: 0 },
  // The strength the streets use: zero while they cannot show the capture.
  streets: { value: 0 },
  frustum: new T.Frustum(),
  view: new T.Matrix4(),
  box: new T.Box3(),
  image: { value: null },
  imageOld: { value: null },
  blend: { value: 1 },
  // Texture units of the capture per radian, across and up.
  scale: { value: new T.Vector2(0.44, 0.78) },
  updates: 0,
  water: data.water.map(([r]) => {
    const xs = r.filter((_, i) => !(i % 2)),
      zs = r.filter((_, i) => i % 2);
    return { ring: r, box: [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)] };
  }),
};
const FADE_SECONDS = 0.22,
  TELEPORT_METRES = 8,
  WATER_METRES = 85;
// True when the player stands on or within WATER_METRES of open water. The
// bounding box only rules water out quickly: a long, slanted river's box covers
// streets far from its banks, where capturing a reflection is wasted work.
function nearWater(x, z) {
  const m = WATER_METRES;
  return reflection.water.some(({ ring, box: [a, b, c, d] }) => {
    if (x < a - m || x > c + m || z < b - m || z > d + m) return false;
    if (inside(x, z, ring)) return true;
    let near = false;
    edges(
      ring,
      (x0, z0, x1, z1) => {
        if (near) return;
        const dx = x1 - x0,
          dz = z1 - z0,
          t = Math.max(0, Math.min(1, ((x - x0) * dx + (z - z0) * dz) / (dx * dx + dz * dz || 1)));
        near = Math.hypot(x - x0 - t * dx, z - z0 - t * dz) < m;
      },
      true,
    );
    return near;
  });
}
// Whether any open water could be on screen: its bounding box, from a little
// below the surface to a little above, meets the camera's view.
function reflectionWaterInView() {
  const r = reflection;
  camera.updateMatrixWorld();
  r.frustum.setFromProjectionMatrix(r.view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  return r.water.some(({ box: [a, b, c, d] }) => r.frustum.intersectsBox(r.box.set(r.box.min.set(a, -4, b), r.box.max.set(c, 2, d))));
}
function prepareReflection() {
  // Performance mode keeps the same field of view with 44% fewer
  // pixels. A quality change must also release any old MSAA attachments.
  const quality=typeof look==='object'?look.quality:'balanced';
  reflection.quality=quality;
  reflection.last=null;
  for(const target of reflection.targets||[]) target.dispose();
  const width=quality==='speed'?384:512;
  const make = () =>
    new T.WebGLRenderTarget(width, width*5/8, {
      // Multisampling keeps small lights from crawling between captures.
      samples: quality==='high' ? 4 : 0,
      minFilter: T.LinearMipmapLinearFilter,
      generateMipmaps: true,
      type: renderer.extensions.has('EXT_color_buffer_float') ? T.HalfFloatType : T.UnsignedByteType,
    });
  reflection.targets = [make(), make()];
  reflection.front = 0;
  reflection.image.value = reflection.imageOld.value = reflection.targets[0].texture;
  reflection.camera.layers.set(1);
  for (const source of [sun, ambient, ...nearLights, ...glows]) source.layers.enable(1);
}
// Returns true while a cross-fade is still running, so the caller keeps
// drawing frames until it completes even when the player stands still.
// steady: the caller's previous tick drew a frame too.
function reflectWard(steady = false) {
  // A seated eye is well away from the standing position. Include
  // height in the refresh test, with a dead zone above normal head bob.
  const { x, y, z } = camera.position;
  // The chase camera looks back while reversing. The car's forward
  // heading would put the reflection behind the viewer.
  const driving=typeof sprint==='object' && sprint.active && sprint.run?.car;
  const yaw=driving?-camera.rotation.y:player.yaw;
  const pitch=driving?camera.rotation.x:player.pitch;
  if(reflection.quality!==look.quality) prepareReflection();
  const r = reflection;
  const now = performance.now() / 1000;
  const gap = r.seen ? now - r.seen.t : Infinity,
    dt = r.seen ? Math.min(0.25, Math.max(1e-3, gap)) : 0;
  // Typical interval between frames drawn back to back, each counted up to a
  // quarter second. An idle pause between two frames says nothing about the
  // device, but a long frame does: software rendering can queue several
  // frames a few milliseconds apart and then wait seconds for the next. A
  // long frame therefore sets the pace at once, and it eases back over about
  // twenty quick frames; an average would still call such a device fast.
  if (steady && dt) r.pace = !r.pace || dt > r.pace ? dt : r.pace * 0.9 + dt * 0.1;
  // Smoothed turn rate, used to aim the capture ahead of the turn.
  const turnRate = dt ? (yaw - r.seen.yaw) / dt : 0;
  r.rate = (r.rate || 0) * 0.6 + turnRate * 0.4;
  r.seen = { t: now, yaw };
  // By day the capture runs near open water, and while the streets are wet (weather.js).
  r.strength.value = mode === 0 && !(typeof surfaceWet === 'object' && surfaceWet.value > 0.05) && !(nearWater(x, z) && reflectionWaterInView()) ? 0 : 1;
  // Dry streets without lamplight add nothing from the capture (daylight).
  const wet = typeof surfaceWet === 'object' && surfaceWet.value > 0,
    lit = typeof localLighting === 'object' && localLighting.amount.value > 0;
  r.streets.value = r.strength.value && (wet || lit) ? 1 : 0;
  if (!r.strength.value) {
    r.last = null;
    return false;
  }
  const fast = r.pace < 0.05;
  const step = look.quality==='high' ? .05 : look.quality==='speed' ? .46 : .22;
  if (r.blend.value < 1) {
    r.blend.value = Math.min(1, r.blend.value + dt / FADE_SECONDS);
  }
  const snap =
    !r.last ||
    mode !== r.last.mode || Math.abs(yaw-r.last.aim)>1.5 ||
    camera.aspect !== r.last.aspect || camera.fov !== r.last.fov ||
    Math.hypot(x - r.last.x, z - r.last.z) > TELEPORT_METRES;
  if (
    !snap &&
    Math.hypot(x - r.last.x, z - r.last.z) < (fast ? step : 0.62) &&
    Math.abs(y - r.last.y) < .095 &&
    Math.abs(yaw - r.last.aim) < 0.11 &&
    Math.abs(pitch - r.last.pitch) < 0.09
  )
    return r.blend.value < 1;
  // A costly night drive can otherwise render the entire street twice
  // every frame. Reproject at most once between captures on a straight
  // stretch. Keep the full cadence on water, at turns and when parking.
  if(!snap && driving && Math.abs(sprint.run.speed)>3 && r.pace>.09 && !r.deferred &&
      Math.abs(yaw-r.last.aim)<.085 && Math.abs(pitch-r.last.pitch)<.06 &&
      Math.abs(y-r.last.y)<.09 && Math.hypot(x-r.last.x,z-r.last.z)<3 &&
      !nearWater(x,z)){
    r.deferred=true;
    return true;
  }
  r.deferred=false;
  const lead = snap ? 0 : Math.max(-0.1, Math.min(0.1, r.rate * 0.18));
  r.last = { x, y, z, fov:camera.fov, aim: yaw + lead, pitch, mode, aspect: camera.aspect };
  // Keep the outgoing image and its projection for the cross-fade.
  r.matrixOld.value.copy(r.matrix.value);
  r.imageOld.value = r.targets[r.front].texture;
  r.front = 1 - r.front;
  const eye = r.camera;
  eye.fov = camera.fov + 14;
  eye.aspect = camera.aspect;
  eye.near = 0.1;
  eye.far = 245;
  eye.updateProjectionMatrix();
  const tanHalf = Math.tan((eye.fov * PI) / 360);
  r.scale.value.set(0.5 / (tanHalf * eye.aspect), 0.5 / tanHalf);
  eye.position.set(x, -camera.position.y, z);
  eye.rotation.set(-pitch, -(yaw + lead), 0, 'YXZ');
  eye.updateMatrixWorld();
  r.matrix.value.multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse);
  const update = renderer.shadowMap.needsUpdate;
  renderer.shadowMap.needsUpdate = false;
  // Stars are a pixel wide: in a low-resolution capture, bent by the ripples,
  // they become specks that flicker from one capture to the next.
  const stars = typeof skyUniforms === 'object' ? skyUniforms.skyNight.value.x : 0;
  if (stars) skyUniforms.skyNight.value.x = 0;
  renderer.setRenderTarget(r.targets[r.front]);
  if (r.farCity === undefined) r.farCity = reflectFarCity();
  if (r.farCity) {
    // First the far city and the sky, out to the horizon, then the near
    // scene over them within its usual reach.
    eye.near = 40;
    eye.far = 7000;
    eye.layers.set(2);
    eye.updateProjectionMatrix();
    renderer.render(scene, eye);
    eye.near = 0.1;
    eye.far = 245;
    eye.layers.set(1);
    eye.updateProjectionMatrix();
    const clearColor = renderer.autoClearColor;
    renderer.autoClearColor = false;
    skyDome.layers.disable(1);
    renderer.render(scene, eye);
    skyDome.layers.enable(1);
    renderer.autoClearColor = clearColor;
  } else renderer.render(scene, eye);
  renderer.setRenderTarget(null);
  if (stars) skyUniforms.skyNight.value.x = stars;
  renderer.shadowMap.needsUpdate = update;
  r.image.value = r.targets[r.front].texture;
  r.updates++;
  if (snap || fast) {
    // Nothing from the previous place or lighting survives, and a fast
    // device's capture is close enough to the last one to need no fade.
    r.matrixOld.value.copy(r.matrix.value);
    r.imageOld.value = r.image.value;
    r.blend.value = 1;
  } else r.blend.value = 0;
  return r.blend.value < 1;
}
// The far city (src/sky.js) beyond the capture's 245 m: the buildings across
// the Sumida and their lit windows, which the river mirrors in long columns
// at night. They and the sky go on layer 2 with the capture's lights, and
// are drawn first, from 40 m out. Null where there is no far city.
function reflectFarCity() {
  if (typeof farMaterial === 'undefined' || !farMaterial || typeof skyDome === 'undefined' || !skyDome) return null;
  const far = scene.children.filter((o) => o.isMesh && o.material === farMaterial);
  if (!far.length) return null;
  for (const m of far) m.layers.enable(2);
  skyDome.layers.enable(2);
  scene.traverse((o) => o.isLight && o.layers.isEnabled(1) && o.layers.enable(2));
  return far;
}
function reflectionShader(shader, water) {
  shader.uniforms.mirrorTransform = reflection.matrix;
  shader.uniforms.mirrorImage = reflection.image;
  shader.uniforms.mirrorAmount = water ? reflection.strength : reflection.streets;
  shader.uniforms.mirrorTransformOld = reflection.matrixOld;
  shader.uniforms.mirrorImageOld = reflection.imageOld;
  shader.uniforms.mirrorBlend = reflection.blend;
  shader.uniforms.mirrorScale = reflection.scale;
  shader.fragmentShader =
    'uniform mat4 mirrorTransform;uniform sampler2D mirrorImage;uniform float mirrorAmount;\n' +
    'uniform mat4 mirrorTransformOld;uniform sampler2D mirrorImageOld;uniform float mirrorBlend;uniform vec2 mirrorScale;\n' +
    shader.fragmentShader.replace('#include <opaque_fragment>', (water ? waterMirrorGlsl : streetMirrorGlsl) + '\n    #include <opaque_fragment>');
}
// Open water (surfaces-water.js): the scene in the capture where it holds
// the reflected ray, the sky's image light elsewhere, over the lit body by
// Fresnel's law, and the sun's glint on top. A facet tilted toward the eye
// lifts the reflected ray by twice its slope; one tilted sideways turns it by
// twice its slope times the sine of the ray's elevation, so at a low angle a
// reflection breaks up and down into columns rather than sideways. What a
// pixel averages away (waterVar) blurs it the same way, mostly up and down.
const waterMirrorGlsl = `
    // The sky's image light, read only where the capture does not cover.
    #ifdef USE_ENVMAP
    #define WATER_SKY getIBLRadiance(geometryViewDir, normal, material.roughness)
    #else
    #define WATER_SKY vec3(0.)
    #endif
    vec3 waterR;
    if (mirrorAmount > 0.) {
    vec3 wv = normalize(cameraPosition - site);
    vec2 wf = normalize(site.xz - cameraPosition.xz + vec2(1e-4, 0.));
    vec2 wo = vec2(-2. * dot(waterSlope, vec2(-wf.y, wf.x)) * wv.y, 2. * dot(waterSlope, wf)) * mirrorScale;
    float ws = sqrt(waterVar * .5);
    vec2 wb = vec2(2. * ws * wv.y, 1.4 * ws) * mirrorScale;
    float wl = log2(1. + wb.x * 512. + wb.y * 16.) + .8;
    vec4 proj = mirrorTransform * vec4(site.x, 0., site.z, 1.);
    vec2 u0 = proj.xy / max(.01, proj.w) * .5 + .5 + wo;
    // The blur's outer reads, up and down, only where they fall a tenth of a
    // texel of the level read or more from the middle one: closer, all three
    // read the same, and the middle one alone gives it.
    bool wide = wb.y * float(textureSize(mirrorImage, 0).y) > .1 * exp2(wl);
    vec3 imageR = textureLod(mirrorImage, u0, wl).rgb;
    if (wide) imageR = imageR * .4 + (textureLod(mirrorImage, u0 + vec2(0., wb.y), wl).rgb + textureLod(mirrorImage, u0 - vec2(0., wb.y), wl).rgb) * .3;
    float valid = smoothstep(0., .06, min(min(u0.x, 1. - u0.x), min(u0.y, 1. - u0.y)));
    if (mirrorBlend < 1.) {
      vec4 projO = mirrorTransformOld * vec4(site.x, 0., site.z, 1.);
      vec2 u1 = projO.xy / max(.01, projO.w) * .5 + .5 + wo;
      vec3 imageO = textureLod(mirrorImageOld, u1, wl).rgb;
      if (wide) imageO = imageO * .4 + (textureLod(mirrorImageOld, u1 + vec2(0., wb.y), wl).rgb + textureLod(mirrorImageOld, u1 - vec2(0., wb.y), wl).rgb) * .3;
      float validO = smoothstep(0., .06, min(min(u1.x, 1. - u1.x), min(u1.y, 1. - u1.y)));
      float v = mix(validO, valid, mirrorBlend);
      imageR = mix(imageO * validO, imageR * valid, mirrorBlend) / max(.001, v);
      valid = v;
    }
    waterR = valid > .999 ? imageR : mix(WATER_SKY, imageR, valid);
    } else waterR = WATER_SKY;
    outgoingLight = mix(outgoingLight, waterR * mix(.8, 1., waterShore), waterF) + waterSun;`;
// Wet or lamplit streets: the capture's lights and sheen, and mirror-like puddles.
const streetMirrorGlsl = `
    vec4 contact=vec4(0.);
    if(distance(site.xz,cameraPosition.xz)<14. && wetness>.025){
      contact=streetContact(site.xz,rainShelter,wetAmount);
      outgoingLight*=1.-.56*clamp(contact.z,0.,1.);
    }
    // Skip the capture lookups entirely in daylight away from water.
    if (mirrorAmount > 0.) {
    vec4 proj=mirrorTransform*vec4(site.x,0.,site.z,1.);
    vec2 uvR=proj.xy/max(.01,proj.w)*.5+.5;
    vec4 projO=mirrorTransformOld*vec4(site.x,0.,site.z,1.);
    vec2 uvO=projO.xy/max(.01,projO.w)*.5+.5;
    float validN=smoothstep(0.,.06,min(min(uvR.x,1.-uvR.x),min(uvR.y,1.-uvR.y)));
    float validO=smoothstep(0.,.06,min(min(uvO.x,1.-uvO.x),min(uvO.y,1.-uvO.y)));
    // Reuse the normal map sample. Puddles mirror sharply.
    vec3 bumps=vec3(mapN.xy/max(normalScale,vec2(.01)),mapN.z);
    float mirrorLod=mix(2.4,.3,puddleMask);
    vec2 wobble=bumps.xy*vec2(.009,.035)*(1.-.9*puddleMask)+contact.xy*vec2(.031,.045);
    outgoingLight+=vec3(.085,.096,.11)*contact.w;
    // While it rains (rain.js), rings spread in the puddles and break the
    // mirror up, and drops splash on the wet ground, near the eye; farther
    // off the puddles' mirror only blurs.
    vec3 rainHit=vec3(0.);
    #ifdef RAIN_GROUND
    if(rainGround>0.&&wetAmount>.05){
      float rainFar=length(vViewPosition),rainNear=(1.-smoothstep(14.,22.,rainFar))*(1.-rainShelter);
      if(rainNear>0.)rainHit=rainRipple(site.xz,length(fwidth(site.xz)))*rainNear;
      wobble+=rainHit.xy*vec2(.014,.026)*mix(.25,1.,puddleMask);
      mirrorLod+=puddleMask*(1.-rainShelter)*smoothstep(6.,30.,rainFar)*1.1;
    }
    #endif
    vec3 imageN=textureLod(mirrorImage,uvR+wobble,mirrorLod).rgb;
    vec3 imageR=imageN;
    float valid=validN*mirrorAmount;
    if(mirrorBlend<1.){
      vec3 imageO=textureLod(mirrorImageOld,uvO+wobble,mirrorLod).rgb;
      float weight=mix(validO,validN,mirrorBlend);
      valid=weight*mirrorAmount;
      imageR=mix(imageO*validO,imageN*validN,mirrorBlend)/max(.001,weight);
    }
    float fresnel=.02+.98*pow(1.-max(dot(normalize(vViewPosition),normal),0.),5.);
    float sheen=.074+.08*clamp(bumps.y+.4,0.,1.);
    // Lamplight, or by day the grey sky in a wet street (weather.js).
    float night=max(min(1.,lampPower),.75*wetness);
    outgoingLight+=imageR*valid*night*((.08+glint)*sheen*(1.-wetAmount)+wetAmount*(.04+.42*fresnel));
    outgoingLight=mix(outgoingLight,imageR,valid*puddleMask*(.28+.64*fresnel));
    outgoingLight+=bounce*wetAmount*(.03+.5*fresnel)*(1.+puddleMask);
    // A splash throws up a crown of droplets that catch the light about.
    outgoingLight+=(imageR*valid*.6+bounce*1.6+vec3(.02,.022,.025))*rainHit.z*wetAmount*night;
    }`;
