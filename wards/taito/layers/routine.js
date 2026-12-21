// A busy half of a bench is unavailable from either approach. Crowd
// positions are at the feet, about half a metre ahead of seated hips.
function benchFree(o,u) {
  if(typeof crowd==='undefined') return true;
  for(const m of crowd.members) {
    if(!m.on || m.pose!==3 || Math.abs(m.x-o.x)>2 || Math.abs(m.z-o.z)>2) continue;
    const [across,forward]=relativeTo(o,m.x,m.z);
    if(Math.abs(forward)<.96 && Math.abs(across-u)<.61) return false;
  }
  return true;
}
function benchSpot(o,aim) {
  const u=clamp(aim,-.76,.76);
  if ((!o.divider && o.top<=.62) || Math.abs(u)>=.32) return u;
  const preferred=u<-.001 ? -.46 : .46;
  return benchFree(o,preferred) ? preferred : -preferred;
}
function sitAt(o,u,side) {
  streetObjects.seat = { o,u,side,amount:0,goal:1,y:o.top+.76,
    x:o.x+o.c*u-o.s*side*.09,z:o.z+o.s*u+o.c*side*.09,
    yaw:Math.atan2(-o.s*side,-o.c*side),fromYaw:player.yaw,fromPitch:player.pitch };
}
function recycleTarget() {
  let nearest=1.7, target=null;
  for(const bin of streetObjects.bins) {
    const dx=bin.x-player.x, dz=bin.z-player.z;
    const dist=Math.hypot(dx,dz);
    if(!dist || dist>=nearest || player.pitch>.06 ||
       (dx*Math.sin(player.yaw)-dz*Math.cos(player.yaw))/dist<.84) continue;
    if(!streetReach(dx/dist,dz/dist,dist-.38)) continue;
    nearest=dist;
    target={kind:'recycle',action:'Recycle can',o:bin};
  }
  return target;
}
function recycleCan(bin) {
  const d=streetObjects.drink;
  d.bin=bin;
  d.state='recycle';
  d.t=0;
  d.from=d.can.position.clone();
  d.rotation=d.can.quaternion.clone();
}
function recyclingPose(d) {
  const k=T.MathUtils.smoothstep(d.t,0,.5);
  d.can.position.copy(d.from).lerp(new T.Vector3(d.bin.x,1.02,d.bin.z),k);
  d.can.position.y+=Math.sin(PI*k)*.11;
  d.can.quaternion.copy(d.rotation).slerp(new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),-player.yaw),k);
  if(d.t<.5) holdDrink(d,1);
  else {
    if(d.grip) { releaseDrink(d.grip); d.grip=null; }
    d.can.position.y-=4.905*(d.t-.5)**2;
  }
}
// Share one save with the standing position. A cancelled sit or purchase
// doesn't get replayed, and the post-sip state can never refill on reload.
function saveStreet() {
  const {drink:d,seat}=streetObjects;
  const out={version:1,recipes:grill.recipes,finish:grill.finish,marks:samples.marks.slice()};
  out.chimes=[chimes.round,chimes.tune];
  if(typeof market!=='undefined') out.marketPhase=market.elapsed%240;
  if(d && !d.box && ['raise','held','sip','empty','recycle'].includes(d.state)) {
    const empty = d.state==='empty' || d.state==='recycle' ||
      d.state==='raise' && d.resume==='empty' || d.state==='sip' && d.t>=.86;
    out.can=[d.flavor,empty];
  }
  if(seat?.goal) out.bench=[seat.o.x,seat.o.z,seat.u,seat.side];
  return out;
}
function restoreShops(record) {
  if(record?.version!==1) return;
  restoreMarks(record.marks);
  if(Array.isArray(record.chimes)) {
    const [round,tune]=record.chimes;
    if(Number.isInteger(round) && round>=0 && round<=3) {
      chimes.round=round;
      chimes.tune=round===3 && typeof tune==='string' && /^[123]{3}$/.test(tune) ? tune : '';
    }
  }
  if(Number.isInteger(record.recipes) && record.recipes>=0 && record.recipes<8) grill.recipes=record.recipes;
  if(record.recipes===7 && ['ren','jun'].includes(record.finish)) grill.finish=record.finish;
}
function restoreStreet(record) {
  if(record?.version!==1) return;
  restoreShops(record);
  const {can,bench}=record;
  if(!streetObjects.drink && !teaTrip.item?.grip && Array.isArray(can) &&
     Number.isInteger(can[0]) && can[0]>=0 && can[0]<drinkTypes.length && typeof can[1]==='boolean') {
    streetObjects.drink={...makeDrink(can[0]),state:can[1]?'empty':'held',t:0,close:0,inspect:false,grip:drinkGrip()};
  }
  if(Array.isArray(bench) && bench.length===4 && bench.every(Number.isFinite)) {
    const [x,z,u,side]=bench;
    const o=streetObjects.benches.find(o=>Math.hypot(x-o.x,z-o.z)<.02);
    if(!o || Math.abs(u)>.76 || Math.abs(side)!==1 || !benchFree(o,u)) return;
    const [across,depth]=relativeTo(o,player.x,player.z);
    if(Math.abs(across)>o.length/2+.18 || side*depth<.3 || Math.hypot(depth,across-u)>2.45) return;
    sitAt(o,u,side);
    streetObjects.seat.amount=1;
  }
}
