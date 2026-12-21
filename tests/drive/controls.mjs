// Exercise the real car and zebra logic without a renderer or a live clock.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const layer=n=>readFileSync('wards/taito/layers/'+n+'.js','utf8');
const crossings=layer('people-places');
const source=[layer('kerb'),layer('lantern-lift'),
  crossings.slice(crossings.indexOf('function crowdRound('),crossings.indexOf('function crowdCrossEnd('))].join('\n');
Function('assert',source+`
const PI=Math.PI,clamp=(v,l,h)=>Math.max(l,Math.min(h,v));
const player={},surfaceWet={value:0},reduced=false,impact={active:false},traffic={cars:[]},sprint={active:true};
const clear=()=>true, $=()=>({}),bikeNeighbours=()=>{},streetSound=()=>{},soundAt=()=>{},hint=()=>{};
const peopleRemoteWrap=v=>v,localFigure=()=>({h:0,hy:0});
let dirty=false;
function init(wet=0){
  surfaceWet.value=wet;
  Object.assign(player,{x:0,z:0,yaw:0});
  traffic.pilot={roll:0,R:.31,hw:.9,len:4.6};
  return sprint.run={model:{len:4.6,wid:1.8},car:{matrix:[]},pilot:traffic.pilot,
    heading:0,m:0,speed:0,bell:0,near:[],look:0};
}
function stop(wet,hz){
  const r=init(wet),dt=1/hz;
  for(let i=0;i<2*hz;i++)driveStep(r,dt,1,0);
  const start=r.m;
  for(let i=0;i<hz*2 && r.speed>0;i++)driveStep(r,dt,-1,0);
  assert.equal(r.speed,0);
  assert.equal(r.pilot.brake,1);
  assert.ok(!r.backing);
  const d=r.m-start;
  for(let i=0;i<hz;i++)driveStep(r,dt,-1,0);
  assert.ok(r.speed<0 && r.backing && r.pilot.reverse);
  assert.equal(r.pilot.brake,0);
  return d;
}
for(const hz of [4,15,30,60]){
  const dry=stop(0,hz),wet=stop(1,hz);
  assert.ok(dry>4.7 && dry<5 && wet>dry+.85);
}
const r=init();
driveStep(r,.25,.01,.015);
assert.equal(r.speed,0);
driveStep(r,.25,1,.46);
assert.ok(r.heading>0 && r.pilot.steer>0 && r.pilot.roll>0);
const car=traffic.pilot;
Object.assign(car,{x:0,z:0,hx:1,hz:0,v:0,reverse:false});
assert.equal(crowdRound({x:0,z:4},0,-4)[2],car);
car.v=4;
assert.equal(crowdRound({x:0,z:4},0,-4),null);
assert.ok(crowdPassing({x:5,z:3},5,-3));
assert.ok(!crowdPassing({x:-5,z:3},-5,-3));
car.reverse=true;
assert.ok(crowdPassing({x:-5,z:3},-5,-3));
assert.ok(!crowdPassing({x:5,z:3},5,-3));
assert.equal(traffic.cars.length,0);
const f=lanternLift;
for(const b of f.stops)b.string={visible:false};
function arrive(b,m,speed){
  Object.assign(player,{x:b.x,z:b.z});
  Object.assign(r,{m,speed});
  liftHail(r);
}
arrive(f.start,0,3);
assert.ok(!r.passenger);
arrive(f.start,0,0);
assert.ok(r.passenger);
arrive(f.stops[0],31,6);
assert.ok(r.passenger && !f.mask);
arrive(f.stops[0],31,0);
assert.equal(f.mask,1);
assert.ok(f.near && !r.passenger);
arrive(f.stops[0],31,0);
assert.ok(r.passenger && liftGuide()===f.stops[1].sign);
arrive(f.stops[0],52,0);
assert.ok(r.passenger);
arrive(f.stops[1],62,0);
assert.ok(!r.passenger && f.mask===3);
assert.ok(f.stops.every(b=>b.string.visible));
assert.ok(!liftWaiting(player.x,player.z));
console.log('Wet stopping distance, reverse, steering, zebra reactions and two consecutive lifts passed');
`)(assert);
