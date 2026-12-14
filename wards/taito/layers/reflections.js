// Capture the scene above street level. Reproject the same image between small
// steps. A wider field of view gives the reflection room to move during a turn.
const reflection = {
  camera: new T.PerspectiveCamera(),
  matrix: { value: new T.Matrix4() },
  strength: { value: 0 },
  image: { value: null },
  bounds: data.water.map(([r]) => {
    const xs = r.filter((_, i) => !(i % 2)),
      zs = r.filter((_, i) => i % 2);
    return [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)];
  }),
};
function prepareReflection() {
  const target = new T.WebGLRenderTarget(512, 320, {
    minFilter: T.LinearMipmapLinearFilter,
    generateMipmaps: true,
    type: renderer.extensions.has('EXT_color_buffer_float') ? T.HalfFloatType : T.UnsignedByteType,
  });
  reflection.target = target;
  reflection.image.value = target.texture;
  reflection.camera.layers.set(1);
  for (const source of [sun, ambient, ...nearLights, ...glows]) source.layers.enable(1);
}
function reflectWard() {
  const { x, z, yaw, pitch } = player;
  const r = reflection;
  const nearWater = r.bounds.some(([a, b, c, d]) => x > a - 85 && x < c + 85 && z > b - 85 && z < d + 85);
  r.strength.value = mode === 0 && !nearWater ? 0 : 1;
  if (!r.strength.value) {
    r.last = null;
    return;
  }
  if (
    r.last &&
    mode === r.last.mode &&
    camera.aspect === r.last.aspect &&
    Math.hypot(x - r.last.x, z - r.last.z) < 0.62 &&
    Math.abs(yaw - r.last.yaw) < 0.11 &&
    Math.abs(pitch - r.last.pitch) < 0.09
  )
    return;
  r.last = { x, z, yaw, pitch, mode, aspect: camera.aspect };
  const eye = r.camera;
  eye.fov = camera.fov + 14;
  eye.aspect = camera.aspect;
  eye.near = 0.1;
  eye.far = 245;
  eye.updateProjectionMatrix();
  eye.position.set(x, -camera.position.y, z);
  eye.rotation.set(-pitch, -yaw, 0, 'YXZ');
  eye.updateMatrixWorld();
  r.matrix.value.multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse);
  const update = renderer.shadowMap.needsUpdate;
  renderer.shadowMap.needsUpdate = false;
  renderer.setRenderTarget(r.target);
  renderer.render(scene, eye);
  renderer.setRenderTarget(null);
  renderer.shadowMap.needsUpdate = update;
}
function reflectionShader(shader, water) {
  shader.uniforms.mirrorTransform = reflection.matrix;
  shader.uniforms.mirrorImage = reflection.image;
  shader.uniforms.mirrorAmount = reflection.strength;
  shader.fragmentShader =
    'uniform mat4 mirrorTransform;uniform sampler2D mirrorImage;uniform float mirrorAmount;\n' +
    shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
    vec4 proj=mirrorTransform*vec4(site.x,0.,site.z,1.);
    vec2 uvR=proj.xy/max(.01,proj.w)*.5+.5;
    float valid=smoothstep(0.,.06,min(min(uvR.x,1.-uvR.x),min(uvR.y,1.-uvR.y)))*mirrorAmount;
    vec3 bumps=texture2D(normalMap,vNormalMapUv).xyz*2.-1.;
    vec2 warped=uvR+bumps.xy*vec2(.009,.035);
    vec3 imageR=textureLod(mirrorImage,warped,${water ? '1.2' : '2.65'}).rgb;
    ${
      water
        ? `outgoingLight=mix(outgoingLight,imageR,valid*(.11+.47*glint));`
        : `float sheen=.074+.08*clamp(bumps.y+.4,0.,1.);
    outgoingLight+=imageR*(.08+glint)*valid*sheen*min(1.,lampPower);`
    }
    #include <opaque_fragment>`,
    );
}
