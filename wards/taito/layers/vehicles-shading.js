// Vehicle shading, shared by parked (vehicles-fleet.js) and moving vehicles
// (traffic-cars.js): paint under a clear coat and glass that mirror the sky
// and, near the walker, the street and the buildings across it (the same
// picture the shop windows reflect, rooms-interiors.js); behind the glass a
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
  keiVan: [[1.42, 0.72, -1.55, 1.04], [0.42, 1.82, 0.64, 2]],
  hatch: [[0.82, -0.28, -1.12, 0.95], [0.32, 1.45, 0.76, 0]],
  sedan: [[0.66, -0.4, -1.18, 0.94], [0.3, 1.38, 0.78, 0]],
  taxi: [[1.25, 0.3, -1.0, 1.02], [0.36, 1.68, 0.74, 1]],
  minivan: [[1.5, 0.45, -0.62, 1.07], [0.38, 1.78, 0.76, 0]],
  van: [[2.05, 1.2, -2.2, 1.1], [0.45, 1.9, 0.76, 2]],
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

// GLSL before main(): the mirror (sky, and the street within reach) and the
// cabin. near: the cabin and the street are traced (near versions only).
function vehicleShadingHead(near) {
  // The street mirrored in façade glass (rooms-interiors.js), if it is there
  // with the signature this was written against.
  const street = near && typeof roomStreetGlsl === 'string' && typeof localLighting === 'object' && roomStreetGlsl.includes('vec4 roomStreet(vec3 r,vec3 p,vec3 n,vec3 amb,vec3 sun)'),
    hash = street && !roomStreetGlsl.includes('float roomHash(') ? 'float roomHash(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.545);}\n' : '';
  return `${street ? '#define VEHICLE_STREET\n' + hash + roomStreetGlsl : ''}
vec3 vehicleSky(vec3 r){
  #ifdef ENVMAP_TYPE_CUBE_UV
    return textureCubeUV(envMap,envMapRotation*r,0.).rgb;
  #else
    return vec3(.3,.34,.4);
  #endif
}
// What the paint or the glass mirrors in direction r from p (normal n).
vec3 vehicleMirror(vec3 r,vec3 p,vec3 n,vec3 amb,vec3 sun,float near){
  vec3 c=vehicleSky(r);
  #ifdef VEHICLE_STREET
    if(near>0.){vec4 s=roomStreet(r,p,n,amb,sun);c=mix(c,s.rgb,s.a*near);}
  #else
    c=mix(c,vec3(.08)*(amb+sun*.5),smoothstep(.0,-.08,r.y));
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
// light inside per unit albedo; driver > 0 seats one, seed varies the car.
vec4 vehicleCabin(vec3 ro,vec3 rd,vec3 light,float driver,float seed){
  int k=int(vVehicleKind+.5);
  vec4 cab=vehicleCab[k],room=vehicleRoom[k];
  float dash=cab.x,seat=cab.y,rear=cab.z,belt=cab.w,flo=room.x,roof=room.y,hw=room.z,lay=room.w;
  if(lay<0.)return vec4(.02*light,0.);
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
  }
  // Dashboard, and the steering wheel on the right.
  t2=vehicleBoxT(ro,ri,vec3(dash-.42,flo,-hw),vec3(dash+.4,belt+.06,hw),t,n);if(t2<t){t=t2;id=3.;}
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
    if(te==mx.y){n=vec3(0.,-sign(rd.y),0.);alb=rd.y>0.?vec3(.42,.41,.39):vec3(.03);}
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
    alb=id<2.5?cloth:id<3.5?vec3(.025):id<4.5?vec3(.02):id<5.5?vec3(.36,.25,.19):vec3(.5);
    if(id<2.5&&lay==1.&&p.y>hp+.28)alb=vec3(.62,.62,.6);
    if(id==5.&&p.y>hp+.7)alb=vec3(.02);
    if(id==6.){float c=fract(seed*29.3);alb=c<.4?vec3(.55,.56,.58):c<.6?vec3(.25,.32,.42):c<.8?vec3(.05):vec3(.22,.22,.21);}
  }
  return vec4(alb*light*(.5+.5*max(n.y,0.)+.25*abs(n.z)),0.);
}`;
// Fragment code at the end of the lit shading (before the street's contact
// shade): clear coat over the paint, glass over the cabin. Expects
// vehicleGlass, vehiclePaint and vehicleGrime from the surface patch.
function vehicleShadingBody(near, driver) {
  return `{
    vec3 vehN=inverseTransformDirection(normal,viewMatrix);
    vec3 vehV=normalize(vVehicleSite-cameraPosition);
    float vehNV=clamp(-dot(vehV,vehN),0.,1.);
    vec3 vehR=reflect(vehV,vehN);
    vec3 vehAmb=(irradiance+iblIrradiance)*RECIPROCAL_PI,vehSun=vec3(0.);
    #if NUM_DIR_LIGHTS > 0
      vehSun=directionalLights[0].color*max(dot((viewMatrix*vec4(-vehN,0.)).xyz,directionalLights[0].direction),0.)*.6*RECIPROCAL_PI;
    #endif
    float vehNear=${near ? '1.-smoothstep(28.,48.,distance(vVehicleSite,cameraPosition))' : '0.'};
    float vehF=.04+.96*pow(1.-vehNV,5.);
    vec3 vehM=vehicleMirror(vehR,vVehicleSite,vehN,vehAmb,vehSun,vehNear);
    if(vehicleGlass>.5){
      vec3 vehIn=vec3(.012)*vehAmb;
      ${near ? `if(vehNear>0.){
        vec3 vehRd=normalize(vVehicleLocal-vVehicleEye);
        vec4 vehC=vehicleCabin(vVehicleLocal+vehRd*.004,vehRd,vehAmb*.42,${driver ? '1.' : '0.'},dot(vVehicleTint,vec3(.31,.57,.83))+vVehicleFinish.y);
        // Out through the far glass: the street and the buildings round
        // the horizon, the sky only well above it, behind a second pane.
        vec3 vehOut=mix(vec3(.07)*(vehAmb+vehSun),vehicleSky(vehV)*.8,smoothstep(.06,.3,vehV.y))*.6;
        vehIn=mix(vehIn,mix(vehC.rgb,vehOut,vehC.a),vehNear);
      }` : ''}
      outgoingLight=mix(vehIn*vec3(.74,.8,.79)*vColor,vehM,vehF)+reflectedLight.directSpecular;
    }else{
      outgoingLight=mix(outgoingLight,vehM,vehF*vehiclePaint*(1.-vehicleGrime));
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
