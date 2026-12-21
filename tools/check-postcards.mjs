// Deterministic tests for the live route, shutter, optional hunt and persistence.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const layer=name=>readFileSync('wards/taito/layers/'+name+'.js','utf8');
const extract=(name,f)=>layer(name).split('function '+f+'(')[1].split('\n}')[0];
const store=new Map(), player={}, nodes={};
let blocked=false;
const $=id=>nodes[id]??={hidden:true,focus(){},removeAttribute(k){delete this[k]},style:{setProperty(){}},setAttribute(){},classList:{toggle(){}}};
const localStorage={
  getItem(k){if(blocked) throw Error();return store.get(k)??null},
  setItem(k,v){if(blocked) throw Error();store.set(k,v)}
};
const make=Function('player','$','localStorage',[
  'function sampleSeal('+extract('shop-samples','sampleSeal')+'\n}',
  'function relativeTo('+extract('objects','relativeTo')+'\n}',
  layer('lucky-cats'),layer('postcards'),
  `
  const PI=Math.PI,axis=z=>-24.3-(z+52)*.076,groundsBurnerAt=[3.1,-412];
  const samples={held:null,counters:[{x:-20,y:1.046,z:-69,c:0,s:1}]};
  const c=Math.cos(.076),s=Math.sin(.076);
  const room=postcards.room={x:-24.3-3.86*c+61*s,z:-52-3.86*s-61*c,c:s,s:-c};
  const inspectables=[{label:'kettle',x:room.x-1.6*s-2.15*c,z:room.z+1.6*c-2.15*s}];
  const streetObjects={},teaTrip={},sprint={},renderer={},overlay={hidden:true};
  const document={createElement(){return {naturalWidth:600,naturalHeight:480,set src(url){this.onload()}}}};
  let guide=null,bob=0,mode=0,dirty=false,done=false,encoded='data:image/jpeg;base64,/9j/AAAA';
  const sampleTarget=()=>null,linkedPlace=()=>false,setTimeout=()=>0,clearTimeout=()=>{};
  const soundAt=()=>{},streetSound=()=>{},renderView=()=>{},placeCamera=()=>{},reflectGlass=()=>{},hint=()=>{};
  function menu(name){closePrintReview();overlay.hidden=!name;}
  photoAlbum=()=>{done=true};
  previewSheet=()=>{};
  contactPrint=()=>({toDataURL:()=>encoded});
  photoRoute();
  return {postcards,samples,streetObjects,luckyCats,photoCount,photoState,photoPin,photoTrack,shootPostcard,
    recallPhotos,catCount,nextPhoto,validPrint,light:m=>mode=m,done:()=>done,breakCamera:()=>encoded='data:,'};
  `
].join('\n'));
const game=make(player,$,localStorage);
const {postcards:a,photoState,photoTrack,photoPin,photoCount,shootPostcard,validPrint,samples,luckyCats}=game;
const stand=([x,z])=>Object.assign(player,{x,z,yaw:0,pitch:0});
const aim=([x,y,z])=>Object.assign(player,{
  yaw:Math.atan2(x-player.x,player.z-z),
  pitch:Math.atan2(y-1.664,Math.hypot(x-player.x,z-player.z))
});
assert.equal(a.shots.length,6);
stand([0,0]);
assert.equal(shootPostcard(),false);
photoTrack(0);
assert.ok(photoState(0).far && !$('photoDirection').hidden);
assert.equal(shootPostcard(),true);
assert.equal(photoCount(),0);
stand(a.shots[1].pin);
assert.equal(photoPin(2),a.lane);
stand(a.lane);
assert.equal(photoPin(2),a.door);
stand(a.door);
assert.equal(photoPin(2),a.shots[2].pin);
stand(a.shots[2].pin);
assert.equal(photoPin(3),a.exit);
stand(a.shots[3].pin);
assert.equal(photoPin(4),a.gate);
for(const [i,s] of a.shots.entries()){
  assert.equal(a.current,i);
  stand(s.pin);
  aim(s.aim);
  if(i===1){
    assert.equal(photoState(i).ready,false);
    samples.held={angle:0,close:.5};
    assert.equal(photoState(i).ready,false);
    samples.held.close=1;
    assert.ok(photoState(i).ready && !photoState(i).gold);
    for(const angle of [-Math.PI/2,Math.PI/2]){
      samples.held.angle=angle;
      assert.equal(photoState(i).gold,true);
    }
  } else {
    player.yaw+=.4;
    assert.equal(photoState(i).ready,false);
    shootPostcard();
    assert.equal(photoCount(),i);
    aim(s.aim);
    game.light((s.light+1)%3);
    assert.ok(photoState(i).ready && !photoState(i).gold);
    game.light(s.light);
    assert.equal(photoState(i).gold,true);
  }
  shootPostcard();
  assert.equal(photoCount(),i+1);
  assert.equal(a.prints[i].gold,true);
  samples.held=null;
}
assert.ok(game.done() && game.nextPhoto()===-1 && a.current===-1);
const old=a.prints[3];
luckyCats.push({x:-11,z:-172,c:0,s:-1,coat:'white',index:0,y:2.157},{found:true},{found:true});
stand([-9,-172]);
photoTrack(3);
assert.ok(photoState(3).cat && !photoState(3).ready);
aim([-11,2.157,-172]);
shootPostcard();
assert.equal(store.get(a.key+'cats'),'111');
assert.equal(a.prints[3],old);
assert.equal(a.current,3);
assert.equal(game.catCount(),3);
const restored=make(player,$,localStorage);
restored.luckyCats.push({index:0},{index:1},{index:2});
restored.recallPhotos();
assert.equal(restored.photoCount(),6);
assert.equal(restored.catCount(),3);
assert.equal(restored.postcards.current,3);
for(const v of [null,{gold:true,mode:1,url:'https://example.invalid'},{gold:0,mode:1,url:old.url},{...old,mode:8},{...old,url:old.url+'a'.repeat(420000)}])
  assert.ok(!validPrint(v));
store.set(a.key+'cats','unknown');
store.set(a.key+'active','-12');
store.set(a.key+3,'{');
const broken=make(player,$,localStorage);
broken.recallPhotos();
assert.equal(broken.nextPhoto(),3);
assert.equal(broken.postcards.current,-1);
blocked=true;
stand(a.shots[0].pin);
aim(a.shots[0].aim);
photoTrack(0);
const first=a.prints[0];
game.light(2);
shootPostcard();
assert.equal(a.prints[0],first);
assert.ok(!$('albumReview').hidden);
assert.match($('albumOldInfo').textContent,/Light seal/);
assert.equal($('albumNewInfo').textContent,'Night');
$('albumKeep').onclick();
assert.equal(a.prints[0],first);
assert.equal(a.current,0);
assert.ok($('albumReview').hidden);
shootPostcard();
$('albumReplace').onclick();
assert.notEqual(a.prints[0],first);
assert.equal(a.prints[0].mode,2);
assert.ok(a.prints[0].session);
const previous=a.prints[0];
game.breakCamera();
photoTrack(0);
shootPostcard();
assert.equal(a.prints[0],previous);
assert.equal(a.current,0);
console.log('Postcards passed. Six seals, shop waypoints, bonus capture, retake comparison, recovery and storage fallback.');
