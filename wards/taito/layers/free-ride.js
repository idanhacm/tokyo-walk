// The street bike shares the race bike's wheels, gloves and camera. It
// never moves the player to the race course or reserves the riverside.
function streetRiding() {
  return sprint.active && sprint.run.free === true;
}
function bikeOdometer() {
  try {
    const value=Number(localStorage.getItem('tokyo-walk:taito:cycled'));
    if(Number.isFinite(value) && value>=0 && value<1e10) return value;
  } catch {}
  return 0;
}
function bikeCheckpoint() {
  const r=sprint.run;
  if(r.car)return;
  try { localStorage.setItem('tokyo-walk:taito:cycled',r.total.toFixed(2)); }
  catch {}
}
function bikeMount(parked=false) {
  if(typeof impact==='object' && impact.active)impactMode(false);
  if(streetRiding()) return sprintEnd();
  if(sprint.active) return;
  menu();
  if(streetObjects.drink || streetObjects.seat || samples.held ||
     teaTrip.item?.owner==='held' || teaTrip.item?.transfer)
    return hint('Stand up and free your hands to cycle');
  const heading=parked && sprint.parked?.visible ? sprint.parked.userData.heading : player.yaw;
  if(!bikeSpace(player.x,player.z,heading))
    return hint('Turn towards open ground or walk a few steps first');
  sprint.kit??=sprintKit();
  if(!parked && sprint.loan){sprint.loan.borrowed=false;sprint.loan=null;bicycleStream();}
  if(sprint.parked) sprint.parked.visible=false;
  player.yaw=heading;
  const r=sprint.run={free:true,heading,look:0,m:0,total:bikeOdometer(),
    speed:0,lateral:0,bar:0,bell:0,crank:0,blocked:'',stamp:-1,near:[]};
  sprint.active=sprint.kit.root.visible=true;
  for(const gate of sprint.kit.gates) gate.visible=false;
  player.pitch=-.24;
  bob=0;
  $('hud').hidden=$('cycleHud').hidden=false;
  bikePose(r);
  bikeHud(r);
  hint('Pedal forward · Steer sideways · Hold back to brake, then reverse');
  dirty=true;
}
function bikePose(r) {
  const {bike,axles}=sprint.kit;
  const x=Math.sin(r.heading),z=-Math.cos(r.heading);
  bike.position.set(player.x+x*.36,.026,player.z+z*.36);
  bike.rotation.set(0,Math.PI-r.heading,reduced?0:r.lateral*.052,'YXZ');
  axles[1].rotation.x=axles[2].rotation.x=(r.roll||0)/.33;
  axles[1].rotation.order='YXZ';
  axles[1].rotation.y=r.bar;
  axles[3].rotation.x=r.crank;
}
function bikeHud(r) {
  const speed=Math.round(r.speed*3.6), metres=Math.floor(r.total);
  if(r.stamp===metres && r.displaySpeed===speed && r.note===r.blocked) return;
  r.stamp=metres;
  r.displaySpeed=speed;
  r.note=r.blocked;
  $('cycleSpeed').textContent=(speed<0?'R ':'')+Math.abs(speed)+' km/h';
  $('cycleTrip').textContent=r.blocked || (metres<1000 ? metres+' m' : (metres/1000).toFixed(2)+' km');
}
// Test the rear wheel, frame, bars and front wheel. Use the same scene
// boundaries, doors and water as walking. No camera relocation on impact.
function bikeSpace(x,z,heading) {
  const sx=Math.sin(heading),sz=-Math.cos(heading);
  if(!clear(x,z,.29) || !clear(x-.36*sx,z-.36*sz,.235) ||
     !clear(x+.45*sx,z+.45*sz,.30) || !clear(x+.91*sx,z+.91*sz,.25)) return false;
  // A narrow railing can sit entirely between the walker's sample points.
  // Clip nearby polygon edges against the bike's footprint, including the
  // far side of a sector seam. Door openings stay traversable.
  const left=Math.floor((x-1.3)/16),right=Math.floor((x+1.3)/16);
  const top=Math.floor((z-1.3)/16),bottom=Math.floor((z+1.3)/16);
  for(let i=left;i<=right;i++) for(let j=top;j<=bottom;j++) {
    const paths=solids.get(i*10000+j);
    if(!paths) continue;
    for(const p of paths) {
      if(openings.has(p)) continue;
      let dx=p[p.length-2]-x,dz=p[p.length-1]-z;
      let a=dx*sx+dz*sz,b=dx*sz-dz*sx;
      for(let k=0;k<p.length;k+=2) {
        dx=p[k]-x;dz=p[k+1]-z;
        const u=dx*sx+dz*sz,v=dx*sz-dz*sx;
        // Separating axes of a segment and the oriented rectangle.
        if(Math.min(a,u)<1.2 && Math.max(a,u)>-.55 && Math.min(b,v)<.24 && Math.max(b,v)>-.24 &&
           Math.abs((a-.325)*(v-b)-b*(u-a))<=.875*Math.abs(v-b)+.24*Math.abs(u-a)) return false;
        a=u;b=v;
      }
    }
  }
  return true;
}
function bikeNeighbours(r) {
  // Once per drawn frame, outside the small physics steps.
  r.near.length=0;
  if(typeof crowd!=='undefined') for(const m of crowd.drawMembers || crowd.members) {
    if(m.on && Math.abs(player.x-m.x)<5 && Math.abs(player.z-m.z)<5) r.near.push(m);
  }
  if(typeof folio==='object' && folio.near && Math.abs(player.x-folio.person.x)<5 &&
     Math.abs(player.z-folio.person.z)<5)r.near.push(folio.person);
  if(typeof lanternLift==='object' && lanternLift.near)r.near.push(lanternLift.person);
  if(typeof traffic!=='undefined') for(const c of traffic.cars) {
    if(Math.abs(player.x-c.x)<5+c.len && Math.abs(player.z-c.z)<5+c.len) r.near.push(c);
  }
}
function bikeTraffic(r,x,z,heading) {
  // A swept front-wheel probe against oriented vehicle bodies. A person
  // stepping up beside a stopped bike must still let the rider turn away.
  const sign=r.speed<0?-1:1,fx=sign*Math.sin(heading),fz=-sign*Math.cos(heading);
  for(const p of r.near) {
    const dx=p.x-x,dz=p.z-z;
    if(p.len && p.wid) {
      const u=dx-.94*fx,v=dz-.94*fz;
      if(Math.abs(u*p.hx+v*p.hz)<p.len*.5+.36 &&
         Math.abs(v*p.hx-u*p.hz)<p.wid*.5+.37) return 'Traffic';
    } else {
      const ahead=dx*fx+dz*fz;
      if(ahead>.08 && ahead<(p.agent?.bike?2.08:1.48) && Math.abs(dx*fz-dz*fx)<.61) return 'Yield';
    }
  }
  return '';
}
function bikeBell() {
  const r=sprint.run;
  if(r.car){
    if(r.bell<=0){
      streetSound('horn',0,.8);
      r.bell=.8;
      if(typeof liftHail==='function')liftHail(r);
    }
    return;
  }
  if(r.bell>.85) return;
  r.bell=1.45;
  soundAt('cycleBell',player,.75);
  if(typeof benchBreak!=='undefined' && benchBreak.mask===15) soundAt('cycleBell',player,.52,1.5,.17);
  if(typeof kinakoBell==='function')kinakoBell();
  if(typeof folioBell==='function')folioBell();
  // Let one visible passing rider answer. Crowd slots are pooled, so
  // remember the spawn seed rather than greeting a replacement rider.
  let best=10;
  for(const m of crowd.members) {
    if(!m.on || !m.agent?.bike || m.greeted===m.agent.seed) continue;
    const dx=m.x-player.x,dz=m.z-player.z,d=Math.hypot(dx,dz);
    if(d<.5 || d>=best || dx*Math.sin(player.yaw)-dz*Math.cos(player.yaw)<.56*d ||
       !streetReach(dx/d,dz/d,d-.2)) continue;
    r.reply={m,seed:m.agent.seed,wait:.48};
    best=d;
  }
  dirty=true;
}
// Give walking groups time to move to the open side of their route.
// The existing path follower still checks pavement edges and obstacles.
function bikeGiveWay(a,ux,uz) {
  if(!streetRiding() || !sprint.run.bell || a.bike) return;
  const r=sprint.run, dx=a.x-player.x,dz=a.z-player.z;
  if(Math.abs(dx)>8 || Math.abs(dz)>8) return;
  const sx=Math.sin(r.heading),sz=-Math.cos(r.heading);
  const ahead=dx*sx+dz*sz,across=dx*sz-dz*sx;
  const room=1.05+a.spread, align=ux*sx+uz*sz;
  if(ahead<=0 || ahead>7 || Math.abs(across)>=room || Math.abs(align)<.45) return;
  const sign=across<0?-1:1;
  a.ot=a.o+clamp((sign*room-across)/align,-1.3,1.3);
  a.squeeze=.9;
}
// Steering turns the whole bicycle. Looking around moves the camera
// independently so a rider can check a cross street without veering.
function bikeStep(dt,pedal,steer) {
  const r=sprint.run;
  if(dt<=0) return;
  if(r.car)return driveStep(r,dt,pedal,steer);
  const before=r.m,heading=r.heading,bar=r.bar,oldLook=r.look||0;
  r.bell=Math.max(0,r.bell-dt);
  if(r.reply && (r.reply.wait-=dt)<=0) {
    const {m,seed}=r.reply;
    r.reply=null;
    if(m.on && m.agent?.bike && m.agent.seed===seed && Math.hypot(m.x-player.x,m.z-player.z)<12) {
      m.greeted=seed;
      m.glance=1.3;
      soundAt('replyBell',m,1.2,.81);
      hint('A passing cyclist rings back');
    }
  }
  // On slow displays life normally sleeps at rest. Let pedestrians
  // finish moving aside even when the rider holds both brakes.
  if(r.bell && look.life) dirty=true;
  if(r.hold>0) r.hold-=dt;
  else if(!reduced && r.look) r.look=Math.abs(r.look)<.001?0:r.look*Math.exp(-dt*4);
  pedal=clamp(pedal,-1,1);
  steer=clamp(steer,-1,1);
  if(Math.abs(steer)<.035) steer=0;
  if(Math.abs(pedal)<.035) pedal=0;
  if(pedal>=0)r.back=0;
  if(!pedal && !steer && !r.speed && !bar && (!oldLook || reduced)) {
    if(r.blocked) { r.blocked=''; bikeHud(r); }
    return;
  }
  r.blocked='';
  bikeNeighbours(r);
  const wet=typeof surfaceWet==='object'?clamp(surfaceWet.value,0,1):0;
  const n=Math.max(1,Math.ceil(dt*60)),h=dt/n;
  for(let i=0;i<n;i++) {
    const thrust=pedal>0 ? 3.65*pedal : pedal*(7.8-1.65*wet)-.39;
    if(pedal<0 && r.speed<=0) {
      // Allow time to stop at a junction before walking the bike back.
      r.back=(r.back||0)+h;
      if(r.back>.38)r.speed=Math.max(-1.55,r.speed+h*2.1*pedal);
    } else if(r.speed<0) {
      r.speed=Math.min(0,r.speed+h*(2.9+4*pedal));
    } else r.speed=clamp(r.speed+(thrust-.047*r.speed*r.speed)*h,0,8.8);
    r.bar+=(-.44*steer-r.bar)*(1-Math.exp(-h*11));
    if(Math.abs(r.bar)<.0004 && !steer) r.bar=0;
    const yaw=-r.bar*(r.speed<0?-1.75:4.65)/(1+(.115+.035*wet)*Math.abs(r.speed));
    const next=r.heading+yaw*h;
    if(yaw && (r.speed || bikeSpace(player.x,player.z,next))) r.heading=next;
    if(!r.speed) continue;
    const d=r.speed*h,x=player.x+Math.sin(r.heading)*d,z=player.z-Math.cos(r.heading)*d;
    r.blocked=bikeTraffic(r,x,z,r.heading);
    if(!r.blocked && !bikeSpace(x,z,r.heading)) r.blocked='Blocked';
    if(r.blocked) {
      if(yaw) r.heading-=yaw*h;
      if(r.speed>2) soundAt('brake',player,.48);
      r.speed=0;
      break;
    }
    player.x=x;
    player.z=z;
    r.roll=(r.roll||0)+d;
    r.m+=Math.abs(d);
    r.total+=Math.abs(d);
    if(pedal>0) r.crank+=d/1.32;
  }
  r.lateral=clamp(-r.bar*r.speed,-3,3);
  player.yaw=r.heading+(r.look||0);
  if(before!==r.m || heading!==r.heading || bar!==r.bar || oldLook!==(r.look||0) || r.blocked) {
    bikePose(r);
    dirty=true;
  }
  if(Math.floor(before/50)!==Math.floor(r.m/50)) bikeCheckpoint();
  bikeHud(r);
}
function bindBike() {
  for(const id of ['bikeMap','bikeTouch','bikeShortcut']) {
    $(id).hidden=false;
    $(id).onclick=()=>{if(!overlay.hidden) menu();bikeMount();view.focus();};
  }
  $('cycleBell').onclick=()=>{bikeBell();view.focus();};
  $('cycleExit').onclick=()=>{sprintEnd();view.focus();};
}

// Keep one stationary copy. The frame, wheels and cranks share the
// rider's geometry, without copying gloves, sleeves or race furniture.
function bikeStand() {
  const group=new T.Group();
  for(const pivot of sprint.kit.axles) {
    const part=pivot.clone();
    part.visible=true;
    part.rotation.set(0,0,0);
    part.children[0].castShadow=true;
    group.add(part);
  }
  const leg=new T.Mesh(new T.CylinderGeometry(.009,.012,.36,6),
    new T.MeshStandardMaterial({color:0x453f3a,metalness:.45,roughness:.59}));
  leg.position.set(-.126,.126,-.16);
  leg.rotation.z=-.77;
  group.add(leg);
  // Soft ambient occlusion at both tyres, even outside the sun cascade.
  const map=paint(96,192,(ctx,w,h)=>{
    for(const [y,rx,ry,a] of [[.5,.42,.5,.24],[.25,.104,.095,.61],[.75,.104,.095,.61]]) {
      ctx.save();
      ctx.translate(w/2,h*y);
      ctx.scale(w*rx,h*ry);
      const g=ctx.createRadialGradient(0,0,0,0,0,1);
      g.addColorStop(0,'rgba(0,0,0,'+a+')');
      g.addColorStop(1,'rgba(0,0,0,0)');
      ctx.fillStyle=g;
      ctx.fillRect(-1,-1,2,2);
      ctx.restore();
    }
  });
  const shade=new T.Mesh(new T.PlaneGeometry(1.12,2.2),
    new T.MeshBasicMaterial({map,transparent:true,depthWrite:false}));
  shade.rotation.x=-Math.PI/2;
  shade.position.y=.024;
  group.add(shade);
  if(typeof flowerFit==='function') flowerFit(group);
  scene.add(group);
  return group;
}
function bikePark() {
  const r=sprint.run,fx=Math.sin(r.heading),fz=-Math.cos(r.heading);
  bikeNeighbours(r);
  for(const side of [-.86,.86]) {
    const x=player.x-fz*side,z=player.z+fx*side;
    if(!clear((player.x+x)*.5,(player.z+z)*.5,.18) || !bikeSpace(x,z,r.heading)) continue;
    if(bikeTraffic(r,x-.6*fx,z-.6*fz,r.heading) || bikeTraffic(r,x,z,r.heading)) continue;
    const stand=sprint.parked??=bikeStand();
    stand.position.set(x+.36*fx,.022,z+.36*fz);
    stand.rotation.y=Math.PI-r.heading;
    stand.userData.heading=r.heading;
    stand.visible=true;
    return;
  }
}
function parkedBikeTarget() {
  const stand=sprint.parked;
  if(!stand?.visible || player.pitch>-.12) return null;
  const dx=stand.position.x-player.x,dz=stand.position.z-player.z;
  const d=Math.hypot(dx,dz);
  if(d<.1 || d>2.1 || dx*Math.sin(player.yaw)-dz*Math.cos(player.yaw)<.87*d ||
     !streetReach(dx/d,dz/d,d-.16)) return null;
  return {kind:'bike',action:'Ride bike'};
}
