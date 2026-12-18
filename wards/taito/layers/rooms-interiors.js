// Rooms behind the glass. Each shop bay and each bare window pane is drawn as
// glass over a room found in the fragment shader ("interior mapping"), so the
// floor, walls, ceiling, furniture and the people inside keep their depth as
// you walk past, with no extra geometry. The room is measured in metres in the
// wall's own frame: x across the bay from its left edge as seen from the
// street, y up, z into the room from the glass; up is world up, the normal
// comes from the wall and the bay width from the screen derivatives of its uv.
//
// Shop bays: one ray-box intersection finds the shell (floor, side walls,
// ceiling, back wall), up to four more find the shop's furniture (gondolas,
// counters, tables, stools, display tables, rows of them with gaps), and a
// plane per person finds up to three people standing or sitting. Each kind
// of shop lays these out its own way, seeded per bay (roomLayoutGlsl), and
// stocks its shelves with goods drawn as shapes (packets, bottles, cartons,
// stacked bowls, pans, books, tins, bread, flowers) in colours picked from
// its storefront picture: one texture read per pixel, the picture as the back
// wall where the kind keeps it, or the colour of the item it falls on. The
// room is lit by its fixtures (tubes or downlights, with falloff and darker
// corners), fridges glow, some shops are shut at night, and the glass mirrors
// the street (roomMirror) under posters and stickers. Patterns fade into
// their mean colour as their pixel footprint grows, and beyond about 40 m the
// furniture and people fade out and the room is a plain lit box with its
// picture at the back. The top fifth of the bay keeps the picture as a
// fascia, and the bottom its sill, for the storefront frames to sit on.

// Per room kind (shopKindNames for 0 to 7; 8 the kitchenware shops of
// Kappabashi and 9 the stock rooms of Ameyoko, whose open fronts the market
// layer stocks): the inside of the picture used as the back wall (x0, y0, x1,
// y1 in the cell, y up), and the part of the picture whose colours stock the
// shelves.
const roomKinds = [
  { rect: [0.05, 0.2, 0.95, 0.69], goods: [0.08, 0.25, 0.45, 0.6] },
  { rect: [0.2, 0.36, 0.97, 0.69], goods: [0.2, 0.45, 0.6, 0.62] },
  { rect: [0.03, 0.06, 0.97, 0.8], goods: [0.62, 0.3, 0.97, 0.75] },
  { rect: [0.05, 0.38, 0.97, 0.83], goods: [0.65, 0.45, 0.85, 0.6] },
  { rect: [0.04, 0.22, 0.96, 0.6], goods: [0.4, 0.35, 0.6, 0.55] },
  { rect: [0.04, 0.06, 0.96, 0.84], goods: [0.05, 0.35, 0.65, 0.85] },
  { rect: [0.02, 0.2, 0.97, 0.9], goods: [0.02, 0.3, 0.95, 0.75] },
  { rect: [0.04, 0.3, 0.95, 0.87], goods: [0.3, 0.35, 0.55, 0.55] },
  { rect: [0.03, 0.06, 0.97, 0.8], goods: [0.62, 0.3, 0.97, 0.75] },
  { rect: [0.03, 0.06, 0.97, 0.8], goods: [0.62, 0.3, 0.97, 0.75] },
];
// The market bays draw with the mart picture, as before, under picture numbers
// of their own (shopWallPicture in shop-kinds.js): 16 at Kappabashi and 17 at
// Ameyoko. They join the shop pictures' texture array as its 17th and 18th.
const roomMarketPictures = { kitchen: 16, ameyoko: 17 };
// Shared by every room material; roomLights sets them per light mode.
const roomShared = {
  roomOn: { value: 1 },
  roomGlow: { value: new T.Vector4(0.4, 0.38, 0.35, 2) },
  roomReflect: { value: new T.Vector4(1, 1, 1, 1) },
  roomHome: { value: new T.Vector4(0.1, 0, 0, 0) },
  // x: night (0 to 1), y: how much of the outside light falls in.
  roomMode: { value: new T.Vector4(0, 1, 0, 0) },
  roomSky: { value: null },
};
// Give each shop picture its own material, so a kind can carry its uniforms,
// and the pictures 9 to 15 vary the lighting of the kinds they repeat.
function roomMaterials() {
  for (let i = 0; i < 16; i++) {
    const base = materials['shop' + (i % 9 === i ? i : i - 9)],
      kind = i < 9 ? i : i - 9;
    const m = i < 9 ? base : base.clone();
    m.userData.roomKind = kind;
    m.userData.roomVariant = i < 9 ? 0 : 1;
    materials['shop' + i] = m;
  }
  // The market bays: the mart picture, in the texture array (layered() in
  // materials.js keeps entries it did not make).
  for (const n of Object.values(roomMarketPictures)) layerKeys.set('shop' + n, ['shopLayers', n]);
}
function roomLights(n) {
  const rich = !(typeof look === 'object' && look && look.rich === false);
  roomShared.roomOn.value = rich ? 1 : 0;
  // Interior light (rgb scale) and the brightness of the fixtures. By day a
  // room behind glass reads darker than the street; at night it is the light.
  const [inside, fixture, sky, street] = [
    [0.78, 2.2, 1.0, 0.2],
    [0.9, 3.4, 0.8, 0.1],
    [1.55, 7.5, 0.7, 0.02],
  ][n];
  roomShared.roomGlow.value.set(inside, inside, inside, fixture);
  roomShared.roomReflect.value.set(sky, sky, sky, street);
  roomShared.roomSky.value = skies ? skies[n] : scene.environment;
  // Homes and offices: the light of an unlit room, and of a lit one.
  roomShared.roomHome.value.set(...[[0.085, 0], [0.04, 0.75], [0.006, 1.6]][n], 0, 0);
  roomShared.roomMode.value.set([0, 0.25, 1][n], [1, 0.45, 0.06][n], 0, 0);
}
// The cache key of a material that the room shader changes, or null.
// shopLayers draws every shop picture from one texture array (layered() in
// materials.js), each with its own kind's room.
function roomKey(key) {
  if (key === 'shopLayers') return 'roomShopLayers';
  const m = /^shop\d+$/.test(key) && materials[key];
  return m && m.userData.roomKind < 8 ? 'roomShop' : null;
}
const roomVertex = `
    roomRel = (modelMatrix * vec4(transformed, 1.)).xyz - cameraPosition;
    roomNormal = normalize(mat3(modelMatrix) * objectNormal);`;
// The street outside a window, for a ray r leaving the glass at p (world) on
// a wall whose outward normal is n: pavements and road below, the row of
// buildings across the street up to its roofline, and nothing (a = 0) where
// the ray clears the roofs into the sky. amb is the light a wall gets from
// the sky and the street (radiance per unit albedo), sun the sunlight on the
// far walls. The street's width comes from the wall's plane and the lots
// across it from where the ray lands, so neighbouring panes agree and the
// picture keeps its parallax as you walk. At night the far windows, shops
// and lamps are lit by the lamp level of the light field.
const roomStreetGlsl = `
vec4 roomStreet(vec3 r,vec3 p,vec3 n,vec3 amb,vec3 sun){
  vec2 nh=normalize(n.xz+vec2(1e-5,0.));
  float away=dot(r.xz,nh);
  if(away<.03)return vec4(0.);
  float plane=floor(dot(p.xz,nh)*.25);
  float wide=9.+16.*roomHash(vec2(plane,3.7));
  float t=wide/away,y=p.y+r.y*t,night=lampPower;
  if(y<0.){
    float out_=away*p.y/max(-r.y,1e-4);
    float walk=max(step(out_,2.6),step(wide-2.6,out_));
    vec3 alb=mix(vec3(.07,.072,.075),vec3(.26,.25,.235),walk);
    return vec4(alb*(amb+sun*.5)+night*alb*vec3(.9,.6,.35)*.4,1.);
  }
  float s=dot(p.xz+r.xz*t,vec2(-nh.y,nh.x));
  float lot=floor(s/8.5),ls=s-lot*8.5;
  float k=roomHash(vec2(lot,plane)),k2=fract(k*7.31),k3=fract(k*13.17);
  if(y>6.5+30.*k*k||(k3>.8&&ls<1.3))return vec4(0.);
  vec3 wall=k2<.3?vec3(.56,.5,.42):k2<.5?vec3(.5,.5,.49):k2<.7?vec3(.66,.64,.6):k2<.85?vec3(.36,.27,.22):vec3(.42,.44,.46);
  vec2 g=vec2(ls/mix(1.7,2.83,step(.5,k3)),(y-3.4)/(3.+.4*k3));
  vec2 f=fract(g);
  float soft=clamp(t*.002,.006,.08);
  float win=step(0.,g.y)*smoothstep(.18-soft,.18+soft,f.x)*(1.-smoothstep(.82-soft,.82+soft,f.x))
    *smoothstep(.3-soft,.3+soft,f.y)*(1.-smoothstep(.85-soft,.85+soft,f.y));
  float on=roomHash(floor(g)+lot*17.31);
  vec3 lamp=mix(vec3(1.,.64,.36),vec3(.72,.82,1.),step(.72,fract(on*9.7)))*step(.6,on);
  vec3 c=wall*(amb+sun)*mix(.55,1.,smoothstep(0.,7.,y));
  c=mix(c,vec3(.045,.05,.055)*(amb*2.2+sun*.3)+night*lamp*.9,win);
  // The street storey: shopfronts under a sign band, lit at night.
  float low=step(y,3.4);
  c=mix(c,vec3(.04,.045,.05)*amb*2.+night*vec3(1.,.82,.6)*(.4+.8*k3),low*step(.5,y));
  c=mix(c,mix(vec3(.75,.72,.66),vec3(.62,.2,.16),step(.6,k2))*(amb+sun*.5)*1.1+night*.45,low*step(2.7,y)*step(.35,k));
  return vec4(c,1.);
}`;
// Shapes for the rooms, inserted before main(). roomBox: the distance along
// the ray P + t d (id = 1 / d) at which it enters the box lo..hi, or 1e4 if
// it misses or starts inside; ax gets the axis of the face it enters by.
// roomPerson: a person on the plane of their body, q the point relative to
// their feet (m): pose 0 standing, 1 sitting on a chair, 2 on a stool; back 1
// when they face away; k their seed; fp the pixel footprint (m). Returns their
// colour and coverage. roomItem: one item on a shelf, at (u, v) across its
// cell and up from the board (0 to 1, v in shelf heights), ih its height, of
// a style (1 packets, 2 bottles, 3 cartons, 4 stacked bowls, 5 pans, 6 books,
// 7 tins, 8 bread, 9 flowers) and colour c; returns albedo and coverage.
const roomShapesGlsl = `
float roomBox(vec3 P,vec3 id,vec3 lo,vec3 hi,out float ax){
  vec3 a=(lo-P)*id,b=(hi-P)*id,n=min(a,b),f=max(a,b);
  float t0=max(max(n.x,n.y),n.z),t1=min(min(f.x,f.y),f.z);
  ax=n.x>=t0?0.:n.y>=t0?1.:2.;
  return t0<t1&&t0>0.?t0:1e4;
}
vec4 roomPerson(vec2 q,float pose,float back,float k,float fp,vec3 staff){
  float seat=pose<.5?0.:pose<1.5?.45:.66;
  float hip=pose<.5?.86+.06*fract(k*3.1):seat+.1;
  float sh=hip+.5+.05*fract(k*5.3),hy=sh+.2,x=abs(q.x);
  float tw=mix(.205,.165,clamp((sh-q.y)/.5,0.,1.))+.02*fract(k*9.7);
  float head=length(vec2(q.x,(q.y-hy)*.82))-.092;
  float neck=max(x-.055,abs(q.y-sh-.05)-.07);
  float torso=max(x-tw,max(q.y-sh,hip-.05-q.y));
  torso=max(torso,length(max(vec2(x-tw+.08,q.y-sh+.08),0.))-.08);
  float legs=pose<.5?max(max(x-.125,max(q.y-hip,-q.y)),mix(-1.,.02-x,step(q.y,.78)))
    :max(x-.14,max(q.y-seat-.02,-q.y));
  float sd=min(min(head,neck),min(torso,legs));
  float a=1.-smoothstep(-fp,fp,sd);
  vec3 coat=fract(k*7.)<.5
    ?(fract(k*13.)<.33?vec3(.05,.06,.1):fract(k*13.)<.66?vec3(.11,.11,.12):vec3(.035))
    :(fract(k*17.)<.25?vec3(.42,.35,.26):fract(k*17.)<.5?vec3(.55,.55,.53):fract(k*17.)<.75?vec3(.24,.07,.08):vec3(.2,.22,.15));
  vec3 skin=vec3(.6,.43,.34)*(.8+.35*fract(k*23.));
  vec3 hair=fract(k*29.)<.8?vec3(.03,.025,.022):vec3(.32,.3,.29);
  if(back>1.5){coat=staff;back=0.;}
  vec3 c=q.y<hip-.05?mix(vec3(.04,.045,.06),vec3(.1,.13,.22),step(.6,fract(k*31.))):coat;
  float face=(1.-back)*step(q.y,hy+.035)*step(x,.07);
  c=q.y>sh+.01?mix(hair,skin,max(face,step(q.y,sh+.11)*(1.-back*.6))):c;
  // Hands at the hips, a collar of skin or shirt at the neck.
  c=mix(c,skin,(1.-back)*step(abs(q.y-hip+.02),.05)*step(abs(x-tw+.02),.03));
  // Round: lit from above and in front, darker at the sides.
  c*=(.62+.38*sqrt(max(1.-pow(q.x/(tw+.02),2.),0.)))*(.85+.25*smoothstep(sh-.3,sh,q.y));
  return vec4(c,a);
}
vec4 roomItem(float u,float v,float ih,float style,vec3 c,float k){
  float m=0.;vec3 a=c;
  if(style<1.5){
    m=step(abs(u-.5),.44)*step(v,ih);
    a=mix(c,c*.6+.25,step(ih-.08,v))*(1.+.35*smoothstep(.15,.3,u)*(1.-smoothstep(.3,.45,u)));
    a=mix(a,vec3(.86,.85,.82),step(.55,fract(k*3.3))*step(abs(v-ih*.45),.08*ih));
  }else if(style<2.5){
    float w=v<ih*.6?.3:v<ih*.78?mix(.3,.11,(v-ih*.6)/(ih*.18)):v<ih*.93?.11:.13;
    m=step(abs(u-.5),w)*step(v,ih);
    a=c*.55+.12;
    a=mix(a,c,step(abs(v-ih*.37),ih*.12));
    a=mix(a,fract(k*5.)<.5?vec3(.9):c*.5,step(ih*.93,v));
    a*=1.+1.4*(1.-smoothstep(.0,.05,abs(u-.38)))*step(v,ih*.9);
  }else if(style<3.5){
    m=step(abs(u-.5),.47)*step(v,ih);
    a=c*mix(.75,1.,smoothstep(.0,.15,.47-abs(u-.5)));
    a=mix(a,mix(c,vec3(.9,.88,.84),.55),step(abs(u-.5),.3)*step(abs(v-ih*.55),ih*.18));
  }else if(style<4.5){
    float n=floor(3.+4.*fract(k*7.)),b=fract(v/ih*n);
    m=step(abs(u-.5),mix(.27,.45,b))*step(v,ih);
    float g=fract(k*11.);
    a=g<.5?vec3(.84,.82,.78):g<.65?vec3(.1,.14,.32):g<.75?vec3(.3,.17,.09):g<.83?vec3(.05):g<.93?vec3(.44,.53,.45):vec3(.5,.09,.06);
    a=mix(a,a*.55+.35,step(.82,b)*.7)*(1.+.5*(1.-smoothstep(.0,.08,abs(u-.36))));
  }else if(style<5.5){
    float body=step(abs(u-.5),.36)*step(v,ih*.62);
    float handle=step(.86,u)*step(abs(v-ih*.5),.035);
    m=max(body,handle);
    float g=fract(k*13.);
    a=g<.55?vec3(.55,.57,.6):g<.8?vec3(.07):vec3(.46,.26,.15);
    a*=.55+.9*(1.-smoothstep(.0,.25,abs(u-.38)));
    a=mix(a,vec3(.8),step(ih*.62-.05,v)*body*.6);
    a=mix(a,vec3(.06),handle);
  }else if(style<6.5){
    m=step(abs(u-.5),.42)*step(v,ih);
    a=mix(c,vec3(.85,.82,.74),step(abs(v-ih*.8),.05)*.6)*(.8+.3*step(.5,u));
  }else if(style<7.5){
    m=step(abs(u-.5),.4)*step(v,ih);
    float g=fract(k*17.);
    a=g<.3?vec3(.1,.22,.13):g<.5?vec3(.05):g<.7?vec3(.45,.1,.07):g<.85?vec3(.55,.42,.18):vec3(.75,.7,.6);
    a=mix(a,c*.7+.2,step(abs(v-ih*.5),ih*.17));
    a=mix(a,a*.5,step(ih-.05,v))*(1.+.8*(1.-smoothstep(.0,.12,abs(u-.35))));
  }else if(style<8.5){
    vec2 e=vec2((u-.5)/.44,(v-.04-ih*.25)/(ih*.32));
    m=step(length(e),1.)+step(v,.04)*step(abs(u-.5),.5);
    a=mix(vec3(.62,.36,.14),vec3(.3,.15,.06),smoothstep(-.2,.9,length(e)))*(1.+.3*step(e.y,.2)*step(.0,e.y));
    a=mix(a,vec3(.12,.1,.09),step(v,.04));
    m=min(m,1.);
  }else{
    float bucket=step(abs(u-.5),.36)*step(v,.35);
    vec2 f=vec2(u*3.,v*4.8)+k*7.;
    float bloom=step(length(fract(f)-.5),.42)*step(.3,v)*step(v,ih+.1);
    float stem=step(abs(fract(u*6.)-.5),.06)*step(.3,v)*step(v,ih);
    m=max(bucket,max(bloom,stem));
    float g=fract(k*19.+floor(f.x)*.37+floor(f.y)*.61);
    vec3 fl=g<.3?vec3(.8,.35,.45):g<.5?vec3(.85,.83,.78):g<.7?vec3(.85,.7,.2):g<.85?vec3(.6,.1,.12):vec3(.5,.35,.7);
    a=bucket>.5?vec3(.42,.43,.44):bloom>.5?fl:vec3(.12,.25,.08);
  }
  return vec4(a,m);
}
// The light of a room's fixtures at Q (normal n): rows of tubes across the
// room every 1.3 m, or downlights 1.3 by 1.4 m apart, under a ceiling at lid.
float roomLightAt(vec3 Q,vec3 n,float lid,float tubes){
  if(tubes>.5){
    float zt=(floor(Q.z/1.3)+.5)*1.3;
    vec3 a=vec3(0.,lid-.05-Q.y,zt-Q.z),b=vec3(0.,a.y,zt+1.3*sign(Q.z-zt)-Q.z);
    float la=length(a)+1e-4,lb=length(b)+1e-4;
    return 1.5*(max(dot(n,a/la),0.)/(la+.4)+max(dot(n,b/lb),0.)/(lb+.4));
  }
  vec2 g=(floor(Q.xz/vec2(1.3,1.4))+.5)*vec2(1.3,1.4);
  vec3 a=vec3(g.x-Q.x,lid-.05-Q.y,g.y-Q.z);
  float l=length(a)+1e-4;a/=l;
  return max(dot(n,a),0.)*a.y*a.y/(l*l+.3)*2.4+.16;
}
`;
// Inserted just before main(), so it may read the environment map.
const roomHead = `varying vec3 roomRel;varying vec3 roomNormal;
uniform float roomOn;uniform vec4 roomGlow,roomReflect,roomHome,roomMode;uniform sampler2D roomSky;
float roomHash(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.545);}
${roomStreetGlsl}
// What a pane of glass reflects at p: the street and the buildings across
// it below their roofline, the sky above (the prefiltered sky when there is
// one, at the radiance the sky is drawn with).
vec3 roomMirror(vec3 v,vec3 n,float seed,vec3 p){
  vec3 r=reflect(v,n);
  #ifdef ENVMAP_TYPE_CUBE_UV
    vec3 sky=textureCubeUV(envMap,envMapRotation*r,0.).rgb;
  #else
    vec3 sky=texture2D(roomSky,vec2(atan(r.z,r.x)*.15915+.5,asin(clamp(r.y,-1.,1.))*.31831+.5)).rgb*roomReflect.rgb;
  #endif
  vec4 street=roomStreet(r,p,n,vec3(roomReflect.w*2.),vec3(0.));
  return mix(sky,street.rgb,street.a);
}
`;
function roomShader(shader, key) {
  const shop = roomKey(key);
  if (!shop && !key.startsWith('facade')) return;
  Object.assign(shader.uniforms, roomShared);
  shader.vertexShader =
    'varying vec3 roomRel;varying vec3 roomNormal;\n' +
    shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>' + roomVertex);
  if (!shop) {
    shader.fragmentShader = shader.fragmentShader.replace('void main() {', roomHead + roomShapesGlsl + 'void main() {');
    return;
  }
  const n = roomKinds.length,
    arrays = `uniform vec4 roomSeedA[5],roomRectA[${n}],roomGoodsA[${n}];\n`;
  if (shop === 'roomShopLayers') {
    Object.assign(shader.uniforms, roomLayerUniforms());
    // The market bays' pictures (16, 17) read the mart picture's layer.
    shader.vertexShader = shader.vertexShader.replace(
      'vLayerMap = layerOf[int(layer + .5)];',
      'vLayerMap = layer > 15.5 ? layerOf[2] : layerOf[int(layer + .5)];',
    );
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', roomHead + roomShapesGlsl + arrays + 'void main() {')
      .replace('#include <opaque_fragment>', roomShopGlsl(true) + '\n#include <opaque_fragment>');
    return;
  }
  const m = materials[key];
  Object.assign(shader.uniforms, roomLayerUniforms(), {
    roomPicture: { value: m.userData.roomKind + 9 * m.userData.roomVariant },
  });
  shader.fragmentShader = shader.fragmentShader
    .replace('void main() {', roomHead + roomShapesGlsl + arrays + 'uniform float roomPicture;\nvoid main() {')
    .replace('#include <opaque_fragment>', roomShopGlsl(false) + '\n#include <opaque_fragment>');
}
// The room uniforms, as arrays by room kind, and a seed per picture, four to
// a vector (shop9 to shop15 repeat the kinds 0 to 6 with seeds of their own;
// 16 and 17 are the market bays). Made once, at the first compile.
let roomLayerValues = null;
function roomLayerUniforms() {
  if (!roomLayerValues) {
    const seeds = [];
    for (let i = 0; i < 20; i++) seeds.push(i < 16 ? materials['shop' + i].userData.roomVariant * 0.37 + materials['shop' + i].userData.roomKind * 0.11 : i * 0.13);
    roomLayerValues = {
      roomSeedA: { value: [0, 4, 8, 12, 16].map((i) => new T.Vector4(...seeds.slice(i, i + 4))) },
      roomRectA: { value: roomKinds.map((k) => new T.Vector4(...k.rect)) },
      roomGoodsA: { value: roomKinds.map((k) => new T.Vector4(...k.goods)) },
    };
  }
  return roomLayerValues;
}
// The layout of each kind of room, in the bay frame (x across from the left
// edge as seen from the street, y up, z in from the glass; bw the bay's
// width, d1 the right-hand edge of its door, r1 to r4 the bay's randoms):
// the depth and height of the room, the colours of floor, walls and ceiling,
// the light, the goods on the side and back walls, up to four boxes of
// furniture (lo, hi, a row with gaps rep = (period, width), the styles of
// their front, top and side faces st, their colour bc), and up to three
// people p = (x, z, pose + 1 or 0 for nobody, back: 1 facing away, 2 staff
// facing out), from far to near. Face styles: 0 plain, 1 to 9 shelves of
// roomItem's goods, 10 timber boards, 11 a lit glass case of cakes, 12 a white
// panel with a coloured band; tops: 20 magazines, 21 a till, 22 stacked
// bowls, 23 books, 24 tins and jars, 25 flowers, 26 bread on trays, 27 bowls
// and glasses on a table or counter. Side walls 31: timber with menus.
const roomLayoutGlsl = `
    if (rk == 2) {
      // A convenience store: magazines along the window, a gondola of snacks,
      // the till counter, a wall of drinks fridges, cool bright tubes.
      deep = 4.4 + .8 * r1; lid = clamp(lid, 2.5, 2.8);
      floorC = vec3(.78, .78, .76); wallC = vec3(.8, .81, .82); ceilC = vec3(.84);
      lightC = vec3(.94, .98, 1.06); level = 1.3; tubes = 1.; tile = .3; gloss = 1.;
      sideSt = 1.; backSt = 10.; shelfTop = 1.85; rowH = .3; itemW = .11; closeP = 0.; decal = 1.;
      staffC = vec3(.3, .45, .7);
      lo0 = vec3(d1 + .1, 0., .15); hi0 = vec3(bw - .25, .95, .42); st0 = vec4(12., 20., 12., 0.); bc0 = vec3(.82);
      if (bw > 3.6) {
        lo1 = vec3(1.1, 0., 1.75); hi1 = vec3(bw - 1.45, 1.4, 2.5); st1 = vec4(1., 0., 3., 0.); bc1 = vec3(.86);
        lo2 = vec3(bw - 1.15, 0., 1.); hi2 = vec3(bw - .6, .98, 2.7); st2 = vec4(12., 21., 12., 0.); bc2 = vec3(.8, .8, .78);
        pb = vec4(bw - .3, 1.85, 1., 2.);
      }
      pa = vec4(1. + r3 * (bw - 2.), deep - .75, 1., step(.5, r4));
      pc = vec4(d1 + .45 + r4 * max(bw - d1 - 1.2, 0.), .72, step(.3, r3), 0.);
    } else if (rk == 8) {
      // Kappabashi: tableware, pans and knives on shelves to the ceiling,
      // stepped display tables of bowls, open to the street.
      deep = 4. + r1; lid = clamp(lid, 2.4, 2.8);
      floorC = vec3(.42, .41, .39); wallC = vec3(.7, .69, .66); ceilC = vec3(.74);
      lightC = vec3(1., .98, .93); level = 1.3; tubes = 1.; tile = .6; gloss = .4; backTone = .6;
      sideSt = 4.; backSt = 5.; upperSt = 3.; upperY = 1.7; shelfTop = 2.4; rowH = .34; itemW = .2; closeP = .35; glassOn = 0.;
      lo0 = vec3(1., 0., 1.4); hi0 = vec3(bw - .7, .55, 2.6); st0 = vec4(3., 22., 3., 0.); bc0 = vec3(.6);
      lo1 = vec3(1.3, 0., 1.75); hi1 = vec3(bw - 1., .85, 2.25); st1 = vec4(4., 22., 4., 0.); bc1 = vec3(.6);
      pa = vec4(.4 + r3 * max(d1 - .5, .1), deep - .75, 1., 2.);
      pb = vec4(.35 + r4 * max(d1 - .5, .1), 1.2 + .5 * r3, step(.3, r3), step(.5, r4));
      staffC = vec3(.12, .2, .35);
    } else if (rk == 9) {
      // Ameyoko: a stock room of cartons and packets under bare bulbs.
      deep = 3.5 + r1; lid = clamp(lid, 2.4, 2.7);
      floorC = vec3(.3, .29, .27); wallC = vec3(.55, .5, .45); ceilC = vec3(.5);
      lightC = vec3(1., .85, .65); level = .95; tubes = 0.; tile = .5;
      sideSt = 1.; backSt = 3.; shelfTop = 2.3; rowH = .32; itemW = .14; closeP = .6; glassOn = 0.;
      lo0 = vec3(.9, 0., 1.3); hi0 = vec3(bw - .6, .7, 2.1); st0 = vec4(3., 0., 3., 0.); bc0 = vec3(.45, .32, .2);
      pa = vec4(.4 + r3 * max(d1 - .5, .1), deep - .6, 1., 2.);
      staffC = vec3(.3, .25, .2);
    } else if (rk == 1) {
      // A ramen shop: a timber counter with stools, diners with their backs to
      // the street, the cook behind, the kitchen on the back wall.
      deep = 4. + .8 * r1; lid = clamp(lid, 2.4, 2.8);
      floorC = vec3(.2, .19, .18); wallC = vec3(.78, .77, .74); ceilC = vec3(.62, .6, .56);
      lightC = vec3(1., .9, .76); level = 1.05; tubes = step(.5, r2); tile = .3;
      sideSt = 31.; backSt = 0.; closeP = .06; decal = 2.; staffC = vec3(.86, .86, .84);
      lo0 = vec3(.3, 0., 1.5); hi0 = vec3(bw - .3, 1., 1.95); st0 = vec4(10., 27., 10., 0.); bc0 = vec3(.45, .3, .18);
      lo1 = vec3(.6, .6, 1.05); hi1 = vec3(bw - .3, .67, 1.36); rep1 = vec2(.62, .32); bc1 = vec3(.45, .06, .05);
      lo2 = vec3(.74, 0., 1.17); hi2 = vec3(bw - .3, .6, 1.24); rep2 = vec2(.62, .05); bc2 = vec3(.55);
      float n = max(floor((bw - .9) / .62), 1.), i = floor(r4 * n);
      pa = vec4(bw * (.3 + .45 * r3), 2.4, 1., 2.);
      pb = vec4(.76 + .62 * i, 1.2, 3., 1.);
      pc = vec4(.76 + .62 * mod(i + 2., n), 1.2, step(.4, r3) * step(2.5, n) * 3., 1.);
    } else if (rk == 4) {
      // An izakaya: tables of four with people at them, a counter at the
      // back, timber walls hung with paper menus, warm low light.
      deep = 4.5 + 1.2 * r1; lid = clamp(lid, 2.3, 2.6);
      floorC = vec3(.22, .16, .11); wallC = vec3(.36, .24, .15); ceilC = vec3(.3, .22, .15);
      lightC = vec3(1., .74, .48); level = .85; tubes = 0.; tile = .9;
      sideSt = 31.; backSt = 0.; closeP = .05; decal = 2.; staffC = vec3(.08, .08, .1);
      lo0 = vec3(.35, .7, 1.25); hi0 = vec3(bw - .2, .74, 2.05); rep0 = vec2(1.65, .95); bc0 = vec3(.2, .12, .07); st0 = vec4(0., 27., 0., 0.);
      lo1 = vec3(.79, 0., 1.6); hi1 = vec3(bw - .2, .7, 1.7); rep1 = vec2(1.65, .07); bc1 = vec3(.05);
      lo2 = vec3(.4, 0., deep - 1.4); hi2 = vec3(bw - .4, 1.05, deep - .9); st2 = vec4(10., 27., 10., 0.); bc2 = vec3(.3, .19, .1);
      float tx = .825 + 1.65 * floor(r3 * max(bw - 1.3, .1) / 1.65);
      pa = vec4(tx + .1, 2.3, 2., 0.);
      pb = vec4(tx - .2, 1., 2., 1.);
      pc = vec4(tx + 1.65 * (step(tx + 2.2, bw) * 2. - 1.) + .1, 1., step(.3, r4) * 2., 1.);
    } else if (rk == 3) {
      // A café: small tables, a counter with a lit cake case and the
      // barista, warm downlights.
      deep = 4.4 + 1.4 * r1; lid = clamp(lid, 2.5, 3.);
      floorC = vec3(.33, .23, .15); wallC = vec3(.6, .52, .43); ceilC = vec3(.32, .28, .25);
      lightC = vec3(1., .8, .58); level = .9; tubes = 0.; tile = .9;
      sideSt = 0.; backSt = 0.; closeP = .45; decal = 3.; staffC = vec3(.12, .1, .09);
      lo0 = vec3(.5, .7, .95); hi0 = vec3(bw - .3, .73, 1.6); rep0 = vec2(1.45, .65); bc0 = r2 < .5 ? vec3(.38, .25, .15) : vec3(.72, .71, .68); st0 = vec4(0., 27., 0., 0.);
      lo1 = vec3(.8, 0., 1.24); hi1 = vec3(bw - .3, .7, 1.31); rep1 = vec2(1.45, .05); bc1 = vec3(.06);
      lo2 = vec3(1., 0., deep - 1.3); hi2 = vec3(bw - .25, 1., deep - .8); st2 = vec4(11., 0., 0., 0.); bc2 = vec3(.15, .12, .1);
      float tx = .825 + 1.45 * floor(r3 * max(bw - 1.1, .1) / 1.45);
      pa = vec4(bw * (.45 + .3 * r4), deep - .5, 1., 2.);
      pb = vec4(tx, 1.75, 2., 0.);
      pc = vec4(tx + .05, .75, step(.45, r4) * 2., 1.);
    } else if (rk == 5) {
      // A bookshop: shelves of spines, a table of piles, a tall bay.
      deep = 4.5 + 1.5 * r1; lid = clamp(lid, 2.4, 2.8);
      floorC = vec3(.45, .36, .26); wallC = vec3(.75, .73, .68); ceilC = vec3(.8);
      lightC = vec3(1., .95, .86); level = 1.05; tubes = 1.; tile = .9;
      sideSt = 6.; backSt = 6.; shelfTop = 2.1; rowH = .3; itemW = .035; closeP = .5;
      lo0 = vec3(1., 0., 1.3); hi0 = vec3(bw - .9, .78, 2.2); st0 = vec4(6., 23., 6., 0.); bc0 = vec3(.4, .28, .18);
      lo1 = vec3(.9, 0., 3.); hi1 = vec3(bw - .8, 1.8, 3.35); st1 = vec4(6., 0., 0., 0.); bc1 = vec3(.4, .28, .18);
      pa = vec4(1. + r3 * (bw - 2.), 2.65, 1., 1.);
      pb = vec4(.6 + r4 * (bw - 1.2), .95, step(.5, r3), step(.5, r4));
    } else if (rk == 0) {
      // A tea shop: canisters on timber shelves, a counter, the keeper.
      deep = 3.6 + .9 * r1; lid = clamp(lid, 2.3, 2.8);
      floorC = vec3(.3, .28, .26); wallC = vec3(.62, .55, .44); ceilC = vec3(.45, .35, .25);
      lightC = vec3(1., .84, .64); level = .9; tubes = 0.; tile = .45;
      sideSt = 7.; backSt = 0.; shelfTop = 1.9; rowH = .34; itemW = .13; closeP = .6; staffC = vec3(.18, .22, .2);
      lo0 = vec3(bw * .45, 0., 2.); hi0 = vec3(bw - .3, .9, 2.55); st0 = vec4(10., 24., 10., 0.); bc0 = vec3(.32, .2, .12);
      lo1 = vec3(d1 + .25, 0., .55); hi1 = vec3(min(d1 + 1.7, bw - .3), .72, 1.05); st1 = vec4(10., 24., 10., 0.); bc1 = vec3(.35, .22, .13);
      pa = vec4(bw * (.55 + .3 * r3), 2.85, 1., 2.);
    } else if (rk == 6) {
      // A florist: stepped stands of buckets, flowers on the walls.
      deep = 3.5 + r1; lid = clamp(lid, 2.4, 2.9);
      floorC = vec3(.45, .44, .42); wallC = vec3(.8, .8, .78); ceilC = vec3(.82);
      lightC = vec3(1., .96, .9); level = 1.; tubes = 0.; tile = .45;
      sideSt = 9.; backSt = 0.; shelfTop = 1.6; rowH = .5; itemW = .3; closeP = .6; staffC = vec3(.25, .32, .22);
      lo0 = vec3(.3, 0., .35); hi0 = vec3(bw - .3, .35, .85); st0 = vec4(9., 25., 9., 0.); bc0 = vec3(.4, .41, .42);
      lo1 = vec3(.3, 0., .85); hi1 = vec3(bw - .3, .7, 1.35); st1 = vec4(9., 25., 9., 0.); bc1 = vec3(.4, .41, .42);
      pa = vec4(bw * (.3 + .4 * r3), 2.3, 1., 2.);
    } else {
      // A bakery: a table of trays, shelves of bread, warm light.
      deep = 3.8 + r1; lid = clamp(lid, 2.4, 2.9);
      floorC = vec3(.6, .45, .33); wallC = vec3(.82, .76, .66); ceilC = vec3(.85, .8, .72);
      lightC = vec3(1., .85, .64); level = 1.; tubes = 0.; tile = .3;
      sideSt = 8.; backSt = 0.; shelfTop = 1.7; rowH = .34; itemW = .24; closeP = .65; decal = 3.; staffC = vec3(.85, .84, .8);
      lo0 = vec3(.6, 0., 1.2); hi0 = vec3(bw - .5, .85, 1.95); st0 = vec4(10., 26., 10., 0.); bc0 = vec3(.62, .46, .3);
      pa = vec4(bw * (.5 + .3 * r3), 2.6, 1., 2.);
      pb = vec4(.5 + r4 * (bw - 1.), .85, step(.4, r3), 1.);
    }`;
// One bay: glass from 2 % to 98 % across and from 5 % to 80 % up, over the
// room. layered: the shopLayers material, which reads the picture's layer
// of the texture array; otherwise one shop picture's own material.
function roomShopGlsl(layered) {
  const read = (uv, lod) => (layered ? `textureLod(layerArray, vec3(${uv}, vLayerMap), ${lod})` : `textureLod(map, ${uv}, ${lod})`);
  return `
  {
  int rp = ${layered ? 'int(vLayer + .5)' : 'int(roomPicture + .5)'};
  if (roomOn > .5 && rp != 8) {
    int rk = rp > 15 ? rp - 8 : rp > 8 ? rp - 9 : rp;
    float roomSeed = roomSeedA[rp / 4][rp % 4];
    vec4 roomRect = roomRectA[rk], roomGoods = roomGoodsA[rk];
    vec2 ruv = vMapUv;
    vec3 rN = normalize(roomNormal);
    vec3 rV = normalize(roomRel);
    float facing = -dot(rV, rN);
    vec3 rT = normalize(cross(vec3(0., 1., 0.), rN));
    // Metres per unit of u, from the screen derivatives (camera-relative, so precise).
    float rs = dot(roomRel, rT);
    vec2 dU = vec2(dFdx(ruv.x), dFdy(ruv.x));
    float bw = clamp(dot(vec2(dFdx(rs), dFdy(rs)), dU) / max(dot(dU, dU), 1e-14), 2., 9.);
    float bh = (site.y + .08) / max(ruv.y, .05);
    // The angle a pixel spans, and how far the glass is: the footprint of a
    // pixel at a hit t metres behind the glass is (dist + t) * pixA.
    float pixA = length(fwidth(rV)), dist = length(roomRel);
    // Per-bay randoms from the bay's centre, rounded to half a metre so that
    // the width's small errors from the derivatives give every pixel of a
    // bay the same ones.
    vec2 centre = site.xz + rT.xz * (.5 - ruv.x) * bw;
    vec2 cq = mod(floor(centre * 2. + .5), 4096.);
    float r1 = roomHash(cq * .731 + roomSeed * 17.), r2 = roomHash(cq.yx * 1.37 + 5.3 + roomSeed * 3.);
    float r3 = fract(r1 * 13.7 + r2 * 7.1 + roomSeed), r4 = fract(r1 * 5.3 + r2 * 17.9), r5 = fract(r3 * 3.7 + r4 * 1.3);
    float near = 1. - smoothstep(30., 42., dist);
    float deep = 4., lid = bh * .8 + .1 + .25 * r2, d1 = .15 + min(1.1, bw * .4);
    vec3 floorC = vec3(.4), wallC = vec3(.6), ceilC = vec3(.8), lightC = vec3(1.), staffC = vec3(.2);
    float tile = .3, level = 1., tubes = 1., gloss = 0., sideSt = 1., backSt = 0., upperSt = 0., upperY = 9.;
    float shelfTop = 2., rowH = .36, itemW = .12, glassOn = 1., closeP = .3, decal = 0., backTone = .35;
    vec3 lo0 = vec3(-9.), hi0 = vec3(-9.), lo1 = vec3(-9.), hi1 = vec3(-9.), lo2 = vec3(-9.), hi2 = vec3(-9.), lo3 = vec3(-9.), hi3 = vec3(-9.);
    vec2 rep0 = vec2(0.), rep1 = vec2(0.), rep2 = vec2(0.), rep3 = vec2(0.);
    vec4 st0 = vec4(0.), st1 = vec4(0.), st2 = vec4(0.), st3 = vec4(0.);
    vec3 bc0 = vec3(.5), bc1 = vec3(.5), bc2 = vec3(.5), bc3 = vec3(.5);
    vec4 pa = vec4(0.), pb = vec4(0.), pc = vec4(0.);
    ${roomLayoutGlsl}
    // Some shops are shut at night: the lights out but for one at the back.
    float closed = step(.75, roomMode.x) * step(r5, closeP);
    level *= mix(1., .06, closed);
    // People stay out of the walls, and go home when the shop shuts.
    pa.z *= step(.25, pa.x) * step(pa.x, bw - .25) * (1. - closed) * step(.01, near);
    pb.z *= step(.25, pb.x) * step(pb.x, bw - .25) * (1. - closed) * step(.01, near);
    pc.z *= step(.25, pc.x) * step(pc.x, bw - .25) * (1. - closed) * step(.01, near);
    // The ray from the glass into the room: the shell, then the furniture.
    vec3 P = vec3(ruv.x * bw, site.y, 0.);
    vec3 d = vec3(dot(rV, rT), rV.y, max(facing, 1e-3));
    d = (step(0., d) * 2. - 1.) * max(abs(d), vec3(1e-4));
    vec3 id = 1. / d;
    vec3 lo = vec3(0., .03, 0.), hi = vec3(bw, lid, deep);
    vec3 tv = (mix(lo, hi, step(0., d)) - P) * id;
    float t = min(min(tv.x, tv.y), tv.z);
    float ax = tv.z <= min(tv.x, tv.y) ? 2. : tv.x <= tv.y ? 0. : 1.;
    float hit = 0.;
    if (near > 0.) {
      float a0, a1, a2, a3;
      float t0 = roomBox(P, id, lo0, hi0, a0), t1 = roomBox(P, id, lo1, hi1, a1);
      float t2 = roomBox(P, id, lo2, hi2, a2), t3 = roomBox(P, id, lo3, hi3, a3);
      // Rows with gaps (tables, stools): a hit between two is no hit.
      if (rep0.x > 0. && mod(P.x + d.x * t0 - lo0.x, rep0.x) > rep0.y) t0 = 1e4;
      if (rep1.x > 0. && mod(P.x + d.x * t1 - lo1.x, rep1.x) > rep1.y) t1 = 1e4;
      if (rep2.x > 0. && mod(P.x + d.x * t2 - lo2.x, rep2.x) > rep2.y) t2 = 1e4;
      if (t0 < t) { t = t0; hit = 1.; ax = a0; }
      if (t1 < t) { t = t1; hit = 2.; ax = a1; }
      if (t2 < t) { t = t2; hit = 3.; ax = a2; }
      if (t3 < t) { t = t3; hit = 4.; ax = a3; }
    }
    vec3 Q = P + d * t;
    vec3 nrm = ax < .5 ? vec3(-sign(d.x), 0., 0.) : ax < 1.5 ? vec3(0., -sign(d.y), 0.) : vec3(0., 0., -sign(d.z));
    float fp = (dist + t) * pixA;
    vec4 st = hit < 1.5 ? st0 : hit < 2.5 ? st1 : hit < 3.5 ? st2 : st3;
    vec3 blo = hit < 1.5 ? lo0 : hit < 2.5 ? lo1 : hit < 3.5 ? lo2 : lo3;
    vec3 bhi = hit < 1.5 ? hi0 : hit < 2.5 ? hi1 : hit < 3.5 ? hi2 : hi3;
    vec3 bc = hit < 1.5 ? bc0 : hit < 2.5 ? bc1 : hit < 3.5 ? bc2 : bc3;
    float isBox = step(.5, hit), isTop = step(.5, ax) * step(ax, 1.5), up = step(0., d.y);
    // What the face holds: goods on shelves (style 1 to 9) along s, up y.
    vec2 sy = ax < .5 ? vec2(Q.z, Q.y) : vec2(Q.x, Q.y);
    float sty = 0., y0 = .1, y1 = shelfTop, sideId = step(0., d.x);
    if (hit < .5) {
      if (ax < .5) sty = sideSt * step(.25, Q.z) * step(Q.z, deep - .15);
      else if (ax > 1.5) sty = backSt;
    } else if (isTop < .5) {
      sty = ax < .5 ? st.z : st.x;
      sy = ax < .5 ? vec2(Q.z - blo.z, Q.y) : vec2(Q.x - blo.x, Q.y);
      y0 = blo.y + .08; y1 = bhi.y - .04;
    }
    if (sy.y > upperY && upperSt > 0. && hit < .5) sty = upperSt;
    float goods = step(.5, sty) * step(sty, 9.5) * step(y0, sy.y) * step(sy.y, y1);
    float fridge = step(9.5, sty) * step(sty, 10.5) * (1. - isBox);
    // Shelf rows: a board every rowH, items about itemW wide (books, packets).
    float rh = mix(rowH, .3, fridge), rowF = (sy.y - y0) / rh, row = floor(rowF), inRow = fract(rowF);
    float iw = mix(itemW, .09, fridge) * (.75 + .5 * roomHash(vec2(row, roomSeed + hit)));
    float slot = sy.x / iw + row * .37 + sideId * 5.1 + hit * 3.1;
    float cell = floor(slot), u = fract(slot);
    float h1 = roomHash(vec2(cell + roomSeed * 31., row + sideId * 17. + hit * 7.));
    // Tops seen from above: a grid of things on them.
    vec2 tq = (Q.xz - blo.xz) / mix(.16, .3, step(24.5, st.y));
    float th = roomHash(floor(tq) + hit * 3.7 + roomSeed);
    // The one picture read: the back wall, or the colour of an item.
    float photo = (1. - isBox) * step(1.5, ax) * step(backSt, .5);
    vec2 backUv = vec2(Q.x / bw, (Q.y - lo.y) / (lid - lo.y));
    float pickK = mix(h1, th, isBox * isTop);
    vec2 fuv = mix(mix(roomGoods.xy, roomGoods.zw, vec2(pickK, fract(pickK * 13.7 + .31))), mix(roomRect.xy, roomRect.zw, backUv), photo);
    float lod = mix(3.5, log2(max(fp * 512. * (roomRect.z - roomRect.x) / bw, 1.)), photo);
    vec3 pic = ${read('fuv', 'lod')}.rgb;
    // Goods' colours, a little richer than the picture's average.
    vec3 goodsC = max(mix(vec3(dot(pic, vec3(.3, .59, .11))), pic, 1.45) * 1.15, 0.);
    // Floor tiles, glossy in some shops; the ceiling and its fixtures.
    vec2 tl = fract(Q.xz / tile);
    float seamW = clamp(.012 / tile + fp / tile, .02, .5);
    float seam = mix(smoothstep(0., seamW, min(min(tl.x, 1. - tl.x), min(tl.y, 1. - tl.y))), .85, smoothstep(.1, .4, fp / tile));
    vec3 floorTone = floorC * (.88 + .12 * roomHash(floor(Q.xz / tile))) * mix(.7, 1., seam);
    float tubeD = abs(fract(Q.z / 1.3) - .5) * 1.3;
    vec2 dl = (fract(Q.xz / vec2(1.3, 1.4)) - .5) * vec2(1.3, 1.4);
    float fw = max(fp, .004);
    float fixture = tubes > .5
      ? (1. - smoothstep(.035 - fw, .035 + fw, tubeD)) * step(.3, Q.x) * step(Q.x, bw - .3)
      : 1. - smoothstep(.065 - fw, .065 + fw, length(dl));
    float housing = tubes > .5 ? (1. - smoothstep(.09 - fw, .09 + fw, tubeD)) * step(.25, Q.x) * step(Q.x, bw - .25) : 0.;
    vec3 ceilTone = mix(ceilC, vec3(.9), housing);
    vec3 albedo = hit > .5 ? bc : ax < .5 ? wallC : ax > 1.5 ? mix(wallC, pic, photo) : up > .5 ? ceilTone : floorTone;
    float emit = hit < .5 && ax > .5 && ax < 1.5 && up > .5 ? fixture * (1. - closed) : 0., emitA = 0.;
    // Shelves: boards with price strips, items between them, the dark back.
    if (goods > .5 || fridge > .5) {
      float board = .045 / rh, v = (inRow - board) / (1. - board);
      float ih = mix(.55, .9, fract(h1 * 7.13));
      float s = sty > 9.5 ? 2. : sty;
      // Drinks in the fridges: water, green tea, juice, coffee, milk, cola.
      float g = fract(h1 * 3.7);
      vec3 drink = g < .25 ? vec3(.2, .45, .8) : g < .45 ? vec3(.25, .55, .2) : g < .6 ? vec3(.95, .55, .1) : g < .75 ? vec3(.35, .17, .07) : g < .88 ? vec3(.9, .9, .86) : vec3(.8, .12, .1);
      vec3 itemC = mix(goodsC, drink, fridge);
      vec4 item = roomItem(u, v, ih, s, itemC, h1);
      vec3 backing = mix(wallC * backTone, vec3(.5, .56, .6), fridge);
      vec3 shelfC = mix(backing * mix(1., .55, smoothstep(.6, 1., inRow)), item.rgb, item.a * step(0., v));
      // The board's edge, with white price labels.
      float lab = step(.35, fract(sy.x / .17)) * step(fract(sy.x / .17), .75);
      shelfC = mix(shelfC, mix(vec3(.62, .62, .6), vec3(.92, .92, .88), lab * step(inRow, board * .8)), step(inRow, board));
      // Far away, shapes give way to their mean colour.
      vec3 mean = mix(backing * .8, mix(goodsC, vec3(.5, .45, .4), fridge) * .8 + .05, .6);
      shelfC = mix(shelfC, mean, smoothstep(.15, .5, fp / iw));
      albedo = shelfC;
      // Inside a fridge, behind its glass door: lit, with frames and a sheen.
      if (fridge > .5) {
        float door = fract(Q.x / .78), frame = step(door, .05) + step(.97, door) + step(Q.y, .14) + step(1.92, Q.y);
        emitA = (1. - min(frame, 1.)) * mix(.22, .08, closed) * step(Q.y, 1.98);
        albedo = mix(albedo, vec3(.08, .085, .09), min(frame, 1.));
        albedo = Q.y > 1.98 ? mix(vec3(.85), vec3(.15, .45, .3), step(abs(Q.y - 2.1), .05)) : albedo;
        // The door's glass catches the room's light in a soft streak.
        emit = (1. - min(frame, 1.)) * .04 * smoothstep(.3, .0, abs(fract(Q.x / .78 + Q.y * .1) - .3)) * step(Q.y, 1.98);
      }
    } else if (hit < .5 && ax < .5 && sideSt > 30.) {
      // Timber walls hung with paper menus.
      float strip = step(1.55, Q.y) * step(Q.y, 2.05) * step(.3, fract(Q.z / .14)) * step(fract(Q.z / .14), .9);
      float ink = step(abs(fract(Q.z / .14) - .6), .08) * step(fract(Q.y / .05), .6) * step(Q.y, 1.98);
      albedo = mix(wallC * (.8 + .2 * step(.5, fract(Q.z / .3))), mix(vec3(.85, .8, .68), vec3(.1), ink), strip * mix(1., .6, smoothstep(.03, .08, fp)));
    } else if (hit > .5 && isTop > .5) {
      // Tops: what stands on them.
      vec2 c = fract(tq) - .5;
      float s = st.y, r = length(c), on = step(.3, th);
      vec3 topC = bc * 1.1;
      if (s > 19.5 && s < 20.5) topC = mix(bc, pic * .8 + .15, step(abs(c.x), .38) * step(abs(c.y), .3));
      else if (s > 20.5 && s < 21.5) topC = mix(bc, vec3(.12), step(abs(Q.x - blo.x - .3), .14) * step(abs(Q.z - blo.z - .5), .12));
      else if (s > 21.5 && s < 22.5) {
        float g = fract(th * 11.);
        vec3 ware = g < .55 ? vec3(.84, .82, .78) : g < .7 ? vec3(.1, .14, .32) : g < .85 ? vec3(.3, .17, .09) : vec3(.06);
        topC = mix(bc * .8, mix(ware * mix(.45, 1.1, smoothstep(.05, .38, r)), ware * 1.25 + .05, smoothstep(.34, .4, r)), step(r, .44));
      } else if (s > 22.5 && s < 23.5) topC = mix(bc, pic * .85 + .1, step(abs(c.x), .42) * step(abs(c.y), .46));
      else if (s > 23.5 && s < 24.5) topC = mix(bc, mix(pic * .6 + .1, vec3(.55, .5, .4), step(.3, r)), step(r, .38) * on);
      else if (s > 24.5 && s < 25.5) topC = mix(vec3(.12, .25, .08), pic * .4 + vec3(.5, .3, .35) * fract(th * 7.), step(length(fract(tq * 2.) - .5), .4));
      else if (s > 25.5 && s < 26.5) topC = mix(vec3(.14, .12, .1), mix(vec3(.62, .36, .14), vec3(.35, .17, .06), smoothstep(.1, .36, r)), step(r, .36));
      else if (s > 26.5) topC = mix(bc * 1.1, mix(vec3(.85, .83, .8), vec3(.4, .2, .08), step(r, .2)), step(r, .3) * on * step(.6, fract(th * 5.)));
      albedo = mix(topC, bc * 1.05 + pic * .1, smoothstep(.2, .6, fp / .16));
    } else if (hit > .5) {
      // Fronts and sides: plain panels with a kick plate and a top lip,
      // timber boards, a coloured band, or a lit case of cakes.
      float fy = Q.y - blo.y, h = bhi.y - blo.y;
      vec3 face = bc;
      if (sty > 9.5 && sty < 10.5) face = bc * (.8 + .25 * step(.5, fract(sy.x / .12))) * (1. - .3 * step(abs(fract(sy.x / .12) - .5), .03));
      else if (sty > 10.5 && sty < 11.5) {
        float shelf = step(.25, fy) * step(fy, h - .05) * step(sy.x, 1.7) * step(.15, sy.x);
        vec2 cq = fract(vec2(sy.x / .13, fy / .2)) - vec2(.5, .3);
        float cake = step(abs(cq.x), .32) * step(abs(cq.y), .22) * step(.25, roomHash(floor(vec2(sy.x / .13, fy / .2)) + r1));
        vec3 cc = mix(vec3(.92, .86, .74), vec3(.55, .3, .15), step(.6, roomHash(floor(vec2(sy.x / .13, fy / .2)) + 3.1)));
        face = mix(bc, mix(vec3(.95, .93, .9), mix(cc, vec3(.85, .2, .2), step(.18, cq.y) * step(abs(cq.x), .06)), cake), shelf);
        emitA = shelf * .12 * (1. - closed);
      } else if (sty > 11.5) face = mix(bc, vec3(.2, .45, .35), step(abs(fy - h * .62), .04));
      face *= mix(1., .45, step(fy, .08)) * mix(1., 1.2, step(h - .03, fy));
      albedo = mix(face, albedo, goods);
    }
    // Light: the fixtures with falloff, daylight near the glass, darker in
    // the corners and at the back.
    float E = roomLightAt(Q, nrm, lid, tubes);
    float edge = min(min(Q.x, bw - Q.x), min(Q.y - lo.y, lid - Q.y) * 1.4) + isBox * .3;
    float ao = mix(.45, 1., smoothstep(0., .55, edge)) * mix(1., .78, smoothstep(.5, deep, Q.z) * (1. - isBox * .5));
    E = (E * level + .22 + level * .3 * step(.5, -nrm.y) + roomMode.y * .9 * exp(-1.1 * Q.z) * (.4 + .6 * max(nrm.y, -nrm.z))) * ao;
    vec3 inside = albedo * lightC * roomGlow.rgb * mix(E, .05 + roomMode.y * .3, closed * (1. - fridge));
    inside += (emit * lightC + emitA * albedo * 2.5) * roomGlow.w;
    // A glossy floor mirrors the tubes above it.
    if (hit < .5 && ax > .5 && ax < 1.5 && up < .5 && gloss > 0.) {
      float zr = Q.z + d.z * (lid - .05) / max(-d.y, .05);
      float spread = .05 + .02 * lid / max(-d.y, .05);
      float m = (1. - smoothstep(.0, spread, abs(fract(zr / 1.3) - .5) * 1.3)) * step(.3, Q.x) * step(Q.x, bw - .3);
      inside += m * gloss * lightC * roomGlow.w * .18 * (1. - closed) * (1. - smoothstep(.0, .3, fp));
    }
    // People, from the farthest to the nearest, over what is behind them.
    vec3 pl = lightC * roomGlow.rgb * (level * .9 + .25);
    if (pa.z > .5) {
      float tp = (pa.y - P.z) * id.z;
      vec4 pp = roomPerson((P + d * tp).xy - vec2(pa.x, 0.), pa.z - 1., pa.w, fract(r3 * 7. + pa.x), (dist + tp) * pixA, staffC);
      inside = mix(inside, pp.rgb * pl, pp.a * step(tp, t) * near);
    }
    if (pb.z > .5) {
      float tp = (pb.y - P.z) * id.z;
      vec4 pp = roomPerson((P + d * tp).xy - vec2(pb.x, 0.), pb.z - 1., pb.w, fract(r4 * 9. + pb.x), (dist + tp) * pixA, staffC);
      inside = mix(inside, pp.rgb * pl, pp.a * step(tp, t) * near);
    }
    if (pc.z > .5) {
      float tp = (pc.y - P.z) * id.z;
      vec4 pp = roomPerson((P + d * tp).xy - vec2(pc.x, 0.), pc.z - 1., pc.w, fract(r5 * 11. + pc.x), (dist + tp) * pixA, staffC);
      inside = mix(inside, pp.rgb * pl, pp.a * step(tp, t) * near);
    }
    // On the glass: posters, a menu, stickers or lettering, lit from both sides.
    vec3 decalC = vec3(0.);
    float decalA = 0.;
    if (decal > .5) {
      vec2 g = P.xy;
      if (decal < 1.5 && bw > 3.) {
        vec2 q = (g - vec2(d1 + .55, 1.4)) / vec2(.2, .28);
        decalA = step(abs(q.x), 1.) * step(abs(q.y), 1.);
        vec3 head = fract(r3 * 3.) < .5 ? vec3(.75, .12, .08) : fract(r3 * 3.) < .8 ? vec3(.95, .75, .1) : vec3(.15, .35, .65);
        decalC = q.y > .55 ? head : vec3(.93, .92, .88);
        decalC = mix(decalC, mix(vec3(.8, .45, .15), vec3(.55, .25, .08), smoothstep(.0, .45, length(q - vec2(0., .05)))), step(length(q * vec2(1., 1.3) - vec2(0., .07)), .5));
        decalC = mix(decalC, vec3(.15), step(abs(fract(q.y * 3.) - .5), .12) * step(q.y, -.45) * step(abs(q.x), .75));
        decalC = mix(decalC, vec3(.95), step(.85, abs(q.x)) + step(.92, abs(q.y)));
        vec2 k = (g - vec2(d1 + .2, 1.25)) / .045;
        float stk = step(abs(k.x), 1.) * step(abs(fract(k.y / 2.5) - .5) * 2.5, 1.) * step(abs(k.y), 3.5);
        decalC = mix(decalC, mix(vec3(.15, .3, .7), vec3(.8, .15, .1), step(.0, k.y)), stk);
        decalA = max(decalA, stk);
      } else if (decal < 2.5) {
        vec2 q = (g - vec2(bw - .75, 1.3)) / vec2(.3, .3);
        decalA = step(abs(q.x), 1.) * step(abs(q.y), 1.) * step(1.4, bw - d1);
        vec2 c = fract(q * vec2(1., 1.5) + .5);
        decalC = mix(vec3(.92, .9, .84), mix(vec3(.75, .45, .2), vec3(.45, .22, .1), c.y), step(.15, c.x) * step(c.x, .85) * step(.25, c.y) * step(c.y, .8));
      } else {
        vec2 q = g - vec2(bw * .55, 1.55);
        float glyph = roomHash(vec2(floor(q.x / .055), floor(q.y / .022) + r3));
        decalA = step(abs(q.x), min(bw * .15, .55)) * step(abs(q.y), .03) * step(.3, fract(q.x / .055)) * step(.4, glyph) * .6;
        decalA *= 1. - step(abs(q.x - .02), .03);
        decalC = vec3(.9, .88, .82);
      }
      decalA *= glassOn * mix(1., .5, smoothstep(.02, .06, dist * pixA));
    }
    inside = mix(inside, decalC * (roomGlow.x * .4 + roomMode.y * .7 + roomReflect.w), decalA);
    // Glass: Fresnel reflection of the street below the skyline and the sky above.
    float F = (.045 + .955 * pow(1. - clamp(facing, 0., 1.), 5.)) * glassOn;
    vec3 refl = roomMirror(rV, rN, r1 + roomSeed, site);
    float grime = .1 * (1. - smoothstep(.05, .35, ruv.y)) * roomReflect.w * glassOn;
    vec3 glass = inside * (1. - F) * mix(1., .9, glassOn) + refl * (F + .05 * glassOn) * (1. - decalA * .5) + grime;
    // Beyond the reach of the storefront frames, paint a door frame and a transom.
    float far = smoothstep(105., 121., dist);
    float doorR = .15 + min(1.1, bw * .4);
    float bar = max(max(1. - smoothstep(.0, .05, abs(P.x - .15)), 1. - smoothstep(.0, .05, abs(P.x - doorR))),
      (1. - smoothstep(.0, .05, abs(P.y - 2.1))));
    glass = mix(glass, vec3(.2) * roomReflect.w + .01, far * bar);
    float pane = step(.02, ruv.x) * step(ruv.x, .98) * step(.05, ruv.y) * step(ruv.y, .8) * step(0., facing);
    outgoingLight = mix(outgoingLight, glass, pane);
  }
  }`;
}

// The room behind a façade pane, found by one ray-box intersection: the bay
// is the room's front, its depth 3.2 to 4.8 m. Walls, floor and ceiling
// differ per room (paper, plaster, panelling; wood, tatami, carpet). Within
// 34 m an office has a row of desks with monitors (their backs to the
// street) and people at some of them, under a grid of ceiling panels with
// light panels; a home has curtains drawn to the sides, a bookshelf or
// cupboard on the back wall, a sofa along a side, a lamp's warm pool in a
// corner, a television's blue glow in some rooms at night and sometimes
// someone at home. Lit rooms have a round lamp (homes) or light panels
// (offices). Returns the light leaving the room towards the glass in
// 'inside'. In windowLight's block: bay, office, roomA, roomB, lit and tone
// are its locals; glass is the pane mask.
function roomCore(bay, glass) {
  return `
    {
      vec3 wN = normalize(roomNormal);
      vec3 wV = normalize(roomRel);
      float wFace = -dot(wV, wN);
      vec3 wT = normalize(cross(vec3(0., 1., 0.), wN));
      float ws = dot(roomRel, wT);
      vec2 dU = vec2(dFdx(vMapUv.x), dFdy(vMapUv.x)), dV = vec2(dFdx(vMapUv.y), dFdy(vMapUv.y));
      float bayW = clamp(.5 * dot(vec2(dFdx(ws), dFdy(ws)), dU) / max(dot(dU, dU), 1e-14), 1.5, 6.);
      float bayH = clamp(.5 * dot(vec2(dFdx(roomRel.y), dFdy(roomRel.y)), dV) / max(dot(dV, dV), 1e-14), 2.2, 4.5);
      float wPix = length(fwidth(wV)), wDist = length(roomRel), wNear = 1. - smoothstep(24., 34., wDist);
      if (${glass} > .002 && wFace > 0.) {
        float wDeep = mix(3.2, 4.8, roomB);
        vec3 P = vec3(${bay}.x * bayW, ${bay}.y * bayH, 0.);
        vec3 d = vec3(dot(wV, wT), wV.y, max(wFace, 1e-3));
        d = (step(0., d) * 2. - 1.) * max(abs(d), vec3(1e-4));
        vec3 id = 1. / d;
        vec3 tv = (step(0., d) * vec3(bayW, bayH, wDeep) - P) * id;
        float t = min(min(tv.x, tv.y), tv.z);
        float back = step(tv.z, min(tv.x, tv.y));
        float sideW = (1. - back) * step(tv.x, tv.y);
        // Offices: a row of desks across the room.
        float desk = 0.;
        if (wNear > 0. && office > .5) {
          float a, td = roomBox(P, id, vec3(.25, 0., 1.15), vec3(bayW - .25, .72, 1.85), a);
          if (td < t) { t = td; desk = 1.; back = step(1.5, a); sideW = step(a, .5); }
        }
        vec3 Q = P + d * t;
        float flatW = (1. - back) * (1. - sideW);
        float ceilW = flatW * step(0., d.y) * (1. - desk);
        // A cupboard or shelf against the back wall, a low sofa or desk along a side.
        float fx = fract(roomA * 7.1) * (bayW - 1.4), fw = mix(.7, 1.5, fract(roomB * 5.3)), fh = mix(.75, 1.95, fract(roomA * 3.7));
        float tallF = back * (1. - desk) * step(fx, Q.x) * step(Q.x, fx + fw) * step(Q.y, fh);
        float lowF = sideW * (1. - desk) * step(Q.y, mix(.45, .78, office)) * step(.6, Q.z) * step(Q.z, mix(2.2, 3.8, fract(roomB * 3.1)));
        float pk = fract(roomA * 11.);
        vec3 paper = pk < .3 ? vec3(.68, .62, .53) : pk < .55 ? vec3(.74, .73, .69) : pk < .7 ? vec3(.56, .58, .58) : pk < .85 ? vec3(.56, .6, .52) : vec3(.44, .32, .23);
        float fk = fract(roomB * 9.);
        vec3 floorC = fk < .45 ? vec3(.3, .2, .13) : fk < .65 ? vec3(.46, .43, .3) : fk < .85 ? vec3(.5, .48, .32) : vec3(.3, .3, .31);
        floorC = mix(floorC, vec3(.28, .29, .31), office);
        // Tatami: mats edged in dark cloth.
        floorC *= fk >= .65 && fk < .85 && office < .5 ? .82 + .18 * step(.06, min(fract(Q.x / .9), fract(Q.z / 1.8))) : 1.;
        vec3 alb = mix(paper * mix(1., .82, sideW), floorC, flatW);
        // Office ceilings: a grid of panels.
        float grid = office * ceilW * (1. - .25 * step(min(abs(fract(Q.x / .6) - .5), abs(fract(Q.z / .6) - .5)), .02) * wNear);
        alb = mix(alb, vec3(.82), ceilW);
        alb *= 1. - .2 * (ceilW * office - grid);
        alb = mix(alb, mix(vec3(.2, .14, .1), vec3(.32, .3, .29), office), max(tallF, lowF));
        // Homes: books on the shelf where the cupboard is short.
        float shelfF = tallF * (1. - office) * step(.5, fract(roomB * 7.7)) * step(.12, Q.y) * wNear;
        if (shelfF > .5) {
          float rowF = Q.y / .32, cell = floor(Q.x / .04 + floor(rowF) * .37), h = roomHash(vec2(cell, floor(rowF) + roomA * 9.));
          float v = fract(rowF), ih = mix(.6, .9, fract(h * 7.13));
          vec4 it = roomItem(fract(Q.x / .04 + floor(rowF) * .37), (v - .1) / .9, ih, 6., vec3(.55, .35, .25) * (.5 + h), h);
          alb = mix(mix(vec3(.12, .09, .07), it.rgb, it.a * step(.1, v)), vec3(.3, .22, .16), step(v, .1));
          alb = mix(alb, (vec3(.12, .09, .07) + it.rgb) * .5, smoothstep(.01, .03, (wDist + t) * wPix));
        }
        // Desks: a pale top on dark legs.
        alb = mix(alb, mix(vec3(.12), vec3(.62, .6, .56), step(.69, Q.y)), desk);
        vec2 cl = Q.xz - vec2(bayW * .5, wDeep * .42);
        float lamp = ceilW * mix(1. - smoothstep(.2, .26, length(cl)),
          step(.62, fract(Q.z / 1.4)) * step(.25, fract(Q.x / 1.8 + .1)), office);
        float ao = mix(.45, 1., smoothstep(0., .6, min(min(Q.x, bayW - Q.x), min(Q.y, bayH - Q.y)) + back * .15 + desk * .3));
        float fall = mix(1., .6, smoothstep(0., wDeep, Q.z) * (1. - ceilW));
        vec3 light = roomHome.x + lit * roomHome.y * tone * (.6 + .5 * roomB);
        // A lamp's warm pool in a corner of some homes, and a television's
        // blue glow in others, at night.
        float telly = lit * (1. - office) * step(.62, fract(roomA * 5.9)) * step(.5, roomHome.y);
        vec2 lampAt = vec2(mix(.4, bayW - .4, step(.5, fract(roomB * 3.3))), 1.25);
        float corner = lit * (1. - office) * step(.4, fract(roomB * 13.1)) * back * (1. - smoothstep(.0, .9, length(Q.xy - lampAt)));
        light += roomHome.y * (corner * vec3(1., .62, .3) * 1.4 + telly * vec3(.35, .5, .9) * (.5 + .5 * smoothstep(wDeep, 0., Q.z)));
        inside = alb * ao * fall * light + lamp * lit * roomHome.y * 2.6 * tone;
        if (wNear > 0.) {
          // Monitors on the desks, their backs to the street, a glow round them at night.
          float tm = (1.42 - P.z) * id.z;
          vec3 M = P + d * tm;
          float mx = abs(fract((M.x - .25) / 1.2) - .5) * 1.2;
          float mon = office * step(tm, t) * step(.76, M.y) * step(M.y, 1.12) * step(mx, .27) * step(.3, M.x) * step(M.x, bayW - .3);
          inside = mix(inside, vec3(.04, .042, .05) * (roomHome.x * 2. + lit * roomHome.y * .2) + lit * roomHome.y * vec3(.2, .3, .5) * .25 * step(.24, mx), mon * wNear);
          // People: at a desk in an office, at home now and then.
          float who = office > .5 ? step(.35, fract(roomB * 17.3)) * max(lit, step(roomHome.y, .1)) : lit * step(.75, fract(roomA * 23.1));
          if (who > .5) {
            float pz = office > .5 ? 2.15 : 1.6 + 1.2 * fract(roomB * 4.1);
            float px = office > .5 ? .25 + 1.2 * (floor(fract(roomA * 3.1) * max(bayW - .6, .1) / 1.2) + .5) : .5 + fract(roomA * 8.3) * (bayW - 1.);
            float tp = (pz - P.z) * id.z;
            vec4 pp = roomPerson((P + d * tp).xy - vec2(px, 0.), office > .5 ? 1. : 0., office > .5 ? 0. : step(.5, fract(roomB * 2.7)), fract(roomA * 31.), (wDist + tp) * wPix, vec3(.2));
            vec3 pl = (roomHome.x + lit * roomHome.y * tone * .9) * (1. + office * lit * roomHome.y * vec3(.1, .2, .4));
            inside = mix(inside, pp.rgb * pl, pp.a * step(tp, t) * wNear);
          }
          // Curtains drawn to the sides of a home's window, glowing at night.
          float cw = bayW * mix(.1, .3, fract(roomB * 6.7)) * (1. - office);
          float tc = (.12 - P.z) * id.z;
          float cx = (P + d * tc).x;
          float cur = (step(cx, cw) + step(bayW - cw, cx)) * step(tc, t);
          float ck = fract(roomA * 41.);
          vec3 cloth = ck < .3 ? vec3(.62, .58, .5) : ck < .5 ? vec3(.36, .42, .5) : ck < .7 ? vec3(.55, .5, .42) : ck < .85 ? vec3(.4, .45, .36) : vec3(.7, .66, .6);
          float fold = .75 + .25 * sin(cx * 21. + ck * 6.);
          inside = mix(inside, cloth * fold * (light * .8 + lit * roomHome.y * tone * .35), cur * wNear);
        }
      }
    }`;
}
// For the painted atlas (facadeWindowGlsl in buildings-facades.js).
function roomInterior() {
  return `if (roomOn > .5) ${roomCore('facadeBay', 'facadeGlass')}`;
}
// A pane of a photo wall, inside windowLight's block (buildings-facades.js):
// bay, pane, office, roomA, roomB, storey and home are its locals. Where the
// painted pane is bare glass (bluish), show the room behind; curtains, lace
// and blinds keep their paint and their glow.
function roomWindow(key) {
  return `
    if (roomOn > .5) {
      float lit = mix(step(.64, roomA), storey, office);
      vec3 tone = mix(home, vec3(.74, .9, 1.), office);
      float wGlass = pane.x * pane.y * smoothstep(1.12, 1.45, diffuseColor.b / (diffuseColor.r + .003));
      vec3 inside = vec3(0.);
      ${roomCore('bay', 'wGlass')}
      vec3 wN = normalize(roomNormal), wV = normalize(roomRel);
      float wFace = -dot(wV, wN);
      float F = .045 + .955 * pow(1. - clamp(wFace, 0., 1.), 5.);
      vec3 wGlassCol = inside * (1. - F) * .88 + roomMirror(wV, wN, roomA, site) * (F + .05);
      outgoingLight = mix(outgoingLight, wGlassCol, wGlass * step(0., wFace) * .55);
    }`;
}
