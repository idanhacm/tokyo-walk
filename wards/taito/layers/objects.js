// Actions in the street. The targets stay in world metres, including at a
// rotated stall. Sector fixtures register once, just like their solid outlines.
const streetObjects = {
  doors: [], benches: [], bins: [], machines: new Map(), seat: null, drink: null,
};
function streetObject(x, z, angle = 0) {
  const [u, v] = world(x, z), a = Math.atan2(frame[3], frame[2]) + angle;
  return { x: u, z: v, c: Math.cos(a), s: Math.sin(a) };
}
function relativeTo(o, x, z) {
  return [(x - o.x) * o.c + (z - o.z) * o.s, (z - o.z) * o.c - (x - o.x) * o.s];
}
function placeAt(o, mesh, x, y, z) {
  mesh.position.set(o.x + o.c * x - o.s * z, y, o.z + o.s * x + o.c * z);
  mesh.rotation.set(0, -Math.atan2(o.s, o.c), 0);
}
function benchSeat(x, z, length, top, divider=false) {
  obstacle(x, z, .65, length);
  streetObjects.benches.push({ ...streetObject(x, z, -PI / 2), length, top, divider });
}
function slidingFront() {
  const door = { ...streetObject(0, .078), open: 0, goal: 0, leaves: [] };
  door.part = partScope?.item;
  streetObjects.doors.push(door);
  glassFront(4.6, 2.36, .078, door);
  box(0, 2.295, .08, 4.63, .075, .145, wood);
  box(0, .038, .08, 4.63, .018, .14, 0x958474);
  for (const side of [-1, 1]) {
    box(side * .937, .05, .045, .058, 2.27, .064, wood);
    obstacle(side * 1.61, .045, 1.4, .08);
    wall(side * 1.61, .95, .045, 1.32, 1.35, white, 'clearPane');
    // Each sash translates in its own track. Geometry uses the current
    // world frame, so the only per-frame transform is a translation.
    const leaf = combine(() => cityPart('Door', () => {
      wall(side * .46, .175, .115, .868, 2.076, white, 'clearPane');
      for (const x of [.025, .895]) box(side * x, .052, .115, .048, 2.243, .048, wood);
      box(side * .46, .054, .115, .88, .125, .048, wood);
      box(side * .46, 2.25, .115, .88, .045, .048, wood);
      box(side * .46, .173, .115, .87, .009, .051, gold);
      // Etched safety band and a pair of pulls, inside and out.
      for (let j = 0; j < 10; j++) wall(side * (.1 + j * .08), 1.36, .119, .033, .016, 0xded6c3);
      for (const z of [.045, .185]) {
        pole(side * .082, .856, z, .014, .389, gold, 8);
        for (const y of [.89, 1.2]) box(side * .082, y, (z + .115) / 2, .029, .026, .076, gold);
      }
    }));
    leaf.cityDoor=door;
    for (const mesh of leaf.children) mesh.castShadow = false;
    door.leaves.push({ side, leaf });
  }
}
function doorBlocks(x, z, radius) {
  for (const o of streetObjects.doors) {
    if (typeof impactMissing === 'function' && impactMissing(o.part)) continue;
    if (Math.abs(x - o.x) > 2.3 || Math.abs(z - o.z) > 2.3) continue;
    if (o.leaves?.some(l=>l.leaf.taken)){
      const [along,across]=relativeTo(o,x,z);
      if(Math.abs(across-.037)<radius+.032 && o.leaves.some(({leaf,side})=>
        !leaf.taken && Math.abs(along-side*(.46+o.open*.91))<.46+radius))return true;
      continue;
    }
    const [u, v] = relativeTo(o, x, z);
    if (Math.abs(v - .037) < radius + .032 &&
        Math.abs(u) + radius >= o.open * .91 && Math.abs(u) < .92 + radius + o.open * .91) return true;
  }
  return false;
}
function doorStep(o, t) {
  if (o.byResident && o.open===1) {
    const nearby=market.people.some(m=>m.on && Math.hypot(m.x-o.x,m.z-o.z)<1.2);
    o.release=nearby?0:(o.release||0)+t;
    if (o.release>1.4) { o.goal=0; o.byResident=false; o.release=0; }
  }
  if (o.open === o.goal) return false;
  if (doorPull?.door === o && doorPull.t < .16) return true;
  const [u, v] = relativeTo(o, player.x, player.z);
  if (!o.goal) {
    const carrying = !!streetObjects.drink?.grip || (typeof teaTrip !== 'undefined' && !!teaTrip.item?.grip);
    if (Math.abs(v - .037) < (carrying ? .62 : .34) && Math.abs(u) < 1.14) o.goal = 1;
    // Test the light curtain only while the leaves are closing. Include
    // walking companions and bikes passing the entrance from either side.
    if (!o.goal && typeof crowd !== 'undefined') for (const m of crowd.drawMembers || crowd.members) {
      if (!m.on || Math.abs(m.x-o.x)>2 || Math.abs(m.z-o.z)>2) continue;
      const [along,across] = relativeTo(o,m.x,m.z);
      if (Math.abs(along)<1.17 && Math.abs(across-.037)<(m.agent?.bike ? .83 : .36)) {
        o.goal = 1;
        break;
      }
    }
  }
  const delta = o.goal - o.open;
  // Limit the speed in the middle, ease into the end stops.
  const speed = Math.min(1.55, Math.sqrt(9 * Math.abs(delta)));
  glazing.view = null;
  glazing.revision++;
  o.open += Math.sign(delta) * Math.min(Math.abs(delta), reduced ? 1 : speed * t);
  for (const { side, leaf } of o.leaves)
    leaf.position.set(o.c * side * .91 * o.open, 0, o.s * side * .91 * o.open);
  return true;
}
function registerMachine(x, z, width = .936, glassZ) {
  const o = { ...streetObject(x, z), width };
  const id = hash(o.x, o.z);
  if (!streetObjects.machines.has(id)) streetObjects.machines.set(id, []);
  const bucket = streetObjects.machines.get(id);
  // The street detail pass may rebuild a sector after a walk away and back.
  const existing=bucket.find(m=>Math.hypot(m.x-o.x,m.z-o.z)<.01);
  if(existing) return existing;
  bucket.push(o);
  if (glassZ !== undefined) glassFront(width, 1.74, glassZ);
  return o;
}
function nearMachine(o) {
  const [u, v] = relativeTo(o, player.x, player.z);
  return v > .05 && v < 1.8 && Math.abs(u) < .97;
}
function streetReach(fx,fz,distance) {
  for (let s=.1; s<distance; s+=.09)
    if (!clear(player.x+fx*s,player.z+fz*s,.01)) return false;
  return true;
}
function streetTarget() {
  if (typeof sprint !== 'undefined' && sprint.active) return null;
  const { seat, drink, doors, benches, machines } = streetObjects;
  if (!overlay.hidden) return null;
  if (typeof market!=='undefined' && market.talking) return residentTarget();
  if (typeof fieldBook!=='undefined' && fieldBook.raised) return birdTarget();
  if (samples.held) return {kind:'sample', action:sampleAction(samples.held)};
  const parcel = typeof teaTrip === 'undefined' ? null : teaTrip.item;
  if (seat && !seat.goal || parcel?.transfer) return null;
  const sip = drink?.state === 'held', empty = drink?.state === 'empty';
  const carry = parcel?.owner === 'held';
  if (parcel?.inspect) return teaTarget();
  if (drink?.inspect) return { kind:'drink', action:drink.box ? 'Lower carton' : 'Lower can' };
  if (drink && !sip && !empty && drink.state !== 'tray') return null;
  if (drink?.box) return { kind:'drop',action:'Drop carton' };
  if (seat) return sip ? { kind:'drink', action:'Open & drink' } : { action:'Stand up' };
  if (empty) {
    const bin=recycleTarget();
    if(bin) return bin;
  }
  if (!drink && !carry) {
    if(typeof kinakoTarget==='function'){
      const t=kinakoTarget();
      if(t)return t;
    }
    if(typeof ramenTarget==='function'){
      const t=ramenTarget();
      if(t)return t;
    }
    if(typeof folioTarget==='function'){
      const art=folioTarget();
      if(art)return art;
    }
    if(typeof parkedBikeTarget==='function') {
      const bike=parkedBikeTarget();
      if(bike) return bike;
    }
    if(typeof neighbourTarget==='function'){
      const neighbour=neighbourTarget();
      if(neighbour)return neighbour;
    }
    if(typeof liftTarget==='function'){
      const t=liftTarget();
      if(t)return t;
    }
    if(typeof kerbTarget==='function'){
      const t=kerbTarget();
      if(t)return t;
    }
    const chime=typeof riverChimeTarget==='function' && riverChimeTarget();
    if(chime)return chime;
    const pickup=looseTarget();
    if (pickup) return pickup;
  }
  // Looking straight at the kettle reads it. Looking down at the
  // parcel reaches for it. Neither action should start a conversation.
  const reading=typeof nearInspectable==='function' && nearInspectable();
  if(!drink && reading && player.pitch>-.16) return null;
  if (!drink && !carry) {
    const exhibit=typeof exhibitTarget==='function' && exhibitTarget();
    if(exhibit) return exhibit;
    const shot=printTarget();
    if(shot) return shot;
    const bell=chimeTarget();
    if(bell) return bell;
  }
  if (!drink && parcel) {
    if (parcel.owner==='destination' && typeof fanOpen==='function' && atIsaoFan())
      return {kind:'fan', action:'Play Isao’s fan'};
    const target = teaTarget();
    if (target) return target;
  }
  if (!drink && !carry) {
    if (grillInReach()) return {kind:'grill', action:grillAction()};
    const bouquet=typeof flowerTarget==='function' && flowerTarget();
    if(bouquet) return bouquet;
    const sample=sampleTarget();
    if (sample) return sample;
  }
  const { x, z, yaw, pitch } = player, fx = Math.sin(yaw), fz = -Math.cos(yaw);
  let best = 2.3, choice = null;
  function consider(o, kind) {
    if (Math.abs(x - o.x) > 2.5 || Math.abs(z - o.z) > 2.5) return;
    const [u, v] = relativeTo(o, x, z), facing = fx * o.s - fz * o.c;
    if (Math.abs(facing) < .22 || v * facing <= 0) return;
    const d = v / facing, aim = u + (fx * o.c + fz * o.s) * d;
    if (d >= best || d < .045) return;
    const y = 1.664 + d * Math.tan(pitch);
    let action, flavor;
    if (kind === 'door') {
      if (Math.abs(aim) > 1.06 || y > 2.6 || y < -.25) return;
      if (o.goal && Math.abs(v - .037) < .34 && Math.abs(u) < 1.14) return;
      action = o.goal ? 'Close door' : 'Slide door open';
    } else if (kind === 'bench') {
      if (Math.abs(aim) > o.length / 2 || Math.abs(u) > o.length / 2 + .18 || y > 1.92 || y < -.4) return;
      if (!benchFree(o,benchSpot(o,aim))) return;
      action = 'Sit down';
    } else {
      if (!nearMachine(o) || Math.abs(aim) > .53 || y > 2.12 || y < -.08) return;
      flavor = clamp(Math.floor((aim / o.width + .5) * 8), 0, 7) % 4;
      action = drink ? 'Take drink' : 'Dispense ' + drinkTypes[flavor][0];
    }
    // Test the approach at ankle height, stopping before the fixture itself.
    // This rules out prompts through neighbouring walls or a closed sash.
    const end = (kind === 'bench' ? .37 : .11) / Math.abs(facing);
    if (!streetReach(fx,fz,d-end)) return;
    best = d;
    choice = { action, o, kind, flavor, u, v, aim };
  }
  if (drink?.state === 'tray') {
    consider(drink.machine, 'tray');
    return choice;
  }
  for (const o of doors) consider(o, 'door');
  if (!choice && !carry && (!drink || sip) && typeof benchVisitor==='function') {
    const visitor=benchVisitor();
    if(visitor) return visitor;
  }
  for (const o of benches) consider(o, 'bench');
  if (!reading && !choice && typeof residentTarget==='function') {
    const talk=residentTarget();
    if (talk) return talk;
  }
  if (sip || empty) return choice || { kind:'drink', action:sip ? 'Open & drink' : 'Put can away' };
  if (carry) return choice || { kind:'tea', action:'Tea route' };
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++)
    for (const o of machines.get(hash(x + i * 16, z + j * 16)) || []) consider(o, 'machine');
  if(!choice && !reading && typeof birdTarget==='function') return birdTarget();
  return choice;
}
function promptStreet() {
  const button = $('useObject'), target = streetTarget();
  button.hidden = !target;
  const examine = $('examineDrink');
  const item = streetObjects.drink || (typeof teaTrip === 'undefined' ? null : teaTrip.item);
  examine.hidden = !target || target.kind==='talk' || !(item?.state === 'held' || item?.owner === 'held') || item.inspect;
  $('dropItem').hidden = target?.kind==='talk' || !droppingAllowed() || !!item?.box;
  $('cancelCarry').hidden = !target || target.kind==='talk' || item?.owner !== 'held' || item.inspect || !!streetObjects.seat;
  $('streetActions').hidden = !target;
  $('streetActions').toggleAttribute?.('data-vehicle',['borrow','bike','car'].includes(target?.kind));
  $('streetActions').toggleAttribute?.('data-print',target?.kind==='folio' || target?.kind==='ramen' || target?.kind==='kinako' || target?.kind==='houseTea' || target?.kind==='flowers' || target?.kind==='gift' || target?.kind==='print' || target?.kind==='bird' || target?.kind==='exhibit' || (target?.kind==='visitor' && !item?.state));
  if (target && button.lastChild.textContent !== target.action) button.lastChild.textContent = target.action;
}
function useStreet() {
  const target = streetTarget();
  if (!target) return false;
  const { kind, o, aim, v, flavor } = target;
  endPull();
  if (kind === 'kinako') { kinakoUse(target); return true; }
  if (kind === 'ramen') { ramenUse(target); return true; }
  if (kind === 'lift') { liftTalk(); return true; }
  if (kind === 'folio') { useFolio(target); return true; }
  if (kind === 'flowers') { wrapFlowers(target.color); return true; }
  if (kind === 'gift') { giveFlowers(target.person); return true; }
  if (kind === 'visitor') { visitBench(target.person); return true; }
  if (kind === 'exhibit') { hangBird(target.i); return true; }
  if (kind === 'bird') { useBird(target); return true; }
  if (kind === 'houseTea') { shareHomeTea(o,target.i); return true; }
  if (kind === 'neighbour') { greetNeighbour(o); return true; }
  if (kind === 'car') { driveFrom(o); return true; }
  if (kind === 'borrow') { borrowCycle(o); return true; }
  if (kind === 'bike') { bikeMount(true); return true; }
  if (kind === 'print') { usePrint(target); return true; }
  if (kind === 'chime') { useChime(target.note); return true; }
  if (kind === 'riverChime') { ringChimes(o); return true; }
  if (kind === 'fan') { fanOpen(); return true; }
  if (kind === 'finish') { chooseFinish(target.person); return true; }
  if (kind === 'grill') { useGrill(); return true; }
  if (kind === 'sample') { sampleTake(o); return true; }
  if (kind === 'talk') { talkTo(target.person); return true; }
  if (kind === 'recycle') { recycleCan(o); dirty=true; return true; }
  if (kind === 'pickup') { recoverItem(target.d); dirty=true; return true; }
  if (kind === 'drop') return dropCarried();
  if (kind === 'tea') { useTea(target); dirty = true; return true; }
  if (kind === 'door') {
    o.byResident=false;
    takePull(o,target.u,v);
    o.goal = 1 - o.goal;
    if (!reduced) soundAt('track',o);
  } else if (kind === 'bench') {
    sitAt(o,benchSpot(o,aim),Math.sign(v));
  } else if (kind === 'machine') dispense(o, flavor, aim);
  else if (kind !== 'drink' && streetObjects.seat) streetObjects.seat.goal = 0;
  else if (streetObjects.drink?.inspect) examineDrink();
  else advanceDrink();
  dirty = true;
  return true;
}
function cancelStreet(travel = false, carry = false) {
  if(typeof benchBreak!=='undefined') benchBreak.guest=null;
  if(typeof birdLens==='function') birdLens(false);
  chimeReset();
  grillReset();
  sampleReset();
  endPull();
  const a = streetObjects;
  if (typeof market!=='undefined' && market.talking) {
    endConversation();
    if(!travel) return;
  }
  if (a.seat) {
    if (travel) a.seat = null;
    else a.seat.goal = 0;
  }
  if (typeof teaTrip !== 'undefined' && teaTrip.item?.grip) {
    const item = teaTrip.item;
    if (item.transfer) settleTea(item.owner);
    else if (item.inspect || travel) { item.inspect = false; item.close = 0; }
    else if (!a.seat) { settleTea('home','paused'); hint('Tea returned to Nami. Resume from the map.'); }
  }
  if (a.seat && !travel) { dirty = true; return; }
  if (carry && a.drink && !a.drink.box && saveStreet().can) {
    const d=a.drink;
    d.state=saveStreet().can[1] ? 'empty' : 'held';
    d.t=d.close=d.angle=0;
    d.inspect=false;
    if (!d.grip) d.grip=drinkGrip();
  } else if (a.drink?.state==='recycle' && !travel) {
    a.drink.state='empty';
    if(!a.drink.grip) a.drink.grip=drinkGrip();
  } else if (a.drink?.inspect && !travel) examineDrink();
  else if (a.drink) removeDrink();
  if (travel) for (const o of a.doors) {
    o.goal = 0;
    doorStep(o, 1);
  }
  $('streetActions').hidden = $('useObject').hidden = true;
  dirty = true;
}
function streetStep(t) {
  chimeStep(t);
  grillStep(t);
  sampleStep(t);
  pullStep(t);
  looseStep(t);
  const a = streetObjects, seat = a.seat;
  for (const o of a.doors) if (doorStep(o, t)) {
    dirty = true;
    if (o.open === o.goal) {
      soundAt('stop',o);
      if(o.goal) shopBell(o);
    }
  }
  if (seat && (!seat.goal || seat.amount < 1)) {
    seat.amount = clamp(seat.amount + (seat.goal ? 1 : -1) * (reduced ? 1 : t * 1.9), 0, 1);
    if (seat.goal) {
      const diff = seat.yaw - seat.fromYaw, k = seat.amount ** 2 * (3 - 2 * seat.amount);
      player.yaw = seat.fromYaw + k * Math.atan2(Math.sin(diff), Math.cos(diff));
      player.pitch = seat.fromPitch * (1 - k);
    }
    if (!seat.goal && !seat.amount) a.seat = null;
    dirty = true;
  }
  if (a.drink) drinkStep(t);
  if (typeof teaStep === 'function') teaStep(t);
  if (typeof freightStep === 'function') freightStep(t);
}
function streetCamera() {
  samplePose();
  positionPull();
  const seat = streetObjects.seat;
  if (seat) {
    const k = seat.amount ** 2 * (3 - 2 * seat.amount);
    camera.position.lerp(seat, k);
  }
  if (streetObjects.drink) positionDrink(streetObjects.drink);
  if (typeof positionTea === 'function') positionTea();
}
