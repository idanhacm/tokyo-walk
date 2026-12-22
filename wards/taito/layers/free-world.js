// Use the ward's instanced people and bicycle materials. Local figures are
// render-only, never part of the collision list or their own bell targets.
const followView={third:true,shown:false,speed:0};
function localFigure(colour,id) {
  return {data:peopleRemoteLook(colour,id),agent:{state:0,frame:0x218579},
    on:true,phase:0,speed:0,pose:0,hy:0,param:0};
}
function streetCast() {
  const list=followView.cast??=[];
  list.length=0;
  for(const m of crowd.drawMembers)list.push(m);
  if(followView.shown) {
    const m=followView.person??=localFigure(0xc45328,'Taito-8');
    const r=sprint.active?sprint.run:null;
    const cycle=r && sprint.kit.bike;
    m.x=cycle?cycle.position.x:player.x;
    m.z=cycle?cycle.position.z:player.z;
    if(cycle)m.agent.frame=cycle.userData.frameColour??0xe24e29;
    m.h=r ? r.free ? r.heading : sprint.heading+Math.atan2(r.lateral,Math.max(4,r.speed))*.55 : player.yaw;
    m.speed=r?Math.abs(r.speed):followView.speed;
    m.phase=(r?(r.roll??r.m)/(4*PI*peopleBikeGeometry.wheel):stride/(2*PI))%1;
    Object.assign(m.agent,{bike:!!r,v:m.speed,lean:r?r.lateral*.05:0});
    list.push(m);
  }
  if(typeof folio==='object' && folio.near)list.push(folio.person);
  if(typeof lanternLift==='object' && lanternLift.near)list.push(lanternLift.person);
  if(typeof ramen==='object' && ramen.active)list.push(ramen.active.cook,ramen.active.guest);
  if(typeof homeCast==='function')homeCast(list);
  return list;
}
function switchView(){
  followView.third=!followView.third;
  hint(followView.third?'Follow camera':'First person');
  view.focus();
  dirty=true;
}
function followCamera(){
  const r=sprint.active?sprint.run:null;
  if(sprint.kit){
    const bike=sprint.kit.bike;
    bike.visible=!r?.car;
    for(const part of bike.children)part.visible=true;
  }
  if((typeof ramen==='object' && ramen.active && !r) || (!followView.third && !r?.car) || impact.active ||
     streetObjects.seat || streetObjects.drink || samples.held || doorPull ||
     teaTrip.item?.owner==='held' || teaTrip.item?.transfer || fieldBook.raised ||
     market.talking || prints.active || postcards.current>=0 || riverFan.show ||
     (!r && ((typeof liftTarget==='function' && liftTarget()) || insideHome(player.x,player.z,.55) ||
       (folio.near && (player.pitch<-.46 || Math.hypot(player.x-folio.board.x,player.z-folio.board.z)<3.4)))))return;
  const {pitch,x,z}=player,yaw=player.yaw+(r?.backing?PI:0),sx=Math.sin(yaw),sz=-Math.cos(yaw);
  if(r?.backing)camera.rotation.y=-yaw;
  // Narrow fields of view need more room to keep both feet in shot.
  const target=(r?.car ? 6.8 : r ? 4.62 : 4.35)*clamp(51/camera.fov,1,1.3);
  // A shared path test also catches the frames of open doors. Fall back
  // to eye height inside narrow spaces instead of looking through walls.
  let d=0;
  for(let i=1;i<=20;i++){
    const step=i*target/20;
    if(!clear(x-sx*step,z-sz*step,.14))break;
    d=step;
  }
  if(r?.car)d=Math.max(4.25,d);
  else if(r && !r.free)d=target;
  else if(d<(r?2.1:1.65))return;
  const angle=clamp(pitch+(r?.car ? .1 : r ? .14 : 0),-.85,.52);
  camera.position.set(x-sx*d,Math.max(.45,1.72+d*(.23-Math.tan(angle))),z-sz*d);
  camera.rotation.x=angle-(r?.car?.piloted ? .316 : .258);
  // With ambient motion paused, the player still drives. Upload once
  // here only if the traffic tick hasn't already drawn this pose.
  if(r?.pilot && (traffic.pilotDirty || traffic.night.value!==(mode===2?1:mode===1?.45:0))){
    trafficFrustum();
    trafficDraw();
  }
  followView.shown=!r?.car;
  if(r && !r.car){
    // Keep the wrapped flowers attached to the same basket. The body
    // pass draws the bike itself, so hide the duplicate and the gloves.
    for(const part of sprint.kit.bike.children)part.visible=part.name==='bouquet';
  }
}
