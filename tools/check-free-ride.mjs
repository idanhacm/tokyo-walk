// Exercise the bike with the real ward collision code and input bindings.
// World fixtures, controls, sound outputs and draw objects are stand-ins.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(p,'utf8');
const engine=read('src/engine.js'), walk=read('src/walk.js');
const piece=(a,b)=>walk.slice(walk.indexOf(a),walk.indexOf(b,walk.indexOf(a)));
const sources=[
  engine.slice(engine.indexOf('function inside(')),
  read('wards/taito/layers/ride.js'),read('wards/taito/layers/free-ride.js'),
  piece('const remappable =','const lookKey ='),piece('function turn(','function light()'),
  piece('function inspect()','function reset()'),piece('let padButtons =','// A push straight'),
  piece('function step(t)','// Dynamic resolution.')
].join('\n');
const tests=`
const storage=new Map(),nodes=new Map(),sounds=[],player={};
let unavailable=false,dirty=false,bob=0,walked=0,stride=0;
const localStorage={
  getItem(k){if(unavailable)throw Error();return storage.get(k)},
  setItem(k,v){if(unavailable)throw Error();storage.set(k,v)}
};
const $=id=>{if(!nodes.has(id))nodes.set(id,{hidden:true});return nodes.get(id)};
const partScope=null,registering=false,overlay={hidden:true},keys=new Set(),rideTaps=new Set(),stick=[0,0],look={speed:1};
const data={border:[-100,-100,100,-100,100,100,-100,100],water:[]};
const streetObjects={},samples={},teaTrip={},market={},crowd={members:[]},traffic={cars:[]},surfaceWet={value:0};
const view={focus(){}},clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const pad={mapping:'standard',buttons:Array.from({length:17},()=>({pressed:false})),axes:[0,0,0,0]};
const navigator={getGamepads:()=>[pad]};
let changedViews=0;
function switchView(){changedViews++}
function press(i){pad.buttons[i].pressed=true;gamepad(.02);pad.buttons[i].pressed=false;gamepad(.02)}
function hint(){}
function reset(){ keys.clear(); }
function menu(){reset();overlay.hidden=true}
function soundAt(name){sounds.push(name)}
const vector=()=>({set(x,y,z){Object.assign(this,{x,y,z})}});
sprintKit=()=>({root:{},gates:[{visible:true}],bike:{position:vector(),rotation:vector()},
  axles:Array.from({length:4},()=>({rotation:vector()}))});
bikeStand=()=>({position:vector(),rotation:{},userData:{}});
const streetReach=()=>true;
const home=()=>{
  sprintEnd();
  Object.assign(player,{x:3,z:7,yaw:0,pitch:0});
  bikeMount();
  assert.ok(streetRiding());
  assert.equal(player.x,3);assert.equal(player.z,7);
  assert.ok(!sprint.kit.gates[0].visible && !$('cycleHud').hidden);
  assert.equal(sprintReserved(190,-26,.5),false);
};
bindBike();
pad.buttons[6].pressed=true;
assert.ok(gamepad(.02).run);
assert.equal(changedViews,0);
pad.buttons[6].pressed=false;
press(7);
assert.equal(changedViews,1);
const old={W:'V',A:'A',S:'S',D:'D',E:'E',Q:'Q',X:'X',T:'T',B:'B'};
const bindings=validKeys(old);
assert.equal(bindings.W,'V');
assert.ok(bindings.V && bindings.V!=='V' && bindings.V!=='B');
look.bindings=bindings;
assert.equal(walkKey('KeyV'),'KeyW');
assert.equal(walkKey('Key'+bindings.V),'KeyV');
home();
rideTaps.add('KeyW');step(.25);
assert.ok(sprint.run.speed>.1 && sprint.run.speed<.4,'one bounded tap between frames');
assert.equal(rideTaps.size,0);
keys.add('KeyW');step(.25);step(.25);keys.clear();
const peak=sprint.run.speed;
step(.25);assert.ok(sprint.run.speed<peak && sprint.run.speed>0);
assert.equal(walked,0);
const beforeYaw=player.yaw;
turn(.6,0,1);step(.1);
assert.ok(player.yaw>beforeYaw && sprint.run.heading===0);
assert.equal(player.x,3);
stick[0]=.6;stick[1]=.7;step(.25);stick.fill(0);
assert.ok(player.x>3 && sprint.run.heading>0);
const distance=sprint.run.total;
$('cycleExit').onclick();
assert.ok(!streetRiding() && $('cycleHud').hidden);
assert.ok(sprint.parked.visible);
player.pitch=-.65;
player.yaw=Math.atan2(sprint.parked.position.x-player.x,player.z-sprint.parked.position.z);
assert.equal(parkedBikeTarget().kind,'bike');
bikeMount(true);
assert.ok(streetRiding() && !sprint.parked.visible);
assert.equal(player.yaw,sprint.parked.userData.heading);
press(1);press(15);
assert.ok(streetRiding());
assert.ok(Math.abs(sprint.run.total-distance)<.01);
pad.axes[1]=-1;step(.25);pad.axes[1]=0;
assert.ok(sprint.run.speed>0);
press(0);press(0);
assert.deepEqual(sounds,['cycleBell']);
const other={x:player.x,z:player.z-4,on:true,agent:{bike:true,seed:8}};
crowd.members.push(other);
for(let i=0;i<4;i++)step(.25);
press(0);step(.25);assert.equal(other.glance,undefined);step(.25);
assert.equal(other.glance,1.3);
assert.equal(sounds.at(-1),'replyBell');
step(.25);press(0);step(.25);step(.25);
assert.equal(sounds.at(-1),'cycleBell','one reply per cyclist');
other.agent.seed++;
step(.25);press(0);other.agent.seed++;step(.25);step(.25);
assert.equal(sounds.at(-1),'cycleBell','despawn cancels response');
crowd.members.length=0;
press(1);assert.ok(!sprint.active);
teaTrip.item={owner:'held'};bikeMount();assert.ok(!sprint.active);
teaTrip.item=null;
const ride=fps=>{
  home();
  for(let i=0;i<fps*4;i++)bikeStep(1/fps,1,.15);
  return [player.x,player.z,sprint.run.m];
};
const fast=ride(120),slow=ride(4);
assert.ok(fast.every((n,i)=>Math.abs(n-slow[i])<.14));
function braking(wet) {
  home();surfaceWet.value=wet;
  for(let i=0;i<12;i++)bikeStep(.25,1,0);
  const m=sprint.run.m;
  for(let i=0;i<120 && sprint.run.speed>0;i++)bikeStep(1/60,-1,0);
  assert.equal(sprint.run.speed,0);
  return sprint.run.m-m;
}
assert.ok(braking(1)>braking(0));
home();
bikeStep(.25,-1,0);
assert.equal(sprint.run.speed,0);
for(let i=0;i<7;i++)bikeStep(.25,-1,0);
assert.ok(sprint.run.speed<0 && sprint.run.speed>=-1.56 && player.z>8);
assert.ok(sprint.run.m>1 && sprint.run.total>=sprint.run.m);
bikeStep(.2,-1,1);
assert.ok(sprint.run.heading<0);
for(let i=0;i<3;i++)bikeStep(.25,0,0);
assert.equal(sprint.run.speed,0);
sprintEnd();
surfaceWet.value=0;
const stop=(reason,limit)=>{
  home();
  for(let i=0;i<16;i++)bikeStep(.25,1,0);
  assert.equal(sprint.run.speed,0);
  assert.equal(sprint.run.blocked,reason);
  assert.ok(player.z>=limit && player.z<limit+2);
};
crowd.members.push({on:true,x:3,z:-2});
stop('Yield',-1);
const group={x:3,z:-2,o:0,ot:0,spread:.12};
bikeGiveWay(group,0,-1);assert.equal(group.ot,0);
$('cycleBell').onclick();bikeGiveWay(group,0,-1);
assert.ok(Math.abs(group.ot)>1);
group.ot=0;group.x=10;bikeGiveWay(group,0,-1);assert.equal(group.ot,0);
crowd.members.length=0;
traffic.cars.push({x:3,z:-4,hx:1,hz:0,len:4.2,wid:1.8});
stop('Traffic',-2.1);
traffic.cars.length=0;
data.water.push([[-12,-6,12,-6,12,-20,-12,-20]]);
stop('Blocked',-5.1);
data.water.length=0;
block([-12,-9,12,-9,12,-9.04,-12,-9.04]);
stop('Blocked',-8);
sprintEnd();player.z=-8;bikeMount();assert.ok(!sprint.active);
unavailable=true;home();bikeStep(.25,1,0);sprintEnd();
assert.equal(bikeOdometer(),0);
assert.ok(!sprint.active);
`;
for(const reduced of [false,true]) Function('assert','reduced',sources+'\n'+tests)(assert,reduced);
// Check the long stretches against the ward's raw building footprints
// and shoreline. Live furniture and pedestrians are separate browser tests.
const rideMap=`
Object.assign(data,city);
for(const [kind,...poly] of data.buildings)block(poly);
let passed=0;
for(const [kind,...p] of data.roads) for(let i=2;i<p.length;i+=2){
  const [x,z,X,Z]=p.slice(i-2,i+2);
  if(Math.hypot(X-x,Z-z)<120) continue;
  Object.assign(player,{x,z,yaw:Math.atan2(X-x,z-Z)});
  sprint.active=false;
  bikeMount();
  assert.ok(streetRiding(),'cannot mount at '+x+','+z);
  for(let n=0;n<50;n++){
    bikeStep(.25,1,0);
    assert.ok(clear(player.x,player.z));
  }
  assert.ok(sprint.run.m>90,'blocked on a long street at '+x+','+z);
  passed++;
}
assert.ok(passed>0);
return passed;
`;
const checkMap=Function('assert','city','reduced',sources+'\n'+tests.slice(0,tests.indexOf('const home='))+rideMap);
console.log('Long streets ridden at 4 fps:',checkMap(assert,JSON.parse(read('wards/taito/map.json')),false));
console.log('Free cycling, inputs, yielding, wet braking, thin obstacles, traffic, water and saves passed.');
