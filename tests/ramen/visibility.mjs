// Every ray through an enclosed view must end at the floor, ceiling or
// a side/back wall. Sample the actual camera across rotated shop layouts.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from '../../vendor/three.module.min.js';
const source=readFileSync('wards/taito/layers/store-rooms.js','utf8');
const code=source.slice(source.indexOf('const shopInteriors='));
Function('T','assert',code+`
const hash=(x,z)=>Math.floor(x/16)*10000+Math.floor(z/16);
const impact={active:false},impactMissing=()=>false;
const cam=new T.PerspectiveCamera(60,1.6,.063,9000);
const d=new T.Vector3();
let views=0,limited=0,rays=0;
for(let j=0;j<13;j++){
  const yaw=j*Math.PI*2/13,c=Math.cos(yaw),s=Math.sin(yaw);
  const x=j*48,z=j*16;
  const room={at:[x,z,c,s],w:4.8,d:5.3,h:2.8,key:String(j)};
  indexShopInterior(room,{});
  cam.position.set(x+s*1.7,1.65,z-c*1.7);
  assert.equal(shopInteriorAt(cam.position.x,cam.position.z),room);
  assert.equal(shopInteriorAt(x-s*.16,z+c*.16),undefined);
  for(const [fov,aspect] of [[58,1.6],[88,.5],[80,2.1]]){
    cam.fov=fov;cam.aspect=aspect;cam.updateProjectionMatrix();
    for(const pitch of [-1.2,-.5,0,.36,.95])for(let k=-12;k<=12;k++){
      cam.rotation.set(pitch,-(yaw+k*Math.PI/12),0,'YXZ');
      const limit=shopViewLimit(cam);
      views++;
      if(!k && !pitch)assert.ok(limit>Math.hypot(room.w,room.d,room.h));
      if(Math.abs(k)===12)assert.equal(limit,0,'keep street visible');
      if(!limit)continue;
      limited++;
      for(let i=-4;i<=4;i++)for(let h=-4;h<=4;h++){
        d.set(i/4,h/4,.5).unproject(cam).sub(cam.position).normalize();
        assert.ok(d.z*c-d.x*s<0,'never clip an outward ray');
        rays++;
      }
    }
  }
  impact.active=true;
  cam.rotation.set(0,-yaw,0,'YXZ');
  assert.equal(shopViewLimit(cam),0);
  impact.active=false;
}
assert.ok(limited>100);
console.log('Shop camera passed',views,'views,',rays,'clipped rays all behind the storefront');
`)(T,assert);
