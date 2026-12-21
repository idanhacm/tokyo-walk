// Node-side checks for per-room memory, blocked storage and the optional guide.
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const layer=name=>readFileSync('wards/taito/layers/'+name+'.js','utf8');
const code=layer('house-tea')+'\n'+layer('open-homes')+'\n'+layer('street-audio').split('function bindStreetAudio')[0];
const saves=new Map();
let blocked=false;
const storage={
  getItem(k){if(blocked)throw Error();return saves.get(k)},
  setItem(k,v){if(blocked)throw Error();saves.set(k,v)}
};
function world(){
  return new Function('localStorage',code+`
    const stops=[['Asakusa Florist','',-22,15]],flowers={bunch:-1,names:[]};
    const PI=Math.PI,random=k=>()=>((k=k*16807%2147483647)/2147483647);
    const soundAt=()=>{},streetSound=()=>{},flowerSave=()=>{};
    const clamp=(n,l,h)=>Math.max(l,Math.min(h,n));
    const peopleRemoteWrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
    const player={x:0,z:0,pitch:0,yaw:0};
    const relativeTo=(o,x,z)=>[(x-o.x)*o.c+(z-o.z)*o.s,(z-o.z)*o.c-(x-o.x)*o.s];
    let missing=false,dirty=false,msg='',guide=null;
    const hint=t=>msg=t,impactMissing=()=>missing;
    const room=key=>({x:-20,z:15,c:.6,s:-.8,d:5,width:5,key,path:{},m:{}});
    const aim=(o,u,v)=>{
      [player.x,player.z]=homePoint(o,u,v);
      const [x,z]=homePoint(o,-1.1,-o.d+1.69);
      player.pitch=Math.atan2(.61-1.664,Math.hypot(x-player.x,z-player.z));
      player.yaw=Math.atan2(x-player.x,player.z-z);
      return houseTeaTarget(o)?.i;
    };
    return {pose:homePose,player,room,aim,share:shareHomeTea,state:teaAtHome,flowers,likes:hostLikes,route:houseTeaGuide,
      missing:v=>missing=v,msg:()=>msg,audio:()=>streetSample('teacup',44100)};
  `)(storage);
}
const g=world(),a=g.room('a'),b=g.room('b');
assert.equal(g.aim(a,0,-2.9),2);
assert.equal(g.aim(a,0,.1),undefined);
assert.equal(g.aim(a,-2.6,-3.3),undefined);
a.alarm=3;
assert.equal(g.aim(a,0,-2.9),undefined);
a.alarm=0;
g.missing(true);
assert.equal(g.aim(a,0,-2.9),undefined);
g.missing(false);
g.share(a,0);
g.share(a,2);
assert.match(g.route()[0],/violet/);
g.share(a,1);
assert.match(g.route()[0],/yellow/);
g.flowers.bunch=6;
assert.equal(g.route()[2],a.x-.6*a.s);
g.share(a,2);
assert.match(g.msg(),/sunset/);
assert.equal(g.route(),null);
const visitor=g.room('look');
Object.assign(visitor,{x:0,z:0,c:1,s:0,clock:0,away:0,m:{agent:{},phase:0}});
g.player.x=1.4;g.player.z=-2;
g.flowers.bunch=4;
g.share(visitor,2);
g.pose(visitor,0);
assert.equal(visitor.m.param,1);
assert.ok(visitor.m.hy<0,'turn toward the vase');
for(let i=0;i<23;i++)g.pose(visitor,.1);
assert.equal(visitor.m.param,3);
assert.ok(visitor.m.hy>0 && visitor.m.hy<=.75,'turn back to the visitor');
visitor.away=1;
g.pose(visitor,.1);
assert.equal(visitor.m.talk,true);
visitor.hello=0;
g.pose(visitor,.1);
assert.equal(visitor.m.talk,false);
assert.equal(g.flowers.bunch,-1);
assert.equal(g.state(b).color,-1);
assert.deepEqual(world().state(g.room('a')),{cup:1,color:6});
g.flowers.bunch=4;
g.share(a,2);
assert.match(g.msg(),/surprise/);
assert.ok(g.likes(0,7)&&g.likes(1,7));
saves.set('tokyo-walk:taito:vase:c','{"color":99,"cup":"1"}');
assert.deepEqual(g.state(g.room('c')),{cup:-1,color:-1});
blocked=true;
g.share(b,0);
g.flowers.bunch=1;
g.share(b,2);
assert.equal(g.state(b).color,1);
const peak=g.audio().reduce((m,v)=>Math.max(m,Math.abs(v)),0);
assert.ok(peak>.04 && peak<1);
console.log('Tea audio, rotated room, boundaries, alarm, guide, preferences, replacement and local memory passed');
