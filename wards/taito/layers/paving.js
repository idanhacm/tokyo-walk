// Use a common grid in metres from Kaminarimon through the plaza, even where the
// floor quads have different rotations, UV origins, scales and vertex tints.
// Street pavements (tinted 0xc3bebe) lay blocks along their own kerbs, Ueno
// Park's paths are packed sand and fine gravel, and the Sumida waterfront keeps
// its photographed slabs.
function pavingShader(shader) {
  shader.uniforms.aggregate = { value: textures.dirty_concrete };
  const kinds = `
    bool sidewalk = abs(vColor.r - .5457) < .01 && abs(vColor.b - .5149) < .01;
    bool temple = !sidewalk && site.x > -95. && site.x < 95. && site.z > -485. && site.z < -20.;
    bool park = !sidewalk && !temple && length(site.xz - vec2(-2037., -589.)) < 236.;`;
  shader.vertexShader = shader.vertexShader.replace(
    '#include <project_vertex>',
    `
    ${kinds}
    if (temple) {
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
      `${kinds}
    // The normal map, read once for the stone's mineral flecks and its relief.
    vec4 pavingNormalTex = texture2D(normalMap, vNormalMapUv);
    vec2 pavingTilt = vec2(0.);
    if (!sidewalk && !temple && !park) {
      #include <map_fragment>
    }`,
    )
    .replace(
      '#include <roughnessmap_fragment>',
      `
    #include <roughnessmap_fragment>
    float pavingSeam = 0.;
    if (temple) {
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
      vec2 mineral = pavingNormalTex.xy - .5;
      float value = .235 + .52 * grit + .30 * wear + .16 * (slab.z - .5)
                  + .28 * (mineral.x - mineral.y);
      // Granite from several quarries: grey, warm and a few darker blue stones.
      vec3 stone = value * mix(vec3(.97, .96, .96), vec3(1.12, .98, .82), slab.x);
      stone *= slab.y > .9 ? vec3(.8, .84, .9) : vec3(1.);

      // A recessed mortar joint, irregular worn lip and a softer dirt shoulder.
      vec2 width = max(vec2(.001), footprint * .55);
      float cut = clamp(.011 - grit * .014 + mineral.y * .012, .004, .013);
      vec2 joint = (1. - smoothstep(vec2(cut) - width, vec2(cut) + width, edge))
                 * min(vec2(1.), cut / width);
      float seam = max(joint.x, joint.y);
      pavingSeam = seam;
      float rim = 1. - smoothstep(.004, .035, min(edge.x, edge.y));
      float span = max(footprint.x, footprint.y);
      float detail = 1. - smoothstep(.025, .16, span);
      // Lose individual tints once a pixel approaches a whole slab.
      stone = mix(stone, vec3(.43, .41, .38), smoothstep(.20, .75, span));
      diffuseColor.rgb = stone * (1. - .72 * seam - .21 * rim * detail) * (1. + .1 * macroTone);
      roughnessFactor = clamp(.84 + .13 * (slab.y - .5) - .34 * (wear - .25) + .1 * seam, .67, .96);
      // Bevelled arrises lean the light into each joint.
      vec2 lean = sign(fract(cell) - .5) * (1. - smoothstep(cut, cut + .02, edge)) * detail;
      pavingTilt = (edge.x < edge.y ? vec2(lean.x, 0.) : vec2(0., lean.y)) * .55;
    } else if (sidewalk) {
      // Interlocking blocks in stretcher bond, or 30 cm two-tone tiles, chosen
      // per neighbourhood; laid along the kerb in the pavement's own frame.
      vec2 p = vMapUv * 4.;
      vec2 footprint = fwidth(p);
      float span = max(footprint.x, footprint.y);
      float style = floor(fract(sin(dot(floor(site.xz / 170.), vec2(12.99, 78.23))) * 43758.5) * 3.);
      vec2 size = style > .5 && style < 1.5 ? vec2(.3) : vec2(.2, .1);
      vec2 cell = p / size;
      if (style < .5 || style > 1.5) cell.x += .5 * mod(floor(cell.y), 2.);
      vec2 id = floor(cell), f = fract(cell) - .5;
      vec2 edge = (.5 - abs(f)) * size;
      float h = fract(sin(dot(id, vec2(127.1, 311.7))) * 43758.5453), h2 = fract(h * 13.37);
      vec3 tone = style < .5 ? (h < .1 ? vec3(.47, .27, .2) : h < .32 ? vec3(.6, .53, .43) : vec3(.53, .53, .51))
                : style < 1.5 ? (mod(id.x + id.y, 2.) < .5 ? vec3(.6, .58, .55) : vec3(.47, .46, .44))
                : (h < .3 ? vec3(.4, .23, .18) : vec3(.52, .31, .24));
      vec2 g = p * .5;
      float grit = textureGrad(aggregate, g + id * .37, dFdx(g), dFdy(g)).g;
      tone *= (.84 + .22 * h2) * (.72 + .5 * grit) * (1. + .14 * macroTone);
      float joint = 1. - smoothstep(.003, .007 + span * .6, min(edge.x, edge.y));
      float detail = 1. - smoothstep(.03, .12, span);
      vec3 avg = style < .5 ? vec3(.5, .47, .43) : style < 1.5 ? vec3(.5, .49, .46) : vec3(.47, .29, .22);
      diffuseColor.rgb = mix(tone * (1. - .6 * joint), avg * (1. + .14 * macroTone), 1. - detail);
      pavingSeam = joint * detail;
      roughnessFactor = .88 - .08 * h2;
      // Grime gathers along both edges, at the kerb and at the building
      // line, with old spills and flattened gum; the walked middle is a
      // little cleaner and smoother. Corner fans (a greener tint) have no
      // across coordinate.
      float acrossM = vMapUv.y * 4.;
      float edgeD = vColor.g > .524 ? 1. : min(acrossM, 1.68 - acrossM);
      float grime = (1. - smoothstep(.02, .24, edgeD)) * (.55 + .45 * gFine.r);
      float spill = smoothstep(.6, .82, gFine.a * .6 + gWide.a * .5);
      float gum = (1. - smoothstep(.12, .4, gFine.b)) * detail * (1. - grime);
      diffuseColor.rgb *= (1. - .34 * grime) * (1. - .16 * spill) * (1. - .4 * gum) * vec3(1., .99, .97);
      roughnessFactor += .06 * grime - .05 * (1. - grime) * smoothstep(.4, .7, edgeD);
      vec2 lean = sign(f) * (1. - smoothstep(.0, .012, edge)) * detail;
      pavingTilt = (edge.x < edge.y ? vec2(lean.x, 0.) : vec2(0., lean.y)) * .5;
    } else if (park) {
      // Packed decomposed-granite sand with fine gravel and trodden paths.
      vec2 p = site.xz;
      float grit = texture2D(aggregate, p * .55).g;
      float pebbles = texture2D(aggregate, p * 2.1 + .5).r;
      float packed = smoothstep(.5, .78, gFine.a * .8 + gWide.a * .4);
      vec3 sand = vec3(.37, .31, .23) * (.42 + .62 * grit + .4 * pebbles + .2 * macroTone + .24 * (gFine.r - .5));
      sand = mix(sand, vec3(.5, .47, .42), smoothstep(.74, .9, pebbles) * .7);
      diffuseColor.rgb = sand * (1. - .16 * packed) * (1. - .25 * (1. - gFine.g));
      roughnessFactor = .97 - .12 * packed;
    }
    // After rain the stone darkens; water stands in hollows and open joints.
    float pfield = gFine.a + .3 * (gWide.a - .5) + .15 * pavingSeam;
    float plevel = mix(1.7, .78, wetAmount);
    puddleMask = smoothstep(plevel, plevel + .04, pfield) * (1.-rainShelter);
    diffuseColor.rgb *= mix(1., .55, wetAmount) * (1. - .55 * puddleMask);
    roughnessFactor = mix(roughnessFactor * mix(1., .6, wetAmount), .05, puddleMask);`,
    )
    .replace(
      '#include <normal_fragment_maps>',
      `${T.ShaderChunk.normal_fragment_maps.split('texture2D( normalMap, vNormalMapUv )').join('pavingNormalTex')}
    normal = normalize(mix(normal, nonPerturbedNormal, puddleMask * .9) + (tbn[0] * pavingTilt.x + tbn[1] * pavingTilt.y) * (1. - puddleMask));`,
    );
}
