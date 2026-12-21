// Sumida Sprint. Coordinates follow the 3.5 m east, 5 m north paving
// modules in waterfront(). Positive lane offsets are toward the river.
const sprint = {
  heading: Math.atan2(3.5, 5), length: 248, width: 1.75,
  gates: [[19,0],[43,1.22],[67,-1.04],[87,-1.26],[110,.6],[131,1.22],
          [149,-1.25],[169,.18],[192,1.22],[210,-1.19],[230,.86],[248,0]],
  key: 'tokyo-walk:sumida-sprint:1', active: false, kit: null, run: null, best: null,
};
// Same river, two disciplines. The classic gates, times and storage key
// stay unchanged. A daily course changes its line at Tokyo midnight,
// never during an attempt. Keep one record per discipline on this device.
const sprintClassic=sprint.gates;
sprint.day=null;
sprint.records=new Map();
function sprintCourse(day) {
  let seed=Math.imul(day,2654435761)>>>0;
  const draw=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  // Use paired bends, quick switchbacks and short rests. Even opposing
  // outside gates have >=14 m to change lanes at maximum speed.
  const rhythm=[1,-1,-1,1,0,-1,1,-1,0,1];
  for(let i=rhythm.length-1;i>0;i--){
    const j=Math.floor(draw()*(i+1));
    [rhythm[i],rhythm[j]]=[rhythm[j],rhythm[i]];
  }
  let dir=draw()<.5?-1:1;
  return [[19,0],...rhythm.map((type,i)=>{
    const mark=40+i*21+Math.floor(draw()*8)-4;
    if(type===1) dir*=-1;
    const lane=type===0 ? draw()*.56-.28 : dir*(.91+draw()*.4);
    return [mark,Math.round(lane*100)/100];
  }),[248,0]];
}
function sprintSwitch() {
  if(!sprint.active || (sprint.run.started && !sprint.run.finished)) return;
  sprintStart(sprint.day===null);
  view.focus();
}
function sprintPoint(m, lane) {
  lane+=.76; // Keep clear of the bench ends and litter bins to the west.
  const s=Math.sin(sprint.heading), c=Math.cos(sprint.heading);
  return {x:187+s*m+c*lane, z:-22-c*m+s*lane};
}
// Treat the cordoned section as a temporary obstacle in the pedestrian
// planner, including the initial population during fast travel.
function sprintReserved(x,z,r) {
  if(!((sprint.active && !sprint.run.free) || sprint.arriving) || x<179 || x>340) return false;
  const s=Math.sin(sprint.heading), c=Math.cos(sprint.heading);
  const along=(x-187)*s-(z+22)*c;
  const across=(x-187)*c+(z+22)*s-.76;
  return along>-3 && along<sprint.length+4 && Math.abs(across)<sprint.width+.38+r;
}
function sprintNew() {
  return {m:0, lane:0, lateral:0, speed:0, elapsed:0, penalty:0, boost:0, hits:0, chain:0,
    errors:[], daily:sprint.day!==null, perfect:0, streak:0, longest:0, splits:[], started:false, finished:false, look:0, note:'', until:0};
}
function sprintRecord() {
  try {
    const saved=JSON.parse(localStorage.getItem(sprint.key+(sprint.day===null?'':':daily')));
    const a=sprint.day===null?saved:saved?.day===sprint.day?saved.splits:null;
    if(Array.isArray(a) && a.length===sprint.gates.length &&
        a.every((t,i)=>Number.isFinite(t) && t>(i?a[i-1]:0) && t>=sprint.gates[i][0]/12)) return a;
  } catch {}
  return null;
}
function sprintMedal(r) {
  const t=r.elapsed+r.penalty;
  if(r.daily && r.perfect===12 && t<24) return 'Master';
  if(r.hits===sprint.gates.length && t<27) return 'Gold';
  return r.hits>=10 && t<32 ? 'Silver' : r.hits>=7 && t<38 ? 'Bronze' : 'Finished';
}
// Cap each integration step at a 120th of a second, even on slow displays.
// The game clock stops in menus. The first pedal starts the stopwatch.
function sprintMove(r, dt, pedal, steer, pass) {
  if(r.finished || (!r.started && pedal<=.08)) return;
  r.started=true;
  const n=Math.ceil(dt*120), h=dt/n;
  pedal=clamp(pedal,-1,1);
  steer=clamp(steer,-1,1);
  for(let i=0;i<n && !r.finished;i++) {
    const push=pedal>0 ? 4.4*pedal : pedal*8-.52;
    r.speed=clamp(r.speed+(push-.057*r.speed*r.speed+(r.boost>0?4.2:0))*h,0,11.8);
    r.boost=Math.max(0,r.boost-h);
    const old=r.lane;
    r.lateral+=(steer*Math.min(3.4,.43*r.speed)-r.lateral)*(1-Math.exp(-h*10));
    r.lane=clamp(old+r.lateral*h,-sprint.width,sprint.width);
    if(Math.abs(r.lane)>=sprint.width || !r.speed) r.lateral=0;
    const [mark,center]=sprint.gates[r.splits.length];
    const travel=r.speed*h;
    if(r.m+travel>=mark) {
      const f=(mark-r.m)/travel;
      const offset=old+(r.lane-old)*f-center, error=Math.abs(offset);
      r.errors.push(offset);
      const clean=error<=(r.daily ? .24 : .38), hit=error<=.84;
      // On the slalom, every centimetre in the gate affects the length
      // of the burst. The finish is a timed gate too, so its line matters.
      if(clean) r.perfect++;
      r.streak=clean?r.streak+1:0;
      r.longest=Math.max(r.longest,r.streak);
      if(hit) {
        r.hits++;
        r.chain++;
        r.boost=r.daily ? 1.99-1.52*error : clean?1.72:1.02;
        if(r.daily && mark===sprint.length) r.penalty+=error*.6;
      } else {
        r.penalty+=1.5;
        r.chain=r.boost=0;
      }
      r.splits.push(r.elapsed+h*f+r.penalty);
      r.finished=mark===sprint.length;
      r.note=hit?(clean?'Perfect ×'+r.streak:'Through')+'  ·  Boost':'Miss  +1.50 s';
      r.until=r.elapsed+1.3;
      if(r.finished) {
        r.m=mark;
        r.elapsed+=h*f;
        r.speed=r.lateral=r.boost=0;
        r.lane=old+(r.lane-old)*f;
        pass(hit);
        break;
      }
      pass(hit);
    }
    r.m+=travel;
    r.elapsed+=h;
  }
}
// The ridden city bike has labelled parts. Keep a single vertex buffer
// and rotate the two spoked wheels and the crank about their true axles.
function sprintBike() {
  const geo=bicycleRidden(0), parts=geo.getAttribute('pBike'), ids=geo.index.array;
  const colors=[], palette=[0xe24e29,0xdce3e1,0x242526,0x6d7779,0x482c25,0xffebac].map(x=>new T.Color(x));
  for(let i=0;i<parts.count;i++) palette[parts.getY(i)].toArray(colors,i*3);
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  const byPart=[[],[],[],[]];
  for(let i=0;i<ids.length;i+=3) byPart[parts.getX(ids[i])].push(ids[i],ids[i+1],ids[i+2]);
  const mat=new T.MeshStandardMaterial({vertexColors:true,roughness:.4,metalness:.46,side:T.DoubleSide});
  const bike=new T.Group(), axles=[];
  for(const [k,y,z] of [[0,0,0],[1,.33,.55],[2,.33,-.55],[3,.28,.02]]) {
    const g=new T.BufferGeometry();
    for(const attr of ['position','normal','color','pBike']) g.setAttribute(attr,geo.getAttribute(attr));
    g.setIndex(byPart[k]);
    const mesh=new T.Mesh(g,mat), pivot=new T.Group();
    if(k===0) mesh.name='cycleFrame';
    mesh.position.set(0,-y,-z);
    mesh.receiveShadow=true;
    pivot.position.set(0,y,z);
    pivot.add(mesh);
    bike.add(pivot);
    axles.push(pivot);
  }
  sprintGloves(bike);
  if(typeof flowerFit==='function') flowerFit(bike);
  return {bike,axles};
}
// Fit a pair of the walker's leather gloves to the bar ends. Bake the
// fixed finger joints together by material so the seams add no draw calls.
function sprintGloves(bike) {
  const {hand,sleeve,upper}=drinkGrip();
  scene.remove(hand,sleeve,upper);
  const grip=new T.Group();
  const sets=new Map();
  for(const part of [hand,sleeve]) {
    if(part===hand) {
      part.scale.set(.68,1,.75);
      part.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(
        new T.Vector3(0,1,0),new T.Vector3(.47,0,.883),new T.Vector3(.883,0,-.47)));
      part.position.set(-.249,1.003,.209);
    } else {
      part.position.set(-.253,1.034,.161);
      part.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),new T.Vector3(-.18,-.08,-1).normalize());
    }
    part.updateMatrixWorld(true);
    for(const m of part.children) {
      if(!sets.has(m.material)) sets.set(m.material,{points:[],normals:[],ids:[]});
      const {points,normals,ids}=sets.get(m.material);
      const g=m.geometry.applyMatrix4(m.matrixWorld), first=points.length/3;
      for(const index of g.index.array) ids.push(first+index);
      points.push(...g.attributes.position.array);
      normals.push(...g.attributes.normal.array);
      g.dispose();
    }
  }
  for(const [mat,{points,normals,ids}] of sets) {
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(points,3));
    g.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
    g.setIndex(ids);
    const mesh=new T.Mesh(g,mat);
    mesh.receiveShadow=true;
    grip.add(mesh);
  }
  const left=grip.clone();
  left.scale.x=-1;
  bike.add(grip,left);
}
// One small shared printed panel for both pennants, with an open centre.
// Only nearby gates are drawn. Nothing is built or updated on foot.
function sprintGate(finish) {
  const map=paint(512,512,(c,w,h)=>{
    const gold='#ffbd43', ink='#0a2333', white='#fffbed', red='#dc4a25';
    for(const direction of [1,-1]) {
      c.save();
      if(direction===-1){c.translate(w,0); c.scale(-1,1)}
      c.fillStyle=ink;c.fillRect(12,6,8,506);c.fillRect(0,496,39,16);
      c.fillStyle=gold;c.fillRect(7,2,18,13);
      c.beginPath();c.moveTo(12,18);c.lineTo(85,18);c.lineTo(85,295);c.lineTo(12,345);c.closePath();
      c.fillStyle=finish?ink:red;c.fill();c.clip();
      c.fillStyle=gold;c.fillRect(12,18,9,335);
      for(let y=25;y<110;y+=17) for(let x=21;x<85;x+=17){
        c.fillStyle=(((y-25+x-21)/17)%2)?ink:white;c.fillRect(x,y,17,17);
      }
      for(const y of [136,196,256]) {
        c.beginPath();c.moveTo(32,y);c.lineTo(70,y+26);c.lineTo(32,y+52);
        c.lineWidth=13;c.strokeStyle=white;c.stroke();
      }
      c.restore();
    }
    if(finish) {
      c.fillStyle=ink;c.fillRect(15,2,482,84);
      c.fillStyle=white;c.font='bold 52px sans-serif';c.textAlign='center';c.fillText('FINISH',256,63);
    }
  });
  map.colorSpace=T.SRGBColorSpace;
  const marking=paint(256,128,c=>{
    if(finish) {
      for(let x=0;x<16;x++) for(let y=0;y<4;y++) {
        c.fillStyle=(x+y)%2?'#102536':'#fff9df';
        c.fillRect(x*16,y*16+32,16,16);
      }
    } else {
      for(const [color,width] of [['#0b293b',28],['#ffc44a',17]]) {
        c.strokeStyle=color;c.lineWidth=width;
        for(const y of [20,72]) {
          c.beginPath();c.moveTo(58,y+38);c.lineTo(128,y);c.lineTo(198,y+38);c.stroke();
        }
      }
    }
  });
  marking.colorSpace=T.SRGBColorSpace;
  const group=new T.Group();
  for(const [tex,y,high] of [[map,1.28,true],[marking,.048,false]]) {
    const m=new T.Mesh(new T.PlaneGeometry(2.12,high?2.54:1.1),
      new T.MeshBasicMaterial({map:tex,alphaTest:.45,side:T.DoubleSide,toneMapped:false}));
    if(!high) m.rotation.x=-Math.PI/2;
    m.position.set(0,y,high?0:.55);
    group.add(m);
  }
  return group;
}
function sprintKit() {
  const {bike,axles}=sprintBike(), base=sprintGate(false), root=new T.Group();
  root.add(bike);
  const gates=sprint.gates.map(([m,lane])=>{
    const g=m===sprint.length?sprintGate(true):base.clone(), p=sprintPoint(m,lane);
    g.position.set(p.x,0,p.z);
    g.rotation.y=-sprint.heading;
    root.add(g);
    return g;
  });
  scene.add(root);
  return {root,bike,axles,gates};
}
function sprintPose() {
  const r=sprint.run, {bike,axles,gates}=sprint.kit;
  const turn=Math.atan2(r.lateral,Math.max(4,r.speed));
  const p=sprintPoint(r.m+.42,r.lane);
  bike.position.set(p.x,.026,p.z);
  bike.rotation.set(0,Math.PI-sprint.heading-turn*.65,reduced?0:turn*.35,'YXZ');
  axles[1].rotation.x=axles[2].rotation.x=r.m/.33;
  axles[3].rotation.x=r.m/1.32;
  for(let i=0;i<gates.length;i++) {
    const d=sprint.gates[i][0]-r.m;
    gates[i].visible=d>=-1 && d<65 && !r.finished;
  }
}
function sprintCamera() {
  const r=sprint.run;
  camera.position.y=1.407;
  if(!reduced) camera.rotation.z=-r.lateral*.009;
}
function sprintPace(best,t) {
  const i=best.findIndex(s=>s>t);
  if(i<0) return 100;
  const from=i?sprint.gates[i-1][0]:0, then=i?best[i-1]:0;
  return 100*(from+(sprint.gates[i][0]-from)*(t-then)/(best[i]-then))/sprint.length;
}
// A round thumbstick loses pedal travel as the rider steers. Allow a
// diagonal push to give the same full effort as two keys in the slalom.
// Leave the original course and its historical record comparisons intact.
function sprintInput(r,dt,forward,side) {
  if(r.daily && forward>.08) {
    forward=Math.min(1,forward/.55);
    side=clamp(side/.68,-1,1);
  }
  sprintStep(dt,forward,side);
}
function sprintAdvice(r) {
  const worst=r.errors.reduce((best,e,i)=>Math.abs(e)>Math.abs(r.errors[best])?i:best,0);
  const e=r.errors[worst],cm=Math.round(Math.abs(e)*100);
  if(r.perfect===r.errors.length) {
    if(!r.daily) return 'All centred. Try the daily slalom.';
    if(!cm) return 'Every gate dead centre.';
    return 'All centred. Widest pass '+cm+' cm at gate '+(worst+1)+'.';
  }
  return 'Gate '+(worst+1)+' · '+cm+' cm too far '+(e<0?'left. Aim right.':'right. Aim left.');
}
function sprintHud(force=false) {
  const r=sprint.run, n=r.splits.length, total=sprint.gates.length;
  const stamp=r.started?Math.floor(r.elapsed*20):-1;
  if(!force && r.stamp===stamp && r.last===n) return;
  r.stamp=stamp;
  r.last=n;
  const best=sprint.best, time=r.elapsed+r.penalty;
  const next=sprint.gates[n], record=best?.[total-1];
  const diff=best && n ? r.splits[n-1]-best[n-1] : null;
  const split=diff===null?'':(diff>0?'  +':'  ')+diff.toFixed(2)+' s';
  $('rideTime').textContent=time.toFixed(2)+' s';
  $('rideSpeed').textContent=r.finished?r.hits+'/'+total+' gates':Math.round(r.speed*3.6)+' km/h';
  $('rideTrack').style.width=100*r.m/sprint.length+'%';
  // Interpolate the saved split times for a pace marker, never an
  // invented trajectory. Finish comparisons use exact checkpoint times.
  const pace=$('ridePace');
  const racing=r.started && !r.finished;
  $('rideSwitch').hidden=racing;
  $('rideAdvice').hidden=!r.finished;
  if(r.finished) $('rideAdvice').textContent=sprintAdvice(r);
  $('rideLine').hidden=!racing;
  if(racing) {
    // A separate strip always shows the NEXT gate, including the 1.3 s
    // after a hit. The edges map exactly to the available steering range.
    const u=lane=>50+50*lane/sprint.width+'%';
    $('rideTarget').style.left=u(next[1]);
    $('rideRider').style.left=u(r.lane);
    $('rideRider').style.background=Math.abs(next[1]-r.lane)<=(r.daily ? .24 : .38)?'#84f8bd':'#fff';
    $('rideDistance').textContent=(n+1)+' / '+total+'  ·  '+Math.ceil(next[0]-r.m)+' m';
  }
  pace.hidden=!best;
  if(best) pace.style.left=sprintPace(best,time)+'%';
  const line=r.finished?sprintMedal(r)+(r.record?'  ·  Personal best':'')+split:
    !r.started?'248 m  ·  12 gates  ·  '+(record?'Best '+record.toFixed(2)+' s':r.daily?'Master under 24 s':'Gold under 27 s'):
    r.until>r.elapsed?r.note+split:(r.hits+' cleared  ·  '+r.perfect+' perfect'+split);
  if($('rideNote').textContent!==line) $('rideNote').textContent=line;
  const info=$('rideInfo');
  info.hidden=r.started && !r.finished;
  if(!info.hidden) info.textContent=r.finished?
    r.perfect+' perfect  ·  Best streak '+r.longest+'  ·  +'+r.penalty.toFixed(2)+' s'+(r.unsaved?'  ·  Session only':''):
    (r.daily?'Centre each gate for a longer boost and a clean finish. Master takes 12 perfect gates under 24 s. ':'Ride between flags for a boost. ')+(matchMedia('(pointer: coarse)').matches?'Slide the stick up and steer sideways.':
    (look.bindings?.W||'W')+' pedals, '+(look.bindings?.A||'A')+' and '+(look.bindings?.D||'D')+' steer, '+(look.bindings?.S||'S')+' brakes. Space switches courses before and after the ride.');
}
function sprintStep(dt,forward,side) {
  const r=sprint.run;
  if(r.finished || (!r.started && forward<=.08)) return;
  const before=r.m, facing=r.look;
  if(r.hold>0) r.hold-=dt;
  else if(!reduced && r.look) r.look=Math.abs(r.look)<.001?0:r.look*Math.exp(-dt*4);
  sprintMove(r,dt,forward,side,hit=>{
    soundAt('cycleBell',player,hit ? .59 : .34,r.finished?1.5:hit?1+r.chain*.034:.64);
  });
  if(r.finished) {
    if(!sprint.best || r.splits.at(-1)<sprint.best.at(-1)) {
      r.record=true;
      try {
        if(r.daily) localStorage.setItem(sprint.key+':daily',JSON.stringify({day:sprint.day,splits:r.splits}));
        else localStorage.setItem(sprint.key,JSON.stringify(r.splits));
      }
      catch { r.unsaved=true; }
    }
    $('rideRetry').hidden=false;
    if(locked()) document.exitPointerLock();
  }
  Object.assign(player,sprintPoint(r.m,r.lane));
  player.yaw=sprint.heading+r.look;
  if(r.m!==before || r.look!==facing || r.finished) {
    sprintPose();
    dirty=true;
  }
  sprintHud(r.finished);
}
function sprintEnd() {
  if(!sprint.active) return;
  if(sprint.run.free) {
    if(sprint.run.car)leaveCar(sprint.run);
    else {
      bikeCheckpoint();
      bikePark();
    }
    $('cycleHud').hidden=true;
    sprint.kit.axles[1].rotation.y=0;
  }
  if(sprint.run.record) sprint.best=sprint.run.splits.slice();
  if(sprint.best) sprint.records.set(sprint.day,sprint.best);
  sprint.active=false;
  sprint.kit.root.visible=false;
  $('rideHud').hidden=true;
  player.pitch=0;
  reset();
  dirty=true;
}
function sprintStart(daily=sprint.active && sprint.day!==null) {
  if(typeof impact==='object' && impact.active)impactMode(false);
  if(streetObjects.drink || streetObjects.seat || samples.held || teaTrip.item?.owner==='held' ||
     teaTrip.item?.transfer || market.talking) {
    menu();
    hint('Stand up and free your hands before riding.');
    return;
  }
  const p=sprintPoint(0,0);
  sprint.arriving=true;
  try { travel(['Sumida Sprint','Sumida',p.x,p.z,sprint.heading,-.265]); }
  finally { sprint.arriving=false; }
  if(Math.hypot(player.x-p.x,player.z-p.z)>.1) return hint('The start line is blocked.');
  // travel ends the previous attempt before changing records and geometry.
  const day=daily?Math.floor((Date.now()+9*3600000)/86400000):null;
  if(day!==sprint.day) {
    sprint.day=day;
    sprint.gates=daily?sprintCourse(day):sprintClassic;
    sprint.best=sprint.records.get(day)??null;
    if(daily) for(const k of sprint.records.keys()) if(k!==null && k!==day) sprint.records.delete(k);
  }
  sprint.kit??=sprintKit();
  if(sprint.loan){sprint.loan.borrowed=false;sprint.loan=null;bicycleStream();}
  if(sprint.parked) sprint.parked.visible=false;
  sprint.kit.gates?.forEach((gate,i)=>{
    const p=sprintPoint(...sprint.gates[i]);
    gate.position.set(p.x,0,p.z);
  });
  $('rideName').textContent=daily?'DAILY SLALOM':'SUMIDA SPRINT';
  $('rideSwitch').textContent=daily?'Classic':'Daily slalom';
  $('rideSweet').style.width=(daily ? .24 : .38)*100/.84+'%';
  sprint.run=sprintNew();
  const best=sprintRecord();
  if(best && (!sprint.best || best.at(-1)<sprint.best.at(-1))) sprint.best=best;
  sprint.active=sprint.kit.root.visible=true;
  $('rideRetry').hidden=true;
  $('hud').hidden=$('rideHud').hidden=false;
  sprintPose();
  sprintHud(true);
  dirty=true;
}
function bindSprint() {
  for(const id of ['rideHelp','rideMap','rideShortcut','rideRetry']) {
    $(id).onclick=()=>sprintStart();
    $(id).hidden=id==='rideRetry';
  }
  $('rideKeys').hidden=false;
  $('rideSwitch').onclick=sprintSwitch;
  $('rideExit').onclick=()=>{sprintEnd();view.focus()};
}
