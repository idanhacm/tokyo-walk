// Check mirror camera placement and GPU target lifetime with real Three.js
// projection matrices and a counting renderer. No GPU or timing assumptions.
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import * as T from '../../vendor/three.module.min.js';
const source=readFileSync('wards/taito/layers/reflections.js','utf8');
const run=new Function('T','assert',`
const data={water:[]},PI=Math.PI,scene=new T.Scene();
const camera=new T.PerspectiveCamera(58,1.6,.1,9000);
const sun=new T.DirectionalLight(),ambient=new T.HemisphereLight(),nearLights=[],glows=[];
const mode=2,look={quality:'balanced'},player={x:40,z:81,yaw:.2,pitch:-.1};
const sprint={active:false};
const renderer={extensions:{has:()=>false},shadowMap:{needsUpdate:true},setRenderTarget(){},render(){}};
`+source+`
camera.position.set(40,1.664,81);
prepareReflection();
reflectWard();
const r=reflection;
assert.equal(r.updates,1);
camera.position.y-=.018;
reflectWard();
assert.equal(r.updates,1,'ordinary bob should not recapture');
camera.position.set(40.55,1.18,81.1);
reflectWard();
assert.deepEqual(r.camera.position.toArray(),[40.55,-1.18,81.1]);
assert.equal(r.updates,2);
camera.fov+=8;
reflectWard();
assert.equal(r.updates,3);
assert.equal(r.camera.fov,80);
assert.equal(r.blend.value,1);
for(const [quality,width,samples] of [['speed',384,0],['high',512,4],['balanced',512,0]]) {
  let disposed=0;
  r.targets.forEach(t=>t.addEventListener('dispose',()=>disposed++));
  look.quality=quality;
  reflectWard();
  assert.equal(disposed,2);
  assert.equal(r.targets[0].width,width);
  assert.equal(r.targets[1].samples,samples);
  assert.equal(r.image.value,r.imageOld.value);
  const same=r.targets;
  reflectWard();
  assert.equal(r.targets,same);
}
sprint.active=true;
sprint.run={car:{},speed:-3};
camera.rotation.set(-.32,-Math.PI,0,'YXZ');
reflectWard();
assert.equal(r.camera.rotation.y,-Math.PI,'capture looks behind car in reverse');
assert.equal(r.camera.rotation.x,.32);
assert.equal(r.blend.value,1);
r.pace=.15;
sprint.run.speed=8;
const before=r.updates;
camera.position.z+=1.2;
reflectWard();
assert.equal(r.updates,before,'slow straight drive reuses a street capture');
camera.position.z+=1.2;
reflectWard();
assert.equal(r.updates,before+1,'refresh by the next frame');
camera.position.z+=1.2;
sprint.run.speed=0;
reflectWard();
assert.equal(r.updates,before+2,'capture at rest');
assert.ok(renderer.shadowMap.needsUpdate);
`);
run(T,assert);
console.log('Seated reflections, bob tolerance, field of view and quality switching passed.');
