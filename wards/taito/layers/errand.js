// A wrapped tea tin travels from the tasting counter to the fan seller.
// Both trays are real contact points in the shops' local coordinate frames.
// Only settled ownership is saved. Reloading during a transfer keeps the
// last owner, so there is always exactly one tin.
const teaTrip = { home: null, destination: null, item: null, pin: null };
const teaSave = 'tokyo-walk:taito:tea';
// Keep the last settled owner during the reach. A reload cannot duplicate
// either the parcel or the invitation. The old standalone key is read only.
function newTeaJob(stage='new') {
  return {stage,route:'lane',wet:0,cart:22,day:null,read:false,fans:0,chosen:0};
}
function teaOwner(stage) {
  if(stage==='carry') return 'held';
  if(['invited','soaked','paper','mended','closed','shared'].includes(stage)) return 'destination';
  return 'home';
}
function readTeaJob(record) {
  if(record?.version===2) {
    const j=record.tea;
    if(!j || !['new','later','declined','accepted','paused','carry','invited','soaked','paper','mended','closed','shared'].includes(j.stage)
       || j.owner!==teaOwner(j.stage) || !['lane','eaves'].includes(j.route)
       || !Number.isFinite(j.wet) || j.wet<0 || j.wet>1 || !Number.isFinite(j.cart) || j.cart<0 || j.cart>22
       || (j.owner==='destination' && (!Number.isSafeInteger(j.day) || j.day<0 ||
           (j.wet===1)!==['soaked','paper','closed'].includes(j.stage)))) return newTeaJob();
    const crossing=Number.isFinite(j.crossing) && j.crossing>=77.5 && j.crossing<=84.5?j.crossing:null;
    const earned=j.stage==='shared'?1:j.stage==='mended'?2:0;
    const fans=earned|(Number.isInteger(j.fans)&&j.fans>=0&&j.fans<=3?j.fans:0);
    const chosen=[1,2].includes(j.chosen)&&(j.chosen&fans)?j.chosen:earned||(fans&1)||fans;
    return {stage:j.stage,fans,chosen,route:j.route,wet:j.wet,cart:j.cart,crossing,day:j.owner==='destination'?j.day:null,read:j.read===true};
  }
  try {
    const old=JSON.parse(localStorage.getItem(teaSave));
    if(old?.version===1 && old.owner==='held') return newTeaJob('carry');
    if(old?.version===1 && old.owner==='destination') return {...newTeaJob('invited'),day:teaDay()};
  } catch {}
  return newTeaJob();
}
function teaCheckpoint() {
  if(typeof savePlace==='function') savePlace();
  dirty=true;
}
function teaTray(place, x, z, y, angle) {
  if (teaTrip[place]) throw Error('Duplicate tea tray ' + place);
  const o = teaTrip[place] = { ...streetObject(x,z,angle), y: y + .012 };
  box(x,y,z,.26,.012,.23,0x522216);
  for (const side of [-1,1]) box(x+side*.122,y+.012,z,.012,.009,.23,0xb27e36);
  if (!teaTrip.home || !teaTrip.destination || teaTrip.item) return;
  teaTrip.job=readTeaJob(savedPlace()?.scene);
  const owner=teaOwner(teaTrip.job.stage);
  const tin = new T.Group();
  const brass = new T.MeshStandardMaterial({ color: 0xb28c49, metalness: .76, roughness: .28 });
  const paper = paint(512, 256, (ctx,w,h) => {
    ctx.fillStyle = '#133c35';
    ctx.fillRect(0,0,w,h);
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = '#baac70';
    for (let j=0; j<9; j++) for (let i=-1; i<9; i++)
      for (const r of [10,17,24,31]) {
        ctx.beginPath();
        ctx.arc(i*64+(j%2)*32, j*32, r, Math.PI, 2*Math.PI);
        ctx.stroke();
      }
    ctx.textAlign = 'center';
    for (const x of [128,384]) {
      ctx.fillStyle = '#fff0cf';
      ctx.fillRect(x-54,0,108,h);
      ctx.fillStyle = '#253b2f';
      ctx.font = 'bold 66px ' + font;
      ctx.fillText('煎',x,86);
      ctx.fillText('茶',x,161);
      ctx.font = 'bold 16px sans-serif';
      ctx.fillText('SENCHA',x,196);
      ctx.fillStyle = '#af3626';
      ctx.fillRect(x-14,208,28,27);
      ctx.fillStyle = '#fff2d6';
      ctx.font = 'bold 22px ' + font;
      ctx.fillText('茶',x,230);
    }
  });
  paper.colorSpace = T.SRGBColorSpace;
  paper.anisotropy = 4;
  const wrap = new T.MeshStandardMaterial({ map:paper, roughness:.72 });
  function part(radius,height,dy,material) {
    const obj = new T.Mesh(new T.CylinderGeometry(radius,radius,height,40,1,material === wrap),material);
    obj.position.y = dy;
    obj.rotation.y = -PI/2;
    obj.receiveShadow = true;
    tin.add(obj);
  }
  part(.0327,.116,0,brass);
  part(.033,.096,-.006,wrap);
  part(.034,.015,.05,brass);
  part(.0336,.003,-.056,brass);
  scene.add(tin);
  const d = teaTrip.item = { can:tin, wrap, owner, t:0, close:0, angle:0, inspect:false, grip:null, transfer:null };
  if (owner === 'held') d.grip = drinkGrip();
  else placeAt(teaTrip[owner],tin,0,teaTrip[owner].y+.058,0);
  tin.visible = owner !== 'held';
  teaTrip.pin=teaPin('Fan stall','Red tray',teaTrip.destination);
  teaTrip.start=teaPin('Tea shop','Tasting cups',teaTrip.home);
  teaPaperLook();
}
// Keep the note on the red tray usable after earning a fan. The sunset
// sample sits to its left. Both endings also unlock the rack above it.
function atIsaoFan() {
  const {job, destination:o}=teaTrip;
  if(!o || (job.stage!=='shared' && job.stage!=='mended'))return false;
  if(Math.abs(player.x-o.x)>2.2 || Math.abs(player.z-o.z)>2.2)return false;
  const [u,v]=relativeTo(o,player.x,player.z);
  const angle=player.yaw-Math.atan2(o.s,o.c),c=Math.cos(angle);
  if(v<.16 || v>1.75 || c<.46)return false;
  const d=(v-.035)/c, x=u+d*Math.sin(angle), y=1.664+d*Math.tan(player.pitch);
  if(d>1.9 || x<-.63 || x>.32)return false;
  const sample=job.stage==='shared' && x<-.19 && y>=.86 && y<1.24;
  if(!sample && (y<1.24 || y>1.63))return false;
  return streetReach(Math.sin(player.yaw),-Math.cos(player.yaw),d-.25);
}
function teaTarget() {
  const d = teaTrip.item;
  if (!d || d.transfer) return null;
  if (d.inspect) return { kind:'tea', action:'Lower tea tin' };
  const j=teaTrip.job;
  const canFold=j.stage==='paper' && typeof flight==='object' && flight.book?.birds && (!guide||teaGuiding());
  const places=j.stage==='soaked'||canFold?['destination','stock']:['home','destination'];
  for (const name of places) {
    if (name!=='stock' && d.owner !== name && d.owner !== 'held') continue;
    if (!teaTrip[name]) continue;
    const o = teaTrip[name], dx = o.x-player.x, dz = o.z-player.z, dist = Math.hypot(dx,dz);
    if (dist > 1.65 || dist < .08 || relativeTo(o,player.x,player.z)[1] < .03) continue;
    const dot = (dx*Math.sin(player.yaw)-dz*Math.cos(player.yaw))/dist;
    if (dot < .91 || player.pitch > .09 || player.pitch < -1.3) continue;
    // The last 25 cm are over the counter itself.
    if (!streetReach(dx/dist,dz/dist,dist-.25)) continue;
    if(name==='stock'&&canFold)return {kind:'tea',name,action:'Fold & fly to Isao'};
    const action = name==='stock' ? 'Take fresh paper'
      : j.stage==='paper' ? 'Rewrap tea'
      : j.stage==='invited' && j.read ? 'Join Isao for tea'
      : j.stage==='soaked' ? 'Read smudged note'
      : j.stage==='closed' ? 'Read note'
      : d.owner === 'home' ? 'Take tea to fan stall'
      : d.owner === 'destination' ? 'Read thank-you note'
      : name === 'home' ? 'Set tea back' : 'Deliver tea';
    return { kind:'tea', name, action };
  }
  return null;
}
function useTea(target) {
  const d = teaTrip.item;
  if (d.inspect) return examineTea();
  if (!target.name) return teaJournal();
  if (d.owner === 'destination') {
    const j=teaTrip.job;
    if(target.name==='stock' && j.stage==='paper')return craneStart(true);
    if(target.name==='stock' && j.stage==='soaked') {
      j.stage='paper';
      soundAt('cloth',teaTrip.stock);
      teaFollow();
      hint(teaTarget()?.name==='stock'?'Rin · Fold a crane here, or walk the paper back to Isao.':
        'Paper tucked in your pocket. Return to the red tray.',4400);
    } else if(j.stage==='paper') {
      j.stage='mended';
      j.fans|=2; j.chosen=2;
      j.wet=0;
      teaClearGuide();
      teaPaperLook();
      soundAt('cloth',teaTrip.destination);
      hint(teaMessage(),4800);
    } else if(j.stage==='invited' && j.read) {
      j.stage='shared';
      j.fans|=1; j.chosen=1;
      if(teaTrip.fan) teaTrip.fan.visible=true;
      teaClearGuide();
      soundAt('bell',teaTrip.destination,.55);
      hint(teaMessage(),4800);
    } else {
      j.read=true;
      if(j.stage==='soaked') teaFollow();
      hint(teaMessage(),4800);
    }
    teaCheckpoint();
    return;
  }
  if (!d.grip) d.grip = drinkGrip();
  d.transfer = d.owner === 'held' ? target.name : 'held';
  d.t = 0;
  d.inspect = false;
  d.angle = d.close = 0;
  // Start a pickup by resting the fingers on the stationary parcel.
  positionTea();
}
function settleTea(owner,returnStage='accepted') {
  const d=teaTrip.item, j=teaTrip.job, changed=d.owner!==owner;
  if(changed) {
    if(owner==='held') {
      j.stage='carry';
      if(j.cart===22 && !j.crossing) { j.cart=0; planFreight(); }
      teaTrip.lastCue=null;
      teaTrip.bell=0;
    } else if(owner==='destination') {
      j.stage=j.wet>=1?'soaked':'invited';
      j.day=teaDay();
      j.read=false;
    } else {
      j.stage=returnStage;
      if(returnStage==='declined') { j.wet=0; if(j.cart>=22) j.crossing=null; }
    }
  }
  if(changed && typeof witnessMarket==='function') {
    const event=owner==='held'?'pickup':owner==='destination'?'delivery':'returned';
    const tray=owner==='destination'?teaTrip.destination:teaTrip.home;
    // The tin is passed above a solid waist-high counter. Use the
    // visible person making the handoff, not a ray through the counter.
    if(Math.hypot(tray.x-player.x,tray.z-player.z)<1.86) witnessMarket(event,player);
  }
  d.owner = owner;
  d.transfer = null;
  d.inspect = false;
  d.t = d.close = d.angle = 0;
  if (owner !== 'held') {
    if (d.grip) releaseDrink(d.grip);
    d.grip = null;
    placeAt(teaTrip[owner],d.can,0,teaTrip[owner].y+.058,0);
    if(changed) teaClearGuide();
  }
  d.can.visible=true;
  if(changed && (owner==='held'||j.stage==='soaked')) teaFollow();
  teaPaperLook();
  teaCheckpoint();
}
function teaStep(dt) {
  const d = teaTrip.item;
  if (!d?.grip) return;
  if(!d.transfer) teaGuideStep(dt);
  const delta = clamp(Number(d.inspect) - d.close,-dt*4,dt*4);
  if (delta) { d.close = reduced ? Number(d.inspect) : d.close+delta; dirty = true; }
  if (!d.transfer) return;
  dirty = true;
  const tray = teaTrip[d.owner === 'held' ? d.transfer : d.owner];
  if (Math.hypot(tray.x-player.x,tray.z-player.z)>1.85) return settleTea(d.owner);
  d.t += dt;
  if (!reduced && d.t < .62) return;
  soundAt(d.transfer==='held'?'cloth':'tin',tray);
  settleTea(d.transfer);
  if (d.owner === 'held') {
    teaTrip.lastCue=teaGoal();
    hint(teaDirections());
  } else if (d.owner === 'destination') {
    hint(teaTrip.job.stage==='soaked'?'The ink ran. Read Isao’s note to help.':'Tea delivered · Read Isao’s invitation on the tray.');
  }
}
function examineTea() {
  const d = teaTrip.item;
  if (d?.owner !== 'held' || d.transfer || !overlay.hidden) return false;
  d.inspect = !d.inspect;
  d.angle = 0;
  dirty = true;
  return true;
}
function positionTea() {
  const d = teaTrip.item;
  if (!d?.grip) return;
  const tin = d.can;
  tin.visible = true;
  const close = T.MathUtils.smoothstep(d.close,0,1);
  const dx = Math.min(.15,camera.aspect*.095)*(1-close);
  const sway = reduced ? 0 : bob*(1-close);
  tin.position.set(dx,-.115+.11*close-sway*.5,-.39+.13*close);
  carryPosition(tin);
  tin.quaternion.copy(camera.quaternion);
  tin.rotateX(.17-.15*close);
  tin.rotateY(d.angle*close);
  let grip = 1;
  if (d.transfer) {
    const up = d.transfer === 'held';
    const tray = teaTrip[up ? d.owner : d.transfer];
    const phase = clamp(d.t/.62,0,1);
    const progress = up ? phase : 1-phase;
    grip = progress * .22 / .16;
    const lift = T.MathUtils.smoothstep(progress,.16,1);
    tin.position.lerp(new T.Vector3(tray.x,tray.y+.058,tray.z),1-lift);
    tin.position.y += .085*Math.sin(PI*lift);
    tin.quaternion.slerp(new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),-Math.atan2(tray.s,tray.c)),1-lift);
  }
  holdDrink(d,grip);
}
