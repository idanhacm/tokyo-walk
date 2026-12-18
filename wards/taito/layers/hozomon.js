// Evening floodlighting stays on the two faces of the gate, even beyond the
// moving street light field. Keep the shared finishes elsewhere unchanged.
function hozomon(x, z, yaw) {
  surface('straw', strawSheet(), 0.94);
  lightShader(materials.straw, 'straw');
  const group = templeFinish(combine(() => at(x, z, yaw, () => gate(true))));
  const frameXZ = { value: new T.Vector4(x, z, Math.cos(yaw), Math.sin(yaw)) };
  floodlit(group, templeSet([
    'lacquer', 'joinery', 'plaster', 'door', 'straw', 'kawara', 'iron', 'medallion', 'brass', 'oxide',
  ]), frameXZ, 0);
}
// The floodlit landmarks, Hōzōmon (kind 0) and the main hall (kind 1), each
// light their finishes in their own frame. A finish of either takes one
// program, which holds both lights and draws the one its material's kind
// names: five programs to compile for the two buildings instead of ten.
// Where the street finishes share programs (programs-shared.js), every
// street finish carries the floodlights, with kind 2 (none) unless it is
// floodlit, and the floodlit finishes share their programs.
function floodlit(group, finishes, frame, kind) {
  for (const mesh of group.children) {
    const base = mesh.material;
    if (!finishes.has(base)) continue;
    // The finish's own shader patches as they are now, before programs are
    // shared (sharePrograms() in programs-shared.js wraps them later).
    // A finish that carries the floodlights already, dark (the temple's,
    // templeMaterial() in temple-finish.js), keeps its program.
    const mat = base.clone(),
      key = (base.userData.floodlights ? '' : 'floodlit:') + base.customProgramCacheKey(),
      compile = base.onBeforeCompile,
      floodKind = { value: kind };
    mesh.material = mat;
    mat.customProgramCacheKey = () => key;
    mat.onBeforeCompile = (shader) => {
      compile(shader);
      floodShader(shader, frame, floodKind);
    };
  }
}
// The floodlights in a lit shader, in the frame frame (x, z, cos, sin of the
// building's bearing), for kind 0 (Hōzōmon), 1 (the main hall) or 2 (none).
function floodShader(shader, frame, kind) {
  shader.uniforms.floodFrame = frame;
  shader.uniforms.floodKind = kind;
  if (shader.fragmentShader.includes('uniform float floodKind;')) return;
  shader.fragmentShader = 'uniform vec4 floodFrame;\nuniform float floodKind;\n' + shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
        if (lampPower > 0. && abs(floodKind) < .5) {
          vec2 east = floodFrame.zw, south = vec2(-east.y, east.x);
          vec2 offset = site.xz - floodFrame.xy;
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
        if (lampPower > 0. && abs(floodKind - 1.) < .5) {
          vec2 east = floodFrame.zw, south = vec2(-east.y, east.x);
          vec2 delta = site.xz - floodFrame.xy;
          float x = abs(dot(delta, east)), z = dot(delta, south), y = site.y;
          vec3 N = inverseTransformDirection(normal, viewMatrix);
          float front = dot(N.xz, south);

          // Light the undersides of the brackets and the round faces of the
          // pillars. Let the light fall away behind them at the recessed doors.
          float exposed = smoothstep(18.9, 20.15, z);
          float rake = max(0., .74 * front - .67 * N.y);
          float bay = cos(1.5708 * x);
          float columns = (.48 + .25 * bay) * smoothstep(.2, 3., y);
          float wash = mix(columns, .94, smoothstep(7., 13., y));
          wash *= (.08 + rake) * mix(.20, 1., exposed);
          wash *= 1. - .6 * smoothstep(17., 30., x);
          // Softer spill down the steps, clear of the lantern in the recess.
          wash += .6 * (1. - smoothstep(0., 1.7, y)) * (1. - smoothstep(4., 16., x))
            * smoothstep(20., 21., z) * max(0., front + .75 * N.y);

          // Cooler grazing light along the rolls and the raised ridge cap.
          float roof = smoothstep(14.4, 17., y) * smoothstep(-4., 0., z);
          float crest = smoothstep(33., 34., y);
          float tiles = (.12 + .18 * roof) * max(0., front + .12 * N.y);
          vec3 light = mix(vec3(1., .61, .30) * wash, vec3(1., .87, .68) * (tiles + .84 * crest), roof);
          outgoingLight += (diffuseColor.rgb + .028) * light * lampPower * lampPower * .43;
        }
        #include <opaque_fragment>`,
      );
}
