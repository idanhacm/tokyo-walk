// Rooms behind the glass. Each shop bay and each bare window pane is drawn as
// glass over a room found in the fragment shader ("interior mapping"), so the
// floor, walls and ceiling keep their depth as you walk past, with no extra
// geometry. The room is measured in metres in the wall's own frame: x across
// the bay from its left edge as seen from the street, y up, z into the room
// from the glass; up is world up, the normal comes from the wall and the bay
// width from the screen derivatives of its uv.
//
// Shop bays: one ray-box intersection finds the floor, side walls, ceiling
// or back wall. The storefront pictures are photographs of real-looking shop
// interiors, the most real thing in a shop, so the room is built from them:
// the back wall is the inside of the bay's picture and the side walls are
// lined with crops of it (its fridges, shelves of books or tea, its kitchen,
// bread or plants) at the picture's own scale, one texture read per pixel.
// The floor (tiles, stone flags or boards) and the ceiling with its tubes or
// downlights are drawn per kind; the picture keeps its own light, a little
// darker into the corners and further in, while floor and ceiling take the
// fixtures' falloff; glossy floors mirror the fixtures, and the glass mirrors
// the street (roomMirror). The top fifth of the bay keeps the picture as a
// fascia, and the bottom its sill, for the storefront frames to sit on.

// Per room kind (shopKindNames for 0 to 7; 8 the kitchenware shops of
// Kappabashi and 9 the stock rooms of Ameyoko, whose open fronts the market
// layer stocks): rect, the inside of the picture used as the back wall (x0,
// y0, x1, y1 in the cell, y up); goods, the part of the picture whose colours
// stock the kitchenware shelves; left and right, the crops of the picture that
// line the side walls as you look in (a crop of no width leaves a plain wall);
// spans, the heights in metres the two crops cover on their walls (left from,
// to, right from, to); light, the colour of the room's light. The pictures
// are photographs of real-looking rooms, so the room keeps them: the back wall
// is the picture, and the shelves along the sides are pieces of it. The
// kitchenware shops have no picture of their own: their rooms take the tea
// shop's shelves of teapots, pots and boxed tea, repeated along the back wall
// too (rect is then the crop repeated), while their fascia keeps the mart's.
const roomKinds = [
  { rect: [0.05, 0.12, 0.95, 0.6], goods: [0.08, 0.25, 0.45, 0.6], left: [0.2, 0.18, 0.46, 0.6], right: [0.7, 0.06, 0.94, 0.58], spans: [0.42, 1.95, 0.04, 1.95], light: 0xffd6a8 },
  { rect: [0.16, 0.05, 0.97, 0.6], goods: [0.2, 0.45, 0.6, 0.62], left: [0.11, 0.36, 0.64, 0.6], right: [0.68, 0.05, 0.86, 0.6], spans: [1.02, 2.05, 0.04, 2.1], light: 0xffe7c6 },
  { rect: [0.03, 0.06, 0.97, 0.8], goods: [0.62, 0.3, 0.97, 0.75], left: [0.045, 0.08, 0.385, 0.66], right: [0.395, 0.1, 0.475, 0.56], spans: [0.02, 2.1, 0.1, 1.75], light: 0xeef4ff },
  { rect: [0.04, 0.06, 0.97, 0.83], goods: [0.65, 0.45, 0.85, 0.6], left: [0, 0, 0, 0], right: [0.5, 0.05, 0.97, 0.72], spans: [0, 0, 0.02, 2.4], light: 0xffcf98 },
  { rect: [0.04, 0.1, 0.96, 0.6], goods: [0.4, 0.35, 0.6, 0.55], left: [0.6, 0.36, 0.74, 0.65], right: [0.3, 0.36, 0.42, 0.66], spans: [1.0, 2.1, 1.0, 2.1], light: 0xffbf7c },
  { rect: [0.04, 0.06, 0.96, 0.84], goods: [0.05, 0.35, 0.65, 0.85], left: [0.11, 0.36, 0.51, 0.93], right: [0.11, 0.36, 0.51, 0.93], spans: [0.15, 2.25, 0.15, 2.25], light: 0xffe2bd },
  { rect: [0.02, 0.03, 0.97, 0.9], goods: [0.02, 0.3, 0.95, 0.75], left: [0, 0.05, 0.27, 0.92], right: [0.56, 0.05, 0.97, 0.92], spans: [0.02, 2.45, 0.02, 2.45], light: 0xfff0d8 },
  { rect: [0.04, 0.07, 0.95, 0.87], goods: [0.3, 0.35, 0.55, 0.55], left: [0.82, 0.35, 0.92, 0.86], right: [0.15, 0.3, 0.7, 0.63], spans: [0.6, 2.2, 0.55, 1.75], light: 0xffd9a8 },
  { rect: [0.7, 0.06, 0.94, 0.58], goods: [0.62, 0.3, 0.97, 0.75], left: [0.7, 0.06, 0.94, 0.58], right: [0.2, 0.18, 0.46, 0.6], spans: [0.04, 1.95, 0.42, 1.95], light: 0xfff3e4 },
  { rect: [0.03, 0.06, 0.97, 0.8], goods: [0.62, 0.3, 0.97, 0.75], left: [0.045, 0.08, 0.385, 0.66], right: [0.395, 0.1, 0.475, 0.56], spans: [0.02, 2.1, 0.1, 1.75], light: 0xffe6c8 },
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
float roomHash(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.545);}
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
  // A soft edge, never sharper than a couple of centimetres: seen through
  // glass and across a room, nobody has a cut-out's outline.
  float a=1.-smoothstep(-max(fp,.018),max(fp,.018),sd);
  // Clothes from the crowd's December palette, muted.
  float ck=fract(k*7.),cj=fract(k*13.);
  vec3 coat=ck<.3?vec3(.045,.05,.075):ck<.5?vec3(.09,.09,.095):ck<.62?vec3(.03):ck<.74?vec3(.3,.25,.19):ck<.84?vec3(.36,.36,.35):ck<.92?vec3(.17,.06,.06):vec3(.14,.15,.11);
  coat*=.85+.3*cj;
  vec3 skin=vec3(.6,.43,.34)*(.8+.35*fract(k*23.));
  vec3 hair=fract(k*29.)<.8?vec3(.03,.025,.022):vec3(.32,.3,.29);
  if(back>1.5){coat=staff;back=0.;}
  vec3 c=q.y<hip-.05?mix(vec3(.035,.04,.05),vec3(.08,.1,.16),step(.6,fract(k*31.))):coat;
  float face=(1.-back)*step(q.y,hy+.035)*step(x,.07);
  c=q.y>sh+.01?mix(hair,skin,max(face,step(q.y,sh+.11)*(1.-back*.6))):c;
  // Rounded and lit from the fittings above: bright across the shoulders
  // and the top of the head, falling off round the sides and into shadow
  // below the waist.
  float round_=sqrt(max(1.-pow(q.x/(q.y>sh?.11:tw+.02),2.),0.));
  c*=(.45+.55*round_)*mix(.35,1.,smoothstep(.1,sh+.05,q.y))*(1.+.35*smoothstep(sh-.12,sh+.02,q.y)*step(q.y,sh+.06)*round_);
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
  // The nearest downlight on the room's side of the surface (a wall's own
  // cell can lie beyond it).
  vec2 g=(floor((Q.xz+n.xz*.65)/vec2(1.3,1.4))+.5)*vec2(1.3,1.4);
  vec3 a=vec3(g.x-Q.x,lid-.05-Q.y,g.y-Q.z);
  float l=length(a)+1e-4;a/=l;
  // A downlight's beam: the wall just under the ceiling stays in shade.
  return max(dot(n,a),0.)*a.y*a.y*smoothstep(.7,.9,a.y)/(l*l+.3)*2.4+.16;
}
`;
// Inserted just before main(), so it may read the environment map.
const roomHead = `varying vec3 roomRel;varying vec3 roomNormal;
uniform float roomOn;uniform vec4 roomGlow,roomReflect,roomHome,roomMode;uniform sampler2D roomSky;
${glassGlsl}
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
  vec4 actual=streetImage(p,n,r,.3);
  return mix(mix(sky,street.rgb,street.a),actual.rgb,actual.a);
}
`;
function roomShader(shader, key) {
  const shop = roomKey(key);
  if (!shop && !key.startsWith('facade')) return;
  Object.assign(shader.uniforms, roomShared);
  glassUniforms(shader);
  shader.vertexShader =
    'varying vec3 roomRel;varying vec3 roomNormal;\n' +
    shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>' + roomVertex);
  if (!shop) {
    shader.fragmentShader = shader.fragmentShader.replace('void main() {', roomHead + roomShapesGlsl + 'void main() {');
    return;
  }
  const n = roomKinds.length,
    arrays = `uniform vec4 roomSeedA[5],roomRectA[${n}],roomGoodsA[${n}],roomLeftA[${n}],roomRightA[${n}],roomSpanA[${n}];uniform vec3 roomTintA[${n}];\n`;
  if (shop === 'roomShopLayers') {
    Object.assign(shader.uniforms, roomLayerUniforms());
    // The market bays' pictures (16, 17) read the mart picture's layer (the
    // kitchenware rooms read the tea picture's, in roomShopGlsl).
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
      roomLeftA: { value: roomKinds.map((k) => new T.Vector4(...k.left)) },
      roomRightA: { value: roomKinds.map((k) => new T.Vector4(...k.right)) },
      roomSpanA: { value: roomKinds.map((k) => new T.Vector4(...k.spans)) },
      // The light's colour in linear light, as the room's tint.
      roomTintA: { value: roomKinds.map((k) => { const c = new T.Color(k.light); return new T.Vector3(c.r, c.g, c.b); }) },
    };
  }
  return roomLayerValues;
}
// The layout of each kind of room, in the bay frame (x across from the left
// edge as seen from the street, y up, z in from the glass; bw the bay's
// width, r1 to r4 the bay's randoms): the depth and height of the room, the
// colours of floor, walls and ceiling, the floor (0 tiles, 1 stone flags, 2
// boards) and the fixtures. Every kind keeps a picture as its back wall and
// lines its side walls with crops of it: the pictures are the most real thing
// in a shop, so the room only adds the depth, the light and the floor and
// ceiling around them. backSt 41 repeats the crop along the back wall instead.
const roomLayoutGlsl = `
    if (rk == 8) {
      // Kappabashi: shelves of teapots, pots and boxed goods on three walls
      // under bright tubes, a worn concrete floor, open to the street.
      deep = 3.4 + .8 * r1;
      floorC = vec3(.36, .35, .33); wallC = vec3(.5, .48, .45); ceilC = vec3(.42);
      tubes = 1.; tile = .6; gloss = .2; floorSt = 1.; backSt = 41.; glassOn = 0.; stack = 1.;
    } else if (rk == 2 || rk == 9) {
      // A convenience store (and the stock rooms of Ameyoko behind their
      // stalls, with the same picture): drinks fridges down one side, a
      // gondola of goods down the other, a white floor that mirrors the tubes.
      deep = 3.6 + .8 * r1;
      floorC = vec3(.66, .66, .64); wallC = vec3(.78, .79, .8); ceilC = vec3(.5);
      tubes = 1.; tile = .3; gloss = .55; floorSt = 0.;
      if (rk == 9) { floorC = vec3(.3, .29, .27); wallC = vec3(.5, .46, .42); ceilC = vec3(.3); gloss = 0.; tubes = 0.; tile = .5; glassOn = 0.; }
    } else if (rk == 1) {
      // A ramen shop: the kitchen line down one side above a timber counter,
      // the dining room down the other, dark tiles, warm downlights.
      deep = 3. + .6 * r1;
      floorC = vec3(.12, .11, .1); wallC = vec3(.26, .16, .09); ceilC = vec3(.16, .12, .08);
      tubes = 0.; tile = .3; floorSt = 1.;
    } else if (rk == 4) {
      // An izakaya: timber walls with shelves and lanterns, dark boards.
      deep = 3.6 + r1;
      floorC = vec3(.13, .09, .06); wallC = vec3(.24, .15, .08); ceilC = vec3(.14, .1, .06);
      tubes = 0.; tile = .16; floorSt = 2.;
    } else if (rk == 3) {
      // A café: the counter and its machine down one side, a plaster wall
      // down the other, oak boards, a dark ceiling.
      deep = 3.8 + r1;
      floorC = vec3(.26, .17, .1); wallC = vec3(.4, .35, .29); ceilC = vec3(.1, .095, .09);
      tubes = 0.; tile = .14; floorSt = 2.;
    } else if (rk == 5) {
      // A bookshop: shelves of books up to the ceiling down both sides,
      // boards, downlights.
      deep = 3.6 + 1.2 * r1;
      floorC = vec3(.3, .22, .14); wallC = vec3(.55, .52, .47); ceilC = vec3(.2);
      tubes = 0.; tile = .12; floorSt = 2.; stack = 1.;
    } else if (rk == 6) {
      // A florist: plants up both sides, a wet concrete floor.
      deep = 3. + .8 * r1;
      floorC = vec3(.3, .29, .27); wallC = vec3(.5, .5, .48); ceilC = vec3(.16);
      tubes = 0.; tile = .4; floorSt = 1.; gloss = .25;
    } else if (rk == 7) {
      // A bakery: bread on shelves and in a case, terracotta tiles.
      deep = 3.2 + .8 * r1;
      floorC = vec3(.4, .24, .15); wallC = vec3(.46, .32, .19); ceilC = vec3(.22, .18, .14);
      tubes = 0.; tile = .3; floorSt = 0.;
    } else {
      // A tea shop: canisters and teapots on timber shelves, stone flags.
      deep = 3.2 + .8 * r1;
      floorC = vec3(.19, .18, .16); wallC = vec3(.24, .15, .08); ceilC = vec3(.18, .12, .08);
      tubes = 0.; tile = .45; floorSt = 1.;
    }`;
// One bay: glass from 2 % to 98 % across and from 5 % to 80 % up, over the
// room. layered: the shopLayers material, which reads the picture's layer
// of the texture array; otherwise one shop picture's own material.
function roomShopGlsl(layered) {
  const read = (uv, lod) => (layered ? `textureLod(layerArray, vec3(${uv}, rk == 8 ? 0. : vLayerMap), ${lod})` : `textureLod(map, ${uv}, ${lod})`);
  return `
  {
  int rp = ${layered ? 'int(vLayer + .5)' : 'int(roomPicture + .5)'};
  if (roomOn > .5 && rp != 8) {
    int rk = rp > 15 ? rp - 8 : rp > 8 ? rp - 9 : rp;
    float roomSeed = roomSeedA[rp / 4][rp % 4];
    vec4 roomRect = roomRectA[rk];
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
    float r3 = fract(r1 * 13.7 + r2 * 7.1 + roomSeed);
    // The ceiling stands clear of the head of the glass (2.9 m), as before.
    float deep = 4., lid = bh * .8 + .1 + .25 * r2, stack = 0.;
    vec3 floorC = vec3(.4), wallC = vec3(.6), ceilC = vec3(.8), lightC = roomTintA[rk];
    float tile = .3, level = 1., tubes = 1., gloss = 0., backSt = 0., glassOn = 1., floorSt = 0.;
    ${roomLayoutGlsl}
    // Timber walls where the room is dark wood.
    float woodW = step(wallC.b * 2.2, wallC.r);
    // The ray from the glass into the room and the wall, floor or ceiling it meets.
    vec3 P = vec3(ruv.x * bw, site.y, 0.);
    vec3 d = vec3(dot(rV, rT), rV.y, max(facing, 1e-3));
    d = (step(0., d) * 2. - 1.) * max(abs(d), vec3(1e-4));
    vec3 id = 1. / d;
    vec3 lo = vec3(0., .03, 0.), hi = vec3(bw, lid, deep);
    vec3 tv = (mix(lo, hi, step(0., d)) - P) * id;
    float t = min(min(tv.x, tv.y), tv.z);
    float ax = tv.z <= min(tv.x, tv.y) ? 2. : tv.x <= tv.y ? 0. : 1.;
    vec3 Q = clamp(P + d * t, lo, hi);
    vec3 nrm = ax < .5 ? vec3(-sign(d.x), 0., 0.) : ax < 1.5 ? vec3(0., -sign(d.y), 0.) : vec3(0., 0., -sign(d.z));
    float fp = (dist + t) * pixA, sideId = step(0., d.x), up = step(0., d.y);
    // The one picture read: the back wall, or a crop of the picture on a wall.
    float photo = step(1.5, ax) * step(backSt, .5);
    vec2 backUv = vec2(Q.x / bw, (Q.y - lo.y) / (lid - lo.y));
    vec2 fuv = mix(roomRect.xy, roomRect.zw, backUv);
    float lod = log2(max(fp * 512. * (roomRect.z - roomRect.x) / bw, 1.));
    // The side walls are lined with crops of the picture (its shelves,
    // fridges, kitchen or plants), at the picture's own scale and from the
    // heights the kind gives, repeated along the wall with every other copy
    // mirrored so the joins match, and the left and right crops swapped in
    // some bays. Seen at a slant, a picture of shelves reads as shelves.
    float crop = 0.;
    if (ax < .5 || (ax > 1.5 && backSt > 40.5)) {
      float back = step(1.5, ax), flip = abs(sideId - step(.5, r2)) * (1. - back);
      vec4 sc = flip > .5 ? roomRightA[rk] : roomLeftA[rk];
      vec2 sh = flip > .5 ? roomSpanA[rk].zw : roomSpanA[rk].xy;
      float cw = sc.z - sc.x, ch = max(sc.w - sc.y, .001), span = max(sh.y - sh.x, .1);
      // A cell of the picture stands for about 5.45 m by 3.63 m.
      float L = max(cw / ch * 1.5 * span, .1);
      float zz = mix(Q.z - .2, Q.x, back) / L + floor(r3 * 4.) * .5;
      float tu = fract(zz);
      tu = mod(floor(zz), 2.) < .5 ? tu : 1. - tu;
      tu = sideId > .5 || back > .5 ? tu : 1. - tu;
      float tw = (Q.y - sh.x) / span;
      tw = stack > .5 && tw > 1. ? fract(tw) : tw;
      crop = step(.001, cw) * step(0., tw) * step(tw, 1.) * mix(step(.2, Q.z) * step(Q.z, deep - .04), 1., back);
      fuv = mix(fuv, vec2(mix(sc.x + .004, sc.z - .004, tu), mix(sc.y, sc.w, tw)), crop);
      // Texels across a metre of wall, and the footprint stretched along a
      // wall seen at a slant.
      float tpm = ch * 341. / span;
      lod = mix(lod, log2(max(fp * tpm * inversesqrt(max(mix(abs(d.x), d.z, back), .05)), 1.)) - .25, crop);
    }
    vec3 pic = ${read('fuv', 'lod')}.rgb;
    // Floors: vinyl tiles, stone flags or boards, each tile or board a tone
    // of its own; joints and grain fade into the mean as they shrink.
    vec3 floorTone;
    if (floorSt > 1.5) {
      float bx = Q.x / tile, bi = floor(bx);
      float bz = Q.z / 1.3 + roomHash(vec2(bi, 3.1)), bk = roomHash(vec2(bi, floor(bz)) + roomSeed);
      float gap = min(min(fract(bx), 1. - fract(bx)) * tile, min(fract(bz), 1. - fract(bz)) * 1.3);
      float grain = sin(Q.x * 230. + sin(Q.z * 3.1 + bk * 6.3) * 3. + bk * 9.) * (1. - smoothstep(.0015, .006, fp));
      floorTone = floorC * (.78 + .38 * bk) * (1. + .08 * grain) * mix(.45, 1., mix(smoothstep(0., .003 + fp, gap), .92, smoothstep(.01, .04, fp)));
    } else {
      vec2 tl = fract(Q.xz / tile);
      float seamW = clamp(mix(.002, .006, floorSt) / tile + fp / tile, .01, .5);
      float seam = mix(smoothstep(0., seamW, min(min(tl.x, 1. - tl.x), min(tl.y, 1. - tl.y))), .85, smoothstep(.1, .4, fp / tile));
      floorTone = floorC * (.88 + mix(.12, .3, floorSt) * roomHash(floor(Q.xz / tile) + roomSeed)) * mix(mix(.72, .5, floorSt), 1., seam);
    }
    // The ceiling and its fixtures: rows of tubes, or downlights.
    float tubeD = abs(fract(Q.z / 1.3) - .5) * 1.3;
    vec2 dl = (fract(Q.xz / vec2(1.3, 1.4)) - .5) * vec2(1.3, 1.4);
    float fw = max(fp, .004);
    float fixture = tubes > .5
      ? (1. - smoothstep(.035 - fw, .035 + fw, tubeD)) * step(.3, Q.x) * step(Q.x, bw - .3)
      : 1. - smoothstep(.065 - fw, .065 + fw, length(dl));
    float housing = tubes > .5 ? (1. - smoothstep(.09 - fw, .09 + fw, tubeD)) * step(.25, Q.x) * step(Q.x, bw - .25) : 0.;
    vec3 ceilTone = mix(ceilC, vec3(.9), housing);
    // Plain side walls: boards where the room is timber, a skirting below.
    float wb = floor(Q.z / .14);
    vec3 sideTone = wallC * mix(1., .78 + .36 * roomHash(vec2(wb, roomSeed)), woodW)
      * mix(1., .55, woodW * (1. - smoothstep(.0, .006 + fp, min(fract(Q.z / .14), 1. - fract(Q.z / .14)) * .14)))
      * mix(1., .55, step(Q.y, .1));
    vec3 albedo = ax < .5 ? mix(sideTone, pic, crop) : ax > 1.5 ? mix(wallC, pic, max(photo, crop)) : up > .5 ? ceilTone : floorTone;
    float emit = ax > .5 && ax < 1.5 && up > .5 ? fixture : 0.;
    // Light: the fixtures with falloff, daylight near the glass, darker in
    // the corners and at the back.
    float E = roomLightAt(Q, nrm, lid, tubes);
    float edge = min(min(Q.x, bw - Q.x), min(Q.y - lo.y, lid - Q.y) * 1.4);
    float ao = mix(.45, 1., smoothstep(0., .55, edge)) * mix(1., .78, smoothstep(.5, deep, Q.z));
    E = (E * level + mix(.22, .1, step(.5, -nrm.y)) + roomMode.y * .9 * exp(-1.1 * Q.z) * (.4 + .6 * max(nrm.y, -nrm.z))) * ao;
    // The picture, on the back wall or in crops along the sides, keeps the
    // light it was taken in, a little darker into the corners and further
    // in, brighter or dimmer from bay to bay.
    float isPhoto = max(photo, crop);
    float photoE = mix(.8, 1.15, r2) * mix(.6, 1., smoothstep(0., .5, edge + photo * .25))
      * mix(1., .78, smoothstep(0., deep, Q.z) * (1. - photo * .3)) * mix(1., .9, crop);
    vec3 inside = albedo * lightC * roomGlow.rgb * mix(E, photoE, isPhoto);
    inside += emit * lightC * roomGlow.w;
    // A glossy floor mirrors the tubes or downlights above it.
    if (ax > .5 && ax < 1.5 && up < .5 && gloss > 0.) {
      float k = (lid - .05) / max(-d.y, .05);
      vec2 R = Q.xz + d.xz * k;
      float spread = .05 + .02 * k;
      float m = tubes > .5
        ? (1. - smoothstep(.0, spread, abs(fract(R.y / 1.3) - .5) * 1.3)) * step(.3, R.x) * step(R.x, bw - .3)
        : 1. - smoothstep(.0, spread * 1.6, length((fract(R / vec2(1.3, 1.4)) - .5) * vec2(1.3, 1.4)));
      inside += m * gloss * lightC * roomGlow.w * .16 * (1. - smoothstep(.0, .3, fp)) * step(R.y, deep);
    }
    // Free-standing display case behind the shopfront. Two distinct
    // depths for the rail and merchandise give real parallax, even when
    // the underlying shop image is flat. Keep the entry bay clear.
    if (glassOn > .5 && bw > 3.1 && dist < 23. && (rk == 0 || rk == 2 || rk == 5 || rk == 7)) {
      float reach = 1. - smoothstep(16., 23., dist);
      float startX = max(1.52, bw * .52), endX = bw - .22;
      float face;
      float hit = roomBox(P, id, vec3(startX,.035,.46), vec3(endX,1.19,.95), face);
      float base = hit < t ? 1. : 0.;
      if (base > .5) {
        vec3 surface = P + d * hit;
        float meter = surface.x - startX;
        float leg = min(meter, endX - surface.x);
        float post = 1. - smoothstep(.015,.029,leg);
        float plank = 1. - smoothstep(.012,.023,abs(mod(surface.y-.17+.16,.32)-.16));
        float timber = max(max(post,plank),max(step(surface.y,.17),step(1.14,surface.y)));
        float itemT = (.64 - P.z) * id.z;
        vec2 product = (P.xy + d.xy * itemT - vec2(startX,.17)) / vec2(rk == 5 ? .07 : .155,.32);
        float k = roomHash(floor(product) + r1);
        float style = rk == 5 ? 6. : rk == 7 ? 8. : rk == 2 ? 2. : 7.;
        vec3 label = mix(vec3(.6,.13,.06),vec3(.045,.21,.18),k);
        vec4 goods = roomItem(fract(product.x),fract(product.y),.6+.31*k,style,label,k);
        float band = step(0.,product.x)*step(product.x,(endX-startX)/(rk == 5 ? .07 : .155))
          *step(0.,product.y)*step(product.y,3.)*step(itemT,t);
        vec3 finish = mix(vec3(.16,.07,.029),vec3(.33,.19,.095),step(.5,face));
        float fade = reach * (1. - smoothstep(.012,.046,pixA*(dist+hit)));
        vec3 light = lightC * roomGlow.rgb * (.43+.51*level+.23*roomMode.y);
        inside = mix(inside, goods.rgb*light, band*goods.a*fade);
        inside = mix(inside, finish*light, timber*fade);
      }
    }
    // Glass: Fresnel reflection of the street below the skyline and the sky above.
    float R = floatGlass(facing);
    float F = 2. * R / (1. + R) * glassOn;
    vec3 refl = roomMirror(rV, rN, r1 + roomSeed, site);
    float grime = .1 * (1. - smoothstep(.05, .35, ruv.y)) * roomReflect.w * glassOn;
    vec3 filterC = mix(vec3(1.), vec3(.93, .975, .955), glassOn);
    vec3 glass = inside * (1. - F) * filterC + refl * F + grime;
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
        float telly = lit * (1. - office) * step(.86, fract(roomA * 5.9)) * step(.5, roomHome.y);
        vec2 lampAt = vec2(mix(.4, bayW - .4, step(.5, fract(roomB * 3.3))), 1.25);
        float corner = lit * (1. - office) * step(.4, fract(roomB * 13.1)) * back * (1. - smoothstep(.0, .9, length(Q.xy - lampAt)));
        // A room watching television keeps its main light low: the screen's
        // cool flicker falls on the walls around it, not over the whole room.
        light = mix(light, roomHome.x + lit * roomHome.y * tone * .3, telly);
        light += roomHome.y * (corner * vec3(1., .62, .3) * 1.4 + telly * vec3(.1, .15, .3) * (.3 + .7 * smoothstep(1.6, 0., abs(Q.x - bayW * .5) + abs(Q.z - wDeep) * .5)));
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
      float wGlass = ${key === 'facadeMix' ? 'pane.x' : 'photoGlassMask'};
      float wBare = mix(smoothstep(1.12, 1.45, diffuseColor.b / (diffuseColor.r + .003)), 1., office);
      vec3 inside = vec3(0.);
      ${roomCore('bay', 'wGlass*wBare')}
      vec3 wN = normalize(roomNormal), wV = normalize(roomRel);
      float wFace = -dot(wV, wN);
      float F0 = mix(.085, .28, office);
      float F = F0 + (1. - F0) * pow(1. - clamp(wFace, 0., 1.), 5.);
      vec3 cloth = outgoingLight * .84;
      vec3 through = mix(cloth, inside * .88, wBare);
      vec3 coating = mix(vec3(.94, 1., .98), vec3(.76, .92, 1.), office);
      vec3 wGlassCol = mix(through, roomMirror(wV, wN, roomA, site) * coating, F);
      outgoingLight = mix(outgoingLight, wGlassCol, wGlass * step(0., wFace));
    }`;
}
