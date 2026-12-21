// Run from the root with node tests/bench-break/choices.mjs.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const layer=name=>readFileSync('wards/taito/layers/'+name+'.js','utf8');
const code=layer('bench-break')+'\n'+layer('free-ride');
const storage=new Map();
let blocked=false;
const localStorage={
  getItem(k){if(blocked) throw Error(); return storage.get(k)},
  setItem(k,v){if(blocked) throw Error(); storage.set(k,v)}
};
function create(){
  return new Function('localStorage',code+`
    let dirty=false,guide=null,wall=false;
    const player={x:0,z:0,pitch:-.28,yaw:0},crowd={members:[]},streetObjects={machines:new Map(),drink:null};
    const clamp=(x,a,b)=>Math.min(b,Math.max(a,x)),crowdAngle=a=>Math.atan2(Math.sin(a),Math.cos(a));
    const PEOPLE_F2={item:8},drinkTypes=[['tea'],['coffee'],['soda'],['juice']];
    const clear=()=>true,streetReach=()=>!wall,savePlace=()=>{},crowdLists=()=>{};
    const removeDrink=()=>streetObjects.drink=null;
    const sounds=[],soundAt=(...args)=>sounds.push(args),notes=[],hint=t=>notes.push(t);
    const sprint={run:{bell:0}};
    const person=seed=>({on:true,x:0,z:-2,h:Math.PI,agent:{seed},i:0,data:new Float32Array(28),pose:3});
    streetObjects.machines.set(0,[{x:12,z:0,c:1,s:0},{x:5,z:0,c:1,s:0}]);
    return {b:benchBreak,visit:visitBench,route:benchGuide,aim:benchVisitor,person,crowd,player,
      put:flavor=>streetObjects.drink={state:'held',flavor},block:v=>wall=v,sounds,notes,
      ring(){sounds.length=0;bikeBell();return sounds}};
  `)(localStorage);
}
const g=create(),m=g.person(1);
g.crowd.members.push(m);
assert.equal(g.aim().person,m);
g.block(true);
assert.equal(g.aim(),null);
g.block(false);
m.h=0;
assert.equal(g.aim(),null);
m.h=Math.PI;
g.visit(m);
assert.equal(g.route()[2],5);
g.visit(m);
assert.equal(g.route(),null);
g.visit(m);
m.agent.seed=2;
assert.equal(g.route(),null,'pooled slot handed to a new person');
g.visit(m);
g.player.x=90;
assert.equal(g.route(),null);
g.player.x=0;
g.visit(m);
g.put(1);
assert.match(g.route()[0],/wants soda/);
g.visit(m);
assert.equal(g.b.mask,0);
assert.equal(m.shared,1);
g.visit(m);
assert.match(g.notes.at(-1),/Next time/);
assert.equal(g.ring().length,1);
for(const f of [0,1,1,2,3]){
  const who=g.person(f);
  g.put(f);
  g.visit(who);
  assert.equal(who.shared,f);
  assert.equal(g.b.mask,(2<<f)-1);
}
const saved=create();
assert.equal(saved.b.mask,15);
const bell=saved.ring();
assert.equal(bell.length,2);
assert.equal(bell[1][3],1.5);
assert.ok(bell[1][4]>0);
storage.set(g.b.key,'-1');
assert.equal(create().b.mask,0);
blocked=true;
const offline=create();
offline.put(3);
offline.visit(offline.person(3));
assert.equal(offline.b.mask,8);
console.log('Visitor targeting, cancellation, departure, other drinks, repeat offers, saves and bell unlock passed');
