// Façade surfaces: relief, glass and ageing for the painted atlas
// (buildings-facades.js) and the photo walls. Nothing here moves a window:
// the pane rectangles of facadeCells stay where the frames, sills and units
// of the building layers expect them.
//
// - Relief: a normal map made once from the painted atlas. Glass sits in a
//   recessed reveal, grout and panel joints are sunk, sills and hoods stand
//   proud, so low sun and street lamps rake across the walls.
// - Colour: each building picks a wall colour (beige, brown, grey, cream,
//   dark...) for its cell. The shader recolours only the wall around the
//   windows, so frames and glass keep their own colours.
// - Glass: glossy panes reflect the sky; per window some rooms are dark and
//   mirror-like, some have curtains drawn, so a tower no longer repeats one
//   two-storey picture. Office curtain walls get a coated, mirror-like pane.
// - Ageing: grime splashed up from the pavement, long rain streaks, faint
//   moss on concrete in the shade, varied per building.

// Wall colours per painted cell (sRGB). A building picks one with its seed.
const facadeTones = {
  mosaic: [0xe6e0d2, 0xd6d4cf, 0xe3cfbf, 0xd9c7aa, 0xc9d0d3, 0xece8df, 0xcdbfa9, 0xb9b4ab],
  alc: [0xd9d5cc, 0xd7cfbf, 0xc8cdc9, 0xd5c7b6, 0xbfc3c4, 0xdedacd, 0xcfc4ad],
  beige: [0xbfa27f, 0x8f6a52, 0xa3a19b, 0xd5c8ae, 0x6a605a, 0xa86d52, 0xb3915f, 0xc9b79c, 0x7d7470],
  grey: [0x9a9c9d, 0xaeaca5, 0x82858a, 0xbab4a8, 0x6f7276, 0x9b968c],
  brown: [0x6e4b3f, 0x59423a, 0x7f5c46, 0x4b4542, 0x8a6b55, 0x6b5a4e, 0x93765c],
  stained: [0xa7a49b, 0x9a9a95, 0xb1aa9d, 0x8e9294, 0xa39b8e],
  mortar: [0xebe8e1, 0xf0e5d0, 0xdfe5dc, 0xecdcd2, 0xdce1e6, 0xe9e0c5, 0xe2d9cc, 0xd9d3c6],
  // Tower systems (towers-cells.js): mansion tile, painted corridor walls,
  // mullions and spandrel panels, stone of the bases.
  balcony: [0xddd3c3, 0xb4927a, 0xe8e4dc, 0x9f9d99, 0xcbb595, 0x7f6050, 0xd6cbbb, 0xaaa59c, 0xc9a98c],
  railing: [0xd9cfc2, 0xc6b49c, 0x92735f, 0xbab8b1, 0xe3ded3, 0x74685f, 0xa8826a],
  corridor: [0xe1dcd1, 0xd3cec2, 0xcac5b8, 0xe7e1cf, 0xc1c4c1, 0xd8cdb9],
  office: [0xbac0c5, 0x70767c, 0x8b7b69, 0xdadcda, 0x52575c, 0x9ba6aa, 0xa99a7c],
  ribbon: [0xcacdcb, 0xe5e3dd, 0x9ea4a7, 0xb9ac95, 0x7e8387, 0xd7d0c1, 0x8f8778],
  banded: [0xc9baa3, 0xa68b75, 0xdad5cb, 0x8f8b87, 0xb7a58b, 0x6f5f55, 0xc4b6a8],
  lobby: [0x5b5957, 0x3f3e3d, 0xa59e95, 0x7d6259, 0xb9b7b1, 0x8b8681, 0x6a5f54],
};
// Photo walls (facade0 to facade3) are multiplied, so their tints stay mild.
const facadePhotoTints = [
  [0xece4db, 0xfff6eb, 0xe6d9ca, 0xf4e8d1, 0xd9d4cc, 0xe8dccb, 0xcfc9c0],
  [0xfff6eb, 0xf0ddd2, 0xe2cfc4, 0xffe9dc, 0xd6c3b8],
  [0xe5eaf0, 0xf4f2ee, 0xdfe4e8, 0xeceae4],
  [0xece9e4, 0xdedcd8, 0xe8e2d6, 0xd4d6d8, 0xf2efe8, 0xcfccc4],
];
// Per cell: roughness of the wall, whether the wall takes the building's
// colour, and how much concrete (moss) it shows.
const facadeFinish = {
  mosaic: [0.5, 1, 0],
  alc: [0.86, 1, 0.4],
  beige: [0.58, 1, 0],
  grey: [0.6, 1, 0],
  curtain: [0.34, 0, 0],
  stained: [0.92, 1, 1],
  brown: [0.56, 1, 0],
  mortar: [0.88, 1, 0.6],
  utility: [0.62, 0, 0.3],
  balcony: [0.55, 1, 0],
  railing: [0.6, 1, 0.2],
  corridor: [0.84, 1, 0.6],
  office: [0.38, 1, 0],
  ribbon: [0.42, 1, 0],
  banded: [0.56, 1, 0],
  lobby: [0.3, 1, 0],
};
// The colour of a building: a wall tone for the painted cells, a mild tint
// for photo walls, and a matching parapet. A separate stream keeps the
// building's other picks (parapet height, signs) as they were.
function facadeColour(b, kind, photo) {
  const r = random((b.seed ^ 0x2c1b3c6d) >>> 0),
    pick = (list) => list[Math.floor(r() * list.length)];
  if (photo) return { tint: pick(facadePhotoTints[kind]), wall: null };
  const tones = facadeTones[kind];
  if (!tones) return { tint: pick([0xffffff, 0xf6f3ee, 0xeeeae4, 0xfffaf2]), wall: null };
  const tone = pick(tones),
    shade = (v) => Math.round(((tone >> v) & 255) * 0.86) << v;
  return { tint: tone, wall: shade(16) | shade(8) | shade(0) };
}
// Mean wall colour (linear) of each cell, measured on the texels the mask
// marks as wall, and a normal map from the painted luminance. px is the
// atlas (RGBA, rows bottom-up like the texture's v, alpha the material).
const facadeMeans = [];
function facadeRelief(px, S) {
  const H = S >> 1,
    cell = H / facadeColumns,
    count = facadeCells.length,
    lin = new Float32Array(256);
  for (let i = 0; i < 256; i++) {
    const c = i / 255;
    lin[i] = c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }
  // Half-resolution luminance (gamma) and material, and the linear wall
  // mean per cell from every second texel.
  const lum = new Float32Array(H * H),
    mat = new Uint8Array(H * H),
    ids = new Uint8Array(H * H),
    sums = new Float64Array(count * 4);
  for (let row = 0; row < H; row++) {
    const r0 = 2 * row * S * 4,
      r1 = r0 + S * 4,
      cy = Math.floor(row / cell),
      sample = (row & 1) === 0;
    for (let x = 0; x < H; x++) {
      const i0 = r0 + 8 * x,
        i1 = r1 + 8 * x,
        k = row * H + x,
        id = Math.floor(x / cell) + facadeColumns * cy,
        a = px[i0 + 3];
      lum[k] =
        (0.2126 * (px[i0] + px[i0 + 4] + px[i1] + px[i1 + 4]) +
          0.7152 * (px[i0 + 1] + px[i0 + 5] + px[i1 + 1] + px[i1 + 5]) +
          0.0722 * (px[i0 + 2] + px[i0 + 6] + px[i1 + 2] + px[i1 + 6])) /
        1020;
      mat[k] = a < 64 ? 0 : a > 192 ? 2 : 1;
      ids[k] = id;
      if (sample && !(x & 1) && a > 192) {
        const j = id * 4;
        sums[j] += lin[px[i0]];
        sums[j + 1] += lin[px[i0 + 1]];
        sums[j + 2] += lin[px[i0 + 2]];
        sums[j + 3]++;
      }
    }
  }
  facadeMeans.length = 0;
  for (let id = 0; id < count; id++) {
    const k = id * 4,
      n = sums[k + 3];
    facadeMeans.push(n ? [sums[k] / n, sums[k + 1] / n, sums[k + 2] / n] : [1, 1, 1]);
  }
  const grey = facadeMeans.map((m) => Math.sqrt(0.2126 * m[0] + 0.7152 * m[1] + 0.0722 * m[2])),
    glassy = facadeCells.map(([name]) => name === 'curtain' || name === 'office'),
    matte = facadeCells.map(([name]) => ['alc', 'stained', 'mortar', 'corridor'].includes(name));
  // Height: grout, joints and reveal shadows sink; light sills, slab edges
  // and rails stand proud; the faces of tiles and panels stay flat (no
  // per-tile bumps). Glass sits low in its reveal.
  const height = new Float32Array(H * H);
  for (let k = 0; k < H * H; k++) {
    const id = ids[k],
      l = lum[k],
      d = l - grey[id];
    let h;
    if (mat[k] === 0) h = -0.55 + l * 0.15;
    else if (glassy[id]) h = 0.5 * facadeSmooth(0.05, 0.16, d);
    else {
      h = facadeSmooth(-0.13, -0.05, d) + 0.35 * facadeSmooth(0.1, 0.22, d);
      if (matte[id]) h += d * 0.6;
    }
    height[k] = h;
  }
  // Soften by one texel ([1 2 1] each way) so edges read as bevels.
  const tmp = new Float32Array(H * H);
  for (let row = 0; row < H; row++)
    for (let x = 0; x < H; x++) {
      const i = row * H + x;
      tmp[i] = (height[x ? i - 1 : i] + 2 * height[i] + height[x < H - 1 ? i + 1 : i]) * 0.25;
    }
  for (let row = 0; row < H; row++)
    for (let x = 0; x < H; x++) {
      const i = row * H + x;
      height[i] = (tmp[row ? i - H : i] + 2 * tmp[i] + tmp[row < H - 1 ? i + H : i]) * 0.25;
    }
  const bytes = new Uint8Array(H * H * 4),
    k = 5;
  for (let row = 0; row < H; row++)
    for (let x = 0; x < H; x++) {
      const i = row * H + x,
        nx = -(height[x < H - 1 ? i + 1 : i] - height[x ? i - 1 : i]) * k,
        ny = -(height[row < H - 1 ? i + H : i] - height[row ? i - H : i]) * k,
        l = 127.5 / Math.sqrt(nx * nx + ny * ny + 1),
        o = i * 4;
      bytes[o] = 127.5 + nx * l;
      bytes[o + 1] = 127.5 + ny * l;
      bytes[o + 2] = 127.5 + l;
      bytes[o + 3] = 255;
    }
  const tex = dataTexture(bytes, H);
  tex.colorSpace = T.NoColorSpace;
  // Two taps are plenty for relief that fades with distance anyway.
  tex.anisotropy = 2;
  return tex;
}
const facadeSmooth = (a, b, v) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const facadeVec3 = (v) => 'vec3(' + v.map((n) => n.toFixed(4)).join(',') + ')';
// GLSL: the atlas read with per-building colour and per-window glass,
// replacing the plain lookup of facadeShader.
function facadeMixGlsl() {
  return `float facadeCellId=floor(vMapUv.x/64.);
    vec2 facadeLocal=vec2(vMapUv.x-facadeCellId*64.,vMapUv.y);
    vec2 facadeOrigin=vec2(mod(facadeCellId,${glslFloat(facadeColumns)}),floor(facadeCellId*${glslFloat(1 / facadeColumns)}));
    vec2 facadeTexel=fract(facadeLocal)*(1.-8./512.)+4./512.;
    vec2 facadeAtlas=(facadeOrigin+facadeTexel)*${glslFloat(1 / facadeColumns)};
    vec2 facadeGx=dFdx(facadeLocal)*${glslFloat(1 / facadeColumns)},facadeGy=dFdy(facadeLocal)*${glslFloat(1 / facadeColumns)};
    vec4 facadeTex=textureGrad(map,facadeAtlas,facadeGx,facadeGy);
    int facadeI=int(facadeCellId);
    vec2 facadeBay=fract(facadeLocal*2.);
    // The material from the sheet's alpha: glass, trim, wall.
    float facadeGlass=1.-smoothstep(.15,.35,facadeTex.a);
    float facadeWall=smoothstep(.65,.85,facadeTex.a);
    // One random per window across the whole building, one per storey.
    vec2 facadeId=floor(vMapUv*2.);
    float facadeH=fract(sin(dot(facadeId,vec2(41.37,289.13)))*15731.7);
    float facadeStorey=fract(sin(facadeId.y*12.9898+floor(vMapUv.x*.125)*4.1)*43758.5);
    vec3 facadeC=facadeTex.rgb;
    {
      // Dark rooms read as mirror-like glass; drawn curtains or blinds hide
      // the painted ones. Folds fade before they can shimmer.
      float dark=step(facadeH,.26),drawn=step(.8,facadeH);
      float fine=1.-smoothstep(.25,.6,fwidth(facadeBay.x)*30.);
      float fold=mix(.9+.1*sin(facadeBay.x*188.),.88+.12*step(.5,fract(facadeBay.y*44.)),facadeOffices[facadeI]);
      vec3 cloth=mix(vec3(.5,.45,.37),vec3(.42,.44,.42),fract(facadeH*7.31))*mix(1.,fold,fine);
      facadeC=mix(facadeC,facadeC*.3,dark*facadeGlass);
      facadeC=mix(facadeC,cloth,drawn*facadeGlass*.85);
    }
    // The building's colour on its wall only; storeys repainted at different
    // times differ a little.
    vec3 facadeTint=facadeRecolor[facadeI]>.5
      ?mix(vec3(1.),vColor.rgb/facadeMeanColour[facadeI]*(1.+.05*(facadeStorey-.5)),facadeWall)
      :vColor.rgb;
    diffuseColor.rgb*=facadeC*facadeTint;
    float facadeConcrete=facadeConcretes[facadeI]*facadeWall;`;
}
// Declarations for the atlas shader.
function facadeMixHead() {
  const f = facadeCells.map(([name]) => facadeFinish[name] || [0.8, 0, 0]),
    n = facadeCells.length;
  return (
    `const vec3 facadeMeanColour[${n}]=vec3[${n}](` + facadeMeans.map(facadeVec3).join(',') + ');\n' +
    `const float facadeRecolor[${n}]=float[${n}](` + f.map((v) => v[1].toFixed(1)).join(',') + ');\n' +
    `const float facadeRough[${n}]=float[${n}](` + f.map((v) => v[0].toFixed(3)).join(',') + ');\n' +
    `const float facadeConcretes[${n}]=float[${n}](` + f.map((v) => v[2].toFixed(2)).join(',') + ');\n'
  );
}
// Ageing for every façade material, after its colour: grime from the
// pavement, long rain streaks and, on concrete, faint moss in the damp.
function facadeAgeGlsl(concrete) {
  return `
    vec3 ageN=normalize(roomNormal);
    vec2 ageUV=vec2(dot(site.xz,normalize(vec2(-ageN.z,ageN.x)+1e-7))*.06,site.y*.011)+.29;
    // Beyond 110 m the ageing is below a pixel's worth: skip its lookup. The
    // streaks are broad, so a mip level chosen by distance stands in for the
    // derivatives and anisotropic taps of a filtered lookup, at a fraction of
    // the cost in a fill-bound frame.
    float ageDist=length(vViewPosition);
    if(ageDist<110.){
      vec4 ageQ=textureLod(groundDetail,ageUV,max(log2(ageDist*.094)+2.,2.));
      float age=.45+.9*fract(dot(vColor.rgb,vec3(91.7,53.3,27.1)));
      float streak=smoothstep(.58,.93,ageQ.r)*.1+(1.-ageQ.g)*.2;
      float splash=(1.-smoothstep(0.,1.25,site.y))*(.55+.45*ageQ.a);
      diffuseColor.rgb*=mix(vec3(1.),vec3(.7,.66,.6),splash*.5*age)*(1.-streak*age);
      diffuseColor.rgb*=mix(vec3(1.),vec3(.84,.92,.72),${concrete}*(1.-smoothstep(0.,2.2,site.y))*smoothstep(.5,.8,ageQ.a)*.7*age);
    }`;
}
// Hooks for facadeShader (buildings-facades.js).
function facadeSurfaceShader(shader, key) {
  shader.uniforms.groundDetail = { value: surfaceTextures.detail };
  let frag = shader.fragmentShader;
  if (key === 'facadeMix') {
    frag = frag
      .replace('#include <color_fragment>', facadeAgeGlsl('facadeConcrete'))
      .replace(
        '#include <roughnessmap_fragment>',
        `float roughnessFactor=mix(facadeRough[facadeI],.06,facadeGlass);`,
      )
      .replace(
        '#include <metalnessmap_fragment>',
        // Coated office glass and dark rooms reflect more.
        `float metalnessFactor=metalness+facadeGlass*max(facadeOffices[facadeI]*.5,step(facadeH,.26)*.22);`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `
    // Relief within 130 m; beyond, a pixel spans whole tiles anyway.
    if(length(vViewPosition)<130.){
      vec3 facadeN=textureGrad(normalMap,facadeAtlas,facadeGx,facadeGy).xyz*2.-1.;
      facadeN.xy*=normalScale;
      normal=normalize(tbn*facadeN);
    }
    // Widen the highlight where the relief turns faster than a pixel.
    vec3 facadeNx=dFdx(normal),facadeNy=dFdy(normal);
    roughnessFactor=sqrt(roughnessFactor*roughnessFactor+min(2.*(dot(facadeNx,facadeNx)+dot(facadeNy,facadeNy)),.3));`,
      );
  } else {
    // Photo walls share one program (customProgramCacheKey 'apartment'), so
    // their differences are uniforms: facadeOffice and facadeMoss.
    shader.uniforms.facadeMoss = { value: key === 'facade3' || key === 'facade5' ? 1 : 0 };
    frag = 'uniform float facadeMoss;\n' + frag
      .replace('#include <color_fragment>', '#include <color_fragment>' + facadeAgeGlsl('facadeMoss'))
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
    {
      vec2 pb=fract(vMapUv*2.);
      vec2 pg=step(mix(vec2(.14,.26),vec2(.06,.24),facadeOffice),pb)*step(pb,mix(vec2(.86,.72),vec2(.94,.74),facadeOffice));
      roughnessFactor=mix(roughnessFactor,mix(.12,.08,facadeOffice),pg.x*pg.y);
    }`,
      );
  }
  shader.fragmentShader = 'uniform sampler2D groundDetail;\n' + frag;
}
