// Run with Node 22+ from the project root. Use the game's own THREE, geometry,
// collision and action code. Only the browser and renderer are stand-ins.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as T from '../vendor/three.module.min.js';

const layer = (name) => 'wards/taito/layers/' + name + '.js';
const files = ['src/engine.js', ...['glass', 'hand', 'drinks', 'objects', 'street-audio'].map(layer)];
const sources = files.map((p) => readFileSync(p, 'utf8')).join('\n');
const test = `
const white=0xffffff, wood=0x563d25, gold=0xea9830, registering=false;
const overlay={hidden:true}, loaded=new Set(), look={rich:true,life:false};
const data={border:[-90,-90,90,-90,90,90,-90,90],water:[]};
const button={hidden:true,lastChild:{}}, document={getElementById:()=>button}, innerWidth=1080;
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
for (const name of ['step','splash','track','stop','tray','tab']) {
  const sample=streetSample(name,48000);
  assert.ok(sample.every(v=>Math.abs(v)<.6));
  assert.ok(sample.some(v=>Math.abs(v)>.01));
  approx(sample.at(-1),0);
}
const a=.71;
combine(()=>at(2,4,a,slidingFront));
const door=streetObjects.doors[0];
assert.equal(clear(door.x,door.z),false);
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
assert.ok(useStreet());
frames(90);
assert.equal(clear(door.x,door.z),false);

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
for(let col=0;col<8;col++){
  camera.aspect = col%2 ? 390/844 : 16/9;
  camera.updateProjectionMatrix();
  face(machine,1.2,(col-3.5)*.117);
  assert.equal(streetTarget().flavor,col%4);
  assert.ok(useStreet()); frames(40);
  assert.equal(streetObjects.drink.state,'tray');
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
  assert.ok(useStreet()); frames(100);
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
`;
for (const reduced of [false,true]) {
  new Function('T','assert','matchMedia',sources+'\n'+test)(T,assert,()=>({matches:reduced}));
}
console.log('Street glass, doors, benches and drinks passed with normal and reduced motion.');
