// Extract the actual movement scale controller, independent of the GPU.
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const walk=readFileSync('src/walk.js','utf8');
const source=walk.slice(walk.indexOf('const dynamicRes ='),walk.indexOf('// Pointer events change yaw'));
Function('assert',source+`
const look={cap:true};
let drewLastTick=true,software=false,rich=true,now=0;
const postEnabled=()=>rich,softwareRendered=()=>software;
function frames(n,ms){
  let result;
  for(let i=0;i<n;i++)result=dynamicResScale(now+=ms,ms);
  return result;
}
assert.equal(frames(12,16),1);
assert.equal(frames(3,70),.7);
assert.equal(frames(3,100),.56);
assert.ok(frames(138,22)>.56,'quality recovers');
drewLastTick=false;
assert.equal(frames(1,1200),1,'a single frame after a pause is sharp');
drewLastTick=true;
dynamicRes.script=112;
dynamicRes.level=0;
assert.equal(frames(6,125),1,'CPU work is not a resolution problem');
software=true;
assert.equal(frames(3,125),.56,'a blocked software draw can reduce pixel work');
rich=false;
assert.equal(frames(5,110),1);
console.log('Moving resolution, recovery, software rendering and rest passed');
`)(assert);
