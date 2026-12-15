// Evening floodlighting stays on the two faces of the gate, even beyond the
// moving street light field. Keep the shared finishes elsewhere unchanged.
function hozomon(x, z, yaw) {
  surface('straw', strawSheet(), 0.94);
  lightShader(materials.straw, 'straw');
  const group = combine(() => at(x, z, yaw, () => gate(true)));
  const frameXZ = { value: new T.Vector4(x, z, Math.cos(yaw), Math.sin(yaw)) };
  const finishes = new Set([
    materials.lacquer, materials.joinery, materials.plaster, materials.door, materials.straw,
    materials.kawara, materials.iron, materials.medallion, materials.brass, materials.oxide,
  ]);
  for (const mesh of group.children) {
    const base = mesh.material;
    if (!finishes.has(base)) continue;
    const mat = base.clone();
    mesh.material = mat;
    mat.customProgramCacheKey = () => 'hozomon';
    mat.onBeforeCompile = (shader) => {
      base.onBeforeCompile(shader);
      shader.uniforms.gateFrame = frameXZ;
      shader.fragmentShader = 'uniform vec4 gateFrame;\n' + shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
        if (lampPower > 0.) {
          vec2 east = gateFrame.zw, south = vec2(-east.y, east.x);
          vec2 offset = site.xz - gateFrame.xy;
          float x = abs(dot(offset, east)), z = dot(offset, south);
          float y = site.y;
          vec3 N = inverseTransformDirection(normal, viewMatrix);

          // Raking light across the beam ends and undersides. Keep deep
          // recesses, the backs of rails and the tops of the tiles in shade.
          float front = dot(N.xz, south) * sign(z);
          float incidence = max(0., .78 * front - .62 * N.y);
          float openFace = smoothstep(.5, 2.6, abs(z));
          float wash = (.065 + incidence) * mix(.12, 1., openFace);
          // The tile ridges catch a softer fill above the upper fascia.
          wash += .19 * smoothstep(15., 18., y) * max(0., front + .35 * N.y);
          float gallery = smoothstep(10.6, 12.4, y);
          float span = 1. - .52 * smoothstep(7., 13., x);
          float beams = smoothstep(1., 9., y) * mix(.56, 1.15, gallery);
          vec2 dx = x - vec2(4.1, 10.5);
          vec2 pools = exp(-vec2(.26, .36) * dx * dx);
          float columns = pools.x + pools.y;
          float uplight = span * (beams + .38 * columns * (1. - smoothstep(2., 9., y)));
          // Include a little warm surface reflection on dark lacquer.
          vec3 finish = diffuseColor.rgb + vec3(.026);
          vec3 flood = vec3(1., .62, .34) * wash * uplight;
          outgoingLight += finish * flood * lampPower * lampPower * .32;
        }
        #include <opaque_fragment>`,
      );
    };
  }
}
