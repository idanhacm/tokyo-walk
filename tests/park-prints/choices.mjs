// State, paper motion and voluntary guidance without a browser.
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const read=n=>readFileSync('wards/taito/layers/'+n+'.js','utf8');
const code=read('park-prints')+read('street-audio').split('function bindStreetAudio')[0];
const memory=new Map();
const create=blocked=>Function('localStorage',code+`
  const PI=Math.PI,clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
  const player={x:0,z:0},random=n=>()=>((n=n*16807%2147483647)/2147483647);
  let dirty=false,msg;
  const soundAt=()=>{}, hint=m=>msg=m;
  const f=folio;
  f.artist={x:0,z:8};f.near=true;f.pages=[{x:0,z:2},{x:0,z:5},{x:0,z:3}];
  const take=i=>useFolio({page:{i,p:f.pages[i],shade:{},sheet:{}}});
  return {f,readFolio,driftPage,take,guide:folioGuide,use:useFolio,
    audio:streetSample('flutter',48000),msg:()=>msg};
`)({
  getItem(k){if(blocked)throw Error();return memory.get(k)},
  setItem(k,v){if(blocked)throw Error();memory.set(k,v)}
});
const {readFolio,driftPage,audio}=create();
assert.deepEqual(readFolio({found:11,show:3,lead:8}),{found:0,lead:-1,show:-1});
assert.deepEqual(readFolio({found:2,show:0,lead:0}),{found:2,lead:1,show:-1});
assert.deepEqual(readFolio({found:7,show:0,lead:1}),{found:7,lead:1,show:0});
for(let i=0;i<3;i++){
  let previous=driftPage(0,i);
  for(let tick=1;tick<=450;tick++){
    const [u,y]=driftPage(tick/100,i);
    assert.ok(y>=0 && Math.abs(y-previous[1])<.1 && u>=previous[0] && u<=1);
    previous=[u,y];
  }
  assert.ok(previous[0]===1 && previous[1]<.001);
}
const peak=audio.reduce((p,x)=>Math.max(p,Math.abs(x)),0);
assert.ok(peak>.03 && peak<1);
for(const i of [2,1,0]){
  memory.clear();
  let g=create(false);
  assert.equal(g.guide(),null);
  g.use({});
  assert.equal(g.guide()[3],2);
  g.use({});
  assert.equal(g.guide(),null);
  g.take(i);
  g=create(false);
  assert.equal(g.f.found,1<<i);
  assert.equal(g.f.lead,i);
  g.take((i+1)%3);
  g.take((i+2)%3);
  assert.equal(g.guide()[1],'Yuri');
  g.use({});
  assert.equal(g.guide(),null);
  assert.equal(g.f.show,i);
  g.use({swap:true});
  assert.equal(create(false).f.show,(i+1)%3);
}
const offline=create(true);
for(const i of [1,2,0])offline.take(i);
offline.use({});
assert.equal(offline.f.show,1);
console.log('All three first choices, paper motion, flutter, opt-out, partial progress, invalid saves and blocked storage passed');
