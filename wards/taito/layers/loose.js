// Small things that move independently of the player. Quantities use
// metres, kilograms and seconds. Spin a can about its axis once it lands.
const looseItems = [];
const itemPhysics = {
  full:  {mass:.359, bounce:.24, drag:.065, friction:.31, roll:.065, half:.0332, radius:.07},
  empty: {mass:.014, bounce:.46, drag:.018, friction:.24, roll:.036, half:.0332, radius:.07},
  box:   {mass:.085, bounce:.12, drag:.021, friction:.52, roll:0, half:.066, radius:.055},
};
function parcelBox(x,z) {
  const can = new T.Group();
  const kraft = new T.MeshStandardMaterial({color:0xb7783f, roughness:.96});
  const tape = new T.MeshStandardMaterial({color:0xc8955c, roughness:.48});
  const print = new T.MeshStandardMaterial({color:0x21403e, roughness:.83});
  function strip(w,h,d,m,u=0,v=0,t=0) {
    const part = new T.Mesh(new T.BoxGeometry(w,h,d),m);
    part.position.set(u,v,t);
    part.receiveShadow = true;
    can.add(part);
  }
  strip(.059,.13,.059,kraft);
  strip(.014,.131,.060,tape);
  strip(.060,.022,.061,print,0,.022);
  for (let j=-5;j<=5;j++) strip(j%2?.001:.002,.011,.001,kraft,j*.003,.022,.0306);
  const [u,v] = world(x,z);
  can.position.set(u,.068,v);
  scene.add(can);
  const d={can,home:can.position.clone(),box:true,grip:null,inspect:false,t:0,close:0};
  looseItems.push(d);
  restShade(d);
}
const contactPlane = new T.PlaneGeometry(1,1);
const contactInk = new T.ShaderMaterial({
  transparent:true, depthWrite:false,
  vertexShader:`varying vec2 spot;
  void main() {
    spot = uv - .5;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
  }`,
  fragmentShader:`varying vec2 spot;
  void main() {
    gl_FragColor = vec4(.018,.012,.009,.53*(1.-smoothstep(.13,.50,length(spot))));
  }`,
});
function restShade(d) {
  // Localise the ground plane so it follows neither can roll nor label
  // orientation. Remove it again before the player's hand starts to lift.
  const shadow=d.shade ||= new T.Mesh(contactPlane,contactInk);
  const inverse=d.can.quaternion.clone().invert();
  shadow.position.set(0,d.box?-.064:-.0315,0).applyQuaternion(inverse);
  shadow.quaternion.copy(inverse);
  shadow.rotateX(-PI/2);
  shadow.scale.set(d.box?.132:.215,.121,1);
  d.can.add(shadow);
}
// Sample the actual paving, lane or road at release and at rest. The
// expensive mesh query stays out of the simulation's internal substeps.
function dropFloor(x,z) {
  const ground = new Set(groundKeys.map(k=>materials[k]).filter(Boolean));
  const meshes=[];
  scene.traverseVisible(m=>{ if(m.isMesh && ground.has(m.material)) meshes.push(m); });
  const ray=new T.Raycaster(new T.Vector3(x,.22,z),new T.Vector3(0,-1,0),0,.34);
  const hit=ray.intersectObjects(meshes,false)[0];
  return { y:hit ? hit.point.y+.001 : .002, asphalt:!!hit && hit.object.material===materials.worn_asphalt };
}
function droppingAllowed() {
  const d=streetObjects.drink;
  return overlay.hidden && !(typeof market!=='undefined' && market.talking) && !streetObjects.seat && !d?.inspect && (d?.state==='held'||d?.state==='empty');
}
function dropCarried() {
  if (!droppingAllowed()) return false;
  const d=streetObjects.drink, kind=d.box?'box':d.state==='empty'?'empty':'full';
  const p=itemPhysics[kind], sx=Math.sin(player.yaw), sz=-Math.cos(player.yaw);
  if(!streetReach(sx,sz,.64) || !clear(player.x+.54*sx,player.z+.54*sz,p.radius)) {
    hint('Face a clear patch of pavement.');
    return true;
  }
  positionDrink(d);
  const pos=d.can.position;
  const floor=dropFloor(pos.x,pos.z);
  releaseDrink(d.grip);
  d.grip=null;
  d.resume=d.state;
  d.state='loose';
  d.motion={kind, sx, sz, floor, vy:0, age:0, spin:0, impacts:0,
    speed:.78, start:d.can.quaternion.clone(),
    flat:new T.Quaternion().setFromEuler(new T.Euler(0,-player.yaw,d.box?0:PI/2,'YXZ'))};
  streetObjects.drink=null;
  looseItems.push(d);
  // Bound the resting litter in long sessions. A unique carton stays.
  if(looseItems.length>9) {
    const old=looseItems.findIndex(o=>!o.box);
    removeDrink(looseItems.splice(old,1)[0]);
  }
  if(reduced) looseStep(5);
  dirty=true;
  return true;
}
function fallTick(m,pos,h,free) {
  const p=itemPhysics[m.kind], road=m.floor.asphalt;
  m.age+=h;
  const x=pos.x+m.sx*m.speed*h, z=pos.z+m.sz*m.speed*h;
  if(free(x,z,p.radius)) { pos.x=x; pos.z=z; }
  else m.speed*=-.24;
  m.vy-=9.81*h;
  pos.y+=m.vy*h;
  const ground=m.floor.y+p.half;
  if(pos.y<=ground) {
    pos.y=ground;
    const impact=-m.vy;
    if(impact>.38) {
      if(!m.impacts && !reduced) soundAt(m.kind+(road?'Road':'Tile'),pos,clamp(impact/3,.3,1));
      else if(m.impacts===1 && !reduced && m.kind!=='box') soundAt('rattle',pos,.44);
      m.impacts++;
      m.vy=impact*p.bounce*(road?.77:1);
      m.speed*=1-p.friction;
    } else {
      m.vy=0;
      const friction=(p.roll||p.friction)*(road?1.68:1);
      m.speed=Math.sign(m.speed)*Math.max(0,Math.abs(m.speed)-9.81*friction*h);
      if(!m.speed) return true;
    }
  }
  m.speed*=Math.exp(-h*p.drag/p.mass);
  if(m.kind!=='box' && m.impacts) m.spin+=m.speed*h/p.half;
  return false;
}
function looseStep(dt) {
  for(const d of looseItems) {
    if(d.taken)continue;
    const m=d.motion;
    if(!m) continue;
    const {position,quaternion}=d.can;
    const n=Math.ceil(dt*120);
    for(let j=0;j<n;j++) {
      if(fallTick(m,position,dt/n,clear)) {
        position.y=dropFloor(position.x,position.z).y+itemPhysics[m.kind].half;
        d.motion=null;
        break;
      }
    }
    quaternion.copy(m.start).slerp(m.flat,T.MathUtils.smoothstep(m.age,0,.38));
    d.can.rotateY(m.spin);
    if(!d.motion) restShade(d);
    dirty=true;
  }
}
function looseTarget() {
  if(player.pitch>-.33) return null;
  let nearest=1.85, choice=null;
  for(const d of looseItems) {
    if(d.motion) continue;
    const p=d.can.position, dx=p.x-player.x, dz=p.z-player.z;
    const dist=Math.hypot(dx,dz);
    if(dist>=nearest || (dist>.27 && dx*Math.sin(player.yaw)-dz*Math.cos(player.yaw)<.85*dist)) continue;
    if(!streetReach(dx/(dist||1),dz/(dist||1),dist)) continue;
    nearest=dist;
    choice={kind:'pickup',d,action:d.box?'Pick up carton':d.resume==='empty'?'Pick up empty can':'Pick up drink'};
  }
  return choice;
}
function recoverItem(d) {
  looseItems.splice(looseItems.indexOf(d),1);
  d.shade?.removeFromParent();
  streetObjects.drink=d;
  d.state='tray';
  advanceDrink();
}
