// Compare body probes to the original exact collision query across Taito.
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const read=p=>readFileSync(p,'utf8');
const engine=read('src/engine.js'),layer=n=>read('wards/taito/layers/'+n+'.js');
const people=layer('people-crowd'),kerb=layer('kerb');
const world=Function('data',engine.slice(engine.indexOf('function inside('))+
  people.slice(people.indexOf('const crowdBounds ='),people.indexOf('const crowdOpen ='))+
  kerb+`
  const registering=false,partScope=null,impact={active:false};
  let closed=false;
  function doorBlocks(){return closed}
  function axis(){return 0}
  for(const [kind,...p] of data.buildings)block(p);
  return {clear,driveClear,block,unparkCar,close:v=>closed=v};
`);
const data=JSON.parse(read('wards/taito/map.json')),g=world(data);
const points=[];
for(const [,x,z,X,Z] of data.roads){
  if(Number.isFinite(X))points.push([(x+X)/2,(z+Z)/2]);
}
for(const [ring] of data.water)for(let j=0;j<ring.length;j+=2)
  for(const offset of [-.01,.01])points.push([ring[j]+offset,ring[j+1]]);
function probe(fn){
  const start=performance.now(),results=points.map(([x,z])=>fn(x,z,.16));
  return {ms:Math.round(performance.now()-start),results};
}
const base=probe(g.clear),cold=probe(g.driveClear),warm=probe(g.driveClear);
assert.deepEqual(cold.results,base.results);
assert.deepEqual(warm.results,base.results);
const [x,z]=points.find(([u,v])=>g.clear(u,v) && g.clear(u+2,v));
g.close(true);
assert.equal(g.driveClear(x,z,.16),false);
g.close(false);
const square=x=>[x-.4,z-.4,x+.4,z-.4,x+.4,z+.4,x-.4,z+.4];
const car={footprint:square(x)};
g.block(car.footprint);
assert.equal(g.driveClear(x,z,.16),false);
g.unparkCar(car);
g.block(square(x+2));
assert.equal(g.driveClear(x,z,.16),true);
assert.equal(g.driveClear(x+2,z,.16),false);
console.log(points.length,'road and shoreline samples agree. Times in ms',base.ms,cold.ms,warm.ms);
