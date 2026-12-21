// Keep ownership in the parked fleet, but transfer the active car to
// the moving instances until the driver gets out.
function kerbVehicles(kind) {
  return kind==='car'?vehicleFleet.placed.values():bicycles.placed.values();
}
function kerbEligible(o,kind) {
  if(o.taken || o.borrowed)return false;
  if(kind==='borrow')return true;
  const m=vehicleFleet.models[o.model];
  return o.footprint && !m.spec.bike && m.len<5.4 && m.name!=='taxi';
}
function kerbTarget() {
  if(player.pitch>.64)return;
  const sx=Math.sin(player.yaw),sz=-Math.cos(player.yaw);
  let nearest=4,result;
  // Map shortcuts can search everywhere. A street action needs only the
  // current instance lists, which already have a movement margin.
  for(const kind of ['borrow','car'])for(const o of (kind==='car'?vehicleFleet:bicycles).reachable || []){
    const dx=o.u-player.x,dz=o.v-player.z;
    if(Math.abs(dx)>4 || Math.abs(dz)>4 || !kerbEligible(o,kind))continue;
    const d=Math.hypot(dx,dz);
    if(d<.05 || d>nearest || dx*sx+dz*sz<.58*d)continue;
    const c=o.matrix[0],s=o.matrix[2], car=kind==='car';
    const {len,wid}=car?vehicleFleet.models[o.model]:{len:1.75,wid:.62};
    const reach=d*(1-1/Math.max(1,2*Math.abs(c*dx+s*dz)/len,2*Math.abs(c*dz-s*dx)/wid));
    if(reach>1.85 || !streetReach(dx/d,dz/d,reach-(car ? .14 : .56)))continue;
    result={kind,o,action:car?'Drive car':'Ride street bike'};
    nearest=d;
  }
  return result;
}
function borrowCycle(o){
  const yaw=player.yaw;
  // Pull the bicycle clear of its rack facing along the pavement.
  for(const angle of [yaw+PI/2,yaw-PI/2,yaw+PI,yaw]){
    if(!bikeSpace(player.x,player.z,angle))continue;
    player.yaw=angle;
    bikeMount();
    if(!streetRiding()){player.yaw=yaw;return}
    sprint.loan=o;
    o.borrowed=true;
    bicycleStream();
    return;
  }
  hint('Step back to make room for the bike');
}
// Search once on map travel. Prefer a car with a clear run past the
// next few bays, preserving the nearest-first fallback on tight streets.
function pullAway(o){
  const {len,wid}=vehicleFleet.models[o.model],c=o.matrix[0],s=o.matrix[2];
  for(let k=.3;k<27;k+=.45)for(const side of [-1,0,1]){
    const u=len/2+k,v=(wid/2-.13)*side;
    if(!driveClear(o.u+c*u-s*v,o.v+s*u+c*v,.16))return false;
  }
  return true;
}
function kerbVisit(kind) {
  if(impact.active)impactMode(false);
  if(sprint.active)sprintEnd();
  const items=Array.from(kerbVehicles(kind)).filter(o=>kerbEligible(o,kind));
  const distance=o=>Math.hypot(o.u-player.x,o.v-player.z);
  items.sort((a,b)=>distance(a)-distance(b));
  if(kind==='car'){
    const i=items.findIndex((o,j)=>j<18 && distance(o)<=distance(items[0])+80 && pullAway(o));
    if(i>0)items.unshift(...items.splice(i,1));
  }
  for(const o of items){
    const c=o.matrix[0],s=o.matrix[2],car=kind==='car';
    const {len,wid}=car?vehicleFleet.models[o.model]:{len:1.8,wid:.65};
    if(car && ![1,-1].some(sign=>[0,1,-1].every(k=>{
      const d=(len/2+1.8)*sign;
      return clear(o.u+d*c-k*s*wid*.44,o.v+d*s+k*c*wid*.44,.22);
    })))continue;
    for(const side of [1,-1]){
      const d=side*(wid/2+1.24),x=o.u-s*d,z=o.v+c*d;
      if(!clear(x,z,.27) || !clear(x+.4*c,z+.4*s,.26))continue;
      travel([car?'Parked car':'Street bike','Taito',x,z,Math.atan2(s*d,c*d),-.19]);
      if(car && typeof liftWaiting==='function' && liftWaiting(o.u,o.v)){
        hint('Drive car · Nao needs a lift from this kerb',4300);
        return;
      }
      hint(car?'Use Drive car to get in':'Use Ride street bike to take a bicycle');
      return;
    }
  }
  hint('Visit another street to find a clear parking space');
}
function unparkCar(car){
  // A short drive can put the car back in the same cells before the next
  // crowd step. Their counts then match but the cached boxes have moved.
  for(const list of solids.values()){
    const j=list.indexOf(car.footprint);
    if(j===-1)continue;
    list.splice(j,1);
    if(typeof crowdCellBoxes!=='undefined')crowdCellBoxes.delete(list);
  }
  if(typeof fixedSolids!=='undefined')fixedSolids.delete(car.footprint);
}
function driveFrom(car){
  if(streetObjects.seat || streetObjects.drink || samples.held || teaTrip.item?.owner==='held')return;
  const model=vehicleFleet.models[car.model];
  unparkCar(car);
  const heading=Math.atan2(car.matrix[0],-car.matrix[2]);
  sprint.kit??=sprintKit();
  sprint.active=true;
  sprint.kit.root.visible=false;
  sprint.run={free:true,car,model,heading,speed:0,m:0,look:0,lateral:0,bell:0,near:[]};
  Object.assign(player,{x:car.u,z:car.v,yaw:heading,pitch:-.2});
  $('bellLabel').textContent='Horn';
  $('cycleExit').textContent='Exit car';
  $('cycleHud').hidden=false;
  $('cycleHud').setAttribute('aria-label','Drive');
  if(typeof trafficStart==='function' && trafficStart() && traffic.index.has(model.name)){
    const m=traffic.index.get(model.name);
    car.piloted=true;
    sprint.run.pilot=traffic.pilot={m,len:model.len,wid:model.wid,hw:model.wid/2,R:traffic.models[m].R,
      tint:car.tint,finish:car.finish,phase:.1,roll:0,steer:0,brake:0,signal:0};
  }
  vehicleStream();
  drivePose(sprint.run);
  streetSound('carDoor',.28,.62);
  if(typeof liftWaiting==='function' && liftWaiting(player.x,player.z))
    hint('Nao · A lift? Sound the horn while stopped to invite me.',5600);
  else hint('Steer · Hold back for reverse · Horn · V park');
}
function drivePose(r){
  const {car,model}=r,M=car.matrix;
  car.u=M[12]=player.x;
  car.v=M[14]=player.z;
  M[0]=M[10]=Math.sin(r.heading);
  M[2]=-Math.cos(r.heading);M[8]=-M[2];
  if(r.pilot){
    Object.assign(r.pilot,{x:car.u,z:car.v,hx:M[0],hz:M[2],v:Math.abs(r.speed),
      reverse:r.speed<0,brake:r.braking?1:0,steer:(r.steer||0)*.46});
    traffic.pilotDirty=true;
  }else parkedPose(car,model,M);
  const speed=(r.backing?'R ':'')+Math.round(Math.abs(r.speed)*3.6)+' km/h';
  if($('cycleSpeed').textContent!==speed)$('cycleSpeed').textContent=speed;
  const lift=typeof liftPrompt==='function' && liftPrompt(r);
  const trip=r.blocked || lift || Math.floor(r.m)+' m';
  if($('cycleTrip').textContent!==trip)$('cycleTrip').textContent=trip;
  dirty=true;
}
function parkedPose(car,model,M){
  const mesh=model.nearMesh,shade=vehicleFleet.shadow;
  mesh.instanceMatrix.array.set(M,16*car.slot);
  mesh.instanceMatrix.needsUpdate=true;
  mesh.boundingSphere=null;
  if(shade && car.shadeSlot!==undefined){
    vehicleShadowSet(shade,car.shadeSlot,M,0,model.len,model.wid,vehicleHeights[model.name]||1.5,0);
    shade.instanceMatrix.needsUpdate=true;
  }
}
// A car probes 33 points up to 80 times per second. Reuse the exact
// shoreline, border and solid bounds already built for walking crowds.
// Doors elsewhere in the ward also matter to a driver leaving Nakamise.
function driveClear(x,z,r){
  if(typeof crowdClear!=='function' || (typeof impact==='object' && impact.active))return clear(x,z,r);
  return crowdClear(x,z,r) && (typeof doorBlocks!=='function' || !doorBlocks(x,z,r));
}
function driveSpace(r,x,z,h) {
  const {len,wid}=r.model,c=Math.sin(h),s=-Math.cos(h);
  for(const p of r.near){
    const dx=p.x-x,dz=p.z-z;
    // Separate both oriented boxes on their four axes. A cyclist or a
    // pedestrian beside the rear door must still let us pull away.
    const along=dx*c+dz*s, across=dz*c-dx*s;
    if(p.len){
      const dot=Math.abs(c*p.hx+s*p.hz),cross=Math.abs(s*p.hx-c*p.hz);
      if(2*Math.abs(along)>len+p.len*dot+p.wid*cross+.2 ||
         2*Math.abs(across)>wid+p.len*cross+p.wid*dot+.2 ||
         2*Math.abs(dx*p.hx+dz*p.hz)>p.len+len*dot+wid*cross+.2 ||
         2*Math.abs(dz*p.hx-dx*p.hz)>p.wid+len*cross+wid*dot+.2)continue;
    }else if(Math.abs(along)>len*.5+.4 || Math.abs(across)>wid*.5+.33)continue;
    const ox=p.x-player.x,oz=p.z-player.z;
    if(dx*dx+dz*dz<ox*ox+oz*oz)return p.len?'Traffic':'Yield';
  }
  // A grid inside the body including both bumpers and side panels.
  for(let j=-1;j<=1;j++)for(let i=-5;i<=5;i++){
    const u=i*(len/2-.13)/5,v=j*(wid/2-.13);
    if(!driveClear(x+c*u-s*v,z+s*u+c*v,.16))return 'Blocked';
  }
  return '';
}
function driveStep(r,dt,pedal,steer) {
  const before=r.look,brake=r.braking;
  pedal=clamp(pedal,-1,1);
  steer=clamp(steer,-1,1);
  if(Math.abs(pedal)<.035)pedal=0;
  if(Math.abs(steer)<.035)steer=0;
  r.braking=pedal*r.speed<0 || (pedal<0 && !r.speed);
  if(pedal>=0)r.reverseWait=0;
  if(r.hold>0)r.hold-=dt;
  else if(!reduced && r.look)r.look=Math.abs(r.look)<.001?0:r.look*Math.exp(-dt*4);
  r.bell=Math.max(0,r.bell-dt);
  if(!pedal && !r.speed && before===r.look){
    if(r.blocked || brake!==r.braking){r.blocked='';drivePose(r)}
    return;
  }
  bikeNeighbours(r);
  r.blocked='';
  const wet=typeof surfaceWet==='object'?clamp(surfaceWet.value,0,1):0;
  const n=Math.ceil(dt*80)||1,t=dt/n;
  for(let i=0;i<n;i++){
    if(!pedal) r.speed=Math.sign(r.speed)*Math.max(0,Math.abs(r.speed)-t*2.8);
    else if(r.speed*pedal<0){
      r.speed=Math.sign(r.speed)*Math.max(0,Math.abs(r.speed)-(9-1.6*wet)*t*Math.abs(pedal));
      if(!r.speed && pedal<0)r.reverseWait=.26;
    }else if(pedal<0 && r.reverseWait>0)r.reverseWait=Math.max(0,r.reverseWait-t);
    else r.speed=clamp(r.speed+t*pedal*(pedal>0?4.7:2.2),-3,11);
    r.steer=(r.steer||0)+(steer-(r.steer||0))*(1-Math.exp(-t*8.5));
    const d=r.speed*t,h=r.heading+r.steer*d*.27/(1+Math.abs(r.speed)*.045);
    const x=player.x+Math.sin(h)*d,z=player.z-Math.cos(h)*d;
    r.blocked=driveSpace(r,x,z,h);
    if(r.blocked){
      if(Math.abs(r.speed)>2)streetSound('carBrake');
      r.braking=true;
      r.speed=0;
      break;
    }
    if(r.pilot)r.pilot.roll=(r.pilot.roll+d/r.pilot.R)%(2*PI);
    player.x=x;player.z=z;r.heading=h;r.m+=Math.abs(d);
  }
  // Keep the view behind the direction of travel, including when the
  // driver pauses while backing up. Braking alone must not flip it.
  if(r.speed<-.1)r.backing=true;
  else if(r.speed>.1)r.backing=false;
  player.yaw=r.heading+r.look;
  drivePose(r);
}
function leaveCar(r){
  const {car,model}=r,c=car.matrix[0],s=car.matrix[2];
  const {len,wid}=model;
  const path=[];
  for(const [i,j] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
    const u=i*(len/2+.04),v=j*(wid/2+.04);
    path.push(car.u+c*u-s*v,car.v+s*u+c*v);
  }
  if(r.passenger)liftLeave(r);
  streetSound('carDoor',-.25,.56,.92);
  if(r.pilot){
    car.piloted=false;
    traffic.pilot=null;
    trafficDraw();
  }
  car.footprint=path;
  block(path);
  const spot=[1,-1].map(k=>[car.u-k*s*(wid/2+.58),car.v+k*c*(wid/2+.58)])
    .find(p=>clear(...p)) || safe(car.u,car.v);
  if(spot){
    [player.x,player.z]=spot;
    player.yaw=Math.atan2(car.u-player.x,player.z-car.v);
  }
  $('bellLabel').textContent='Bell';
  $('cycleExit').textContent='Dismount';
  $('cycleHud').setAttribute('aria-label','City bike');
  vehicleStream();
}
