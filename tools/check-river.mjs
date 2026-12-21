// Node 22+. Run the actual lesson, console and Three geometry without
// a browser, WebGL or a network. Raster art and final pixels need visual QA.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from '../vendor/three.module.min.js';

const read=f=>readFileSync(f,'utf8');
const engine=read('src/engine.js');
const source=engine.slice(engine.indexOf('function random('),engine.indexOf('function paint('))+
  ['river-fan','river-show','river-chimes'].map(n=>read('wards/taito/layers/'+n+'.js')).join('\n');
const book=new Map(),nodes=new Map();
let blocked=false;
const localStorage={
  getItem(k){if(blocked) throw Error();return book.get(k)??null},
  setItem(k,v){if(blocked) throw Error();book.set(k,v)}
};
const stub=()=>({style:{setProperty(){}},addEventListener(){},setAttribute(){},focus(){},replaceChildren(){},append(){},
  click(){if(!this.disabled&&!this.hidden)this.onclick?.()}});
const $=id=>{
  if(!nodes.has(id))nodes.set(id,stub());
  return nodes.get(id);
};
const document={hidden:false,createElement:stub};
const game=Function('T','localStorage','$','document',source+'\n'+`
  let day=21000,dirty=false,mode=1,guide={name:'a'},reduced=false;
  const PI=Math.PI,clamp=(x,a,b)=>Math.max(a,Math.min(x,b));
  const look={},scene=new T.Scene(),camera=new T.PerspectiveCamera(62,1.6,.06,9000);
  const player={x:22,z:-40,yaw:1.2,pitch:-.05},stops=Array.from({length:10},()=>['stop','',196,-34]);
  const teaTrip={item:{},job:{}},streetObjects={},sprint={},grill={},samples={},postcards={current:2,hunting:true};
  const streetAudio=null;
  const noop=()=>{},streetSound=noop,photo=noop,savePlace=noop,followClock=noop,fanPaint=noop,hint=noop;
  const paint=()=>new T.Texture(),teaDay=()=>day;
  const soundAt=noop, streetReach=()=>true, combine=()=>new T.Group();
  function prepChimes(){
    for(const t of windTunes)stops[t.stop].push(.1,0);
    buildChimes();
  }
  function menu(){fanClose()}
  function setLight(n){mode=n}
  function photoTrack(i){postcards.current=i;postcards.hunting=false}
  function travel([,,x,z,yaw,pitch]){menu();Object.assign(player,{x,z,yaw,pitch});guide=null}
  return {prepChimes,windTunes,windStep,ringChimes,riverChimeTarget,f:riverFan,fanOpen,fanStart,fanStep,fanPress,fanPick,fanRecord,fanPhrase,bindRiver,
    riverBegin,riverEnd,riverTick,riverPause,riverReplay,riverStrike,riverWalk,scene,camera,player,
    teaTrip,postcards,streetObjects,look,sprint,where:()=>[mode,guide],next:()=>day++,
    night:()=>mode=2,motion:v=>reduced=v};
`)(T,localStorage,$,document);
const {f,fanPhrase,fanRecord,fanPick,fanOpen,fanStep,fanPress,riverTick,riverWalk,riverBegin,riverEnd,riverStrike}=game;
const runs=new Set();
for(let day=21000;day<21365;day++) {
  for(let r=0;r<10;r++){
    const a=fanPhrase(day,r);
    assert.deepEqual(a,fanPhrase(day,r));
    assert.equal(a.length,Math.min(r+3,9));
    assert(a.every((n,i)=>n>=0&&n<5&&n!==a[i-1]));
    assert.equal(new Set(a.slice(0,3)).size,3);
  }
  runs.add([0,1,2].flatMap(r=>fanPhrase(day,r)).join(''));
}
assert(runs.size>350);
for(let i=0;i<5;i++){
  const a=(i-2)*.496;
  assert.equal(fanPick(420+234*Math.sin(a),357-234*Math.cos(a)),i);
}
assert.equal(fanPick(420,357),-1);
assert.equal(fanPick(0,0),-1);
assert.deepEqual(fanRecord({day:2,song:[.5],played:[6],cleared:-1,unlocked:1},2),fanRecord(null,2));
book.set(f.key,'nonsense');
game.bindRiver();
const untilEcho=()=>{
  for(let i=0;i<120 && f.phase!=='echo';i++)fanStep(.1);
  assert.equal(f.phase,'echo');
};
const answer=()=>{for(const n of f.notes)fanPress(n);assert.equal(f.phase,'won')};
fanOpen();
assert($('fanGo').hidden);
$('fanStart').click();
document.hidden=true;
fanStep(2);
assert.equal(f.cursor,0);
document.hidden=false;
fanStep(2);
assert.equal(f.cursor,1);
fanPress(2);
assert.equal(f.answer.length,0);
untilEcho();
fanPress((f.notes[0]+1)%5);
assert.equal(f.phase,'miss');
game.bindRiver();
fanOpen();
$('fanStart').click();
untilEcho();
answer();
assert.equal(f.book.clean,0);
for(let r=1;r<3;r++){
  $('fanStart').click();
  untilEcho();
  if(r===1) {
    fanPress((f.notes[0]+1)%5);
    assert.equal(f.book.cleared,1);
    untilEcho();
    $('fanStart').click();
    fanStep(.56);
    assert(f.hold>.5);
    untilEcho();
  }
  answer();
}
assert.equal(f.book.clean,1);
assert(f.book.unlocked);
assert(!$('fanGo').hidden);
$('fanCompose').click();
fanPress(4);fanPress(3);
assert($('fanGo').disabled);
fanPress(1);fanPress(2);$('fanStart').click();
assert.deepEqual(f.book.song,[4,3,1]);
const origin={...game.player},where=game.where();
game.streetObjects.seat={};
$('fanGo').click();assert(!f.show);
game.streetObjects.seat=null;
$('fanGo').click();
assert.deepEqual(f.show.notes,[4,3,1]);
game.riverPause();
riverTick(2);riverStrike(1);
assert.equal(f.show.bursts.length,0);
game.riverPause();
const stage=f.stage;
assert.equal(stage.root.children.length,2);
for(const [paper,stageName] of ['new','shared','mended'].entries()){
  riverEnd(true);
  assert.deepEqual(game.player,origin);
  assert.deepEqual(game.where(),where);
  assert.equal(game.postcards.current,2);
  assert(game.postcards.hunting);
  game.teaTrip.job.stage=stageName;
  game.look.quality=paper===1?'speed':'balanced';
  riverBegin(f.book.song);
  assert.equal(f.stage,stage);
  assert.equal(game.where()[0],2);
  for(let i=0;i<100 && !f.show.finale;i++)riverTick(.1);
  assert(f.show.finale);
  assert.equal(f.show.bursts.at(-1).emblem,paper);
  for(let i=0;i<10;i++)riverTick(.1);
  for(const mesh of stage.root.children){
    const {drawRange,attributes}=mesh.geometry;
    assert(drawRange.count>0&&drawRange.count<attributes.position.count);
    for(const attr of Object.values(attributes))assert(attr.array.every(Number.isFinite));
  }
  game.riverReplay();
  assert.equal(f.show.bursts.length,0);
  for(let i=0;i<100;i++){
    riverStrike(i%5);riverTick(.17);
    assert(f.show.bursts.length<=9);
  }
  for(let i=0;i<30;i++)riverTick(.1);
  assert(stage.root.children.every(m=>!m.visible));
}
riverEnd(true);
assert(!stage.root.visible);
game.next();fanOpen();
assert(f.book.unlocked);assert.equal(f.book.cleared,0);assert.equal(f.book.clean,0);
assert.deepEqual(f.book.played,[4,3,1]);
game.night();
riverWalk(.1);
Object.assign(game.player,{x:196,z:-34,yaw:1.88});
game.motion(true);riverWalk(.1);assert(!f.walk);
game.motion(false);riverWalk(.1);assert(f.walk);
assert.deepEqual(f.walk.notes,[4,3,1]);
for(let i=0;i<150;i++)riverWalk(.1);
assert(!f.walk);assert(!stage.root.visible);
game.player.x=120;riverWalk(.1);
game.player.x=196;riverWalk(.1);
assert(f.walk);
game.sprint.active=true;riverWalk(.1);assert(!f.walk);
game.sprint.active=false;
game.motion(true);riverBegin(f.book.song);riverTick(.3);
assert(f.show.bursts[0].age>0);
for(let i=0;i<140;i++)riverTick(.1);
assert(f.show.finale && !f.show.bursts.length);
riverEnd(true);
game.motion(false);
game.prepChimes();
game.postcards.current=-1;
fanOpen();$('fanCompose').click();
while(f.book.song.length)$('fanStart').click();
for(const t of game.windTunes){
  Object.assign(game.player,{x:t.x-2*Math.sin(t.yaw),z:t.z+2*Math.cos(t.yaw),yaw:t.yaw+Math.PI});
  assert.equal(game.riverChimeTarget(),undefined);
  game.player.yaw=t.yaw;
  assert.equal(game.riverChimeTarget().o,t);
  game.ringChimes(t);
  game.windStep(.1);
  assert.notEqual(t.bells[0].rotation.z,0);
  for(let i=0;i<50;i++)game.windStep(.1);
  assert.equal(f.ringing,null);
  assert(t.bells.every(b=>b.rotation.z===0));
  fanOpen();$('fanCompose').click();
  $('fanTune'+game.windTunes.indexOf(t)).click();
  assert(f.preview);
  for(let i=0;i<24;i++)fanStep(.1);
  assert.equal(f.preview,null);
}
assert.equal(f.book.found,7);
assert.deepEqual(f.book.song,game.windTunes.flatMap(t=>t.notes));
assert($('fanTune0').disabled);
game.bindRiver();
assert.equal(f.book.found,7);
assert.equal(f.book.song.length,12);
blocked=true;
game.bindRiver();fanOpen();
game.fanStart();untilEcho();answer();
assert(f.temporary);assert.equal(f.book.cleared,1);
console.log('River lights passed · '+runs.size+' daily songs, retries, unlocks, controls, three finales, street chimes, particles, night walks, saves and returns');
