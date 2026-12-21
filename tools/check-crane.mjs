// Offline controls, geometry, scoring and course solvability. No renderer.
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import * as T from '../vendor/three.module.min.js';
const layer=n=>readFileSync('wards/taito/layers/crane-'+n+'.js','utf8');
const engine=readFileSync('src/engine.js','utf8');
const random=engine.slice(engine.indexOf('function random('),engine.indexOf('function paint('));
const build=new Function('T',random+layer('flight')+layer('paper')+layer('ui')+`
  const PI=Math.PI,clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),reduced=false;
  return {flight,craneNew,craneMove,craneLane,craneResult,craneBook,craneModel,craneFlap}
`);
const {flight,craneNew,craneMove,craneLane,craneResult,craneBook,craneModel,craneFlap}=build(T);
for(const raw of [null,{},false,{birds:8,best:[1e10,-12],full:1}])
  assert.deepEqual(craneBook(raw),{birds:0,best:[0,0],full:false});
for(let id=-1;id<4;id++){
  const bird=craneModel(id);
  assert.equal(bird.children.length,3);
  for(const m of bird.children){
    const a=m.geometry.attributes;
    assert(a.position.array.every(Number.isFinite));
    assert.equal(a.color.count,a.position.count);
    assert.equal(a.position.count%3,0);
  }
  craneFlap(bird,1,.5);
  assert.equal(bird.children[1].rotation.z,-bird.children[2].rotation.z);
}
// Enumerate every path as a set of reachable populations. Backtrack an
// actual winning line without access to the generator's shuffle.
function solve(rows) {
  let paths=new Map([['000',[]]]);
  for(const {seals} of rows){
    const next=new Map();
    for(const [k,path] of paths)for(let i=0;i<2;i++){
      const a=[...k].map(Number);
      if(++a[seals[i]]<=3)next.set(a.join(''),[...path,i]);
    }
    paths=next;
  }
  return paths.get('333');
}
function play(r,path,hz,device='aim') {
  r.ready=false;
  let calls=0;
  for(let n=0;n<hz*30&&!r.finished;n++){
    const row=r.course[r.at];
    const aim=row?craneLane(r,row,path[r.at]):0;
    const error=aim-r.x-.036*r.v;
    const turn=Math.abs(error)<.075?0:Math.sign(error);
    craneMove(r,1/hz,turn,device==='aim'?aim:null,false,()=>calls++);
    assert(Math.abs(r.x)<=2.02&&r.glints.length<=2);
  }
  assert.equal(r.finished,true);
  assert.equal(calls,9);
  assert.equal(r.n,60.5);
  assert.equal(r.counts.reduce((a,b)=>a+b)+r.miss,9);
  return r;
}
for(const delivery of [false,true])for(const round of [0,1,2,3])for(const gust of [false,true]) {
  const variants=new Set(),book=craneBook(null);
  for(let day=20800;day<21165;day++) {
    const r=craneNew(day,gust,round,delivery),line=solve(r.course);
    assert.deepEqual(r.course,craneNew(day,gust,round,delivery).course);
    assert(line);
    // Neither side may be a free solution, even for perfect steering.
    for(const i of [0,1]){
      const counts=[0,0,0];
      for(const row of r.course)counts[row.seals[i]]++;
      assert(counts.some(n=>n!==3));
    }
    if(round){
      const rare=r.course.filter(row=>row.seals.includes(r.rare));
      assert.equal(rare.length,3);
      assert.notEqual(r.rare,craneNew(day,gust,round-1,delivery).rare);
    }
    variants.add(r.course.map(row=>row.seals.join('')).join(''));
    for(const [hz,device] of [[60,'aim'],[20,'aim'],[30,'keys']]){
      const trial=play(craneNew(day,gust,round,delivery),line,hz,device);
      assert.equal(trial.mask,7,JSON.stringify({day,gust,hz,device,line,miss:trial.miss,at:trial.at,counts:trial.counts}));
      assert(trial.score>=2160&&trial.score<=2700);
      craneResult(trial,book);
      assert.equal(book.birds,7);
      assert(book.full);
      assert.deepEqual(craneBook(JSON.parse(JSON.stringify(book))),book);
    }
  }
  assert(variants.size>350);
}
const idle=craneNew(21000);
for(const key of ['ready','paused','finished']){
  idle[key]=true;
  craneMove(idle,.2,1,null,true,()=>assert.fail());
  assert.equal(idle.n,4.5);
  idle[key]=false;
}
craneMove(idle,.2,-1,null,true,()=>assert.fail());
assert(idle.focus<2.21&&idle.n<5&&idle.x<0);
const still=craneNew(21001);
still.ready=false;
while(!still.finished)craneMove(still,.25,0,null,false,()=>{});
assert.equal(still.mask,0);
assert.equal(still.score,0);
assert.equal(still.miss,9);
console.log('Paper wishes passed · 5,840 course checks, 17,520 solved flights, rare seals, folded geometry, timing, pause, misses and records');
