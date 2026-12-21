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
  if (photo) return { tint: facadeJitter(pick(facadePhotoTints[kind]), b), wall: null };
  const tones = facadeTones[kind];
  if (!tones) return { tint: facadeJitter(pick([0xffffff, 0xf6f3ee, 0xeeeae4, 0xfffaf2]), b), wall: null };
  const tone = pick(tones),
    shade = (v) => Math.round(((tone >> v) & 255) * 0.86) << v;
  return { tint: facadeJitter(tone, b), wall: shade(16) | shade(8) | shade(0) };
}
// A building's tint moves a step or two per channel, too little to see, so
// the shader can tell buildings apart by their vertex colour even where two
// share a tone: each takes its own finish, tile size and window depth from it.
function facadeJitter(tint, b) {
  const r = random((b.seed ^ 0x68e31da4) >>> 0);
  let out = 0;
  for (const s of [16, 8, 0]) out |= clamp(((tint >> s) & 255) + Math.floor(r() * 5) - 2, 0, 255) << s;
  return out;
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
    // Fair-faced concrete ('stained') is smooth: its painted stains would
    // sink into pits, and the finish shader draws its joints and tie holes.
    matte = facadeCells.map(([name]) => ['alc', 'mortar', 'corridor'].includes(name));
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
    float facadeDist=length(vViewPosition);
    vec4 facadeR=facadeRects[facadeI];
    // A blank side wall (facadeBlankWall in buildings-facades.js): its v
    // starts at 8192 under the coping and runs down, and it has no windows.
    // Flag 1 there marks the outline of a house pulled down next door.
    float facadeBlank=step(8000.,vMapUv.y);
    float facadeGhost=facadeTop*facadeBlank;
    if(facadeBlank>.5){facadeR=vec4(-1.);facadeTop=0.;}
    // The building's own random (its tint carries it: facadeJitter) and the
    // wall's frame: outward normal and the direction u runs along it.
    float facadeBld=fract(dot(vColor.rgb,vec3(123.71,371.13,59.37)));
    vec3 facadeWN=normalize(roomNormal);
    vec2 facadeWT=normalize(vec2(facadeWN.z,-facadeWN.x)+1e-7);
    ${facadeRevealGlsl()}
    vec2 facadeF=fract(facadeLocal+facadeShift*.5);
    facadeF=vec2(mix(facadeF.x,1.-facadeF.x,facadeMirror),fract(facadeF.y+.5*step(.5,facadeFlip[facadeI])*step(.5,facadeBlock)));
    vec2 facadeTexel=facadeF*(1.-8./512.)+4./512.;
    vec2 facadeAtlas=(facadeOrigin+facadeTexel)*${glslFloat(1 / facadeColumns)};
    vec2 facadeGx=dFdx(facadeLocal)*${glslFloat(1 / facadeColumns)},facadeGy=dFdy(facadeLocal)*${glslFloat(1 / facadeColumns)};
    vec4 facadeTex=textureGrad(map,facadeAtlas,facadeGx,facadeGy);
    // The material from the sheet's alpha: glass, trim, wall; the sides of
    // a reveal are wall.
    float facadeGlass=1.-smoothstep(.15,.35,facadeTex.a);
    float facadeWall=smoothstep(.65,.85,facadeTex.a);
    if(facadeInReveal>.5){facadeGlass=0.;facadeWall=1.;}
    float facadeSideWin=0.;
    if(facadeBlank>.5){
      facadeSideWin=facadeSideWindow((facadeLocal.x-facadeFlags*16.)*7.2,(vMapUv.y-8192.)*6.4,site.y,facadeBld,length(fwidth(site)));
      facadeTex=vec4(mix(facadeMeanColour[facadeI],vec3(.5,.52,.52),step(.25,facadeSideWin)),1.);
      facadeGlass=step(.75,facadeSideWin);facadeWall=1.-step(.25,facadeSideWin);
    }
    // One random per window across the whole building, one per storey.
    vec2 facadeId=floor(vMapUv*2.);
    float facadeH=fract(sin(dot(facadeId,vec2(41.37,289.13)))*15731.7);
    float facadeStorey=fract(sin(facadeId.y*12.9898+floor(vMapUv.x*.125)*4.1)*43758.5);
    vec3 facadeC=facadeTex.rgb;
    // The reveal's sides in the wall's own colour, darker deeper in.
    if(facadeInReveal>.5)facadeC=facadeMeanColour[facadeI]*mix(.97,.72,facadeRevealDepth/max(facadeD,.01))*(facadeRevealN.y<-.5?.62:1.);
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
    float facadeCover=0.,facadeShine=0.,facadeDirt=0.,facadeScreen=0.,facadeGrille=0.,facadeOpen=0.;
    vec3 facadeCloth=vec3(.82);
    // Folds, slats and lace fade before they can shimmer; edges are as soft
    // as a pixel.
    float facadeFine=1.-smoothstep(.25,.6,fwidth(facadeBay.x)*30.);
    vec2 facadeAA=fwidth(facadeWin)+1e-4;
    // The cover, shine and dust of a pane: none on the wall and the frames,
    // where every use of them is weighed by facadeGlass.
    if(facadeBlank>.5&&facadeGlass>0.){
      // The stair's wired, frosted glass.
      facadeCover=.88;facadeCloth=vec3(.4,.42,.43);facadeShine=.8;
    }else if(facadeGlass>0.){
      float k=fract(sin(dot(facadeId,vec2(17.13,91.71)))*24634.63),k2=fract(k*31.7+facadeH*7.3);
      float wx=facadeWin.x,wy=facadeWin.y,fine=facadeFine;
      vec2 aa=facadeAA;
      if(facadeOffices[facadeI]>.5){
        // A blind let down a share of the window.
        float down=step(.42,k)*(.15+.85*k2);
        facadeCover=smoothstep(1.-down-aa.y,1.-down+aa.y,wy)*.96;
        facadeCloth=vec3(.8,.8,.77)*mix(.86,.72+.28*step(.3,fract(wy*24.)),fine);
        facadeShine=.4;
      }else if(facadeNew>.5&&(facadeI==${facadeCell.corridor}||fract(floor(vMapUv.x*2.)*.371+facadeBld*7.7)<.12)){
        // Wired, frosted glass of the stair and of the rooms on the corridor.
        float wire=fine*(1.-smoothstep(.0,.06,min(abs(fract(wx*14.+wy*12.)-.5),abs(fract(wx*14.-wy*12.)-.5))));
        facadeCover=.86;facadeCloth=vec3(.76,.78,.78)*(1.-.25*wire);facadeShine=.8;
        facadeGrille=step(.3,k2);
      }else{
        // An insect screen across the half of the sash that opens.
        float ks=fract(k*57.31+facadeH*3.1);
        if(facadeNew>.5&&ks<.62&&facadePanes[facadeI]<2.5)facadeScreen=ks<.31?1.-smoothstep(.5-aa.x,.5+aa.x,wx):smoothstep(.5-aa.x,.5+aa.x,wx);
        vec3 tone=k2<.22?vec3(.62,.55,.44):k2<.4?vec3(.46,.5,.46):k2<.55?vec3(.62,.48,.42):k2<.7?vec3(.38,.42,.52):k2<.85?vec3(.74,.7,.62):vec3(.55,.36,.3);
        float folds=mix(1.,.8+.2*sin(wx*95.+k*20.),fine);
        float side=.07+.13*fract(k*5.3);
        float drapes=max(1.-smoothstep(side-aa.x,side+aa.x,wx),smoothstep(1.-side-aa.x,1.-side+aa.x,wx));
        // Most Tokyo homes keep lace drawn by day; a window here and there
        // is a store room with boxes against the glass, an old house's paper
        // screen, film over the lower panes or a sash slid open.
        if(k<.2){
          // Open, the drapes pulled to the sides.
          facadeCover=drapes*.97;facadeCloth=tone*folds;facadeShine=.22;
        }else if(k<.5){
          // Lace across, drapes at the sides.
          float lace=mix(.84,.8+.08*sin(wx*170.)*sin(wy*120.),fine)*mix(1.,.93+.07*sin(wx*60.+k*9.),fine);
          facadeCover=max(drapes*.97,.8);facadeCloth=mix(vec3(.9,.89,.85)*lace,tone*folds,drapes);facadeShine=mix(.62,.22,drapes);
        }else if(k<.57){
          // Drapes drawn, with a gap where they meet.
          float w=.03+.03*k2;
          float gap=1.-smoothstep(w-aa.x,w+aa.x,abs(wx-.35-.3*k2));
          facadeCover=(1.-gap)*.97;facadeCloth=tone*folds;facadeShine=.24;
        }else if(k<.67){
          // A blind part way down.
          float down=.3+.7*k2;
          facadeCover=smoothstep(1.-down-aa.y,1.-down+aa.y,wy)*.95;
          facadeCloth=mix(vec3(.85,.84,.79),vec3(.7,.63,.5),step(.72,k2))*mix(.88,.74+.26*step(.28,fract(wy*22.)),fine);
          facadeShine=.42;
        }else if(k<.72){
          // A roll screen right down, a line of light under it.
          facadeCover=smoothstep(.06-aa.y,.06+aa.y,wy)*.96;
          facadeCloth=mix(vec3(.9,.88,.84),tone*1.2,step(.5,k2));facadeShine=.5;
        }else if(k<.76){
          // Nothing hung: the room as it is.
          facadeCover=0.;
        }else if(k<.82){
          // Frosted glass of a bathroom or stair.
          facadeCover=.84;facadeCloth=vec3(.74,.76,.76);facadeShine=.78;
          facadeGrille=step(.25,k2);
        }else if(k<.87){
          // Cardboard boxes stacked against the glass in three or four
          // columns of their own heights, a seam between the boxes.
          float n=3.+step(.5,k2),c=floor(wx*n),cx=fract(wx*n);
          float hb=facadeHash(vec2(c,k*31.7)),tall=.22+.6*hb,per=tall/(1.+floor(fract(hb*7.3)*3.));
          float bi=floor(wy/per),fy=fract(wy/per),ex=min(cx,1.-cx)/n,ey=min(fy,1.-fy)*per;
          float seam=max(1.-smoothstep(.008,.008+aa.x,ex),1.-smoothstep(.01,.01+aa.y,ey));
          float hc=facadeHash(vec2(c*5.+bi,k*7.));
          vec3 kraft=hc<.7?vec3(.56,.43,.29)*(.85+.3*fract(hc*9.)):hc<.88?vec3(.82,.8,.76):vec3(.62,.6,.52);
          float box=1.-smoothstep(tall-aa.y,tall+aa.y,wy);
          facadeCover=box*.99;facadeCloth=kraft*mix(1.,.5,seam*fine)*(1.-.12*step(.45,abs(fy-.5))*fine);
          facadeShine=.04;
        }else if(k<.93){
          if(k2<.55){
            // A paper screen behind the glass, its bars making small panes.
            vec2 g=abs(fract(vec2(wx*mix(4.,6.,fract(k*3.7)),wy*mix(4.,7.,fract(k*9.1))))-.5);
            float bar=fine*(1.-smoothstep(.43,.47,max(g.x,g.y)));
            facadeCover=.93;facadeCloth=mix(vec3(.88,.86,.8),vec3(.38,.3,.22),bar);facadeShine=.7;
          }else{
            // Frosted film over the lower panes, clear above.
            float film=1.-smoothstep(.55+.2*k2-aa.y,.55+.2*k2+aa.y,wy);
            facadeCover=film*.85;facadeCloth=vec3(.78,.8,.8);facadeShine=.75;
          }
        }else{
          // A sash slid open: its pane stands over the other half, and the
          // open half shows the room through no glass, an insect screen
          // across it on some.
          float half_=step(.5,k2)>.5?1.-smoothstep(.5-aa.x,.5+aa.x,wx):smoothstep(.5-aa.x,.5+aa.x,wx);
          facadeOpen=half_;
          facadeScreen=half_*step(.4,fract(k2*7.1));
          facadeCover=drapes*.97;facadeCloth=tone*folds;facadeShine=.22;
        }
      }
      // An aluminium grille of upright bars over the frosted ones, rails at
      // its head and foot, fading to a light veil before the bars shimmer.
      if(facadeGrille>0.){
        float bars=1.-smoothstep(.07,.07+aa.x*8.,abs(fract(facadeWin.x*8.)-.5));
        bars=max(bars,1.-smoothstep(.02,.02+aa.y,min(facadeWin.y,1.-facadeWin.y)));
        facadeGrille=mix(.3,bars,fine)*facadeGlass;
        facadeC=mix(facadeC,vec3(.62,.63,.62),facadeGrille);
        facadeGlass*=1.-facadeGrille;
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
    // The wall's finish at its true size (facadeFinishAt): tile, concrete,
    // panels or mortar, chosen per building among its cell's kinds.
    vec2 facadeP=vec2(dot(site.xz,facadeWT),site.y);
    float facadeFw=max(length(vec2(dFdx(facadeP.x),dFdy(facadeP.x))),length(vec2(dFdx(facadeP.y),dFdy(facadeP.y))));
    vec2 facadeSlope=vec2(0.);
    float facadeFinishRough=.9,facadeFinishOn=0.;
    if(facadeNew>.5&&facadeWall>.01&&facadeInReveal<.5&&facadeClad<.5&&facadeDist<120.){
      vec3 kinds=facadeKinds[facadeI];
      float m=facadeBld<.45?kinds.x:facadeBld<.8?kinds.y:kinds.z;
      if(m>.5){
        vec3 mul=facadeFinishAt(m,facadeP,facadeBld,vColor.rgb,facadeFw,facadeBay,facadeR,facadeId,facadeSlope,facadeFinishRough);
        float near=1.-smoothstep(90.,120.,facadeDist);
        facadeFinishOn=facadeWall*near;
        facadeC*=mix(vec3(1.),mul,facadeFinishOn);
        facadeSlope*=facadeFinishOn;
      }
    }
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
// GLSL: the reveal a window stands in, before the atlas is read. Inside an
// opening the eye's ray goes on to the frames and glass, which stand
// facadeD back: the sheet is read where the ray meets them, or, where the
// ray meets a side of the reveal first (a jamb, the head, the sill), that
// side is drawn in the wall's colour with its own normal, so one jamb takes
// the sun and the other the shade as you walk past. facadeSunLit is 0 where
// the sides hide the sun from what the eye meets. Bays are taken as 3.6 by
// 3.2 m; full-width openings (curtain walls, ribbons) have no jambs.
function facadeRevealGlsl() {
  return `vec2 facadeBay=fract(facadeLocal*2.);
    vec2 facadeShift=vec2(0.);
    float facadeD=facadeDepths[facadeI]*(.65+.7*fract(facadeBld*7.13));
    float facadeInReveal=0.,facadeRevealDepth=0.,facadeSunLit=1.;
    vec3 facadeRevealN=vec3(0.,0.,1.);
    if(facadeNew>.5&&facadeD>0.&&facadeDist<125.){
      vec2 lo=facadeR.xy-.012,hi=facadeR.zw+.012;
      if(facadeBay.x>lo.x&&facadeBay.x<hi.x&&facadeBay.y>lo.y&&facadeBay.y<hi.y){
        if(facadeR.x<.035){lo.x=-9.;hi.x=9.;}
        vec3 v=normalize(roomRel);
        float vn=max(-dot(v,facadeWN),.06);
        vec2 dir=vec2(dot(v.xz,facadeWT)*.2778,v.y*.3125)/vn;
        dir=vec2(dir.x<0.?min(dir.x,-1e-5):max(dir.x,1e-5),dir.y<0.?min(dir.y,-1e-5):max(dir.y,1e-5));
        vec2 tq=(vec2(dir.x<0.?lo.x:hi.x,dir.y<0.?lo.y:hi.y)-facadeBay)/dir;
        float t=min(tq.x,tq.y);
        vec2 hit;
        if(t<facadeD){
          facadeInReveal=1.;
          facadeRevealDepth=t;
          facadeRevealN=tq.x<tq.y?vec3(-sign(dir.x),0.,0.):vec3(0.,-sign(dir.y),0.);
          hit=facadeBay+dir*t;
        }else{
          facadeRevealDepth=facadeD;
          hit=facadeBay+dir*facadeD;
          facadeShift=hit-facadeBay;
          facadeBay=hit;
        }
        #if NUM_DIR_LIGHTS > 0
          vec3 sw=inverseTransformDirection(directionalLights[0].direction,viewMatrix);
          float sn=dot(sw,facadeWN);
          vec2 so=hit+vec2(dot(sw.xz,facadeWT)*.2778,sw.y*.3125)*facadeRevealDepth/max(sn,.02);
          vec2 se=min(so-lo,hi-so);
          facadeSunLit=step(0.,sn)*smoothstep(-.004,.004,min(se.x,se.y));
        #endif
      }
    }`;
}
// The lane's newer façade work, on (1) in the game; benches compare it with
// the older look in one page by making it a uniform.
const facadeNewGlsl = 'const float facadeNew=1.;\n';
// Declarations for the atlas shader.
function facadeMixHead() {
  const f = facadeCells.map(([name]) => facadeFinish[name] || [0.8, 0, 0]),
    n = facadeCells.length;
  return (
    facadeNewGlsl +
    `const vec3 facadeMeanColour[${n}]=vec3[${n}](` + facadeMeans.map(facadeVec3).join(',') + ');\n' +
    `const float facadeRecolor[${n}]=float[${n}](` + f.map((v) => v[1].toFixed(1)).join(',') + ');\n' +
    `const float facadeRough[${n}]=float[${n}](` + f.map((v) => v[0].toFixed(3)).join(',') + ');\n' +
    `const float facadeConcretes[${n}]=float[${n}](` + f.map((v) => v[2].toFixed(2)).join(',') + ');\n' +
    // Window rectangles in bay space and the panes across each window.
    `const vec4 facadeRects[${n}]=vec4[${n}](` + facadeCells.map(([, r]) => 'vec4(' + r.map((v) => v.toFixed(3)).join(',') + ')').join(',') + ');\n' +
    `const float facadePanes[${n}]=float[${n}](` + facadeCells.map((c) => (c[3] || 2).toFixed(1)).join(',') + ');\n' +
    `const float facadeFlip[${n}]=float[${n}](` + facadeCells.map(([name]) => (facadeVariety[name] ?? 2).toFixed(1)).join(',') + ');\n' +
    `const float facadeDepths[${n}]=float[${n}](` + facadeCells.map(([name]) => (facadeReveals[name] ?? 0).toFixed(3)).join(',') + ');\n' +
    `const vec3 facadeKinds[${n}]=vec3[${n}](` + facadeCells.map(([name]) => 'vec3(' + (facadeFinishes[name] || [0, 0, 0]).map((v) => v.toFixed(1)).join(',') + ')').join(',') + ');\n' +
    `const float facadeTrails[${n}]=float[${n}](` + facadeCells.map(([name]) => (facadeTrailKinds[name] || 0).toFixed(1)).join(',') + ');\n' +
    facadeFinishFunctions
  );
}
// How deep the frames and glass of each cell stand in their reveal (m),
// before each building's own share (0.65 to 1.35).
const facadeReveals = {
  mosaic: 0.11, alc: 0.07, beige: 0.12, grey: 0.12, curtain: 0.03, stained: 0.16, brown: 0.08, mortar: 0.06,
  balcony: 0.06, railing: 0.06, corridor: 0.08, office: 0.04, ribbon: 0.07, banded: 0.13, lobby: 0.05,
};
// Which walls carry rain trails (facadeTrail): 2 under the sills of their
// windows and from the coping, 1 from the coping only (the balconies keep the
// sills' water to themselves; glass walls have no coping to run from).
const facadeTrailKinds = { mosaic: 2, alc: 2, beige: 1, grey: 2, stained: 2, brown: 2, mortar: 2, balcony: 1, railing: 1, corridor: 1, ribbon: 2, banded: 2 };
// The finishes a cell's wall may take, for 45 %, 35 % and 20 % of its
// buildings: 1 mosaic, 2 small tile (45 x 95 mm), 3 brick tile, 4 large
// tile, 5 fair-faced concrete, 6 ALC panels, 7 mortar.
const facadeFinishes = {
  mosaic: [1, 2, 4], alc: [6, 6, 7], beige: [2, 3, 1], grey: [2, 4, 1], stained: [5, 5, 5], brown: [3, 3, 2],
  mortar: [7, 7, 6], balcony: [2, 1, 4], railing: [2, 3, 4], corridor: [7, 7, 7], banded: [2, 4, 3],
};
const facadeFinishFunctions = `
float facadeHash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
// A course of tiles or panels of pitch s (m, joint included) with joints j
// wide, every other course shifted by bond, at p (m): x the share of a pixel
// fw m across that falls on a face, y the face's random; sl the face's slope
// down to its nearest edge within bevel of it, f the place on the face.
vec2 facadeTile(vec2 p,vec2 s,float j,float bond,float fw,float bevel,out vec2 sl,out vec2 f){
  float row=floor(p.y/s.y);
  vec2 q=vec2(p.x/s.x+bond*mod(row,2.),p.y/s.y);
  vec2 id=floor(q);
  f=(q-id)*s;
  vec2 e=min(f,s-f);
  float ed=min(e.x,e.y)-j*.5;
  float cov=smoothstep(-fw,fw,ed);
  sl=(e.x<e.y?vec2(f.x<s.x*.5?-1.:1.,0.):vec2(0.,f.y<s.y*.5?-1.:1.))*(1.-smoothstep(0.,bevel,ed))*cov;
  return vec2(cov,facadeHash(id+s*vec2(91.7,53.3)));
}
// The finish of kind m at p (m along the wall and up) on a building of
// random b and colour c: a multiplier of the wall's colour, its slope sl
// and roughness. Patterns finer than a pixel (fw m) fade to their mean.
vec3 facadeFinishAt(float m,vec2 p,float b,vec3 c,float fw,vec2 bay,vec4 rect,vec2 wid,out vec2 sl,out float rough){
  vec2 f,tsl;
  vec3 mul=vec3(1.);
  float b2=fract(b*17.31),b3=fract(b*31.73),fade;
  vec3 cc=max(c,vec3(.03));
  sl=vec2(0.);
  rough=.88;
  if(m<4.5){
    // Tiles: mosaic, small tile, brick tile, large tile, with their grout.
    vec2 s=m<1.5?vec2(b2<.55?.028:.048):m<2.5?vec2(.1,.05):m<3.5?vec2(.235,.068):b2<.5?vec2(.303):vec2(.603,.303);
    float j=m<1.5?.0035:m<2.5?.005:m<3.5?.009:.003;
    float bond=m<1.5||(m>3.5&&b2<.5)||(m<2.5&&b3<.35)?0.:.5;
    vec3 grout=(m>2.5&&m<3.5?vec3(.33,.31,.29):vec3(.44,.43,.41))/cc;
    float area=(1.-j/s.x)*(1.-j/s.y),cover=area;
    fade=1.-smoothstep(.3*s.y,.75*s.y,fw);
    mul=mix(grout,vec3(1.),area);
    // Where a pixel spans several tiles they have faded to their mean: the
    // single tiles are worked out only where they can show.
    if(fade>0.){
      vec2 t=facadeTile(p,s,j,bond,fw,j*.8,tsl,f);
      float h=t.y,h2=fract(h*13.7),h3=fract(h*57.1);
      vec3 tile=vec3(1.+(h-.5)*(m<1.5?.3:m<2.5?.16:m<3.5?.36:.08));
      if(m<1.5){
        // Mosaics mix two or three glazes; now and then a tile has fallen.
        vec3 accent=b3<.3?vec3(.76,.74,.7):b3<.55?vec3(1.12,1.02,.84):b3<.8?vec3(.82,.92,1.08):vec3(.9,1.05,.94);
        tile*=h2<.34?accent:vec3(1.);
        if(h3<.006)tile=vec3(.19)/cc;
      }else if(m<2.5)tile*=h2<.3?.9:1.;
      else if(m<3.5)tile*=(h2<.08?.7:1.)*vec3(1.,.96+.08*h3,.93+.12*h3);
      mul=mix(mul,mix(grout,tile,t.x),fade);
      // Each glazed tile sits at its own slight tilt and catches the light on its own.
      sl=(tsl*.55+(vec2(h,h2)-.5)*.05*t.x)*fade;
      cover=mix(area,t.x,fade);
    }
    // Sealed movement joints at every floor and at the bay lines (every
    // second one on some buildings), and patches of newer tiles here and there.
    vec2 jd=min(bay,1.-bay)*vec2(3.6,3.2);
    if(b3>.6)jd.x=fract(wid.x*.5)>.25?9.:jd.x;
    float mj=min(jd.x,jd.y),jw=.011;
    mul*=1.-.5*(1.-smoothstep(0.,fw+jw*.5,mj))*min(1.,jw*1.5/max(fw,1e-4));
    float tp=facadeHash(floor(p/vec2(1.2,.9))+b*31.);
    mul*=tp<.05?.92:tp>.97?1.06:1.;
    rough=mix(.85,m>3.5&&b3<.5?.55:.3,cover);
  }else if(m<5.5){
    // Fair-faced concrete: formwork panels, their joints and plugged tie holes.
    vec2 s=b2<.6?vec2(.9,1.8):vec2(.6,1.8);
    vec2 t=facadeTile(p,s,.005,0.,fw,.004,tsl,f);
    vec2 hc=vec2(f.x<s.x*.5?.15:s.x-.15,clamp(floor((f.y-.3)/.6+.5)*.6+.3,.3,s.y-.3));
    float d=length(f-hc),fh=1.-smoothstep(.006,.016,fw);
    float hole=(1.-smoothstep(.012-fw,.012+fw,d))*fh;
    float ring=smoothstep(.012,.015,d)*(1.-smoothstep(.019,.024,d))*fh;
    fade=1.-smoothstep(.05,.25,fw);
    mul=vec3(1.+(t.y-.5)*.16)*mix(1.,mix(.6,1.,t.x),fade)*(1.-hole*.5)*(1.+ring*.12);
    sl=-tsl*.3*fade;
    rough=.86;
  }else if(m<6.5){
    // ALC panels 600 mm wide, upright or lying, their joints sealed.
    vec2 s=b2<.5?vec2(.6,3.):vec2(3.6,.6);
    vec2 t=facadeTile(p,s,.01,b2<.5?0.:.5,fw,.008,tsl,f);
    fade=1.-smoothstep(.03,.2,fw);
    mul=vec3(1.+(t.y-.5)*.05)*mix(1.,mix(.7,1.,t.x),fade);
    sl=tsl*.5*fade;
    rough=.84;
  }else if(rect.z>rect.x){
    // Mortar: hairline cracks run out on a slant from the corners of windows.
    vec2 side=vec2(bay.x<(rect.x+rect.z)*.5?-1.:1.,bay.y<(rect.y+rect.w)*.5?-1.:1.);
    vec2 cx=vec2(side.x<0.?rect.x:rect.z,side.y<0.?rect.y:rect.w)*vec2(3.6,3.2);
    float cid=facadeHash(wid*vec2(3.1,7.7)+side*vec2(.37,.71)+b*13.);
    if(cid<.5){
      vec2 dir=normalize(side*vec2(1.,.8+.5*fract(cid*7.)));
      vec2 v=bay*vec2(3.6,3.2)-cx;
      float a=dot(v,dir),L=.3+1.2*fract(cid*13.7);
      float o=dot(v,vec2(-dir.y,dir.x))+.014*sin(a*21.+cid*40.)+.006*sin(a*57.+cid*9.);
      float w=.0012+.0018*fract(cid*3.3);
      float crack=(1.-smoothstep(w,w+fw,abs(o)))*step(0.,a)*(1.-smoothstep(L*.6,L,a));
      mul*=1.-crack*.6;
      sl=vec2(-dir.y,dir.x)*sign(o)*crack*.4;
    }
    rough=.9;
  }
  return mul;
}
// One rain trail dx m beside a point below m under where the water leaves
// the wall (a sill end, a drip, the coping), with random h: 0.3 to 2.7 m long,
// 3 to 11 cm wide and spreading as it runs, wandering a little; darkest at
// its head. Filtered over the pixel's footprint fw (m), so a trail finer
// than a pixel fades to its share of the pixel.
float facadeTrailOne(float dx,float below,float h,float fw){
  float L=.4+2.6*h*h,w=.05+.11*fract(h*7.7)+.05*below/L;
  float d=abs(dx-.02*sin(below*7.+h*40.)-.01*sin(below*19.+h*13.));
  float f=max(fw,.002);
  float cov=clamp((w*.5-d)/f+.5,0.,1.)*min(1.,1.6*w/f);
  float run=smoothstep(0.,.04,below)*(1.-smoothstep(L*.15,L,below));
  // A faint wash either side, where the drips splash and spread.
  float wash=(1.-smoothstep(0.,w*2.+.1,d))*.35;
  return max(cov,wash)*run*(.55+.45*fract(h*3.31));
}
// Rain trails on a wall: water leaves each sill at its ends (and now and then
// off its middle) and runs down to the window below, and under the parapet
// it hangs from the coping in streaks along the top storey. bay and R are in
// bay space (3.6 by 3.2 m), wid the window's id, fw the pixel's footprint
// (m), b the building's random, top 1 on the top storey (vy its V), along
// the metres along the wall, sills 1 where windows have sills of their own.
float facadeTrail(vec2 bay,vec4 R,vec2 wid,float fw,float b,float top,float vy,float along,float sills){
  float t=0.;
  if(sills>.5){
    // Below the window of this storey, or of the storey above.
    float below=-1.;
    vec2 id=wid;
    if(bay.y<R.y)below=(R.y-bay.y)*3.2-.11;
    else if(bay.y>R.w+.02){below=(1.-bay.y+R.y)*3.2-.11;id.y+=1.;}
    if(below>0.){
      float h1=facadeHash(id+vec2(.13,.71)+b*7.),h2=facadeHash(id+vec2(.57,.29)+b*11.),h3=facadeHash(id*1.7+vec2(3.1,b*5.));
      if(R.x<.035){
        // Ribbon windows: drips off the long sill at some mullions.
        float s=bay.x*4.,k=floor(s);
        float h=facadeHash(vec2(id.x*4.+k,id.y)+b*3.);
        if(h<.45)t=facadeTrailOne((fract(s)-.5)*.9,below,fract(h*9.1),fw);
      }else{
        float xa=R.x-.039,xb=R.z+.039;
        if(h1<.8)t=facadeTrailOne((bay.x-xa)*3.6,below,h1*1.25,fw);
        if(h2<.8)t=max(t,facadeTrailOne((bay.x-xb)*3.6,below,h2*1.25,fw));
        if(h3<.4)t=max(t,.7*facadeTrailOne((bay.x-mix(xa,xb,.2+.6*fract(h3*13.)))*3.6,below,fract(h3*7.)*.6,fw));
      }
    }
  }
  if(top>.5){
    // From the coping down the top storey, every 0.4 to 1.2 m.
    float s=along/.8,k=floor(s),h=facadeHash(vec2(k,b*23.));
    float below=(1.-fract(vy*2.))*3.2-.04;
    if(h<.7)t=max(t,facadeTrailOne((fract(s)-.5-.3*(fract(h*5.3)-.5))*.8,below,fract(h*17.3),fw));
  }
  return t;
}
// The years on a blank side wall at along m from its end nearer the road,
// below m under its coping and y m above the ground, on a building of
// random b: rain runs off the coping in long soft streaks, darkest at their
// heads, and keeps the top damp; a sign once fixed near the road has left a
// cleaner patch with its bolt holes; where a house next door was pulled
// down (ghost) its outline stays, the old party wall inside it patched and
// greyer, the tar of its roof flashing along the line of the roof.
vec3 facadeSideWall(float along,float below,float y,float b,float fw,float ghost){
  float f=max(fw,.002);
  // Fine streaks every 0.42 m, two in three carrying one; past a few
  // centimetres a pixel they fade to their mean, before they can shimmer.
  float s=along/.42,k=floor(s),h=facadeHash(vec2(k,b*37.)),h2=fract(h*13.1),h3=fract(h*71.3);
  float t=0.,far=smoothstep(.04,.12,f);
  if(h<.7&&far<1.){
    float L=1.2+13.*h2*h2,w=.08+.3*h3*h3+.06*below/L;
    float d=abs((fract(s)-.5)*.42+.05*sin(below*1.1+h*20.)+.02*sin(below*3.7+h*7.));
    float cov=1.-smoothstep(0.,w*.5+f,d);
    t=cov*smoothstep(0.,.25,below)*(1.-smoothstep(L*.25,L,below))*(.35+.65*fract(h*5.7));
  }
  t=mix(t,.1*(1.-smoothstep(1.,9.,below)),far);
  // Broad stains under the joints of the coping, every 1.8 m, that read from afar.
  float s2=along/1.8,g=facadeHash(vec2(floor(s2),b*53.)),g2=fract(g*17.3),g3=fract(g*29.1);
  float L2=3.+18.*g2*g2,w2=.3+.8*g3,d2=abs((fract(s2)-.5)*1.8+.4*(fract(g*3.3)-.5));
  t=max(t,(1.-smoothstep(w2*.1,w2*.5,d2))*(1.-smoothstep(L2*.15,L2,below))*smoothstep(0.,.4,below)*(.3+.35*fract(g*7.7))*step(g,.85));
  float damp=(1.-smoothstep(0.,.5+1.4*fract(b*7.3),below))*(.6+.4*facadeHash(vec2(floor(along/1.7),b)));
  float dark=max(t,damp*.7);
  vec3 mul=vec3(1.);
  // The patch of a sign: cleaner, with a line of dirt round it and its bolts.
  if(fract(b*3.7)<.35){
    vec2 lo=vec2(.5+1.5*fract(b*11.3),1.+2.*fract(b*5.9)),sz=vec2(1.4+1.8*fract(b*23.1),3.+5.*fract(b*2.9));
    vec2 q=vec2(along,below)-lo;
    if(q.x>-.05&&q.y>-.05&&q.x<sz.x+.05&&q.y<sz.y+.05){
      vec2 e=min(q,sz-q);
      float in_=smoothstep(-f,f,min(e.x,e.y));
      dark*=1.-.8*in_;
      mul*=mix(1.,1.06,in_);
      float rim=(1.-smoothstep(0.,.05+f,abs(min(e.x,e.y))));
      mul*=1.-.18*rim;
      vec2 bq=vec2(min(e.x,sz.x-e.x),mod(q.y+.25,1.)-.25);
      float bolt=(1.-smoothstep(.015,.015+f,length(vec2(e.x-.08,bq.y))))*step(.05,e.y);
      mul*=1.-.6*bolt*(1.-smoothstep(.01,.03,f));
    }
  }
  // The outline of a house pulled down beside the wall.
  if(ghost>.5){
    float D=5.5+4.5*fract(b*19.7),E=5.4+.8*fract(b*29.3),p=.5+.15*fract(b*41.1),c=.4+D*.5;
    float roof=E+(D*.5-abs(along-c))*p;
    float ins=step(.4,along)*step(along,.4+D);
    float e=roof-y;
    if(ins>.5&&e>-.2){
      float inside=smoothstep(-f,f,e);
      float panel=facadeHash(floor(vec2(along/.91,y/.61))+b*5.);
      mul*=mix(vec3(1.),vec3(.84,.83,.81)*(.94+.12*panel),inside);
      dark*=1.-.75*inside;
      float tar=1.-smoothstep(.06,.1+f,abs(e-.05));
      mul*=1.-.55*tar;
    }
    // The old house's wall line, where its rendered end met the party wall.
    float edge=1.-smoothstep(.03,.05+f,abs(along-.4-D));
    mul*=1.-.3*edge*step(y,roof)*step(.3,y);
  }
  // Side walls are seen to less often than the street front.
  return mul*mix(vec3(.95),vec3(.45,.43,.4),dark);
}
// A column of small windows of the stair on some blank side walls, about
// 3 to 9 m from the end nearer the road, one per storey above the first:
// 1 on their glass, 0.5 on their frames.
float facadeSideWindow(float along,float below,float y,float b,float fw){
  if(fract(b*13.9)>.55||y<3.6)return 0.;
  float x=abs(along-3.-6.*fract(b*47.3)),hw=.3+.15*fract(b*3.1);
  float v=mod(below-.9-.6*fract(b*7.9),3.2),hh=.9+.4*fract(b*5.3);
  float f=max(fw,.002);
  float frame=(1.-smoothstep(hw+.04,hw+.04+f,x))*(1.-smoothstep(hh+.04,hh+.04+f,abs(v-hh*.5)+hh*.5));
  float glass=(1.-smoothstep(hw-f,hw,x))*(1.-smoothstep(hh-f,hh,abs(v-hh*.5)+hh*.5));
  return max(frame*.5,glass);
}
`;
// The photo walls' picture (two storeys of two bays) turned about and
// started a storey up block by block, each building its own way, so that it
// no longer stacks up a tower in step. The beige tile picture keeps its
// windows' sides, where the relief layer sets sills and frames (reliefRect),
// and its windows are set back in the wall: the glass shifts with the view
// and the side of the reveal facing the eye shows, the head in shade. Each
// gets its own cover in place of the lace that hangs in all of them: a
// venetian blind, a roll screen part way down, drawn curtains, or none;
// some keep the lace.
function facadePhotoGlsl() {
  return `#ifdef USE_MAP
    float photoGlassMask=0.;
    if(facadeNew<.5)diffuseColor*=texture2D(map,vMapUv);
    else{
    vec2 photoBlock=floor(vMapUv),photoF=fract(vMapUv),photoDx=dFdx(vMapUv),photoDy=dFdy(vMapUv);
    // How many blind slats (34 to a window 0.44 of a storey tall) a pixel spans.
    float photoFw=length(vec2(photoDx.y,photoDy.y))*155.;
    float photoBld=fract(dot(vColor.rgb,vec3(123.71,371.13,59.37)));
    float photoH=fract(sin(dot(photoBlock,vec2(12.9898,78.233))+photoBld*91.7)*43758.5453);
    vec3 photoWN=normalize(cross(dFdx(site),dFdy(site)));
    if(dot(photoWN,cameraPosition-site)<0.)photoWN=-photoWN;
    if(facadeKind>.5&&photoH<.5)photoF.x=1.-photoF.x;
    if(fract(photoH*7.31)<.5)photoF.y=fract(photoF.y+.5);
    vec2 photoPb=fract(vMapUv*2.),photoWid=floor(vMapUv*2.);
    vec4 photoR=mod(photoWid.x,2.)>.5?vec4(.11,.21,.86,.72):vec4(.18,.21,.92,.72);
    float photoJamb=0.,photoShade=1.;
    if(facadeKind<.5&&photoPb.x>photoR.x&&photoPb.x<photoR.z&&photoPb.y>photoR.y&&photoPb.y<photoR.w&&distance(site,cameraPosition)<125.){
      vec2 wt=normalize(vec2(photoWN.z,-photoWN.x)+1e-7);
      vec3 v=normalize(site-cameraPosition);
      vec2 dir=vec2(dot(v.xz,wt)*.2778,v.y*.3125)/max(-dot(v,photoWN),.06);
      dir=vec2(dir.x<0.?min(dir.x,-1e-5):max(dir.x,1e-5),dir.y<0.?min(dir.y,-1e-5):max(dir.y,1e-5));
      vec2 tq=(vec2(dir.x<0.?photoR.x:photoR.z,dir.y<0.?photoR.y:photoR.w)-photoPb)/dir;
      float t=min(tq.x,tq.y),D=.09+.06*photoBld;
      if(t<D){
        photoJamb=1.;
        photoShade=mix(.97,.74,t/D)*(tq.y<tq.x&&dir.y>0.?.62:1.);
      }else{
        photoF+=dir*D*.5;
        photoPb+=dir*D;
      }
    }
    ${photoMaskGlsl}
    if(photoJamb>.5)diffuseColor.rgb*=vec3(.6,.56,.49)*photoShade;
    else diffuseColor*=textureGrad(map,photoBlock+photoF,photoDx,photoDy);
    if(facadeKind<.5&&photoJamb<.5){
      vec4 gr=photoR+vec4(.04,.035,-.04,-.035);
      vec2 q=(photoPb-gr.xy)/(gr.zw-gr.xy);
      if(min(q.x,q.y)>0.&&max(q.x,q.y)<1.){
        float k=fract(sin(dot(photoWid,vec2(41.37,289.13))+photoBld*57.3)*43758.5453),
          c2=fract(k*13.71),c3=fract(k*29.31);
        vec3 c=diffuseColor.rgb;
        if(k<.22){
          // Slats about 4 cm apart, fading to their mean where finer than a pixel.
          vec3 bc=c2<.4?vec3(.78,.76,.7):c2<.7?vec3(.62,.63,.62):c2<.85?vec3(.7,.62,.5):vec3(.5,.56,.6);
          float s=fract(q.y*34.);
          c=bc*mix(.8+.2*smoothstep(.15,.45,s)*smoothstep(.95,.7,s),.9,smoothstep(.3,.7,photoFw));
        }else if(k<.38){
          vec3 sc=c2<.5?vec3(.74,.71,.64):c2<.8?vec3(.55,.6,.62):vec3(.62,.5,.42);
          if(q.y>.25+.6*c3)c=sc*(.92+.08*q.y);
        }else if(k<.52){
          vec3 dc=c2<.3?vec3(.62,.55,.44):c2<.5?vec3(.36,.42,.5):c2<.7?vec3(.55,.36,.34):c2<.85?vec3(.4,.47,.38):vec3(.7,.68,.62);
          float open=step(.5,c3)*.3*(1.-abs(q.x*2.-1.));
          c=mix(dc*(.82+.18*sin(q.x*55.+c3*6.)),c,step(abs(q.x-.5),open*.5));
        }else if(k<.6)c=vec3(.045,.045,.05);
        // The meeting rail of the two sashes.
        diffuseColor.rgb=mix(c,vec3(.13,.11,.1),1.-smoothstep(.004,.012,abs(q.x-.5)));
      }
    }
    }
  #endif`;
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
    // The broad patches, the soot and the streaks lie on the wall alone:
    // glass and frames read none of them. The soot runs down the top storey
    // only, the streaks hang under the sills, at most 0.36 of a bay down.
    if(facadeWall>0.){
      float macro=textureLod(groundDetail,vec2(ageAlong*.013,site.y*.021)+vec2(.61,.17),5.).r;
      diffuseColor.rgb*=mix(1.,.9+.2*macro,facadeWall);
      if(ageDist<220.){
        float soot=0.,under=0.;
        if(facadeTop>.5){
          float sn=textureLod(groundDetail,vec2(ageAlong*.19,.63),2.).r;
          soot=facadeTop*smoothstep(1.-(.2+.7*sn),1.,fract(facadeLocal.y*2.))*(.35+.65*sn);
        }
        float sill=facadeR.y-facadeBay.y;
        if(sill>=0.&&sill<.36&&facadeBay.x>=facadeR.x-.02&&facadeBay.x<=facadeR.z+.02){
          float sn2=textureLod(groundDetail,vec2(ageAlong*.9,.21+facadeId.y*.137),1.).r;
          under=(1.-smoothstep(0.,.06+.3*sn2,sill))*smoothstep(.4,.75,sn2);
        }
        diffuseColor.rgb*=1.-(soot*.34+under*.22)*facadeWall*age;
        // A blank side wall: streaks the full height from the coping, the
        // patch a sign has left, the outline of a house pulled down.
        if(facadeBlank>.5&&facadeNew>.5)
          diffuseColor.rgb*=mix(vec3(1.),facadeSideWall((facadeLocal.x-facadeFlags*16.)*7.2,(vMapUv.y-8192.)*6.4,site.y,facadeBld,facadeFw,facadeGhost),facadeWall*min(age,1.));
        // Rain trails from the sills and the coping, as dark as the years.
        else if(facadeNew>.5&&ageDist<150.&&facadeTrails[facadeI]>.5){
          float trail=facadeTrail(facadeBay,facadeR,facadeId,facadeFw,facadeBld,facadeTop,facadeLocal.y,ageAlong,step(1.5,facadeTrails[facadeI]));
          diffuseColor.rgb*=mix(vec3(1.),vec3(.4,.38,.35),trail*facadeWall*min(age,1.)*(1.-smoothstep(110.,150.,ageDist)));
        }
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
      vec4 captured=streetImage(site,wN,gR,.24+1.5*facadeDirt);
      radiance=mix(radiance,captured.rgb,captured.a);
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
        `float roughnessFactor=mix(mix(facadeRough[facadeI],facadeFinishRough,facadeFinishOn),.045+facadeDirt*.3,facadeGlass);`,
      )
      .replace('#include <metalnessmap_fragment>', `float metalnessFactor=metalness*(1.-facadeGlass);`)
      .replace(
        '#include <normal_fragment_maps>',
        `
    // Relief within 130 m; beyond, a pixel spans whole tiles anyway.
    if(facadeDist<130.){
      // The side of a reveal square to the wall; bare glass flat (below):
      // neither reads the relief.
      vec3 facadeN=facadeInReveal>.5?facadeRevealN:vec3(0.,0.,1.);
      if(facadeInReveal<.5&&facadeGlass<1.){
        facadeN=facadeBlank>.5?vec3(0.,0.,1.):textureGrad(normalMap,facadeAtlas,facadeGx,facadeGy).xyz*2.-1.;
        facadeN.x*=1.-2.*facadeMirror;
        facadeN.xy*=normalScale;
        // Glass is flat: the painted relief belongs to the frames and the wall.
        // On a pane it would bend the mirrored street, 10 m and more away, into
        // melting shapes.
        facadeN.xy*=1.-facadeGlass;
        // Corrugations in place of the painted render.
        facadeN=mix(facadeN,vec3(-sin(facadeRibPhase)*.45,0.,1.),facadeRibFine);
        // The joints and faces of the finish.
        facadeN.xy+=facadeSlope*(1.-facadeGlass);
      }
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
      )
      // The sides of a reveal shade its frames, glass and one another.
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n    reflectedLight.directDiffuse*=facadeSunLit;reflectedLight.directSpecular*=facadeSunLit;');
    // With rich effects the panes mirror the street they face (roomStreet,
    // rooms-interiors.js) instead of the sky alone.
    if (typeof roomStreetGlsl === 'string')
      frag = frag.replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\n' + facadeStreetGlsl());
  } else {
    // Photo walls share one program (customProgramCacheKey 'apartment'), so
    // their differences are uniforms: facadeOffice, facadeMoss and the
    // picture's number, facadeKind.
    shader.uniforms.facadeMoss = { value: key === 'facade3' || key === 'facade5' ? 1 : 0 };
    shader.uniforms.facadeKind = { value: [0, 1, 2, 3, 0, 3][Number(key.slice(6))] || 0 };
    photoGlass(shader, shader.uniforms.facadeKind.value);
    frag = 'uniform vec4 paneBounds[8];uniform float facadeMoss;uniform float facadeKind;\n' + facadeNewGlsl + frag
      .replace('#include <map_fragment>', facadePhotoGlsl())
      .replace('#include <color_fragment>', '#include <color_fragment>' + facadeAgeGlsl('facadeMoss'))
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
    {
      roughnessFactor=mix(roughnessFactor,mix(.12,.08,facadeOffice),photoGlassMask);
    }`,
      );
  }
  shader.fragmentShader = 'uniform sampler2D groundDetail;\n' + frag;
}
