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
// replacing the plain lookup of facadeShader. The atlas paints every pane as
// bare glass; what hangs behind it is chosen here per window across the
// building, so no two storeys repeat: lace with drapes at the sides (the
// commonest in Tokyo flats), drapes drawn, a blind let part way down,
// frosted glass or nothing at all. Offices get blinds. facadeCover is how
// much of the room the cover hides at a texel, facadeShine how much of the
// room's light it lets through at night, facadeDirt the dust and water
// marks that gather along the frames (from a blurred read of the mask).
function facadeMixGlsl() {
  return `float facadeCellId=floor(vMapUv.x/64.);
    vec2 facadeLocal=vec2(vMapUv.x-facadeCellId*64.,vMapUv.y);
    vec2 facadeOrigin=vec2(mod(facadeCellId,${glslFloat(facadeColumns)}),floor(facadeCellId*${glslFloat(1 / facadeColumns)}));
    int facadeI=int(facadeCellId);
    // Flags in u (facadeFace): 1 the top storey, 2 corrugated steel.
    float facadeFlags=floor(facadeLocal.x*.0625);
    float facadeTop=mod(facadeFlags,2.),facadeClad=step(1.5,facadeFlags);
    // Each block of two bays by two storeys is shown as painted, mirrored,
    // with its storeys swapped, or both, so condensers, plants and stains do
    // not march up a tower in step. Windows sit where they were.
    float facadeBlock=fract(sin(dot(floor(vMapUv),vec2(7.13,157.9)))*43758.5);
    float facadeMirror=step(1.5,facadeFlip[facadeI])*step(.5,fract(facadeBlock*2.));
    vec2 facadeF=fract(facadeLocal);
    facadeF=vec2(mix(facadeF.x,1.-facadeF.x,facadeMirror),fract(facadeF.y+.5*step(.5,facadeFlip[facadeI])*step(.5,facadeBlock)));
    vec2 facadeTexel=facadeF*(1.-8./512.)+4./512.;
    vec2 facadeAtlas=(facadeOrigin+facadeTexel)*${glslFloat(1 / facadeColumns)};
    vec2 facadeGx=dFdx(facadeLocal)*${glslFloat(1 / facadeColumns)},facadeGy=dFdy(facadeLocal)*${glslFloat(1 / facadeColumns)};
    vec4 facadeTex=textureGrad(map,facadeAtlas,facadeGx,facadeGy);
    vec2 facadeBay=fract(facadeLocal*2.);
    float facadeDist=length(vViewPosition);
    // The material from the sheet's alpha: glass, trim, wall.
    float facadeGlass=1.-smoothstep(.15,.35,facadeTex.a);
    float facadeWall=smoothstep(.65,.85,facadeTex.a);
    // One random per window across the whole building, one per storey.
    vec2 facadeId=floor(vMapUv*2.);
    float facadeH=fract(sin(dot(facadeId,vec2(41.37,289.13)))*15731.7);
    float facadeStorey=fract(sin(facadeId.y*12.9898+floor(vMapUv.x*.125)*4.1)*43758.5);
    vec3 facadeC=facadeTex.rgb;
    vec4 facadeR=facadeRects[facadeI];
    vec2 facadeWin=clamp((facadeBay-facadeR.xy)/max(facadeR.zw-facadeR.xy,vec2(.01)),0.,1.);
    // The glass of the building: homes have clear float glass, faintly green
    // or grey; offices clear low-e glass, or heat-reflecting glass with a
    // silver-blue or bronze coat that mirrors more and lets less through.
    float facadeGk=fract(dot(vColor.rgb,vec3(37.1,71.3,13.9)));
    vec3 facadeF0=vec3(.065),facadeTrans=facadeGk<.7?vec3(.84,.89,.86):vec3(.7,.72,.72);
    if(facadeOffices[facadeI]>.5){
      facadeF0=facadeGk<.35?vec3(.1):facadeGk<.72?vec3(.22,.26,.29):vec3(.24,.21,.17);
      facadeTrans=facadeGk<.35?vec3(.6,.66,.64):facadeGk<.72?vec3(.26,.32,.34):vec3(.34,.29,.24);
    }
    float facadeCover=0.,facadeShine=0.,facadeDirt=0.;
    vec3 facadeCloth=vec3(.82);
    // Folds, slats and lace fade before they can shimmer; edges are as soft
    // as a pixel.
    float facadeFine=1.-smoothstep(.25,.6,fwidth(facadeBay.x)*30.);
    vec2 facadeAA=fwidth(facadeWin)+1e-4;
    // The cover, shine and dust of a pane: none on the wall and the frames,
    // where every use of them is weighed by facadeGlass.
    if(facadeGlass>0.){
      float k=fract(sin(dot(facadeId,vec2(17.13,91.71)))*24634.63),k2=fract(k*31.7+facadeH*7.3);
      float wx=facadeWin.x,wy=facadeWin.y,fine=facadeFine;
      vec2 aa=facadeAA;
      if(facadeOffices[facadeI]>.5){
        // A blind let down a share of the window.
        float down=step(.42,k)*(.15+.85*k2);
        facadeCover=smoothstep(1.-down-aa.y,1.-down+aa.y,wy)*.96;
        facadeCloth=vec3(.8,.8,.77)*mix(.86,.72+.28*step(.3,fract(wy*24.)),fine);
        facadeShine=.4;
      }else{
        vec3 tone=k2<.22?vec3(.62,.55,.44):k2<.4?vec3(.46,.5,.46):k2<.55?vec3(.62,.48,.42):k2<.7?vec3(.38,.42,.52):k2<.85?vec3(.74,.7,.62):vec3(.55,.36,.3);
        float folds=mix(1.,.8+.2*sin(wx*95.+k*20.),fine);
        float side=.07+.13*fract(k*5.3);
        float drapes=max(1.-smoothstep(side-aa.x,side+aa.x,wx),smoothstep(1.-side-aa.x,1.-side+aa.x,wx));
        if(k<.4){
          // Open, the drapes pulled to the sides.
          facadeCover=drapes*.97;facadeCloth=tone*folds;facadeShine=.22;
        }else if(k<.68){
          // Lace across, drapes at the sides.
          float lace=mix(.84,.8+.08*sin(wx*170.)*sin(wy*120.),fine)*mix(1.,.93+.07*sin(wx*60.+k*9.),fine);
          facadeCover=max(drapes*.97,.66);facadeCloth=mix(vec3(.88,.87,.83)*lace,tone*folds,drapes);facadeShine=mix(.62,.22,drapes);
        }else if(k<.79){
          // Drapes drawn, with a gap where they meet.
          float w=.03+.03*k2;
          float gap=1.-smoothstep(w-aa.x,w+aa.x,abs(wx-.35-.3*k2));
          facadeCover=(1.-gap)*.97;facadeCloth=tone*folds;facadeShine=.24;
        }else if(k<.92){
          // A blind part way down.
          float down=.3+.7*k2;
          facadeCover=smoothstep(1.-down-aa.y,1.-down+aa.y,wy)*.95;
          facadeCloth=mix(vec3(.85,.84,.79),vec3(.7,.63,.5),step(.72,k2))*mix(.88,.74+.26*step(.28,fract(wy*22.)),fine);
          facadeShine=.42;
        }else{
          // Frosted glass of a bathroom or stair.
          facadeCover=.84;facadeCloth=vec3(.74,.76,.76);facadeShine=.78;
        }
      }
      facadeCover*=facadeGlass;
      // Dust and dried rain along the frames, worst at the foot of a pane:
      // a blurred read of the mask is high near any frame.
      if(facadeDist<90.){
        float lod=log2(max(max(length(facadeGx),length(facadeGy))*${facadeSize}.,1.));
        float edge=textureLod(map,facadeAtlas,min(lod+3.,6.)).a;
        facadeDirt=facadeGlass*smoothstep(.03,.42,edge)*(.55+.45*k)*(1.-smoothstep(45.,90.,facadeDist));
      }
    }
    // The lights see the cloth wherever there is any; the glass shader
    // (facadeWindowGlsl) weighs it against the room by facadeCover.
    facadeC=mix(facadeC,facadeCloth,smoothstep(0.,.05,facadeCover));
    // Corrugated steel (flag 2): ribs every 76 mm in the building's paint,
    // fading before they shimmer; rust follows after the colour.
    float facadeAlong=facadeLocal.x*7.2;
    float facadeRibFine=(1.-smoothstep(.015,.05,length(vec2(facadeGx.x,facadeGy.x))*28.8))*facadeClad*facadeWall;
    float facadeRibPhase=facadeAlong*82.67;
    if(facadeClad>.5)facadeC=mix(facadeC,facadeMeanColour[facadeI]*(.95+.1*cos(facadeRibPhase)*facadeRibFine),facadeWall);
    // The building's colour on its wall only; storeys repainted at different
    // times differ a little.
    vec3 facadeTint=facadeRecolor[facadeI]>.5
      ?mix(vec3(1.),vColor.rgb/facadeMeanColour[facadeI]*(1.+.05*(facadeStorey-.5)),facadeWall)
      :vColor.rgb;
    diffuseColor.rgb*=facadeC*facadeTint;
    if(facadeClad>.5){
      // Rust bleeds down from the laps and the fixings and up from the foot.
      vec4 rq=textureLod(groundDetail,vec2(facadeAlong*.11,site.y*.016),1.);
      float rust=max(smoothstep(.6,.9,rq.r)*smoothstep(.3,.7,rq.a),1.-smoothstep(0.,.9,site.y))*facadeWall;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.36,.2,.11)*(.7+.5*rq.g),rust*.75);
    }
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
    `const float facadeConcretes[${n}]=float[${n}](` + f.map((v) => v[2].toFixed(2)).join(',') + ');\n' +
    // Window rectangles in bay space and the panes across each window.
    `const vec4 facadeRects[${n}]=vec4[${n}](` + facadeCells.map(([, r]) => 'vec4(' + r.map((v) => v.toFixed(3)).join(',') + ')').join(',') + ');\n' +
    `const float facadePanes[${n}]=float[${n}](` + facadeCells.map((c) => (c[3] || 2).toFixed(1)).join(',') + ');\n' +
    `const float facadeFlip[${n}]=float[${n}](` + facadeCells.map(([name]) => (facadeVariety[name] ?? 2).toFixed(1)).join(',') + ');\n'
  );
}
// How a block of two bays by two storeys may be varied: 2 mirrored or with
// its storeys swapped, 1 swapped only (the corridor's window is off centre),
// 0 shown as painted (the lobby's storeys differ; utility parts are cut out).
const facadeVariety = { utility: 0, lobby: 0, corridor: 1 };
// Ageing for every façade material, after its colour: grime from the
// pavement, long rain streaks and, on concrete, faint moss in the damp. On
// the atlas (atlas true) also broad patches of repainting and weather across
// a wall, soot and rain running down the top storey from the parapet (flag
// 1, facadeFace), and dirty streaks under the sills, each per building.
function facadeAgeGlsl(concrete, atlas = false) {
  return `
    vec3 ageN=normalize(roomNormal);
    float ageAlong=dot(site.xz,normalize(vec2(-ageN.z,ageN.x)+1e-7));
    vec2 ageUV=vec2(ageAlong*.06,site.y*.011)+.29;
    float age=.45+.9*fract(dot(vColor.rgb,vec3(91.7,53.3,27.1)));
    // Beyond 110 m the ageing is below a pixel's worth: skip its lookup. The
    // streaks are broad, so a mip level chosen by distance stands in for the
    // derivatives and anisotropic taps of a filtered lookup, at a fraction of
    // the cost in a fill-bound frame.
    float ageDist=length(vViewPosition);
    if(ageDist<110.){
      vec4 ageQ=textureLod(groundDetail,ageUV,max(log2(ageDist*.094)+2.,2.));
      float streak=smoothstep(.58,.93,ageQ.r)*.1+(1.-ageQ.g)*.2;
      float splash=(1.-smoothstep(0.,1.25,site.y))*(.55+.45*ageQ.a);
      diffuseColor.rgb*=mix(vec3(1.),vec3(.7,.66,.6),splash*.5*age)*(1.-streak*age);
      diffuseColor.rgb*=mix(vec3(1.),vec3(.84,.92,.72),${concrete}*(1.-smoothstep(0.,2.2,site.y))*smoothstep(.5,.8,ageQ.a)*.7*age);
    }${atlas ? `
    {
      float macro=textureLod(groundDetail,vec2(ageAlong*.013,site.y*.021)+vec2(.61,.17),5.).r;
      diffuseColor.rgb*=mix(1.,.9+.2*macro,facadeWall);
      if(ageDist<220.){
        float sn=textureLod(groundDetail,vec2(ageAlong*.19,.63),2.).r;
        float soot=facadeTop*smoothstep(1.-(.2+.7*sn),1.,fract(facadeLocal.y*2.))*(.35+.65*sn);
        float sill=facadeR.y-facadeBay.y;
        float sn2=textureLod(groundDetail,vec2(ageAlong*.9,.21+facadeId.y*.137),1.).r;
        float under=step(facadeR.x-.02,facadeBay.x)*step(facadeBay.x,facadeR.z+.02)*step(0.,sill)
          *(1.-smoothstep(0.,.06+.3*sn2,sill))*smoothstep(.4,.75,sn2);
        diffuseColor.rgb*=1.-(soot*.34+under*.22)*facadeWall*age;
      }
    }` : ''}`;
}
// Each pane of a window sits at its own slight angle and bows a little
// (sealed units pillow, sashes never quite line up), and float glass
// ripples: the reflection breaks from pane to pane as in a photograph.
// Slopes are in radians on the wall's tangent frame, gone beyond 160 m.
function facadePaneGlsl() {
  return `if(facadeGlass>.01&&facadeDist<160.){
      float pn=facadePanes[facadeI];
      vec2 pid=vec2(floor(vMapUv.x*2.)*8.+floor(facadeWin.x*pn),facadeId.y);
      float pa=fract(sin(dot(pid,vec2(27.17,63.41)))*35123.7),pb=fract(pa*41.3),pc=fract(pa*97.1);
      vec2 pl=vec2(fract(facadeWin.x*pn),facadeWin.y)-.5;
      vec2 slope=(vec2(pa,pb)-.5)*.01+pl*(pc-.5)*.006;
      // Roller waves from tempering: about 30 cm apart and a milliradian deep.
      slope+=vec2(sin(facadeLocal.y*21.+pa*30.),sin(facadeLocal.x*17.+pb*30.))*.0008*facadeFine;
      normal=normalize(normal+(tbn[0]*slope.x+tbn[1]*slope.y)*facadeGlass*(1.-smoothstep(110.,160.,facadeDist)));
    }`;
}
// The reflected street, after the lights have read the sky: the far walls
// are lit by the same sky and ambient light as this wall, and by the sun
// where it falls on them.
function facadeStreetGlsl() {
  return `#if defined( RE_IndirectSpecular )
    if(roomOn>.5&&facadeGlass>.01&&facadeDist<260.){
      vec3 gN=inverseTransformDirection(geometryNormal,viewMatrix);
      vec3 gR=reflect(normalize(site-cameraPosition),gN);
      vec3 wN=normalize(roomNormal);
      vec3 sunO=vec3(0.);
      #if NUM_DIR_LIGHTS > 0
        sunO=directionalLights[0].color*max(dot((viewMatrix*vec4(-wN,0.)).xyz,directionalLights[0].direction),0.)*.6;
      #endif
      vec4 street=roomStreet(gR,site,wN,(irradiance+iblIrradiance)*RECIPROCAL_PI,sunO*RECIPROCAL_PI);
      // A mirror shows the sky as bright as it is drawn, not dimmed as image
      // lighting is.
      #ifdef USE_ENVMAP
        radiance/=max(envMapIntensity,.1);
      #endif
      radiance=mix(radiance,street.rgb,street.a);
    }
    #endif`;
}
// Hooks for facadeShader (buildings-facades.js).
function facadeSurfaceShader(shader, key) {
  shader.uniforms.groundDetail = { value: surfaceTextures.detail };
  let frag = shader.fragmentShader;
  if (key === 'facadeMix') {
    frag = frag
      .replace('#include <color_fragment>', facadeAgeGlsl('facadeConcrete', true))
      .replace(
        '#include <roughnessmap_fragment>',
        // Clean glass is a mirror; dust along the frames blurs it.
        `float roughnessFactor=mix(facadeRough[facadeI],.045+facadeDirt*.3,facadeGlass);`,
      )
      .replace('#include <metalnessmap_fragment>', `float metalnessFactor=metalness*(1.-facadeGlass);`)
      .replace(
        '#include <normal_fragment_maps>',
        `
    // Relief within 130 m; beyond, a pixel spans whole tiles anyway.
    if(facadeDist<130.){
      vec3 facadeN=textureGrad(normalMap,facadeAtlas,facadeGx,facadeGy).xyz*2.-1.;
      facadeN.x*=1.-2.*facadeMirror;
      facadeN.xy*=normalScale;
      // Glass is flat: the painted relief belongs to the frames and the wall.
      // On a pane it would bend the mirrored street, 10 m and more away, into
      // melting shapes.
      facadeN.xy*=1.-facadeGlass;
      // Corrugations in place of the painted render.
      facadeN=mix(facadeN,vec3(-sin(facadeRibPhase)*.45,0.,1.),facadeRibFine);
      normal=normalize(tbn*facadeN);
    }
    ${facadePaneGlsl()}
    // Widen the highlight where the relief turns faster than a pixel.
    vec3 facadeNx=dFdx(normal),facadeNy=dFdy(normal);
    roughnessFactor=sqrt(roughnessFactor*roughnessFactor+min(2.*(dot(facadeNx,facadeNx)+dot(facadeNy,facadeNy)),.3));`,
      )
      .replace(
        '#include <lights_physical_fragment>',
        // The two faces of a pane reflect about 6.5 %, coated office glass more.
        `#include <lights_physical_fragment>
    material.specularColor=mix(material.specularColor,facadeF0,facadeGlass);`,
      );
    // With rich effects the panes mirror the street they face (roomStreet,
    // rooms-interiors.js) instead of the sky alone.
    if (typeof roomStreetGlsl === 'string')
      frag = frag.replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\n' + facadeStreetGlsl());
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
