// The follow camera must see the shop from the lane, even at grid
// boundaries, rotated facades and corners. Players still use normal solids.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const engine=readFileSync('src/engine.js','utf8');
const layer=n=>readFileSync('wards/taito/layers/'+n+'.js','utf8');
const camera=layer('free-world'),people=layer('people-crowd');
Function('assert',engine.slice(engine.indexOf('function inside('),engine.indexOf('function obstacle('))+
  people.slice(people.indexOf('const crowdBounds ='),people.indexOf('function crowdInBorder('))+
  camera.slice(camera.indexOf('function followOverhang'),camera.indexOf('function followCamera'))+`
const partScope=null,registering=false;
const clamp=(v,l,h)=>Math.max(l,Math.min(h,v)),impactMissing=p=>p.gone;
let n=0;
for(let j=0;j<64;j++){
  solids.clear();
  const a=j*Math.PI/32,c=Math.cos(a),s=Math.sin(a);
  const x=(j%3-1)*16+.3,z=(j%5-2)*16-.54;
  const world=(u,v)=>[x+c*u-s*v,z+s*u+c*v];
  const outline=[...world(0,0),...world(4,0),...world(4,6),...world(0,6)];
  outline.part={name:'Building'};
  block(outline);
  for(const [u,v] of [[0,0],[2,0],[4,0],[4,3],[4,6],[2,6],[0,6],[0,3]]){
    for(let t=0;t<32;t++){
      const dx=u+1.16*Math.sin(t*Math.PI/16),dz=v+1.16*Math.cos(t*Math.PI/16);
      assert.ok(followOverhang(...world(dx,dz)));
      n++;
    }
  }
  assert.equal(followOverhang(...world(.1,-1.38)),false);
  assert.equal(followOverhang(...world(2,3)),true);
  outline.part.gone=true;
  assert.equal(followOverhang(...world(2,3)),false);
}
console.log('Follow camera clearances passed',n,'rotated facade and corner samples');
`)(assert);

// CSS layout and field of view stay the same. The software renderer
// spends fewer pixels only on large canvases, preserving High on request.
Function('assert',engine.slice(engine.indexOf('function fit()'),engine.indexOf('// Whether WebGL runs'))+`
let software=true,ratio,size,innerWidth=1440,innerHeight=900,devicePixelRatio=1,dirty=false;
const softwareRendered=()=>software,look={quality:'balanced'};
const clamp=(v,l,h)=>Math.max(l,Math.min(h,v)),$=()=>null;
const camera={updateProjectionMatrix(){}};
const renderer={setSize:(...a)=>size=a,setPixelRatio:v=>ratio=v};
fit();const normal=camera.fov;
assert.equal(innerWidth*innerHeight*ratio**2,518400);
assert.deepEqual(size,[1440,900,false]);
look.quality='speed';fit();assert.ok(innerWidth*innerHeight*ratio**2<=331777);
look.quality='high';fit();assert.equal(ratio,1);
look.quality='balanced';software=false;fit();assert.equal(ratio,1);
assert.equal(camera.fov,normal);
innerWidth=390;innerHeight=844;devicePixelRatio=3;software=true;fit();assert.equal(ratio,1);
software=false;fit();assert.equal(ratio,1.25);
console.log('Software desktop, phone and hardware rendering budgets passed');
`)(assert);
