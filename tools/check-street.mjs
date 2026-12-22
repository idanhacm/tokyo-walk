// Run with Node 22+ from the project root. Use the game's own THREE, geometry,
// collision and action code. Only the browser and renderer are stand-ins.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as T from '../vendor/three.module.min.js';

const layer = (name) => 'wards/taito/layers/' + name + '.js';
const files = ['src/engine.js', ...['three-lights', 'glass', 'chimes', 'grill', 'hand', 'drinks', 'shop-samples', 'objects', 'loose', 'routine', 'errand', 'errand-route', 'errand-journal', 'errand-cart', 'market-fronts', 'market-trail', 'street-mix', 'street-audio', 'conversation'].map(layer)];
const sources = files.map((p) => readFileSync(p, 'utf8')).join('\n');
const test = `
const white=0xffffff, wood=0x563d25, gold=0xea9830, registering=false;
const overlay={hidden:true}, loaded=new Set(), look={rich:true,life:false};
const data={border:[-90,-90,90,-90,90,90,-90,90],water:[]};
const button={hidden:true,lastChild:{}}, document={getElementById:()=>button}, innerWidth=1080;
let guide=null, bob=0, blocked=false;
const market={people:[],elapsed:0}, crowd={members:[]}, storage=new Map(), notes=[];
const localStorage={
  getItem(key) { if(blocked) throw Error('blocked'); return storage.get(key) ?? null; },
  setItem(key,value) { if(blocked) throw Error('blocked'); storage.set(key,value); }
};
function hint(text){ notes.push(text); }
function savedPlace(){try {return JSON.parse(localStorage.getItem('walk'));} catch {return null;}}
function savePlace(){
  try { localStorage.setItem('walk',JSON.stringify({scene:{version:2,tea:{...teaTrip.job,owner:teaTrip.item.owner}}})); } catch {}
}
function readTeaOwner(){return teaOwner(readTeaJob(savedPlace()?.scene).stage)}
paint=()=>new T.Texture();
materials.plain = new T.MeshBasicMaterial();
materials.clearPane = clearGlass();
for (let i=0; i<4; i++) canLabels.push(new T.MeshStandardMaterial());
const approx=(a,b)=>assert.ok(Math.abs(a-b)<1e-6, a+' ≠ '+b);
function face(o,d,offset=0){
  player.x=o.x-o.s*d+o.c*offset;
  player.z=o.z+o.c*d+o.s*offset;
  player.yaw=Math.atan2(o.s,o.c)+(d<0?PI:0);
  player.pitch=0;
  camera.position.set(player.x,1.664,player.z);
  camera.rotation.set(0,-player.yaw,0,'YXZ');
}
function frames(n) {
  for (let i=0;i<n;i++) { streetStep(1/60); streetCamera(); }
}
for (const name of ['step','wood','road','splash','squeak','cloth','bell','cycleBell','brake','replyBell','tin','voice','rattle','track','stop','tray','tab','sizzle','seal','chime','shutter','kinako','yarn','mealTicket','noodles']) {
  const sample=streetSample(name,48000);
  assert.ok(sample.every(v=>Math.abs(v)<.6));
  assert.ok(sample.some(v=>Math.abs(v)>.01));
  approx(sample.at(-1),0);
}
for(const kind of ['rain','awning','rail','cycle']) {
  const data=ambientSample(kind,48000);
  assert.ok(data.every(v=>Math.abs(v)<.92));
  assert.ok(data.some(v=>Math.abs(v)>.02));
  approx(data[0],0); approx(data.at(-1),0);
}
assert.equal(streetAudio,null);
const a=.71;
combine(()=>at(2,4,a,slidingFront));
const door=streetObjects.doors[0];
assert.equal(clear(door.x,door.z),false);
face(door,-1);
const shutRoom=streetRoom();
door.open=1;
const roomOpen=streetRoom();
assert.ok(shutRoom.gain<roomOpen.gain*.4 && shutRoom.cutoff<roomOpen.cutoff*.2);
door.open=0;
player.yaw=0;
assert.ok(soundPose(player.x+1,player.z).pan>0);
assert.ok(soundPose(player.x-1,player.z).pan<0);
assert.ok(soundPose(player.x,player.z+1).gain>soundPose(player.x,player.z+5).gain);
face(door,1.4);
assert.equal(streetTarget().action,'Slide door open');
overlay.hidden=false;
assert.equal(useStreet(),false);
overlay.hidden=true;
assert.ok(useStreet());
frames(3);
assert.equal(clear(door.x,door.z),reduced);
frames(80);
approx(door.open,1);
assert.ok(clear(door.x,door.z));
assert.equal(clear(door.x+.85*door.c,door.z+.85*door.s),false);
for (const {side,leaf} of door.leaves) {
  approx(leaf.position.x,side*.91*Math.cos(a));
  approx(leaf.position.z,side*.91*Math.sin(a));
}
face(door,-1.2);
assert.equal(streetTarget().action,'Close door');
assert.ok(useStreet());
face(door,.08);
frames(90);
approx(door.open,1);
assert.ok(clear(door.x,door.z));
face(door,-1.2);
for(const bike of [false,true]) {
  const dist=bike ? .62 : .05;
  crowd.members.push({on:true,x:door.x-door.s*dist,z:door.z+door.c*dist,agent:{bike}});
  assert.ok(useStreet()); frames(90);
  approx(door.open,1);
  crowd.members.pop();
}
assert.ok(useStreet());
frames(90);
assert.equal(clear(door.x,door.z),false);

// The pull is on the moving leaf in world space. Keep the forearm length
// constant as the wrist reaches from either side of the threshold.
for (const side of [-1,1]) for (const x of [-.21,0,.21]) {
  const baseline=scene.children.length;
  face(door,side*.58,x);
  camera.position.y=side>0 ? 1.664 : 1.49;
  assert.ok(useStreet()); frames(14);
  if(!reduced) {
    const {grip,dz}=doorPull;
    const [across,depth]=relativeTo(door,grip.hand.position.x,grip.hand.position.z);
    approx(across,doorPull.side*(.082+.91*door.open));
    approx(depth,dz);
    approx(grip.sleeve.position.distanceTo(grip.upper.position),.28);
  } else assert.equal(doorPull,null);
  frames(80); assert.equal(doorPull,null);
  assert.equal(scene.children.length,baseline);
  face(door,side*1.3);
  assert.ok(useStreet()); frames(90); approx(door.open,0);
}

// The eye is actually behind the wall, and a reflected street point projects
// to the same texel as the intersection of its ray with the window.
const original = {name:'previous pass'};
let target=original;
renderer={extensions:{has:()=>false},shadowMap:{needsUpdate:true},
  setRenderTarget(v){target=v},getRenderTarget(){return target},
  render(){
    assert.equal(glazing.image.value,null);
    assert.equal(glazing.depths.value,null);
    assert.ok(glazing.planes.value.every(p=>p.w===0));
    assert.equal(target,glazing.target);
  }};
face(door,2,.15);
assert.equal(reflectGlass(0),false);
assert.equal(glazing.updates,1);
assert.ok(glazing.depths.value.isDepthTexture);
const eye=glazing.camera;
approx(relativeTo(door,eye.position.x,eye.position.z)[1],-2);
const point=new T.Vector3(door.x+.4*door.c,1.42,door.z+.4*door.s);
const beyond=point.clone().sub(eye.position).multiplyScalar(4).add(eye.position);
const clip=beyond.project(eye), crop=glazing.crops.value[0];
approx((clip.x+1)/2,(-.25-crop.x)*crop.z);
approx((clip.y+1)/2,(1.42-camera.position.y-crop.y)*crop.w);
assert.ok(point.project(eye).z < -1);
reflectGlass(16);
assert.equal(glazing.updates,1);
mode=1; reflectGlass(32);
assert.equal(glazing.updates,2);
look.quality='speed';
reflectGlass(36);
assert.equal(glazing.target.width,768);
assert.equal(glazing.view.quality,'speed');
assert.ok(sameGlass(glazing.view.faces[0],glazing.slots[0]));
const beforeDoor=glazing.updates;
for(let i=1;i<=8;i++){
  glazing.revision++;
  assert.equal(reflectGlass(36+i*17),true);
}
assert.equal(glazing.updates,beforeDoor);
assert.equal(reflectGlass(186),false);
assert.equal(glazing.updates,beforeDoor+1);
assert.equal(glazing.slots[0].revision,glazing.revision);
look.quality='balanced';
reflectGlass(187);
assert.equal(glazing.target.width,1280);
const savedRender=renderer.render;
renderer.render=()=>{throw Error('aborted')};
mode=2;
assert.throws(()=>reflectGlass(50),/aborted/);
assert.equal(target,original);
assert.ok(renderer.shadowMap.needsUpdate);
renderer.render=savedRender;
look.rich=false;
reflectGlass(60);
assert.equal(glazing.target,null);
assert.equal(glazing.depths.value,null);
assert.equal(glazing.image.value,null);

// A turn at a three-front corner. Pass the existing ranking code two
// different pairs while the same wall stays visible on the left.
look.rich=true;
const realVote=visibleGlass;
const wallAt=(n)=>({x:0,z:-n,nx:0,nz:1,depth:n,score:22-n,left:-2,right:2,bottom:-1,top:2});
let order=[wallAt(3),wallAt(5)];
visibleGlass=()=>order;
camera.position.set(0,1.66,0);
camera.quaternion.identity();
assert.equal(reflectGlass(1000),true);
assert.equal(reflectGlass(1017),false);
const retained=glazing.slots[0];
order=[wallAt(3),wallAt(7)];
glazing.view=null;
let intermediate=0;
for(let k=1;k<=19;k++){
  const previous=glazing.updates;
  const pending=reflectGlass(1017+k*17);
  assert.ok(glazing.updates-previous<=1);
  const opacity=glazing.planes.value[1].w;
  if(opacity>0 && opacity<1)intermediate++;
  assert.equal(glazing.slots[0],retained);
  assert.ok(sameGlass(glazing.slots[1],wallAt(5)) || sameGlass(glazing.slots[1],wallAt(7)));
  if(k===19)assert.equal(pending,false);
}
assert.ok(reduced ? intermediate===0 : intermediate>4);
assert.ok(sameGlass(glazing.slots[1],wallAt(7)));
approx(glazing.planes.value[1].w,1);
const stable=glazing.updates;
assert.equal(reflectGlass(1500),false);
assert.equal(glazing.updates,stable);
visibleGlass=realVote;
look.rich=false;
reflectGlass(1520);

// Look almost along the shop row from either side. Unproject actual
// oblique depth, then compare the shader crop with Three's projection.
for (const side of [1, -1]) {
  face(door,side*1.1,side*1.65);
  player.yaw-=.98;
  camera.rotation.set(0,-player.yaw,0,'YXZ');
  look.rich=true;
  reflectGlass(2000);
  const f=glazing.slots[0], tilt=glazing.tilts.value[0], crop=glazing.crops.value[0];
  approx(f.depth,1.1);
  assert.ok(Math.abs(tilt.y)>.75);
  approx(relativeTo(door,eye.position.x,eye.position.z)[1],-side*1.1);
  const hit=new T.Vector3(door.x,1.43,door.z), delta=hit.clone().sub(eye.position);
  const along=-delta.x*f.nz+delta.z*f.nx;
  const range=tilt.x*f.depth+tilt.y*along;
  const u=(tilt.x*along-tilt.y*f.depth)*f.depth/range;
  assert.ok(hit.clone().project(eye).z < -1);
  for (const factor of [1.1, 4, 22]) {
    const clip=delta.clone().multiplyScalar(factor).add(eye.position).project(eye);
    approx((clip.x+1)/2,(u-crop.x)*crop.z);
    approx((clip.y+1)/2,(delta.y*f.depth/range-crop.y)*crop.w);
    const invZ=(1-(clip.z+1)*.5*tilt.z/(tilt.x-tilt.y*u/f.depth))/(f.depth+.075);
    approx(invZ,1/(f.depth*factor));
  }
  look.rich=false;
  reflectGlass(2400);
}

// A seat keeps the standing point clear, and looks out from the side used.
at(-10,-10,a,()=>benchSeat(0,0,2.1,.64));
const bench=streetObjects.benches[0];
for (const distance of [-1.1,1.1]){
  face(bench,distance);
  assert.equal(streetTarget().action,'Sit down');
  assert.ok(useStreet());
  cancelStreet(); frames(1);
  assert.equal(streetObjects.seat,null);
  assert.ok(useStreet()); frames(40);
  approx(camera.position.y,1.40);
  approx(Math.sin(player.yaw),-Math.sign(distance)*bench.s);
  approx(-Math.cos(player.yaw),Math.sign(distance)*bench.c);
  assert.ok(useStreet()); frames(40);
  assert.equal(streetObjects.seat,null);
  assert.ok(clear(player.x,player.z));
}

at(15.96,16.1,a,()=>{registerMachine(0,0);registerMachine(0,0)});
const bucket=[...streetObjects.machines.values()][0];
assert.equal(bucket.length,1);
const machine=bucket[0], count=scene.children.length;
// Record the animation hooks without a live audio device.
const actualCue=soundAt, effects=[];
soundAt=(name, ...args)=>{ effects.push(name); actualCue(name,...args); };
for(let col=0;col<8;col++){
  camera.aspect = col%2 ? 390/844 : 16/9;
  camera.updateProjectionMatrix();
  face(machine,1.2,(col-3.5)*.117);
  assert.equal(streetTarget().flavor,col%4);
  assert.ok(useStreet()); frames(40);
  assert.equal(streetObjects.drink.state,'tray');
  assert.equal(effects.filter(e=>e==='tray').length,col+1);
  approx(streetObjects.drink.can.position.y,.224);
  player.yaw+=PI;
  assert.equal(streetTarget(),null);
  player.yaw-=PI;
  assert.equal(streetTarget().action,'Take drink');
  assert.ok(useStreet()); frames(38);
  assert.equal(streetObjects.drink.state,'held');
  assert.ok(streetObjects.drink.grip.hand.visible);
  camera.updateMatrixWorld();
  const inFrame=()=> {
    const p=streetObjects.drink.can.position.clone().project(camera);
    assert.ok(Math.abs(p.x)<.8 && Math.abs(p.y)<.8 && p.z<1 && p.z>-1);
  };
  inFrame();
  assert.ok(examineDrink()); frames(20);
  approx(closeFocus(), reduced ? 0 : 1);
  inFrame();
  const {hand,sleeve}=streetObjects.drink.grip;
  for (const mesh of [...hand.children,...sleeve.children]) {
    mesh.geometry.computeBoundingSphere();
    assert.ok(Number.isFinite(mesh.geometry.boundingSphere.radius));
  }
  assert.equal(streetTarget().action,'Lower can');
  assert.ok(useStreet()); frames(20);
  approx(closeFocus(), 0);
  assert.equal(streetObjects.drink.state,'held');
  if (col===0) {
    face(bench,1.05);
    assert.equal(streetTarget().action,'Sit down');
    assert.ok(useStreet()); frames(40);
    assert.equal(streetTarget().action,'Open & drink');
  }
  assert.ok(useStreet()); frames(100);
  if (col===0) {
    assert.equal(streetTarget().action,'Stand up');
    assert.ok(useStreet()); frames(40);
    assert.equal(streetObjects.seat,null);
    face(machine,1.2);
  }
  assert.ok(streetObjects.drink.hole.visible);
  assert.ok(useStreet()); frames(32);
  assert.equal(streetObjects.drink,null);
  assert.equal(scene.children.length,count);
}
assert.ok(useStreet());
face(machine,3);
frames(1);
assert.equal(streetObjects.drink,null);
face(machine,1);
assert.ok(useStreet());
cancelStreet(true);
assert.equal(streetObjects.drink,null);
assert.equal(scene.children.length,count);

// Bounce and rolling on two surfaces at two display rates. Every body
// must sleep in finite time without sinking into the contact plane.
for(const kind of Object.keys(itemPhysics)) {
  const distances=[];
  for(const asphalt of [false,true]) {
    const samples=streetSample(kind+(asphalt?'Road':'Tile'),48000);
    assert.ok(samples.some(s=>Math.abs(s)>.015));
    let resting;
    for(const hz of [30,120]) {
      const p={x:0,y:1.5,z:0};
      const m={kind,sx:0,sz:1,floor:{y:.032,asphalt},vy:0,age:0,spin:0,impacts:0,speed:.78};
      let done=false;
      for(let j=0;j<hz*5&&!done;j++) for(let n=0;n<120/hz&&!done;n++) {
        done=fallTick(m,p,1/120,()=>true);
        assert.ok(p.y>=m.floor.y+itemPhysics[kind].half-1e-8);
      }
      assert.ok(done && m.impacts>=1);
      if(resting!==undefined) approx(resting,p.z);
      resting=p.z;
    }
    distances.push(resting);
  }
  assert.ok(distances[1]<distances[0]);
}
face(machine,1.2);
assert.ok(useStreet()); frames(43);
assert.ok(useStreet()); frames(43);
function retrieve(expected) {
  const d=streetObjects.drink;
  face(streetObject(-43,-30),1.1);
  assert.ok(dropCarried()); frames(300);
  assert.equal(streetObjects.drink,null);
  assert.equal(d.motion,null);
  assert.equal(looseItems.length,1);
  assert.ok(d.can.position.y>.032);
  const p=d.can.position;
  player.yaw=Math.atan2(p.x-player.x,player.z-p.z);
  player.pitch=-1.08;
  assert.equal(streetTarget().kind,'pickup');
  assert.ok(useStreet()); frames(42);
  assert.equal(looseItems.length,0);
  assert.equal(streetObjects.drink,d);
  assert.equal(d.state,expected);
}
retrieve('held');
assert.ok(useStreet()); frames(105);
retrieve('empty');
assert.ok(streetObjects.drink.hole.visible);
cancelStreet(); assert.equal(scene.children.length,count);
parcelBox(-42,-30);
face(streetObject(-42,-30),1.1); player.pitch=-1;
assert.ok(useStreet()); frames(42);
assert.equal(streetTarget().action,'Drop carton');
retrieve('held');
cancelStreet();
assert.equal(looseItems.length,1);
assert.equal(looseItems[0].can.position.x,-42);

// Full and empty cans share the actual bench and player save. Discard
// malformed or remote seats. Do not restore an already recycled can.
restoreStreet({version:1,can:[-2,true],bench:[bench.x,bench.z,0,1]});
assert.equal(streetObjects.drink,null);
assert.equal(streetObjects.seat,null);
face(machine,1.1);
assert.ok(useStreet()); frames(45);
assert.ok(useStreet()); frames(45);
cancelStreet(true,true);
assert.equal(streetObjects.drink.state,'held');
face(bench,1.1);
const atSeat=benchSpot(bench,0);
crowd.members.push({on:true,pose:3,x:bench.x+bench.c*atSeat,z:bench.z+bench.s*atSeat});
assert.equal(streetTarget().action,'Sit down');
assert.equal(benchSpot(bench,0),-atSeat);
face(bench,1.1,atSeat);
assert.equal(streetTarget().action,'Open & drink');
crowd.members.pop();
assert.equal(streetTarget().action,'Sit down');
assert.ok(useStreet()); frames(44);
function reloadSeat(empty) {
  const saved=JSON.parse(JSON.stringify(saveStreet()));
  assert.equal(saved.can[1],empty);
  cancelStreet(true);
  restoreStreet(saved);
  assert.equal(streetObjects.seat.o,bench);
  assert.equal(streetObjects.seat.amount,1);
  assert.equal(streetObjects.drink.flavor,saved.can[0]);
  assert.equal(streetObjects.drink.state,empty ? 'empty':'held');
}
reloadSeat(false);
assert.equal(dropCarried(),false);
assert.ok(useStreet()); frames(103);
reloadSeat(true);
assert.ok(useStreet()); frames(42);
const bin=streetObject(-52,-45);
streetObjects.bins.push(bin);
face(bin,1.13);
assert.equal(streetTarget().kind,'recycle');
assert.ok(useStreet()); cancelStreet();
assert.equal(streetObjects.drink.state,'empty');
assert.ok(useStreet()); frames(55);
assert.equal(streetObjects.drink,null);
assert.equal(saveStreet().can,undefined);
assert.equal(saveStreet().bench,undefined);
assert.equal(scene.children.length,count+1);

// The nearest of three competing fixtures wins. A solid wall blocks all three.
const overlap=streetObject(46,46);
streetObjects.doors.push({...overlap,goal:0});
streetObjects.benches.push({...overlap,z:46.3,length:1.8});
registerMachine(46,46.6);
face(overlap,1.6);
assert.equal(streetTarget().kind,'machine');
obstacle(46,47,2,.12);
assert.equal(streetTarget(),null);
streetObjects.doors.pop();
streetObjects.benches.pop();

storage.set(teaSave,'{');
assert.equal(readTeaOwner(),'home');
storage.set(teaSave,JSON.stringify({version:0,owner:'held'}));
assert.equal(readTeaOwner(),'home');
combine(()=>{
  teaTray('home',-26,-20,.96,0);
  teaTray('destination',-23,-9,.93,0);
});
const {home,destination,item,pin}=teaTrip;
const tinCount=scene.children.length;
assert.throws(()=>teaTray('destination',-29,-9,.93,0),/Duplicate/);
function verifyTin(owner) {
  assert.equal(item.owner,owner);
  assert.equal(item.transfer,null);
  assert.equal(scene.children.filter(m=>m===item.can).length,1);
  assert.equal(!!item.grip,owner==='held');
  if(owner!=='held'){
    assert.equal(scene.children.length,tinCount);
    approx(item.can.position.x,teaTrip[owner].x);
    approx(item.can.position.y,teaTrip[owner].y+.058);
  }
  if(!blocked) assert.equal(readTeaOwner(),owner);
}
verifyTin('home');
face(home,2);
assert.equal(streetTarget(),null);
face(home,-.8);
assert.equal(streetTarget(),null);
face(home,1.15);
assert.equal(streetTarget().action,'Take tea to fan stall');
assert.ok(useStreet());
assert.equal(useStreet(),false);
assert.equal(readTeaOwner(),'home');
cancelStreet(); verifyTin('home');
assert.ok(useStreet());
face(home,2.1);
frames(1); verifyTin('home');
face(home,1.15);
blocked=true;
assert.ok(useStreet()); frames(42); verifyTin('held');
assert.equal(readTeaOwner(),'home');
cancelStreet(); verifyTin('home');
blocked=false;
const ownPin=guide=['User pin','',0,0];
assert.ok(useStreet()); frames(42); verifyTin('held');
assert.equal(guide,ownPin);
assert.ok(examineDrink()); frames(24);
assert.equal(streetTarget().action,'Lower tea tin');
cancelStreet(); verifyTin('held');
assert.ok(!item.inspect);
assert.ok(useStreet()); frames(42); verifyTin('home');
assert.equal(guide,ownPin);
guide=null;
for(const angle of [-.27,0,.27]) {
  face(home,1.15); player.yaw+=angle;
  assert.ok(useStreet()); frames(42); verifyTin('held');
  assert.equal(guide,pin);
  face(door,1.2);
  assert.ok(useStreet()); frames(80);
  face(door,.5);
  assert.ok(useStreet()); frames(80);
  approx(door.open,1);
  face(destination,1.15); player.yaw+=angle;
  assert.equal(streetTarget().action,'Deliver tea');
  assert.ok(useStreet());
  assert.equal(readTeaOwner(),'held');
  cancelStreet(true); verifyTin('held');
  cancelStreet(); verifyTin('home');
  assert.equal(guide,null);
}
face(home,1.15);
effects.length=0;
assert.ok(useStreet()); frames(42);
face(destination,1.15);
assert.ok(useStreet()); frames(42); verifyTin('destination');
assert.deepEqual(effects,['cloth','bell','tin']);
assert.equal(guide,null);
assert.equal(streetTarget().action,'Read thank-you note');
assert.ok(useStreet()); frames(42); verifyTin('destination');
assert.match(notes.at(-1),/Thank you/);
assert.deepEqual(effects,['cloth','bell','tin']);
face(home,1.15);
assert.equal(streetTarget(),null);

// Exercise all sample shapes in a rotated shop. Looking away, an intervening
// wall, carrying an item, and travel each need to leave the display intact.
for(let k=0;k<3;k++) {
  at(50+k*5,48,.59,()=>sampleAt(0,0,k));
  const o=samples.cells.get(hash(50+k*5,48)).at(-1);
  face(o,1.19);
  player.pitch=-.44;
  streetCamera();
  assert.equal(streetTarget()?.kind,'sample');
  const homePos=o.mesh.position.clone(),homeRot=o.mesh.quaternion.clone();
  const ray=homePos.clone().sub(camera.position).normalize();
  assert.equal(sampleTarget(ray)?.o,o);
  assert.equal(sampleTarget(ray.negate()),null);
  player.yaw+=PI;
  assert.equal(sampleTarget(),null);
  player.yaw-=PI;
  const baseline=scene.children.length;
  assert.ok(useStreet());
  frames(32);
  assert.ok(samples.held);
  assert.ok(o.mesh.position.distanceTo(camera.position)<.38);
  assert.match(streetTarget().action,/^Put back/);
  samples.held.angle=k===1 ? PI/2 : -PI/2;
  assert.equal(streetTarget().action,k===1?'Stamp moon':'Stamp sun');
  frames(1);
  assert.ok(o.mesh.quaternion.angleTo(homeRot)>.2);
  assert.ok(useStreet());
  frames(32);
  assert.equal(samples.held,null);
  assert.equal(markedCount(),k+1);
  assert.equal(samples.marks[k],k===1?2:1);
  assert.ok(o.mesh.position.distanceTo(homePos)<.0001);
  assert.equal(scene.children.length,baseline);
  assert.ok(useStreet());
  frames(32);
  samples.held.angle=k===1 ? -PI/2 : PI/2;
  cancelStreet(true);
  assert.equal(samples.marks[k],k===1?2:1);
  assert.equal(samples.held,null);
  assert.equal(scene.children.length,baseline);
  at(o.x,o.z,.59,()=>obstacle(0,.6,1.2,.13));
  assert.equal(sampleTarget(),null);
}
const portfolio=saveStreet();
assert.deepEqual(portfolio.marks,[1,2,1]);
const potter={who:{id:'toki'},visited:[]},dyer={who:{id:'rin'},visited:[]};
restoreMarks([0,0,0]);
potter.who.hello='Welcome';
assert.equal(residentLine(potter)[0],'Welcome');
rememberMarket(potter,'met');
assert.match(residentLine(potter)[0],/Help me design/);
restoreStreet(portfolio);
assert.match(residentLine(potter)[0],/First Light/);
assert.match(residentLine(dyer)[0],/saffron/);
restoreMarks([2,2,1]);
assert.match(residentLine(potter)[0],/Moon Tide/);
assert.match(residentLine(dyer)[0],/indigo/);
restoreStreet(portfolio);
for(const bad of [null,[1,2],[1,2,3],[0,0,'1']]) restoreStreet({version:1,marks:bad});
assert.deepEqual(samples.marks,[1,2,1]);
// Cook in a rotated frame using the street action, including coarse
// 250 ms updates, a missed window, travel, and a storage round trip.
at(67,56,.72,()=>{grill.spot=streetObject(0,0); obstacle(0,0,.64,.42);});
face(grill.spot,.94);
assert.notEqual(streetTarget()?.kind,'grill');
player.pitch=-.56;
assert.equal(streetTarget()?.kind,'grill');
assert.ok(useStreet());
assert.ok(useStreet());
assert.equal(grill.batch.first,0);
const cake=grill.cake;
const heat=(ticks)=>{for(let n=0;n<ticks;n++) streetStep(.25);};
heat(23);
assert.match(streetTarget().action,/Burnt/);
assert.ok(useStreet());
assert.deepEqual(saveStreet().recipes,0);
player.yaw+=PI;
heat(1);
assert.equal(cake.visible,false);
player.yaw-=PI;
const baker={who:{id:'jun'},visited:[]}, sweet={who:{id:'ren'},visited:[]};
for(const [front,back,mask] of [[1,1,1],[1,1,1],[2,2,3],[1,2,7],[2,1,7]]) {
  assert.ok(useStreet());
  assert.equal(grill.cake,cake);
  heat(front*8);
  assert.match(streetTarget().action,/Flip/);
  assert.ok(useStreet());
  assert.equal(grill.batch.first,front);
  heat(back*8+2);
  assert.match(streetTarget().action,/Serve/);
  assert.ok(useStreet());
  assert.equal(grill.recipes,mask);
  assert.equal(cake.visible,false);
  assert.match(residentLine(sweet)[0],mask===7?/maple/:/golden/);
  if(mask===3) assert.match(residentLine(baker)[0],/deep roast/);
}
assert.match(residentLine(baker)[0],/All three/);
assert.ok(useStreet());
cancelStreet(true);
assert.equal(grill.batch,null);
assert.equal(grill.finish,null);
for(const seller of [sweet,baker]) {
  market.talking=seller;
  assert.equal(streetTarget().action,seller===sweet?'Choose maple':'Choose nori');
  assert.ok(useStreet());
  assert.equal(grill.finish,seller.who.id);
  assert.equal(grill.cake,null);
  assert.equal(market.talking,null);
  assert.ok(useStreet());
  assert.ok(grill.cake.visible);
  cancelStreet();
  market.talking=seller;
  assert.equal(streetTarget().action,'Say goodbye');
  endConversation();
}
const completed=saveStreet();
grill.finish=null;
restoreStreet({version:1,recipes:1,finish:'ren'});
restoreStreet({version:1,recipes:7,finish:'junk'});
assert.equal(grill.finish,null);
grill.recipes=0;
for(const bad of [8,-1,1.2,'3',null]) restoreStreet({version:1,recipes:bad});
assert.equal(grill.recipes,0);
restoreStreet(completed);
assert.equal(grillCount(),3);
assert.equal(grill.finish,'jun');
// Above Rin's paper. Check aim in a rotated bay, playback at 4 fps,
// a wrong answer, travel, composition and restoring a partial save.
at(-62,58,.82,()=>{
  chimes.spot=streetObject(0,0);
  chimes.bells=[-.39,0,.39].map(x=>streetObject(x,0));
  teaTrip.stock=streetObject(0,-.14);
});
const pointBell=n=>{
  face(chimes.spot,1.28);
  player.pitch=.21;
  const b=chimes.bells[n-1];
  player.yaw=Math.atan2(b.x-player.x,player.z-b.z);
  assert.equal(streetTarget()?.note,n);
};
pointBell(2);
teaTrip.job.stage='soaked';
player.pitch=-.41;
assert.equal(streetTarget()?.action,'Take fresh paper');
pointBell(1);
assert.ok(useStreet());
const ring=chimes.ring;
assert.ok(ring.layers.test(camera.layers));
assert.ok(!ring.layers.test(glazing.camera.layers));
assert.ok(ring.visible);
assert.ok(useStreet());
assert.equal(chimes.play.index,0);
heat(4);
assert.match(streetTarget().action,/Watch · Gold/);
heat(8);
assert.match(streetTarget().action,/Echo · Blue/);
pointBell(3);
assert.ok(useStreet());
assert.equal(chimes.round,0);
assert.equal(chimes.play,null);
assert.ok(useStreet());
cancelStreet(true);
assert.equal(chimes.play,null);
assert.equal(ring.visible,false);
for(const song of ['132','2312','31213']) {
  assert.ok(useStreet());
  for(const note of song) {
    assert.equal(chimes.play.song[chimes.play.index],note);
    heat(4);
  }
  assert.equal(chimes.play.listen,false);
  heat(35);
  for(const note of song) {
    pointBell(+note);
    assert.ok(useStreet());
  }
  assert.equal(chimes.round,song.length-2);
  assert.equal(chimes.ring,ring);
}
assert.match(residentLine(dyer)[0],/three notes/);
assert.ok(useStreet());
player.x+=4;
heat(1);
assert.equal(chimes.play,null);
for(const note of [1,3,2]) {pointBell(note);assert.ok(useStreet());}
assert.match(residentLine(dyer)[0],/your tune/);
const songSave=saveStreet();
assert.deepEqual(songSave.chimes,[3,'132']);
for(const invalid of [[1,'112'],[3,''],[3,'012'],[3,312],[3,'1111']]) {
  restoreStreet({version:1,chimes:invalid});
  assert.equal(chimes.tune,'');
}
restoreStreet(songSave);
assert.equal(chimes.tune,'132');
const rings=[],originalSound=soundAt;
soundAt=(...args)=>rings.push(args);
shopBell({x:70,z:60});
assert.equal(rings.pop()[0],'bell');
shopBell({x:-16,z:-118});
assert.deepEqual(rings.map(a=>a.slice(3)),[[1,0],[1.5,.19],[1.25,.38]]);
soundAt=originalSound;
// Spot links restore only the collection. A fresh market walk advances
// independently of the tea route and cannot replace another map pin.
const savedShops={...songSave,can:[1,false],bench:[0,0,0,1]};
samples.marks=[0,0,0];
grill.finish=chimes.tune=null;
grill.recipes=chimes.round=0;
samples.counters=chimes.bells;
guide=marketGoal();
assert.ok(guide.marketTrail);
for(let i=0;i<3;i++) {
  assert.equal(guide[0],samples.names[i]);
  stampSample({o:{style:i}},2);
}
assert.equal(guide[0],'Jun’s grill');
for(const [mask,expected] of [[0,/Gold/],[1,/Dark/],[3,/One gold/],[7,/Look up/]]) {
  grill.recipes=mask;
  marketAdvance();
  assert.match(guide[1],expected);
}
chimes.round=3;
marketAdvance();
assert.match(guide[1],/three notes/);
restoreShops(savedShops);
assert.equal(streetObjects.drink,null);
assert.equal(streetObjects.seat,null);
assert.deepEqual(samples.marks,songSave.marks);
assert.equal(grill.finish,'jun');
assert.equal(chimes.tune,'132');
marketAdvance();
assert.equal(guide,null);
guide=teaTrip.pin;
marketAdvance();
assert.equal(guide,teaTrip.pin);
// A live view qualifies only near its stop and with the subject framed.
// Check yaw wrap, mid-capture movement, storage failure and duplicate light.
const stops=[['Kaminarimon','',-25.61,-34.9],['Sumida River','',196,-34],['Ueno Park','',-1977,-648]];
const photoPose=i=>{
  const [,,x,y,z]=prints.views[i];
  player.x=stops[i][2];
  player.z=stops[i][3];
  player.yaw=2*PI+Math.atan2(x-player.x,player.z-z);
  player.pitch=Math.atan2(y-1.664,Math.hypot(x-player.x,z-player.z));
};
mode=0;
photoPose(0);
assert.equal(printTarget(),null);
prints.active=true;
player.pitch-=.24;
assert.equal(printTarget().dir,'up');
player.pitch+=.24;
assert.match(printTarget().action,/Capture Lantern/);
usePrint(printTarget());
player.z+=10;
printFrame();
assert.equal(printCount(),0);
assert.equal(printTarget(),null);
renderer={domElement:{width:640,height:400}};
document.createElement=()=>({
  getContext:()=>({drawImage:(view,...args)=>assert.deepEqual(args,[120,0,400,400,0,0,320,320])}),
  toDataURL:()=>'data:image/jpeg;base64,YQ=='
});
mode=0;
photoPose(0);
assert.equal(streetTarget().kind,'print');
useStreet();
printFrame();
assert.equal(printCount(),1);
assert.equal(printTarget(),null);
photoPose(1);
assert.ok(printTarget().switch);
mode=1;
assert.match(printTarget().action,/Skytree/);
useStreet();
printFrame();
assert.equal(printCount(),2);
prints.shots.fill(null);
printLoad();
assert.equal(printCount(),2);
blocked=true;
assert.equal(printSave(),false);
blocked=false;
const partial=prints.shots;
storage.set(prints.key,JSON.stringify({shots:[partial[0],partial[0],{light:1,src:'https://example.invalid/'}],lead:1}));
printLoad();
assert.equal(printCount(),1);
assert.equal(prints.lead,-1);
prints.shots=partial;
prints.active=true;
photoPose(2);
mode=2;
assert.match(printTarget().action,/Fountain/);
prints.shots[2]={...partial[0],light:2};
prints.lead=2;
assert.ok(printSave());
prints.lead=-1;
printLoad();
assert.deepEqual(printOrder(),[1,2,0]);
assert.match(residentLine({who:{id:'isao'},visited:[]})[0],/fountain/);
`;
for (const reduced of [false,true]) {
  new Function('T','assert','matchMedia',sources+'\n'+test)(T,assert,()=>({matches:reduced}));
}
console.log('Three Lights, wind chimes, glass, senbei grill, pottery seals, resident reactions, shop samples, doors, benches, loose objects, drink saves, recycling and tea delivery passed with normal and reduced motion.');
