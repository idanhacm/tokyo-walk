// Both finishes, local saves, and colour buffer updates without a GPU.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from '../../vendor/three.module.min.js';

const source=readFileSync('wards/taito/layers/flowers.js','utf8');
const storage=new Map();
let blocked=false;
const localStorage={
  getItem(k){if(blocked) throw Error();return storage.get(k)},
  setItem(k,v){if(blocked) throw Error();storage.set(k,v)}
};
function setup(){
  return new Function('localStorage','T',source+`
    const PI=Math.PI,sprint={},streetSound=()=>{},hint=()=>{},endConversation=()=>{};
    let dirty=false,response;
    function talkTo(m,pair){response=pair}
    const bike=new T.Group(),geo=new T.BufferGeometry(),frame=new T.Mesh(geo);
    frame.name='cycleFrame';
    geo.setAttribute('color',new T.Float32BufferAttribute([1,0,0,1,1,1],3));
    geo.setAttribute('pBike',new T.Float32BufferAttribute([0,0,0,1],2));
    bike.add(frame);
    sprint.kit={bike};
    flowerFit(bike);
    return {f:flowers,wrap:wrapFlowers,give:id=>giveFlowers({who:{id}}),
      text:()=>response[0],mesh:()=>bike.getObjectByName('bouquet'),
      paint:i=>new T.Color().fromBufferAttribute(geo.attributes.color,i).getHex()};
  `)(localStorage,T);
}
const game=setup();
for(let i=0;i<8;i++){
  game.wrap(i);
  const g=game.mesh().geometry;
  assert.ok(g.attributes.normal.array.every(Number.isFinite));
  g.computeBoundingBox();
  assert.ok(g.boundingBox.min.y>.745 && g.boundingBox.max.y<1.18);
  assert.equal(setup().f.bunch,i);
}
game.give('jun');
assert.equal(game.f.bunch,7);
game.give('toki');
assert.match(game.text(),/glaze/);
const deep=game.paint(0);
assert.equal(game.paint(1),0xffffff);
assert.equal(setup().paint(0),deep);
assert.equal(game.mesh(),undefined);
game.give('rin');
assert.equal(game.f.artist,'toki');
game.wrap(7);
game.give('rin');
assert.notEqual(game.paint(0),deep);
assert.equal(game.paint(0),game.f.colors[7]);
assert.equal(setup().f.bunch,-1);
storage.set(game.f.key,'{"artist":"rin","dye":-4,"bunch":99}');
assert.equal(setup().f.dye,-1);
assert.equal(setup().f.bunch,-1);
storage.set(game.f.key,'{');
assert.equal(setup().f.artist,'');
blocked=true;
const offline=setup();
offline.wrap(0);
offline.give('rin');
assert.equal(offline.paint(0),offline.f.colors[0]);
console.log('Eight bouquets, dye and glaze, gift ownership, corrupt and unavailable storage passed');
