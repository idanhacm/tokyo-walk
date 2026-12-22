// Real selection, memory, room boundaries and interrupted meals without WebGL.
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const layer=n=>readFileSync('wards/taito/layers/'+n+'.js','utf8');
const code=layer('ramen').split('function ramenTicket(')[0];
const run=Function('assert','localStorage',code+`
const PEOPLE_ZONES={shoulderBag:13,backpack:14,cap:18};
const player={x:0,z:-1,yaw:0,pitch:0},guide=null,streetObjects={},samples={},teaTrip={};
const clamp=(x,l,h)=>Math.max(l,Math.min(h,x)),PI=Math.PI,peopleRemoteWrap=t=>Math.atan2(Math.sin(t),Math.cos(t));
const hash=()=>1,impactMissing=()=>false,impact={active:false},sprint={active:false};
const relativeTo=(o,x,z)=>[x-o.x,z-o.z],localFigure=()=>({data:new Float32Array(28),agent:{},hy:0});
const ramenTicket=()=>{},soundAt=()=>{},hint=()=>{},ramenPlate=()=>{},ramenBowl=()=>({root:{},egg:{}});
let dirty=false;
const o={room:{w:4,d:5},key:'café',at:{x:0,z:0},bar:{x:0,z:-2.3,c:1,s:0},stool:1.1,
  cook:{x:0,z:-3},guest:{x:1.1,z:-2.1},panel:{x:0,z:-1.9}};
function shopInteriorAt(x,z){return z<0?o:undefined}
ramen.shops.set(o.key,o);
const start=ramen.mask;
ramenStep(.01);
const a=ramen.active;
assert.equal(a.o,o);
assert.ok(Math.abs(Math.hypot(a.guest.x-o.guest.x,a.guest.z-o.guest.z)-.47)<1e-6);
player.pitch=-.3;
assert.equal(ramenTarget().dish,0);
ramenUse(ramenTarget());
player.pitch=-.65;
assert.equal(ramenTarget().dish,1);
ramenUse(ramenTarget());
assert.equal(a.order,1);
ramenUse({act:'order'});
assert.equal(ramenTarget(),undefined);
ramenStep(1.2);
assert.equal(a.stage,'ready');
assert.equal(a.kit.egg.visible,start===7);
ramenUse({act:'share'});
assert.equal(ramen.mask,start,'wrong favourite cannot earn the sharing stamp');
ramenStep(2.2);
ramenUse({act:'ticket',dish:0});
ramenUse({act:'order'});
ramenStep(1.3);
ramenUse({act:'share'});
assert.equal(ramen.mask,start|4);
assert.ok(a.remembered);
ramenStep(2.2);
ramenUse({act:'ticket',dish:1});
ramenUse({act:'order'});
const bowl=a.kit;
player.z=.2;
assert.equal(ramenTarget(),undefined);
ramenStep(.1);
assert.ok(!ramen.active && !bowl.root.visible);
assert.equal(ramen.mask,start|4,'walking out cannot add a taste stamp');
player.z=-1;
sprint.active=true;
ramenStep(.05);
assert.ok(!ramen.active);
sprint.active=false;ramenStep(.05);
assert.equal(ramen.active.stage,'choose');
return start;
`);
for(const raw of ['1.25','-1','8','bad','Infinity','7','3']){
  const store={getItem:()=>raw,setItem:()=>{}};
  assert.equal(run(assert,store),raw==='7'?7:raw==='3'?3:0);
}
const fail=()=>{throw Error('no storage')};
assert.equal(run(assert,{getItem:fail,setItem:fail}),0);
console.log('Ramen choices, wrong favourite, interrupted order, malformed and blocked storage passed');
