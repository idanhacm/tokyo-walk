// The south porch is visible all the way from Hōzōmon, well beyond the
// player-centred lamp field. Keep its evening light in the hall's own frame.
function mainHall(x, z, yaw) {
  const group = combine(() => hall(x, z, yaw, 44, 41, 14, 'temple'));
  const hallFrame = { value: new T.Vector4(x, z, Math.cos(yaw), Math.sin(yaw)) };
  const finishes = new Set([
    materials.lacquer, materials.joinery, materials.plaster, materials.door, materials.stone,
    materials.kawara, materials.iron, materials.medallion, materials.brass,
  ]);
  for (const mesh of group.children) {
    const base = mesh.material;
    if (!finishes.has(base)) continue;
    const mat = base.clone();
    mesh.material = mat;
    mat.customProgramCacheKey = () => 'mainHall';
    mat.onBeforeCompile = (shader) => {
      base.onBeforeCompile(shader);
      shader.uniforms.hallFrame = hallFrame;
      shader.fragmentShader = 'uniform vec4 hallFrame;\n' + shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
        if (lampPower > 0.) {
          vec2 east = hallFrame.zw, south = vec2(-east.y, east.x);
          vec2 delta = site.xz - hallFrame.xy;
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
    };
  }
}

// Sensō-ji, local metres. The four eaves meet at the hips 12 m in.
// Beyond them only the long slopes continue up to the ridge.
function mainHallRoof() {
  const rise = (t, u) => 14.75 + 0.18 * t + 0.021 * t * t +
    (2.64 - 1.84 * Math.min(t / 12, 1)) * u ** 6;
  box(0, 14.3, 0, 51, 0.57, 46.5, wood);
  for (const angle of [0, PI, PI / 2, -PI / 2])
    at(0, 0, angle, () => {
      const end = Math.abs(angle) === PI / 2,
        width = end ? 26 : 30,
        depth = end ? 30 : 26,
        count = width * 5;
      const point = (u, t, lift = 0) =>
        pos(u * (width - Math.min(t, 12)), rise(t, u) + lift, depth - t);

      for (let i = 0; i < count; i += 5) {
        const a = 2 * i / count - 1, b = 2 * (i + 5) / count - 1;
        // The tile sheet has nine rolls. Keep the round end tiles at the drip edge.
        for (let t = 0; t < (end ? 12 : 26); t += 2) {
          quad(point(a, t), point(b, t), point(b, t + 2), point(a, t + 2),
            white, 'kawara', 3 / 9, 0.82, i / 15, 0.129);
          if (t < 12)
            quad(point(a, t, -0.37), point(b, t, -0.37),
              point(b, t + 2, -0.37), point(a, t + 2, -0.37), wood);
        }
        quad(point(a, 0, -0.4), point(b, 0, -0.4), point(b, 0), point(a, 0), ridge);
        // A continuous fascia beneath the rafter tails.
        for (const [offset, tint] of [[-1.05, wood], [-1.43, red]]) {
          quad(point(a, 1.31, offset - 0.38), point(b, 1.31, offset - 0.38),
            point(b, 1.31, offset), point(a, 1.31, offset), tint);
        }
      }
      for (let i = 0; i < count; i++) {
        const x = (i + 0.5) * 0.4 - width, y = rise(0, x / width);
        wall(x, y - 0.34, depth + 0.024, 0.34, 0.34, white, 'medallion');
        for (const row of [0, 1]) {
          const z = depth - 0.12 - row * 0.84, base = y - 0.68 - 0.36 * row;
          box(x, base, z - 0.68, 0.2, 0.31, 1.36, red);
          wall(x, base + 0.03, z + 0.01, 0.17, 0.24, cream);
        }
      }
      // Cantilever the eaves over the front columns and the side walls.
      const line = end ? 21.5 : 20;
      box(0, 12.7, line, 43.6, 0.48, 1.1, red);
      for (let j = -5; j <= 5; j++) {
        const x = 4 * j;
        for (let k = 0; k < 3; k++) {
          const z = line + 1 + k * 1.15, y = 12.95 + k * 0.45;
          box(x, y, z - 1, 0.52, 0.48, 2, red);
          box(x, y + 0.24, z - 0.54, 1.4 + k * 0.72, 0.32, 0.57, scarlet);
          wall(x, y + 0.04, z + 0.008, 0.41, 0.37, wood);
          wall(x, y + 0.11, z + 0.016, 0.19, 0.21, gold);
        }
      }
      if (end) {
        // Recess the plaster gable behind its projecting bargeboards.
        for (const side of [-1, 1]) {
          const edge = (t, dy, z) => pos(side * (26 - t), rise(t, 1) + dy, z);
          for (let t = 12; t < 26; t += 2) {
            quad(edge(t, 0, 17.5), edge(t + 2, 0, 17.5),
              pos(side * (24 - t), 20.4, 17.5), pos(side * (26 - t), 20.4, 17.5), cream);
            quad(edge(t, 0, 18), edge(t + 2, 0, 18), edge(t + 2, -1.2, 18), edge(t, -1.2, 18), red);
            quad(edge(t, 0, 18.02), edge(t + 2, 0, 18.02),
              edge(t + 2, -0.29, 18.02), edge(t, -0.29, 18.02), ridge);
          }
        }
        box(0, 20.4, 17.55, 0.68, 12.6, 0.67, red);
        for (let j = 0; j < 3; j++) box(0, 21 + j * 3, 17.62, 24 - j * 6, 0.48, 0.46, red);
      } else {
        for (const side of [-1, 1]) {
          // Raised diagonal hip caps cover the seam between adjacent slopes.
          for (let t = 0; t < 12; t += 2) {
            const cap = (k, s) => pos(side * (30 - k + s), rise(k, 1) + (s ? -0.18 : 0.46), 26 - k - s);
            for (const s of [-0.45, 0.45]) quad(cap(t, s), cap(t + 2, s), cap(t + 2, 0), cap(t, 0), ridge);
          }
        }
      }
    });
  for (let i = -9; i < 9; i++) {
    const top = (j, dy, z) => pos(j * 2, rise(26, j / 9) + dy, z);
    for (const z of [-0.42, 0.42])
      quad(top(i, -0.6, z), top(i + 1, -0.6, z), top(i + 1, 0.68, z), top(i, 0.68, z), tile);
    quad(top(i, 0.68, -0.42), top(i + 1, 0.68, -0.42), top(i + 1, 0.68, 0.42), top(i, 0.68, 0.42), ridge);
  }
  for (const side of [-1, 1]) box(side * 18, rise(26, 1) - 0.7, 0, 0.53, 1.74, 1.15, ridge);
}
