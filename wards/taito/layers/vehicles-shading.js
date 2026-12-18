// Vehicle shading, shared by parked (vehicles-fleet.js) and moving vehicles
// (traffic-cars.js): paint under a clear coat and glass that mirror the sky
// and, near the walker, the street and the buildings across it (traced over
// the canyon map of light-canyon.js); behind the glass a
// simple cabin traced in the shader (seats with headrests, a dashboard, the
// steering wheel on the right, a driver in moving vehicles) and the far
// windows; and soft contact shadows on the road under every vehicle, with
// the sun's shadow of moving ones, which the shadow map does not hold.

// Cabins by kind of model, in the model frame (x forward, y up, z right):
// [dashboard x, front seat backs x, rear seat back (or back wall) x, belt y]
// and [floor y, roof lining y, inside half width, layout]. Layouts: 0 car,
// 1 taxi (lace seat covers), 2 van (cargo behind the front seats), 3 bus
// (rows of seats), 4 truck cab (back wall behind the seats).
const vehicleKinds = ['keiBox', 'keiVan', 'hatch', 'sedan', 'taxi', 'minivan', 'van', 'keiTruck', 'boxTruck', 'scooter', 'motorbike', 'bus'];
const vehicleCabins = {
  keiBox: [[1.1, 0.05, -0.95, 0.97], [0.36, 1.72, 0.64, 0]],
  keiVan: [[1.22, 0.66, -1.55, 1.04], [0.42, 1.82, 0.64, 2]],
  hatch: [[0.82, -0.28, -1.12, 0.95], [0.32, 1.45, 0.76, 0]],
  sedan: [[0.66, -0.4, -1.18, 0.94], [0.3, 1.38, 0.78, 0]],
  taxi: [[1.25, 0.3, -1.0, 1.02], [0.36, 1.68, 0.74, 1]],
  minivan: [[1.5, 0.45, -0.62, 1.07], [0.38, 1.78, 0.76, 0]],
  van: [[1.82, 1.06, -2.2, 1.1], [0.45, 1.9, 0.76, 2]],
  keiTruck: [[1.52, 0.66, 0.44, 1.08], [0.45, 1.7, 0.64, 4]],
  boxTruck: [[2.86, 2.06, 1.46, 1.25], [0.8, 2.18, 0.74, 4]],
  bus: [[4.95, 4.4, -5.0, 1.32], [0.55, 2.95, 1.15, 3]],
};
// The kind index of a model, as a per-vertex attribute of its geometry.
function vehicleKindOf(geo, name) {
  const k = Math.max(0, vehicleKinds.indexOf(name));
  geo.setAttribute('vehicleKind', new T.Float32BufferAttribute(new Float32Array(geo.attributes.position.count).fill(k), 1));
  return geo;
}
const vehicleCabinUniforms = {
  vehicleCab: { value: vehicleKinds.map((n) => new T.Vector4(...(vehicleCabins[n] || [[0, 0, 0, 0]])[0])) },
  vehicleRoom: { value: vehicleKinds.map((n) => new T.Vector4(...(vehicleCabins[n] || [0, [0, 0, 0, -1]])[1])) },
};

// The street that paint and glass mirror within reach of the eye: the canyon
// map's picture of the buildings round the walker (light-canyon.js: the top
// of what stands on every metre, the height of the sun's shadow, the colour
// of the walls by day and the light of the shop fronts and signs by night),
// shared by reference. vehicleLook: x the street (0 shows only the sky and a
// plain street, for comparisons), y the new paint and glass, z the plates
// and lamps, w the grime.
const vehicleStreetMap = { value: null },
  vehicleLook = { value: new T.Vector4(1, 1, 1, 1) };
// Points the street map at the canyon's shade target once it exists.
function vehicleStreetReady() {
  if (!vehicleStreetMap.value && typeof canyon === 'object' && canyon.shade) vehicleStreetMap.value = canyon.shade.texture;
}
// The street's uniforms, or null where there is no canyon map.
function vehicleStreetUniforms() {
  if (typeof canyon !== 'object' || !canyon.frame || !canyon.look || !canyon.night) return null;
  vehicleStreetReady();
  return { vehicleStreetMap, vehicleStreetFrame: canyon.frame, vehicleStreetOn: canyon.look, vehicleStreetNight: canyon.night };
}
// GLSL: what a ray from p along r meets in the street. It steps over the
// height map (1 m texels, 256 m square, 8 bits of 25 cm) from the vehicle
// outward, lengthening its stride with distance, until it passes under the
// top of a wall or reaches the road; the crossing is found between the last
// two steps. A wall is lit by the sun where it faces it above the shadow of
// the roofs across the street, its windows filtered by the pixel's footprint
// (fw: the spread of the reflected rays across one pixel), with shop fronts
// along its foot; by night the shop fronts and signs glow with the light the
// canyon map holds and some windows are lit. rgb, and a: the share of the
// pixel that meets the street (0: the ray goes on to the sky).
function vehicleStreetGlsl() {
  const size = typeof canyon === 'object' && canyon.mapSize ? canyon.mapSize : 256,
    res = typeof canyon === 'object' && canyon.shadeRes ? canyon.shadeRes : 256;
  return `#define VEHICLE_STREET
uniform sampler2D vehicleStreetMap;
uniform vec3 vehicleStreetFrame;
uniform vec4 vehicleStreetOn,vehicleStreetNight;
float vehicleHash(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.545);}
// The map has no mipmaps: every read names level 0, which spares the
// derivatives (undefined anyway inside the march's loop).
vec2 vehicleStreetUv(vec2 q){return (q-vehicleStreetFrame.xy)*${(1 / size).toFixed(8)}+.5;}
// A pulse from a to b on the unit cell, averaged over the footprint w.
float vehiclePulse(float x,float a,float b,float w){
  w=max(w,1e-4);
  float i0=floor(x-w*.5),i1=floor(x+w*.5);
  float f0=x-w*.5-i0,f1=x+w*.5-i1;
  float c0=clamp(f0,a,b)-a,c1=clamp(f1,a,b)-a;
  return clamp(((i1-i0)*(b-a)+c1-c0)/w,0.,1.);
}
vec4 vehicleStreet(vec3 p,vec3 r,vec3 amb,vec3 sunC,vec3 sunD,vec2 fw){
  float h=length(r.xz);
  if(vehicleStreetOn.x<=0.||h<.03)return vec4(0.);
  bool night=vehicleStreetNight.w>.5;
  vec2 d=r.xz/h;
  float k=r.y/h,sg=k<-1e-4?p.y/-k:1e4,s=.3,sp=0.,hit=-1.,shade=0.;
  for(int i=0;i<26;i++){
    if(s>sg)break;
    vec2 uv=vehicleStreetUv(p.xz+d*s);
    if(any(lessThan(uv,vec2(.003)))||any(greaterThan(uv,vec2(.997)))){sg=1e4;break;}
    vec4 t=textureLod(vehicleStreetMap,uv,0.);
    float y=p.y+k*s,f=y-t.r*64.;
    // Only what stands over 2.5 m counts as a wall: rails, kerbs and stalls
    // are too thin for the stride and would flicker in and out.
    if(f<0.&&y>(night?0.:t.a*16.)&&t.r>.04){
      // Walls are steps in the heights: find the face between the last two
      // samples by halving, so neighbouring rays meet it at the same place.
      float lo=sp,hi=s;
      for(int j=0;j<5;j++){
        float m=(lo+hi)*.5;
        if(p.y+k*m<textureLod(vehicleStreetMap,vehicleStreetUv(p.xz+d*m),0.).r*64.)hi=m;else lo=m;
      }
      hit=hi;
      break;
    }
    if(y>66.){sg=1e4;break;}
    sp=s;
    shade=t.g*64.;
    s+=max(.45,s*.17);
  }
  vec3 c;
  if(hit>0.){
    // The wall: its face from the heights round the crossing.
    float y=p.y+k*hit;
    vec2 q=p.xz+d*(hit+.3);
    float e=1.6;
    vec2 g=vec2(textureLod(vehicleStreetMap,vehicleStreetUv(q-vec2(e,0.)),0.).r-textureLod(vehicleStreetMap,vehicleStreetUv(q+vec2(e,0.)),0.).r,
      textureLod(vehicleStreetMap,vehicleStreetUv(q-vec2(0.,e)),0.).r-textureLod(vehicleStreetMap,vehicleStreetUv(q+vec2(0.,e)),0.).r);
    vec2 n=dot(g,g)>1e-7?normalize(g):-d;
    if(dot(n,d)>0.)n=-d;
    vec4 t=texelFetch(vehicleStreetMap,ivec2(clamp(vehicleStreetUv(q),0.,.999)*${res.toFixed(1)}),0);
    // By day the map's blue is the wall's colour, the same over a building,
    // and seeds its windows; by night it is the light of the shop fronts,
    // which changes from metre to metre, so the windows go by 8 m blocks.
    float tag=night?0.:floor(t.b*255.+.5),seed=vehicleHash(floor(q*.125)+tag);
    // Windows: storeys of 3 to 3.5 m, bays of 1.8 to 3 m, along the face.
    vec2 cell=vec2(mix(1.8,3.,seed),mix(3.,3.5,fract(seed*7.3)));
    // Along the face: the world axis it runs nearest to. A coordinate from
    // the face's normal would swing by metres from pixel to pixel this far
    // from the origin as the normal wavers, scrambling the windows.
    vec2 gp=vec2((abs(n.x)>abs(n.y)?q.y:q.x)/cell.x,(y-.4)/cell.y);
    // The windows' footprint: the rays' spread over the face, widened where
    // the face is met at a glancing angle or far off, which then shows only
    // its average: the march's stride and the map's metre texels cannot
    // place windows there from one pixel to the next.
    float cosA=abs(dot(d,n));
    vec2 gw=fw*hit/(cell*max(cosA,.1))*1.5+(1.-smoothstep(.3,.65,cosA))*.8+smoothstep(8.,28.,hit)*.8+1e-3;
    float win=vehiclePulse(gp.x,.16,.84,gw.x)*vehiclePulse(gp.y,.32,.86,gw.y)*step(3.4,y);
    float shop=1.-smoothstep(3.1,3.5,y);
    if(!night){
      float alb=floor(tag/16.)/15.*.8,warm=mod(tag,16.)/15.;
      vec3 wall=alb*mix(vec3(1.),vec3(1.15,.99,.8),warm);
      float lit=smoothstep(shade-.6,shade+.6,y)*max(dot(vec3(n.x,0.,n.y),sunD),0.);
      c=wall*(amb*.85+sunC*lit*.3183);
      // Glass: dark, with a little of the sky in it. Along the foot most
      // bays are shop windows, some shuttered or walled.
      c=mix(c,vec3(.025,.03,.035)+amb*.12,win*.8);
      float bay=vehicleHash(vec2(floor(gp.x),tag+3.));
      vec3 front=bay<.75?vec3(.03,.033,.036)+amb*.1:bay<.9?amb*.3:c;
      c=mix(c,front,shop*vehiclePulse(gp.x,.03,.97,gw.x)*step(.4,y));
    }else{
      // By night: dark walls, a share of the windows lit, the shop fronts and
      // the signs above them in the light the canyon map holds for them.
      float on=vehicleHash(floor(gp)+tag*.37);
      vec3 lamp=mix(vec3(1.,.7,.42),vec3(.75,.85,1.),step(.7,fract(on*9.7)));
      float lw=mix(.3,step(.62,on),clamp(1.-max(gw.x,gw.y)*1.5,0.,1.));
      c=vec3(.012)*amb+win*lamp*lw*.45;
      // The light of shop fronts and signs, smoothly between the map's metres.
      vec4 tl=textureLod(vehicleStreetMap,vehicleStreetUv(q),0.);
      c+=shop*vehicleStreetNight.rgb*tl.b*.22*vec3(1.,.86,.7);
      float sign=(1.-shop)*(1.-smoothstep(9.,12.,y))*tl.a;
      vec3 hue=mix(.5+.5*cos(6.283*(vehicleHash(vec2(floor(gp.x*.7),tag))+vec3(0.,.33,.67))),vec3(.8,.72,.62),smoothstep(.3,.8,gw.x));
      c+=sign*mix(vec3(1.,.9,.75),hue,.7)*1.6*vehiclePulse(gp.x*.7,.2,.6,gw.x*.7);
    }
  }else if(sg<1e3){
    // The road, in the shadow the map holds, the lamps' pools by night.
    vec2 q=p.xz+d*sg;
    vec4 t=textureLod(vehicleStreetMap,vehicleStreetUv(q),0.);
    float lit=night?0.:1.-smoothstep(.15,.8,t.g*64.);
    c=vec3(.085,.087,.09)*(amb+sunC*max(sunD.y,0.)*lit*.3183);
    #ifdef VEHICLE_LAMPS
      c+=vec3(.085)*vec3(1.,.62,.32)*lampPower*1.6*texture2D(streetField,clamp((q-streetCenter)/96.+.5,0.,1.)).g;
    #endif
    // Under and beside the vehicle the road is in its shade.
    c*=mix(.35,1.,smoothstep(.4,2.4,sg));
  }else return vec4(0.);
  return vec4(c,1.);
}
`;
}
// GLSL before main(): the mirror (sky, and the street within reach) and the
// cabin. near: the cabin and the street are traced (near versions only).
// lit: the material carries the street's light field (vehicleMaterial).
function vehicleShadingHead(near, lit = false) {
  const street = near && lit && vehicleStreetUniforms();
  return `uniform vec4 vehicleLook;
${lit ? '#define VEHICLE_LIT\n' : ''}${street ? '#define VEHICLE_LAMPS\n' + vehicleStreetGlsl() : ''}
// The sky, blurred as the pixel's footprint widens.
vec3 vehicleSky(vec3 r,float blur){
  #ifdef ENVMAP_TYPE_CUBE_UV
    return textureCubeUV(envMap,envMapRotation*r,blur).rgb;
  #else
    return vec3(.3,.34,.4);
  #endif
}
// The sharp sky, and the mirror as it was before the street was traced, for
// the trains (trains-viaduct.js).
vec3 vehicleSky(vec3 r){return vehicleSky(r,0.);}
vec3 vehicleMirror(vec3 r,vec3 p,vec3 n,vec3 amb,vec3 sun,float near){
  return mix(vehicleSky(r),vec3(.08)*(amb+sun*.5),smoothstep(.0,-.08,r.y));
}
// An average street round the horizon, seen in direction r: the sky above,
// walls in the band below 20 degrees (lit by the sky and some sun, by night
// a glow of shop fronts and windows near their foot), the road below.
vec3 vehicleAround(vec3 r,vec3 amb,vec3 sunC,vec3 sunD,float blur){
  vec3 c=vehicleSky(r,blur);
  float walls=(1.-smoothstep(.04,.34,r.y))*vehicleLook.y,road=smoothstep(-.02,-.14,r.y);
  vec3 wall=amb*.16+sunC*.022;
  #ifdef VEHICLE_LIT
    wall+=vec3(1.,.78,.55)*lampPower*mix(.05,.016,smoothstep(.02,.2,r.y));
  #endif
  c=mix(c,wall,walls*(1.-road));
  return mix(c,vec3(.085)*(amb+sunC*max(sunD.y,0.)*.2),road);
}
// What the paint or the glass mirrors in direction r from p: the street
// traced within reach (near), elsewhere and where the trace finds nothing
// the average street round the horizon.
vec3 vehicleMirror(vec3 r,vec3 p,vec3 amb,vec3 sunC,vec3 sunD,float near,vec2 fw){
  float spread=max(fw.x,fw.y);
  vec3 c=vehicleAround(r,amb,sunC,sunD,clamp(spread*1.5,0.,.6));
  #ifdef VEHICLE_STREET
    if(near*vehicleLook.x>0.){
      vec4 s=vehicleStreet(p,r,amb,sunC,sunD,fw);
      c=mix(c,s.rgb,s.a*near*vehicleLook.x*(1.-smoothstep(.12,.4,spread)));
    }
  #endif
  return c;
}
${near ? vehicleCabinGlsl : ''}`;
}
const vehicleCabinGlsl = `
uniform vec4 vehicleCab[12];
uniform vec4 vehicleRoom[12];
varying float vVehicleKind;
varying vec3 vVehicleLocal;
varying vec3 vVehicleEye;
float vehicleBoxT(vec3 ro,vec3 ri,vec3 lo,vec3 hi,float best,inout vec3 n){
  vec3 a=(lo-ro)*ri,b=(hi-ro)*ri,mn=min(a,b),mx=max(a,b);
  float tn=max(max(mn.x,mn.y),mn.z),tf=min(min(mx.x,mx.y),mx.z);
  if(tn>tf||tn<0.||tn>=best)return best;
  n=tn==mn.x?vec3(-sign(ri.x),0.,0.):tn==mn.y?vec3(0.,-sign(ri.y),0.):vec3(0.,0.,-sign(ri.z));
  return tn;
}
float vehicleBallT(vec3 ro,vec3 rd,vec3 c,float r){
  vec3 o=ro-c;float b=dot(o,rd),h=b*b-dot(o,o)+r*r;
  if(h<0.)return 1e3;
  float t=-b-sqrt(h);return t>0.?t:1e3;
}
// The cabin seen along rd from ro (model frame) on the glass: rgb, and a = 1
// where the ray leaves by a far window (rgb is then unused). light: the
// light inside per unit albedo; driver > 0 seats one, seed varies the car;
// glow: a bus's saloon lamps (0 off, 1 full, at night in traffic).
vec4 vehicleCabin(vec3 ro,vec3 rd,vec3 light,float driver,float seed,float glow){
  int k=int(vVehicleKind+.5);
  vec4 cab=vehicleCab[k],room=vehicleRoom[k];
  float dash=cab.x,seat=cab.y,rear=cab.z,belt=cab.w,flo=room.x,roof=room.y,hw=room.z,lay=room.w;
  if(lay<0.)return vec4(.02*light,0.);
  glow*=step(2.5,lay)*step(lay,3.5);
  light+=vec3(.9,.95,1.)*glow*1.2;
  vec3 ri=1./rd,n=vec3(0.,1.,0.);
  float t=1e3,t2,id=0.,zs=hw*.52,hp=flo+(lay==3.?.5:.22);
  float back=lay<1.5?rear-.3:rear;
  // Front seats, their headrests and cushions.
  for(int s=0;s<2;s++){
    float z=s==0?-zs:zs;
    t2=vehicleBoxT(ro,ri,vec3(seat-.12,hp-.06,z-.24),vec3(seat+.05,hp+.55,z+.24),t,n);if(t2<t){t=t2;id=1.;}
    t2=vehicleBoxT(ro,ri,vec3(seat-.1,hp+.6,z-.12),vec3(seat+.03,min(hp+.8,roof-.04),z+.12),t,n);if(t2<t){t=t2;id=2.;}
    t2=vehicleBoxT(ro,ri,vec3(seat,hp-.12,z-.24),vec3(seat+.5,hp+.02,z+.24),t,n);if(t2<t){t=t2;id=1.;}
    if(lay==3.)break;
  }
  if(lay<1.5){
    // The rear bench and its headrests.
    t2=vehicleBoxT(ro,ri,vec3(rear-.12,hp-.1,-hw+.06),vec3(rear+.05,hp+.48,hw-.06),t,n);if(t2<t){t=t2;id=1.;}
    for(int s=0;s<2;s++){
      float z=s==0?-zs:zs;
      t2=vehicleBoxT(ro,ri,vec3(rear-.1,hp+.52,z-.12),vec3(rear+.02,min(hp+.72,roof-.04),z+.12),t,n);if(t2<t){t=t2;id=2.;}
    }
  }
  if(lay==3.){
    // Rows of seats either side of the aisle, the three rows the ray meets first.
    float row=floor((ro.x+5.)/.84);
    for(int i=-1;i<=1;i++){
      float x=(row+float(i))*.84-5.;
      if(x>seat-.6)continue;
      t2=vehicleBoxT(ro,ri,vec3(x-.1,hp-.1,.32),vec3(x+.05,hp+.5,hw-.08),t,n);if(t2<t){t=t2;id=1.;}
      t2=vehicleBoxT(ro,ri,vec3(x-.1,hp-.1,-hw+.08),vec3(x+.05,hp+.5,-.32),t,n);if(t2<t){t=t2;id=1.;}
    }
    // Over the aisle edges: a grab rail under the roof with hand straps on
    // it, and a pole from floor to roof at every second row.
    for(int s=0;s<2;s++){
      float z0=s==0?-.36:.36;
      if(abs(rd.z)<1e-4)continue;
      float tz=(z0-ro.z)/rd.z;
      if(tz<=0.||tz>=t)continue;
      vec3 q=ro+rd*tz;
      if(q.x<back||q.x>seat+.1)continue;
      float fs=fract((q.x+5.)/.36)*.36,fp=fract((q.x+5.2)/1.68)*1.68;
      bool rail=abs(q.y-(roof-.1))<.016,
        strap=fs<.022&&q.y>roof-.36&&q.y<roof-.1,
        ring=q.y>roof-.45&&q.y<roof-.34&&abs(length(vec2(fs-.011,q.y-(roof-.395)))-.042)<.009,
        pole=fp<.035&&q.y>flo&&q.y<roof;
      if(rail||strap||ring||pole){t=tz;n=vec3(0.,0.,-sign(rd.z));id=pole?7.:rail?8.:9.;}
    }
  }
  // A saloon's parcel shelf under the back screen.
  if(lay<.5&&(k==3||k==4)){t2=vehicleBoxT(ro,ri,vec3(back-.45,belt-.05,-hw),vec3(rear-.02,belt-.01,hw),t,n);if(t2<t){t=t2;id=3.;}}
  // Dashboard, and the steering wheel on the right.
  t2=vehicleBoxT(ro,ri,vec3(dash-.42,flo,-hw),vec3(dash+.4,belt+.06,hw),t,n);if(t2<t){t=t2;id=3.;}
  // A taxi's vacancy sign on the dash before the left seat.
  if(lay==1.){t2=vehicleBoxT(ro,ri,vec3(dash-.06,belt+.06,-hw+.16),vec3(dash+.02,belt+.15,-hw+.46),t,n);if(t2<t){t=t2;id=11.;}}
  vec3 wc=vec3(dash-.5,max(belt-.02,hp+.32),lay==3.?hw-.42:zs),wa=normalize(vec3(-1.,lay==3.?1.6:.62,0.));
  float den=dot(rd,wa);
  if(abs(den)>1e-3){
    float tw=dot(wc-ro,wa)/den;
    if(tw>0.&&tw<t){float rr=length(ro+rd*tw-wc);if((rr>.15&&rr<.19)||rr<.05){t=tw;id=4.;n=-wa*sign(den);}}
  }
  // The driver: head, body and arms out to the wheel.
  if(driver>0.){
    float zd=wc.z;
    t2=vehicleBallT(ro,rd,vec3(seat+.13,hp+.68,zd),.1);if(t2<t){t=t2;id=5.;n=normalize(ro+rd*t2-vec3(seat+.13,hp+.68,zd));}
    t2=vehicleBoxT(ro,ri,vec3(seat+.04,hp-.04,zd-.19),vec3(seat+.27,hp+.5,zd+.19),t,n);if(t2<t){t=t2;id=6.;}
    t2=vehicleBoxT(ro,ri,vec3(seat+.2,wc.y-.02,zd-.23),vec3(wc.x+.02,wc.y+.08,zd-.15),t,n);if(t2<t){t=t2;id=6.;}
    t2=vehicleBoxT(ro,ri,vec3(seat+.2,wc.y-.02,zd+.15),vec3(wc.x+.02,wc.y+.08,zd+.23),t,n);if(t2<t){t=t2;id=6.;}
  }
  // Where the ray leaves the cabin: lining, floor, trim, or a window.
  vec3 lo=vec3(back,flo,-hw),hi=vec3(dash+.4,roof,hw);
  vec3 a=(lo-ro)*ri,b=(hi-ro)*ri,mx=max(a,b);
  float te=min(min(mx.x,mx.y),mx.z);
  vec3 alb;
  vec3 p=ro+rd*min(t,te);
  if(te<t){
    if(te==mx.y){
      n=vec3(0.,-sign(rd.y),0.);alb=rd.y>0.?vec3(.42,.41,.39):vec3(.03);
      // The saloon lamps: two strips along the roof over the seats.
      if(rd.y>0.&&glow>0.&&abs(abs(p.z)-hw*.5)<.07&&p.x<seat-.2)return vec4(vec3(2.2,2.3,2.4)*glow,0.);
    }
    else if(te==mx.z){
      n=vec3(0.,0.,-sign(rd.z));
      if(p.y>belt+.01&&!(lay==2.&&p.x<seat-.35))return vec4(0.,0.,0.,1.);
      alb=vec3(.05);
    }else{
      n=vec3(-sign(rd.x),0.,0.);
      if(rd.x>0.&&p.y>belt-.02)return vec4(0.,0.,0.,1.);
      if(rd.x<0.&&(lay<1.5||lay==3.)&&p.y>belt+.04)return vec4(0.,0.,0.,1.);
      alb=vec3(.04);
    }
  }else{
    float h=fract(seed*13.7);
    vec3 cloth=h<.3?vec3(.05,.05,.055):h<.55?vec3(.12,.11,.1):h<.8?vec3(.16,.15,.13):vec3(.07,.065,.06);
    if(lay==3.)cloth=vec3(.07,.09,.16);
    #ifdef USE_MAP
    if(id==11.){
      if(n.x<.5)return vec4(vec3(.02)*light,0.);
      // Its face: red LED characters (vehicleCells.vacant), lit.
      vec2 f=vec2((-hw+.46-p.z)/.3,1.-(p.y-belt-.06)/.09);
      return vec4(texture2D(map,vec2(.62891+.11719*clamp(f.x,0.,1.),.75391+.05469*clamp(f.y,0.,1.))).rgb*1.6,0.);
    }
    #endif
    alb=id<2.5?cloth:id<3.5?vec3(.025):id<4.5?vec3(.02):id<5.5?vec3(.36,.25,.19):id<6.5?vec3(.5):id<7.5?vec3(.55,.38,.06):id<8.5?vec3(.45,.46,.47):vec3(.6,.6,.58);
    if(id<2.5&&lay==1.&&p.y>hp+.28)alb=vec3(.62,.62,.6);
    if(id==5.&&p.y>hp+.7)alb=vec3(.02);
    if(id==6.){float c=fract(seed*29.3);alb=c<.4?vec3(.55,.56,.58):c<.6?vec3(.25,.32,.42):c<.8?vec3(.05):vec3(.22,.22,.21);}
  }
  return vec4(alb*light*(lay==3.?1.7:1.)*(.5+.5*max(n.y,0.)+.25*abs(n.z)),0.);
}`;
// Fragment code at the end of the lit shading (before the street's contact
// shade): clear coat over the paint, glass over the cabin. Expects
// vehicleGlass, vehiclePaint and vehicleGrime from the surface patch. reach:
// the distance by which the traced street has faded out (where the far
// version takes over).
function vehicleShadingBody(near, driver, reach = 48) {
  return `{
    vec3 vehN=inverseTransformDirection(normal,viewMatrix);
    vec3 vehV=normalize(vVehicleSite-cameraPosition);
    float vehNV=clamp(-dot(vehV,vehN),0.,1.);
    vec3 vehR=reflect(vehV,vehN);
    // How far the reflected rays spread across one pixel: wide on tight
    // curves and far away, where the mirror must blur rather than sparkle.
    vec2 vehFw=vec2(length(dFdx(vehR)),length(dFdy(vehR)));
    vec3 vehAmb=(irradiance+iblIrradiance)*RECIPROCAL_PI,vehSun=vec3(0.),vehSunC=vec3(0.),vehSunD=vec3(0.,1.,0.);
    #if NUM_DIR_LIGHTS > 0
      vehSunC=directionalLights[0].color;
      #ifdef CLOUD_SHADE
        vehSunC*=cloudShadeAt();
      #endif
      vehSunD=inverseTransformDirection(directionalLights[0].direction,viewMatrix);
      vehSun=vehSunC*max(dot(vehN,vehSunD),0.)*.6*RECIPROCAL_PI;
    #endif
    float vehNear=${near ? `1.-smoothstep(${(reach * 0.58).toFixed(1)},${(reach * 0.97).toFixed(1)},distance(vVehicleSite,cameraPosition))` : '0.'};
    float vehF=.04+.96*pow(1.-vehNV,5.);
    vec3 vehM=vehicleMirror(vehR,vVehicleSite,vehAmb,vehSunC,vehSunD,vehNear,vehFw);
    if(vehicleGlass>.5){
      // Far off: the dark inside with the street showing through the far
      // windows.
      vec3 vehIn=vec3(.012)*vehAmb+vehicleAround(vehV,vehAmb,vehSunC,vehSunD,.4)*.12*vColor;
      ${near ? `if(vehNear>0.){
        // (The version with a driver is traffic's, which declares trafficNight.)
        vec3 vehRd=normalize(vVehicleLocal-vVehicleEye);
        vec4 vehC=vehicleCabin(vVehicleLocal+vehRd*.004,vehRd,vehAmb*.42,${driver ? '1.' : '0.'},dot(vVehicleTint,vec3(.31,.57,.83))+vVehicleFinish.y,${driver ? 'trafficNight' : '0.'});
        // Out through the far glass: the street and the buildings round
        // the horizon, the sky only well above it, behind a second pane
        // tinted as this one.
        vec3 vehOut=vehicleAround(vehV,vehAmb,vehSunC,vehSunD,.3)*.6*vColor;
        vehIn=mix(vehIn,mix(vehC.rgb,vehOut,vehC.a),vehNear);
      }` : ''}
      outgoingLight=mix(vehIn*vec3(.74,.8,.79)*vColor,vehM,vehF)+reflectedLight.directSpecular;
    }else{
      outgoingLight=mix(outgoingLight,vehM,vehF*(vehiclePaint*(1.-vehicleGrime)*(1.-vehicleAge*.35)+vehicleLens*.85*vehicleLook.z));
    }
  }`;
}

// Contact shadows: one flat quad per vehicle on the road, multiplied into
// what is drawn there. Dark under the body and fading half a metre beyond
// it (the sky is hidden there); for moving vehicles also the sun's shadow,
// the body swept away from the sun, where the ground is not already in a
// shadow of the map. shadowBox per instance: length, width, height, and 1
// to cast the sun's shadow.
const vehicleShadow = { material: null, sun: { value: new T.Vector4(0, 0, 0, 0) } };
function vehicleShadowMaterial() {
  if (vehicleShadow.material) return vehicleShadow.material;
  const m = new T.ShadowMaterial({ transparent: true, depthWrite: false, toneMapped: false, fog: false });
  Object.assign(m, {
    blending: T.CustomBlending,
    blendEquation: T.AddEquation,
    blendSrc: T.ZeroFactor,
    blendDst: T.SrcColorFactor,
    blendSrcAlpha: T.ZeroFactor,
    blendDstAlpha: T.OneFactor,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.vehicleSun = vehicleShadow.sun;
    shader.vertexShader =
      'attribute vec4 shadowBox;\nuniform vec4 vehicleSun;\nvarying vec2 vShadowP;\nvarying vec4 vShadowBox;\nvarying vec2 vShadowThrow;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `vec2 shadowThrow=vec2(0.);
  #ifdef USE_INSTANCING
    shadowThrow=vehicleSun.xy*shadowBox.z*shadowBox.w;
    shadowThrow=vec2(dot(shadowThrow,normalize(instanceMatrix[0].xz)),dot(shadowThrow,normalize(instanceMatrix[2].xz)));
  #endif
  vec2 shadowHalf=shadowBox.xy*.5+.55;
  vec2 shadowLo=min(-shadowHalf,-shadowHalf+shadowThrow),shadowHi=max(shadowHalf,shadowHalf+shadowThrow);
  vec2 shadowP=mix(shadowLo,shadowHi,vec2(position.x,-position.y)+.5);
  vec3 transformed=vec3(shadowP.x,.012,shadowP.y);
  vShadowP=shadowP;
  vShadowBox=shadowBox;
  vShadowThrow=shadowThrow;`,
      );
    const main = shader.fragmentShader.indexOf('void main() {');
    shader.fragmentShader =
      'uniform vec4 vehicleSun;\nvarying vec2 vShadowP;\nvarying vec4 vShadowBox;\nvarying vec2 vShadowThrow;\n' +
      shader.fragmentShader.slice(0, main) +
      `float shadowRect(vec2 p,vec2 h){vec2 q=abs(p)-h;return length(max(q,0.))+min(max(q.x,q.y),0.);}
void main() {
  vec2 h=vShadowBox.xy*.5;
  float d=shadowRect(vShadowP,h);
  float ao=(1.-smoothstep(-.25,.4,d))*(.55+.45*(1.-smoothstep(-.7,-.1,d)));
  float sun=0.;
  if(vShadowBox.w>0.&&vehicleSun.z>0.){
    float dm=1e3;
    for(int i=0;i<6;i++){
      float t=.12+.176*float(i);
      vec2 hh=t>.55?h*vec2(.82,.78):h-.05;
      dm=min(dm,shadowRect(vShadowP-vShadowThrow*t,hh)-.04*t);
    }
    sun=1.-smoothstep(-.06,.18,dm);
    sun*=getShadowMask();
  }
  gl_FragColor=vec4(vec3((1.-ao*vehicleSun.w)*(1.-sun*vehicleSun.z)),1.);
}`;
  };
  m.customProgramCacheKey = () => 'vehicleShadow';
  vehicleShadow.material = m;
  return m;
}
function vehicleShadowMesh(cap) {
  const plane = new T.PlaneGeometry(1, 1),
    g = new T.InstancedBufferGeometry();
  g.index = plane.index;
  g.setAttribute('position', plane.attributes.position);
  g.setAttribute('normal', new T.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
  g.setAttribute('shadowBox', new T.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(T.DynamicDrawUsage));
  const mesh = new T.InstancedMesh(g, vehicleShadowMaterial(), cap);
  mesh.count = 0;
  mesh.visible = false;
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  mesh.renderOrder = 1;
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  scene.add(mesh);
  return mesh;
}
// The light of the moment: how far the sun throws a shadow per metre of
// height (world x, z), its strength, and the strength of the contact shade.
function vehicleShadowLight() {
  const [a, b, c] = typeof shadowAim === 'function' ? shadowAim() : [-60, 62, 85];
  vehicleShadow.sun.value.set(-a / b, -c / b, mode === 2 ? 0 : mode === 1 ? 0.45 : 0.55, mode === 2 ? 0.62 : 0.8);
}
// Heights of the models, for the sun's shadow.
const vehicleHeights = { keiBox: 1.79, keiVan: 1.9, hatch: 1.52, sedan: 1.45, taxi: 1.92, minivan: 1.85, van: 1.98, keiTruck: 1.78, boxTruck: 3.05, bus: 3.2, scooter: 1.5, scooterBox: 1.5, motorbike: 1.5 };
// Writes one instance: the vehicle's matrix (column-major array at o) and box.
function vehicleShadowSet(mesh, k, M, o, len, wid, high, sun) {
  const A = mesh.instanceMatrix.array,
    B = mesh.geometry.attributes.shadowBox.array;
  for (let i = 0; i < 16; i++) A[k * 16 + i] = M[o + i];
  A[k * 16 + 13] = 0;
  B[k * 4] = len;
  B[k * 4 + 1] = wid;
  B[k * 4 + 2] = high;
  B[k * 4 + 3] = sun;
}
function vehicleShadowDone(mesh, n) {
  if (!n && !mesh.count) return;
  mesh.count = n;
  mesh.visible = n > 0;
  mesh.instanceMatrix.needsUpdate = true;
  mesh.geometry.attributes.shadowBox.needsUpdate = true;
  vehicleShadowLight();
}
