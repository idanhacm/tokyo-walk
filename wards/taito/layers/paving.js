// Use a common grid in metres from Kaminarimon through the plaza, even where the
// floor quads have different rotations, UV origins, scales and vertex tints.
// The other paving is on the Sumida waterfront, east of x = 100 m.
function pavingShader(shader) {
  shader.uniforms.aggregate = { value: textures.dirty_concrete };
  shader.vertexShader = shader.vertexShader.replace(
    '#include <project_vertex>',
    `
    if (site.x < 100.) {
      vec2 delta = site.xz - vec2(-24.3, -52.);
      vec2 east = vec2(cos(.076), sin(.076));
      vMapUv = vec2(dot(delta, east), dot(delta, vec2(east.y, -east.x)));
      vNormalMapUv = vMapUv / 3.7;
    }
    #include <project_vertex>`,
  );
  shader.fragmentShader = 'uniform sampler2D aggregate;\n' + shader.fragmentShader
    .replace(
      '#include <map_fragment>',
      `
    if (site.x >= 100.) {
      #include <map_fragment>
    }`,
    )
    .replace(
      '#include <roughnessmap_fragment>',
      `
    #include <roughnessmap_fragment>
    if (site.x < 100.) {
      // Stagger the half-metre courses. Filter before the floor/fract
      // discontinuities so turning never changes the selected mip at a joint.
      vec2 p = vMapUv;
      vec2 footprint = fwidth(p);
      vec2 cell = p * vec2(2., 1.);
      cell.y += .5 * mod(floor(cell.x), 2.);
      vec2 edge = (.5 - abs(fract(cell) - .5)) * vec2(.5, 1.);
      vec3 seed = fract(floor(cell).xyx * vec3(.1031, .1030, .0973));
      seed += dot(seed, seed.yzx + 33.33);
      vec3 slab = fract((seed.xxy + seed.yzz) * seed.zyx);

      // Sample the bundled CC0 concrete at two scales. Each slab has a
      // different cut, but the broad scuffing runs across neighbouring stones.
      vec2 uv = p * .65;
      float grit = textureGrad(aggregate, uv + slab.xy, dFdx(uv), dFdy(uv)).g;
      float wear = texture2D(aggregate, mat2(.08, .05, -.05, .08) * p).g;
      // Fine mineral flecks follow the relief without repeating a painted stain.
      vec2 mineral = texture2D(normalMap, vNormalMapUv).xy - .5;
      float value = .235 + .52 * grit + .30 * wear + .10 * (slab.z - .5)
                  + .28 * (mineral.x - mineral.y);
      vec3 stone = value * mix(vec3(.97, .96, .96), vec3(1.10, .98, .84), slab.x);

      // A narrow dark joint, irregular worn lip and a softer dirt shoulder.
      vec2 width = max(vec2(.001), footprint * .55);
      float cut = clamp(.009 - grit * .014 + mineral.y * .012, .003, .011);
      vec2 joint = (1. - smoothstep(vec2(cut) - width, vec2(cut) + width, edge))
                 * min(vec2(1.), cut / width);
      float seam = max(joint.x, joint.y);
      float rim = 1. - smoothstep(.004, .035, min(edge.x, edge.y));
      float span = max(footprint.x, footprint.y);
      float detail = 1. - smoothstep(.025, .16, span);
      // Lose individual tints once a pixel approaches a whole slab.
      stone = mix(stone, vec3(.43, .41, .38), smoothstep(.20, .75, span));
      diffuseColor.rgb = stone * (1. - .62 * seam - .21 * rim * detail);
      roughnessFactor = clamp(.84 + .13 * (slab.y - .5) - .34 * (wear - .25) + .1 * seam, .67, .96);
    }`,
    );
}
