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
  const streetObjects={}, samples={}, teaTrip={}, market={}, look={};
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
    sprintStart,sprintStep,sprintEnd,sprintRecord,teaTrip,streetObjects};
`)(localStorage,$,player);
const {sprint,sprintMove,sprintNew,sprintPoint,sprintReserved,sprintMedal,sprintPace,
  sprintStart,sprintStep,sprintEnd,sprintRecord,teaTrip,streetObjects}=game;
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
