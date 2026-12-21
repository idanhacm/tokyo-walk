// Run from the source root with node tools/check-impact.mjs.
// Exercise the shipped batches, projectiles and controls without a GPU.
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import * as T from '../vendor/three.module.min.js';
const read=file=>readFileSync(file,'utf8');
const engine=read('src/engine.js'), sky=read('src/sky.js');
const source=[
  engine.slice(0,engine.indexOf('function paint(')),
  engine.slice(engine.indexOf('const groundKeys =')),
  sky.slice(sky.indexOf('function streetBounds('),sky.indexOf('function streetRange(')),
  ...['art','combat','fx','input','world'].map(name=>read('wards/taito/layers/impact-'+name+'.js')),
].join('\n');
const check=new Function('T','assert',`
const matchMedia=()=>({matches:false}), elements={};
const document={getElementById:id=>elements[id]??={style:{},classList:{toggle(){}},setAttribute(){}}};
${source}
const noop=()=>{}, view={focus:noop}, overlay={hidden:true}, session=null, flight={}, sprint={}, riverFan={};
const keys=new Set(), reset=()=>keys.clear(), streetObjects={}, teaTrip={}, market={}, registering=false;
const crowdAngle=t=>Math.atan2(Math.sin(t),Math.cos(t)),crowd={drawMembers:[]}, samples={nearby:[]}, glazing={}, freight={}, windTunes=[], looseItems=[];
const vehicleFleet={placed:new Map()}, bicycles={placed:new Map()}, traffic={cars:[]};
const data={border:[-60,-60,60,-60,60,60,-60,60],water:[]}, stops=[['Start','',0,0,0]];
const paint=()=>new T.Texture(), templeWay=()=>false, soundAt=noop, streetSound=noop;
const photoStop=noop, sampleReset=noop, endPull=noop, vehicleStream=noop, safe=(x,z)=>[x,z];
const tap=k=>{assert(impactKey({preventDefault:noop},k)); keys.delete(k)};
const seconds=(t,hz)=>{for(let i=0;i<Math.round(t*hz);i++)impactStep(1/hz)};
materials.plain=materials.trim=new T.MeshBasicMaterial();
const owner={id:'building:test',name:'Building',structure:true};
function building(){
  return combine(()=>cityPart(owner.name,()=>{
    box(0,0,-6,2,5,2,0x666666);
    obstacle(0,-6,2,2);
    cityPart('Sign',()=>box(0,1.15,-4.85,1,1,.10,0xff0000,'trim'));
  },owner));
}
const street=building(), geometry=street.children[0].geometry, original=geometry.index.array.slice();
assert.equal(street.children.length,1);
assert(!clear(0,-6));
camera.position.set(0,1.664,0);
for(const hz of [15,30,60]){
  tap('Digit1');
  const m={on:true,kind:'adult',data:[1.76],x:0,z:-1.23,h:0};
  crowd.drawMembers=[m];
  for(let i=0;i<3;i++){tap('Space');seconds(.4,hz)}
  assert.equal(m.impactPose.hp,0);
  seconds(6,hz);assert(!m.impactPose);
  crowd.drawMembers=[];
  assert.equal(impactAim(8)?.name,'Sign');
  tap('KeyE');assert.equal(impact.held.name,'Sign');
  assert.equal(impactAim(8)?.name,'Building');
  assert(!clear(0,-6));
  crowd.drawMembers=[m];tap('KeyE');seconds(2,hz);
  assert.equal(m.impactPose.hp,0);
  assert(impact.bodies[0].rest);
  tap('Digit0');assert.deepEqual(geometry.index.array,original);
  assert(!m.impactPose);crowd.drawMembers=[];
  tap('Digit2');tap('Space');seconds(2,hz);
  assert.equal(impact.rockets.length,0);
  assert.equal(impact.wrecks,1);assert(clear(0,-6));
  assert(impact.bodies.some(b=>b.rubble));
  assert(!geometry.index.array.some(Boolean));
  const fresh=building();
  assert(!fresh.children[0].geometry.index.array.some(Boolean));
  tap('Digit0');assert(!clear(0,-6));
  assert.deepEqual(fresh.children[0].geometry.index.array,original);
  assert.deepEqual(geometry.index.array,original);
  fresh.removeFromParent();
  assert(!impact.bodies.length&&!impact.effects.length&&!impact.stains.length&&!impact.removed.size);
}
tap('Digit1');
tap('KeyE');tap('KeyE');seconds(2,30);
tap('KeyE');assert(impact.held.structure);assert(clear(0,-6));
tap('KeyE');seconds(3,30);assert(impact.wrecks>=1);
tap('Digit0');
assert.deepEqual(geometry.index.array,original);
`);
check(T,assert);
console.log('Impact passed. Punches, recovery, throws, demolition, collision, streaming and restoration at 15, 30 and 60 Hz.');
