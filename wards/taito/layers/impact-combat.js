// Hit reactions use the existing crowd skeleton. While down, the agent
// temporarily yields control of its pose, then gets up and rejoins its path.
function impactHit(m,direction,power,point,blast=false){
  const s=impact;
  if(!m.on||m.kind==='child'||m.data[0]<1.45)return;
  const p=m.impactPose||{x:m.x,y:m.y??.03,z:m.z,angle:0,v:iv(),hp:3,stagger:0};
  p.hp=Math.max(0,p.hp-power);
  p.t=0;
  p.h=Math.atan2(-direction.x,direction.z);
  p.v.set(direction.x,0,direction.z).normalize().multiplyScalar(power>=3?7:!p.hp?4:1.05);
  p.v.y=power>=3?4.1:p.hp?.34:1.35;
  p.floor=m.y??.03;
  p.startAngle=p.angle;
  s.people.set(m,p);m.impactPose=p;
  s.hits++;
  const pos=point||iv(p.x,p.y+1.14,p.z);
  impactChips(pos,true,blast?3:10);
  impactMark(iv(p.x+direction.x*.45,p.y,p.z+direction.z*.45),true,.37+Math.random()*.28);
  if(!blast)soundAt('punch',p,1.2,.88+Math.random()*.21);
  // The next simulation tick uploads all changed poses together.
}
function impactPeopleStep(dt){
  for(const [m,p] of impact.people){
    if(!m.on){impact.people.delete(m);delete m.impactPose;continue}
    p.t+=dt;
    const down=p.hp===0, recovery=down?5:1.55;
    const n=Math.max(1,Math.ceil(dt*60)),step=dt/n;
    for(let i=0;i<n;i++){
      const x=p.x+p.v.x*step,z=p.z+p.v.z*step;
      if(clear(x,z,.19)){p.x=x;p.z=z}else p.v.x=p.v.z=0;
      const damp=Math.exp(-step*(p.y>p.floor+.06?1.66:6));
      p.v.x*=damp;p.v.z*=damp;
      p.v.y-=13*step;p.y=Math.max(p.floor,p.y+p.v.y*step);
      if(p.y===p.floor)p.v.y=0;
    }
    p.stagger=Math.sin(PI*clamp(p.t/.41,0,1));
    const k=T.MathUtils.smoothstep(p.t,recovery,recovery+.82);
    const bend=down?T.MathUtils.lerp(p.startAngle,1.54,T.MathUtils.smoothstep(p.t,0,.45)):.23*p.stagger;
    p.angle=bend*(1-k);
    if(k>0) {
      p.x+=(m.x-p.x)*k;p.z+=(m.z-p.z)*k;
      p.h+=crowdAngle(m.h-p.h)*k;
    }
    if(k===1){impact.people.delete(m);delete m.impactPose}
  }
  if(crowd.ready)crowdLists();
}
function impactMessage(text){
  $('impactFeed').textContent=text;
  $('impactFeed').hidden=false;
  impact.feedback=1.3;
  dirty=true;
}
function impactDirection(){
  return iv(0,0,-1).applyEuler(new T.Euler(player.pitch,-player.yaw,0,'YXZ'));
}
function impactAim(reach,pad=.06){
  return impactRay(camera.position,impactDirection(),reach,pad);
}
function impactPunch(){
  const s=impact,d=impactDirection();
  s.combo=s.chain>0?(s.combo%3)+1:1;
  s.hand=s.combo%2;
  s.swing=.31;s.cooldown=.30;s.chain=.99;
  streetSound('swipe',s.hand?.18:-.18,.92);
  const hit=impactAim(2.32,.265);
  if(!hit)return;
  s.kick=.24;
  if(hit.person){
    impactHit(hit.person,d,s.combo===3?2:1,hit.point);
    impactMessage(hit.person.impactPose.hp?['','Jab','Cross','Hook'][s.combo]+'  ×'+s.combo:'Knockdown');
  } else {
    impactChips(hit.point,false,6);
    soundAt('punch',hit.point,.95,1.15);
    if(impactStructure(hit.item))return;
    const b=impactLift(hit);
    if(!b)return;
    if(b.name==='Drum')return impactExplode(hit.point,{body:b},.78);
    impactHurl(b,d,7);
  }
}
function impactGrab(){
  const s=impact;
  if(s.held)return impactThrow();
  if(s.cooldown>0 && s.bodies.some(b=>b.thrown && b.age<.12))return;
  const hit=impactAim(8,.08);
  if(!hit || hit.person)return impactMessage(hit?'Use fists up close':'Aim at an object within 8 m');
  const b=impactLift(hit);
  if(!b)return;
  b.facing=b.body.rotation.y+player.yaw;
  s.held=b;
  b.rest=false;s.swing=0;
  streetSound('tin',0,.54);
  impactMessage('Picked up  ·  '+b.name);
}
function impactHurl(b,d,speed){
  b.age=0;b.bounces=0;b.rest=false;b.thrown=true;
  b.v.copy(d).multiplyScalar(speed);
  b.v.y+=speed*.14;
  b.spin.set(-5.1,.96,2.66);
}
function impactThrow(drop=false){
  const s=impact,b=s.held;
  if(!b)return;
  s.held=null;
  const d=impactDirection();
  // Give very large throws some clearance before they unfold to full size.
  b.carryScale=Math.min(b.body.scale.x,.243/b.span);
  if(b.span<2.1)b.body.scale.setScalar(1);
  b.body.position.copy(camera.position).addScaledVector(d,.18);
  b.body.position.y-=.08;
  impactHurl(b,d,drop?1.9:clamp(23-b.span*.62,14,23));
  if(drop)b.spin.multiplyScalar(.19);
  s.cooldown=.22;s.kick=.17;
  streetSound('swipe',0,.86,.72);
  impactMessage((drop?'Dropped':'Threw')+'  ·  '+b.name);
}
function impactLaunch(){
  const s=impact,d=impactDirection(), origin=camera.position.clone(), max=155;
  const wall=impactStatic(new T.Ray(origin,d),max);
  const ground=d.y<-.001?(origin.y-.035)/-d.y:Infinity;
  const end=Math.min(max,wall?.distance??max,ground);
  const rocket=s.art.rocket.clone();
  const side=iv(.19,-.14,0).applyQuaternion(camera.quaternion);
  rocket.position.copy(origin).addScaledVector(d,.64).add(side);
  rocket.quaternion.copy(camera.quaternion);
  scene.add(rocket);
  s.rockets.push({origin,d,end,wall:wall && wall.distance<=end?wall:null,rocket,side,travel:0,trail:.45});
  s.cooldown=1.08;s.kick=.84;
  streetSound('launch',.11,.95);
  if(typeof alarmNeighbours==='function')alarmNeighbours(origin.x,origin.z,17);
}
function impactFireTool(){
  if(!impact.active || !overlay.hidden || impact.cooldown>.001)return;
  if(impact.held)impactThrow();
  else if(impact.tool===1)impactPunch();
  else impactLaunch();
  dirty=true;
}
function impactRockets(dt){
  const list=impact.rockets;
  for(let i=list.length-1;i>=0;i--){
    const f=list[i],start=f.origin.clone().addScaledVector(f.d,f.travel);
    let delta=Math.min(47*dt,f.end-f.travel);
    const hit=impactDynamic(new T.Ray(start,f.d),delta,.045);
    f.travel+=hit?hit.distance:delta;
    const p=f.origin.clone().addScaledVector(f.d,f.travel);
    f.rocket.position.copy(p).addScaledVector(f.side,1-clamp(f.travel/f.end,0,1));
    while(f.trail<f.travel){
      if(!reduced)impactCloud(f.origin.clone().addScaledVector(f.d,f.trail).addScaledVector(f.side,1-f.trail/f.end),iv(0,.27,0),.17,.55);
      f.trail+=.63;
    }
    if(!hit && f.travel<f.end-.001)continue;
    f.rocket.removeFromParent();list.splice(i,1);
    impactExplode(p,hit||f.wall);
  }
}
function impactRemove(b){
  const i=impact.bodies.indexOf(b);
  if(i>=0)impact.bodies.splice(i,1);
  impactDispose(b);
}
function impactSmash(b,pos){
  const s=impact;
  if(b.structure){
    const c=b.body.position.clone();
    const root=b.body.children[0],fragments=root.children;
    const pivot=root.position.clone().negate();
    root.position.set(0,0,0);
    // Allow each material layer (glass, tile, timber) to break away at a
    // different speed around the centre of mass. Fragments stay in 3D.
    for(const mesh of fragments){
      mesh.geometry.translate(-pivot.x,-pivot.y,-pivot.z);
      mesh.position.set(0,0,0);
      mesh.userData.fall=iv(Math.random()-.5,Math.random(),Math.random()-.5);
    }
    s.falls.push({body:b.body,fragments,c,size:b.size,age:0});
    s.bodies.splice(s.bodies.indexOf(b),1);
    s.wrecks++;
    impactMessage(b.name+' demolished  ·  '+s.wrecks);
    streetSound('crunch',0,.9,.74);
  }else{
    impactRemove(b);
    impactMessage(b.name+' destroyed');
  }
  impactRubble(iv(pos.x,.05,pos.z),b.structure?1.54:.74);
}
function impactExplode(point,direct,k=1){
  if(typeof alarmNeighbours==='function')alarmNeighbours(point.x,point.z,24*k);
  const s=impact;
  // A parked car or a sign in front of a wall can take the first impact.
  // Check nearby surfaces from the blast, including shots at the ground.
  const b=impactLift(direct,true);
  if(b)impactSmash(b,point);
  let demolished=!!b;
  const centre=point.clone();
  centre.y=Math.max(.75,centre.y);
  const nearby=new Map();
  for(let i=0;i<6;i++){
    const a=i*PI/3;
    const hit=impactStatic(new T.Ray(centre,iv(Math.sin(a),0,Math.cos(a))),3.2*k);
    if(!hit?.item || hit.item.id.startsWith('prop:'))continue;
    let target=hit.item;
    for(let p=target.parent;p;p=p.parent)if(impactStructure(p))target=p;
    if(!nearby.has(target.id))nearby.set(target.id,hit);
  }
  let count=0;
  for(const hit of nearby.values()){
    const part=impactLift(hit,true);
    if(!part)continue;
    if(part.name==='Drum')part.fuse=.14;
    else if(part.structure || hit.distance<1.8*k){
      impactSmash(part,hit.point);
      demolished=true;
    }
    if(++count>=2)break;
  }
  const cars=[];
  impactFleet((car,x,z,l,w,h,source,name)=>{
    if(centre.distanceToSquared(iv(x,h*.5,z))<(3.7*k)**2)cars.push({car,source,name});
  });
  for(const hit of cars.slice(0,3)){
    impactSmash(impactLift(hit),point);
    demolished=true;
  }
  const r=6.4*k;
  for(const m of crowd.drawMembers||[]){
    if(!m.on || m.kind==='child' || m.data[0]<1.45)continue;
    const p=m.impactPose||m;
    const v=iv(p.x,(p.y||0)+1,p.z).sub(point);
    if(m!==direct?.person&&v.length()>r)continue;
    impactHit(m,v.normalize(),3,undefined,true);
  }
  for(const entry of s.props){
    if(impactMissing(entry.part) || entry.point.distanceTo(point)>r*.71)continue;
    const detached=impactLift({item:entry.part,mesh:entry.group.children[0]});
    if(!detached)continue;
    if(entry.part.name==='Drum')detached.fuse=.09+Math.random()*.21;
  }
  for(const other of s.bodies){
    if(other===s.held || other.rubble && other.age<.08)continue;
    const v=other.body.position.clone().sub(point), dist=v.length();
    if(dist>r)continue;
    if(other.name==='Drum'){other.fuse??=.15;continue}
    v.y=Math.max(1,Math.abs(v.y));
    impactHurl(other,v.normalize(),(1-dist/r)*11+3);
    other.thrown=false;
  }
  impactFire(point,k);
  if(!demolished)impactMessage('Blast');
}
function impactCollapse(dt){
  const falls=impact.falls;
  for(let i=falls.length-1;i>=0;i--){
    const f=falls[i],k=clamp((f.age+=dt)/1.26,0,1), ease=k*k;
    const scale=Math.min(3,f.size.y*.19);
    for(const mesh of f.fragments){
      const v=mesh.userData.fall, t=ease*(1+v.y*.48);
      mesh.position.copy(v).multiplyScalar(scale*t);
      mesh.position.y=-f.size.y*t;
      mesh.rotation.set(v.z*t*.47,v.x*t*.26,v.x*t*.47);
    }
    if(k>=1) {
      const floor=iv(f.c.x,.08,f.c.z);
      impactDispose(f.body);
      falls.splice(i,1);
      impactRubble(floor,1.65);
      impactMark(floor,false,Math.min(13,f.size.x));
      for(let j=0;j<7;j++){
        const a=j*PI*2/7;
        impactCloud(floor.clone().add(iv(Math.sin(a)*f.size.x*.35,.2,Math.cos(a)*f.size.z*.35)),
          iv(Math.sin(a)*1.2,1.3,Math.cos(a)*1.2),2.6,2);
      }
      soundAt('crunch',floor,1.5,.82);
      impactChanged();
    }
  }
}
function impactMoveBodies(dt) {
  const s=impact;
  for(const b of [...s.bodies]){
    if(s.held===b || !b.body.parent)continue;
    const o=b.body;
    if(b.fuse!=null && (b.fuse-=dt)<=0){
      impactExplode(o.position.clone(),{body:b},.72);
      continue;
    }
    if(b.rest)continue;
    b.age+=dt;
    if(b.carryScale!=null && b.span>=2.1){
      const t=T.MathUtils.smoothstep(b.age,0,Math.min(1.1,b.span*.046));
      o.scale.setScalar(T.MathUtils.lerp(b.carryScale,1,t));
      if(t>=1)b.carryScale=null;
    }
    const p=o.position,vel=b.v;
    const delta=vel.clone().multiplyScalar(dt);
    delta.y-=.5*13*dt*dt;
    vel.y-=13*dt;
    const len=delta.length();
    const dir=delta.clone().normalize();
    const hit=b.thrown && len>.001?impactRay(p,dir,len+Math.min(.18,b.r),Math.min(.27,b.r),b):null;
    if(hit) {
      const speed=vel.length();
      if(hit.person && !b.structure && b.name!=='Drum')impactHit(hit.person,dir,speed>10?3:1,hit.point);
      if(b.name==='Drum'&&speed>5){
        impactRemove(b);impactExplode(hit.point,hit,.82);continue;
      }
      if(b.structure && speed>8){
        impactSmash(b,hit.point);
        impactExplode(hit.point,hit,.88);continue;
      }
      if(hit.body?.name==='Drum')hit.body.fuse=.06;
      else if(hit.item?.name==='Drum')impactExplode(hit.point,hit,.74);
      else if(hit.body && !hit.body.fuse)impactHurl(hit.body,dir,speed*.53);
      else if(speed>8 && (hit.node || hit.item && !impactStructure(hit.item))){
        const struck=impactLift(hit);
        if(struck)impactHurl(struck,dir,speed*.47);
      }
      if(!hit.person)impactChips(hit.point,false,5);
      p.addScaledVector(dir,Math.max(0,hit.distance-.22));
      vel.multiplyScalar(-.22);vel.y=1.1;
      b.thrown=false;
      soundAt('tin',p,.7,.85);
    }else p.add(delta);
    o.rotation.x+=b.spin.x*dt;o.rotation.y+=b.spin.y*dt;o.rotation.z+=b.spin.z*dt;
    const ground=templeWay(p.x,p.z)?.041:.006;
    if(p.y<ground+b.r && vel.y<0){
      if(b.name==='Drum'&&vel.length()>5){impactExplode(p.clone(),{body:b},.77);continue}
      if(b.structure){impactSmash(b,p.clone());continue}
      p.y=ground+b.r;
      if(vel.y< -2 && !b.rubble)soundAt('tin',p,.68,.7);
      vel.y*=-.32;vel.x*=.59;vel.z*=.59;b.spin.multiplyScalar(.57);
      b.bounces=(b.bounces||0)+1;
      b.thrown=false;
      if(vel.y<.72 || b.bounces>4){
        b.rest=true;
        const min=new T.Box3().setFromObject(o).min.y;
        p.y+=ground-min;
      }
    }
    if(b.age>14 && !b.rest)impactRemove(b);
  }
  while(s.bodies.length>60){
    const b=s.bodies.find(b=>b!==s.held && b.rubble)||s.bodies.find(b=>b!==s.held);
    impactRemove(b);
  }
}
