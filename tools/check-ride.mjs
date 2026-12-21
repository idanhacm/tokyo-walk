// Run with node tools/check-ride.mjs from the project root.
// Exercise the live layer without WebGL. World geometry is tested separately.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const source=readFileSync('wards/taito/layers/ride.js','utf8');
const storage=new Map(), nodes=new Map(), player={};
let blocked=false;
const localStorage={
  getItem(key){if(blocked) throw Error('blocked'); return storage.get(key)??null},
  setItem(key,value){if(blocked) throw Error('blocked'); storage.set(key,value)},
};
const $=id=>{
  if(!nodes.has(id)) nodes.set(id,{hidden:true,style:{}});
  return nodes.get(id);
};
const game=Function('localStorage','$','player',source+'\n'+`
  const clamp=(x,a,b)=>Math.max(a,Math.min(x,b));
  const view={focus(){}}, streetObjects={}, samples={}, teaTrip={}, market={}, look={};
  const locked=()=>false, matchMedia=()=>({matches:false});
  let dirty=false, reduced=false, builds=0;
  function reset(){}
  function hint(){}
  function menu(){}
  function soundAt(){}
  function travel([,,x,z,yaw,pitch]){sprintEnd();Object.assign(player,{x,z,yaw,pitch});}
  sprintKit=()=>({root:{},build:++builds});
  sprintPose=()=>{};
  return {sprint,sprintMove,sprintNew,sprintPoint,sprintReserved,sprintMedal,sprintPace,
    sprintStart,sprintStep,sprintEnd,sprintRecord,sprintCourse,sprintSwitch,sprintInput,sprintAdvice,teaTrip,streetObjects};
`)(localStorage,$,player);
const {sprint,sprintMove,sprintNew,sprintPoint,sprintReserved,sprintMedal,sprintPace,
  sprintStart,sprintStep,sprintEnd,sprintRecord,sprintCourse,sprintSwitch,sprintInput,sprintAdvice,teaTrip,streetObjects}=game;
const {length,gates,key}=sprint;
assert.equal(gates.at(-1)[0],length);
assert.ok(gates.every(([m,lane],i)=>m>(i?gates[i-1][0]:0) && Math.abs(lane)<sprint.width));
const r=sprintNew();
sprintMove(r,.25,0,1);
assert.equal(r.elapsed,0);
assert.equal(r.m,0);
for(let i=0;i<10;i++) sprintMove(r,.1,1,1);
assert.ok(r.speed>3 && r.lane>0);
for(let i=0;i<10;i++) sprintMove(r,.1,-1,0);
assert.equal(r.speed,0);
const x=r.m;
sprintMove(r,.2,-1,0);
assert.equal(r.m,x);
function race(fps,aim){
  const r=sprintNew(), calls=[];
  for(let i=0;i<fps*55 && !r.finished;i++) {
    const offset=gates[r.splits.length][1]-r.lane-r.lateral*.095;
    sprintMove(r,1/fps,1,aim && Math.abs(offset)>.04?Math.sign(offset):0,hit=>calls.push(hit));
    assert.ok(Math.abs(r.lane)<=sprint.width && r.speed<=11.8 && r.speed>=0);
  }
  assert.ok(r.finished);
  assert.equal(calls.length,gates.length);
  assert.equal(calls.filter(Boolean).length,r.hits);
  assert.equal(r.m,length);
  assert.equal(r.speed,0);
  assert.equal(r.penalty,(gates.length-r.hits)*1.5);
  assert.ok(Math.abs(r.splits.at(-1)-r.elapsed-r.penalty)<1e-8);
  const time=r.elapsed;
  sprintMove(r,.25,1,0,()=>assert.fail('extra gate'));
  assert.equal(time,r.elapsed);
  return r;
}
const gold=race(120,true);
for(const fps of [10,24,30,60,90,120,144]) {
  const run=race(fps,true);
  assert.equal(run.hits,12);
  assert.equal(sprintMedal(run),'Gold');
  assert.ok(Math.abs(gold.elapsed-run.elapsed)<.04);
}
const straight=race(4,false);
assert.match(sprintAdvice(straight),/Gate 4 .*126 cm too far right/);
assert.ok(straight.penalty>0 && straight.elapsed>gold.elapsed);
assert.equal(sprintMedal(straight),'Finished');
assert.equal(sprintMedal({hits:10,elapsed:28,penalty:3}),'Silver');
assert.equal(sprintMedal({hits:8,elapsed:28,penalty:6}),'Bronze');
for(const bad of ['null','[1234]','{','{}',JSON.stringify(gold.splits.toReversed()),JSON.stringify(gates.map((_,i)=>i))]){
  storage.set(key,bad);
  assert.equal(sprintRecord(),null);
}
storage.set(key,JSON.stringify(gold.splits));
assert.deepEqual(sprintRecord(),gold.splits);
assert.equal(sprintPace(gold.splits,0),0);
for(let i=0;i<gates.length;i++)
  assert.ok(Math.abs(sprintPace(gold.splits,gold.splits[i])-100*gates[i][0]/length)<1e-8);
const inside=sprintPoint(40,.5);
assert.ok(!sprintReserved(inside.x,inside.z,.3));
teaTrip.item={owner:'held'};
sprintStart();
assert.ok(!sprint.active);
teaTrip.item=null;
streetObjects.seat={};
sprintStart();
assert.ok(!sprint.active);
streetObjects.seat=null;
sprintStart();
assert.ok(sprint.active && !$('rideHud').hidden);
assert.ok(sprintReserved(inside.x,inside.z,.3));
assert.ok(!sprintReserved(0,0,.3));
for(let i=0;i<400 && !sprint.run.finished;i++) sprintStep(.1,1,0);
assert.ok(sprint.run.finished && !sprint.run.record);
assert.deepEqual(sprintRecord(),gold.splits);
sprintStart();
assert.equal(sprint.kit.build,1);
assert.equal(sprint.run.m,0);
sprintEnd();
assert.ok(!sprint.kit.root.visible && $('rideHud').hidden);
assert.ok(!sprintReserved(inside.x,inside.z,.3));
blocked=true;
sprint.best=null;
sprintStart();
for(let i=0;i<400 && !sprint.run.finished;i++) sprintStep(.1,1,0);
assert.ok(sprint.run.record && sprint.run.unsaved);
sprintEnd();
sprintStart();
assert.equal(sprint.best.length,12);
console.log('Sumida Sprint passed. Clean run '+gold.elapsed.toFixed(2)+' s, straight line '+straight.splits.at(-1).toFixed(2)+' s.');

// Feed the same steering policy to the live integrator and the actual HUD.
// The slower policy still hits every gate, off-centre by nearly half a metre.
function steer(r,miss=0){
  const d=sprint.gates[r.splits.length][1]-r.lane-r.lateral*.095+miss;
  return Math.abs(d)<.04?0:Math.sign(d);
}
function slalom(fps,miss=0){
  const attempt=sprintNew();
  for(let i=0;i<fps*50 && !attempt.finished;i++)
    sprintMove(attempt,1/fps,1,steer(attempt,miss),()=>{});
  assert.ok(attempt.finished);
  assert.equal(attempt.hits,12);
  return attempt;
}
const realNow=Date.now;
try {
  sprintEnd();
  blocked=false;
  let now=20600*86400000+15*3600000-2000;
  Date.now=()=>now;
  const old=storage.get(key);
  sprintStart(true);
  assert.equal(sprint.day,20600);
  assert.deepEqual(sprint.gates,sprintCourse(sprint.day));
  assert.equal(sprint.best,null);
  assert.ok(!$('rideSwitch').hidden);
  const wide=slalom(30,.48);
  sprintStep(1/30,1,0);
  assert.ok($('rideSwitch').hidden && !$('rideLine').hidden);
  sprintSwitch();
  assert.ok(sprint.run.daily && sprint.run.started);
  for(let j=0;j<1300 && !sprint.run.finished;j++) sprintStep(1/30,1,steer(sprint.run));
  const clean=sprint.run;
  assert.equal(clean.perfect,12);
  assert.equal(sprintMedal(clean),'Master');
  assert.ok(clean.record && !clean.unsaved);
  assert.ok(wide.splits.at(-1)>clean.splits.at(-1)+.5);
  assert.equal(storage.get(key),old);
  assert.deepEqual(sprintRecord(),clean.splits);
  sprintStart();
  assert.deepEqual(sprint.best,clean.splits);
  sprintSwitch();
  assert.equal(sprint.gates,gates);
  assert.deepEqual(sprint.best,gold.splits);
  sprintSwitch();
  assert.deepEqual(sprint.best,clean.splits);
  sprintStep(.05,1,0);
  now+=3000;
  sprintStep(.05,1,0);
  assert.equal(sprint.day,20600);
  sprintStart();
  assert.equal(sprint.day,20601);
  assert.equal(sprint.best,null);
  assert.notDeepEqual(sprint.gates,sprintCourse(20600));
  blocked=true;
  for(let j=0;j<1300 && !sprint.run.finished;j++) sprintStep(1/30,1,steer(sprint.run));
  assert.ok(sprint.run.unsaved);
  sprintSwitch();
  sprintSwitch();
  assert.equal(sprint.best.length,12);
  sprintEnd();
  console.log('Daily precision passed. Clean '+clean.splits.at(-1).toFixed(2)+' s, wide '+wide.splits.at(-1).toFixed(2)+' s.');
  let worst=0;
  for(let day=20600;day<20965;day++){
    sprint.day=day;
    sprint.gates=sprintCourse(day);
    assert.ok(sprint.gates.every(([m,l],i)=>Math.abs(l)<sprint.width && m-(sprint.gates[i-1]?.[0]??0)>=14));
    for(const fps of [15,30,60]){
      const attempt=slalom(fps);
      assert.equal(sprintMedal(attempt),'Master','day '+day+' at '+fps+' fps');
      worst=Math.max(worst,attempt.splits.at(-1));
    }
  }
  // Exercise the actual step and a circular pad. Leave 200 ms after
  // each pass before responding to the next cue.
  for(let day=20600;day<20965;day++){
    sprint.day=day;
    sprint.gates=sprintCourse(day);
    for(const tilt of [.57,Math.SQRT1_2,.82]){
      const r=sprint.run=sprintNew();
      let changed=0;
      for(let i=0;i<1400 && !r.finished;i++){
        const n=r.splits.length, side=i-changed<6?0:steer(r)*tilt;
        sprintInput(r,1/30,Math.sqrt(1-side*side),side);
        if(n!==r.splits.length) changed=i;
      }
      assert.equal(sprintMedal(r),'Master','round stick day '+day+' tilt '+tilt);
      assert.match($('rideAdvice').textContent,/centred|centre/);
    }
  }
  console.log('Circular stick passed at three steering angles on all 365 daily layouts.');
  console.log('365 daily layouts passed at 15, 30 and 60 Hz. Slowest centred time '+worst.toFixed(2)+' s.');
} finally { Date.now=realNow; }
