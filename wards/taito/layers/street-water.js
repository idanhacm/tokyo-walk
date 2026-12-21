// Transient contacts live in a small ring of uniforms. No extra ground
// sampler, including on 16-unit devices. A positive strength is open water,
// a negative one is the damp sole left by a walker just inside a roof.
const streetWater={
  clock:{value:0}, events:{value:Array.from({length:12},()=>new T.Vector4(0,0,-100,0))},
  index:0, soles:0, until:0, spray:null, next:0, random:random(2036)
};
function waterExposure(x,z) {
  const shop=marketSite(x,z);
  if(shop && shop.depth> -1.34) return 0;
  return crowdCoverAt(x,z)>1.1 ? 0 : 1;
}
function waterContact(x,z,strength,yaw) {
  const w=streetWater;
  if(reduced || Math.abs(strength)<.04) return;
  // The sign distinguishes marks from rings. Quantise the direction in
  // turns into the integer part so a contact needs only four floats.
  const heading=1+Math.floor((((yaw/(2*PI))%1+1)%1)*128);
  const tag=Math.sign(strength)*(heading+Math.min(.99,Math.abs(strength)));
  w.events.value[w.index++%w.events.value.length].set(x,z,w.clock.value,tag);
  w.until=Math.max(w.until,w.clock.value+(strength<0?5:1.2));
}
function footContact(side) {
  const x=player.x+.102*side*Math.cos(player.yaw),z=player.z+.102*side*Math.sin(player.yaw);
  const wet=surfaceWet.value*waterExposure(x,z);
  const w=streetWater;
  if(wet>.21) {
    w.soles=wet;
    waterContact(x,z,wet,player.yaw);
  } else if(w.soles>.08 && surfaceWet.value>.025) {
    w.soles*=.58;
    waterContact(x,z,-w.soles,player.yaw);
  }
  if(typeof stepSound==='function') stepSound(x,z,side,wet);
}
function resetWaterTrail() {
  streetWater.soles=streetWater.until=streetWater.next=0;
  for(const event of streetWater.events.value) event.w=0;
  if(streetWater.spray) {
    streetWater.spray.drops.length=0;
    streetWater.spray.mesh.visible=false;
  }
}
function wheelSpray() {
  if(streetWater.spray) return streetWater.spray;
  const geometry=new T.BufferGeometry();
  const p=new T.BufferAttribute(new Float32Array(96*3),3);
  p.setUsage(T.DynamicDrawUsage);
  geometry.setAttribute('position',p);
  const mesh=new T.Points(geometry,new T.PointsMaterial({
    size:.021, color:0xd6e6ed, transparent:true, opacity:.52, depthWrite:false
  }));
  mesh.frustumCulled=false;
  mesh.visible=false;
  scene.add(mesh);
  return streetWater.spray={mesh,p,drops:[]};
}
function waterTick(dt,lifeMoved) {
  const w=streetWater;
  if(reduced) return false;
  w.clock.value+=dt;
  const wet=surfaceWet.value;
  if(lifeMoved && wet>.36 && w.clock.value>=w.next) {
    w.next=w.clock.value+.093;
    for(const a of crowd.agents) {
      if(!a.on || !a.bike || a.v<1.45 || Math.hypot(a.x-player.x,a.z-player.z)>13) continue;
      const dx=Math.sin(a.h),dz=-Math.cos(a.h),x=a.x-dx*.52,z=a.z-dz*.52;
      if(!waterExposure(x,z)) continue;
      const s=wheelSpray(), rand=w.random;
      waterContact(x,z,.48*wet,a.h);
      for(let i=0;i<5 && s.drops.length<96;i++) {
        const out=(rand()-.5)*1.14, drag=(rand()-.82)*a.v*.52;
        s.drops.push({x,y:crowdFloor(x,z)+.052,z,vx:drag*dx-out*dz,vz:drag*dz+out*dx,
          vy:.44+rand()*Math.min(1.65,.42*a.v)*wet});
      }
    }
  }
  const s=w.spray;
  if(s?.drops.length) {
    let count=0;
    for(const d of s.drops) {
      d.x+=d.vx*dt; d.z+=d.vz*dt; d.y+=d.vy*dt-4.905*dt*dt; d.vy-=9.81*dt;
      if(d.y<.012) continue;
      s.drops[count]=d;
      s.p.setXYZ(count++,d.x,d.y,d.z);
    }
    s.drops.length=count;
    s.p.needsUpdate=true;
    s.mesh.geometry.setDrawRange(0,count);
    s.mesh.visible=count>0;
    return true;
  }
  return w.until>0 && w.clock.value<=w.until+dt;
}
const contactGlsl=`
uniform vec4 shoePrints[12];
uniform float contactTime;
// xy is the radial slope, z is an imprint, w is splash brightness.
vec4 streetContact(vec2 p,float roof,float wet) {
  vec4 sum=vec4(0.);
  for(int i=0;i<12;i++){
    vec4 e=shoePrints[i];
    float t=contactTime-e.z;
    if(e.w==0. || t<0. || t>(e.w<0.?5.:1.2))continue;
    vec2 d=p-e.xy;
    if(dot(d,d)>.47) continue;
    float strength=fract(abs(e.w));
    if(e.w<0.) {
      float a=(floor(-e.w)-1.)*.0490873852;
      vec2 q=mat2(cos(a),-sin(a),sin(a),cos(a))*d;
      float sole=length((q-vec2(0.,-.056))*vec2(19.,10.9));
      float heel=length((q-vec2(0.,.084))*vec2(23.,17.));
      float tread=.82+.18*cos(274.*q.y);
      sum.z+=tread*(1.-smoothstep(.7,1.06,min(sole,heel)))*strength*(1.-smoothstep(.5,5.,t));
    } else {
      float r=length(d);
      float wave=(r-.035-.49*t);
      float pulse=sin(112.*wave)*exp(-27.*abs(wave))*strength*(1.-t/1.2)*(1.-roof)*wet;
      sum.xy+=d/max(.004,r)*pulse;
      sum.w+=abs(pulse);
    }
  }
  return sum;
}
`;
