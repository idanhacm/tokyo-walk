// A wrapped tea tin travels from the tasting counter to the fan seller.
// Both trays are real contact points in the shops' local coordinate frames.
// Only settled ownership is saved. Reloading during a transfer keeps the
// last owner, so there is always exactly one tin.
const teaTrip = { home: null, destination: null, item: null, pin: null };
const teaSave = 'tokyo-walk:taito:tea';
function readTeaOwner() {
  try {
    const saved = JSON.parse(localStorage.getItem(teaSave));
    if (saved?.version === 1 && ['held','destination'].includes(saved.owner)) return saved.owner;
  } catch {}
  return 'home';
}
function teaTray(place, x, z, y, angle) {
  if (teaTrip[place]) throw Error('Duplicate tea tray ' + place);
  const o = teaTrip[place] = { ...streetObject(x,z,angle), y: y + .012 };
  box(x,y,z,.26,.012,.23,0x522216);
  for (const side of [-1,1]) box(x+side*.122,y+.012,z,.012,.009,.23,0xb27e36);
  if (!teaTrip.home || !teaTrip.destination || teaTrip.item) return;
  const owner = readTeaOwner();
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
  const d = teaTrip.item = { can:tin, owner, t:0, close:0, angle:0, inspect:false, grip:null, transfer:null };
  if (owner === 'held') d.grip = drinkGrip();
  else placeAt(teaTrip[owner],tin,0,teaTrip[owner].y+.058,0);
  tin.visible = owner !== 'held';
  const tray = teaTrip.destination;
  teaTrip.pin = ['Fan stall', 'Nakamise', tray.x-tray.s*1.25, tray.z+tray.c*1.25];
}
function teaTarget() {
  const d = teaTrip.item;
  if (!d || d.transfer) return null;
  if (d.inspect) return { kind:'tea', action:'Lower tea tin' };
  for (const name of ['home','destination']) {
    if (d.owner !== name && d.owner !== 'held') continue;
    const o = teaTrip[name], dx = o.x-player.x, dz = o.z-player.z, dist = Math.hypot(dx,dz);
    if (dist > 1.65 || dist < .08 || relativeTo(o,player.x,player.z)[1] < .03) continue;
    const dot = (dx*Math.sin(player.yaw)-dz*Math.cos(player.yaw))/dist;
    if (dot < .91 || player.pitch > .09 || player.pitch < -1.3) continue;
    // The last 25 cm are over the counter itself.
    if (!streetReach(dx/dist,dz/dist,dist-.25)) continue;
    const action = d.owner === 'home' ? 'Take tea to fan stall'
      : d.owner === 'destination' ? 'Read thank-you note'
      : name === 'home' ? 'Set tea back' : 'Deliver tea';
    return { kind:'tea', name, action };
  }
  return null;
}
function useTea(target) {
  const d = teaTrip.item;
  if (d.inspect) return examineTea();
  if (d.owner === 'destination') {
    hint('“Thank you for bringing the sencha. We’ll brew it at closing time.”');
    return;
  }
  if (!target.name) {
    const [,,x,z] = teaTrip.pin;
    const distance = Math.round(Math.hypot(player.x-x,player.z-z));
    if (!guide) guide = teaTrip.pin;
    hint(distance > 4 ? 'Fan stall · East side of Nakamise · ' + distance + ' m' : 'Face the small red tray at the fan stall.');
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
function settleTea(owner) {
  const d = teaTrip.item;
  if(d.owner!==owner && typeof witnessMarket==='function') {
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
    if (guide === teaTrip.pin) guide = null;
  }
  try { localStorage.setItem(teaSave,JSON.stringify({version:1,owner})); } catch {}
  dirty = true;
}
function teaStep(dt) {
  const d = teaTrip.item;
  if (!d?.grip) return;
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
    if (!guide) guide = teaTrip.pin;
    hint('Take the tea north to the red tray at the fan stall on the right.');
  } else if (d.owner === 'destination') hint('Tea delivered · The fan seller left you a note.');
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
