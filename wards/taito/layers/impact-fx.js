// Short effects share two procedural textures. Keep tight caps on both
// lingering marks and transient particles during a long demolition run.
function impactMedia() {
  if(impact.fx)return impact.fx;
  const rnd=random(101);
  const smoke=paint(128,128,(c,w)=>{
    for(let i=0;i<160;i++){
      const a=rnd()*PI*2,d=rnd()**.6*40,r=8+rnd()*15;
      const x=64+Math.cos(a)*d,y=64+Math.sin(a)*d;
      const g=c.createRadialGradient(x,y,0,x,y,r);
      g.addColorStop(0,'#ffffff68');g.addColorStop(.5,'#ffffff28');g.addColorStop(1,'#ffffff00');
      c.fillStyle=g;c.fillRect(0,0,w,w);
    }
  });
  const drop=paint(128,128,c=>{
    c.fillStyle='#fff';
    for(let i=0;i<90;i++){
      const a=rnd()*PI*2,d=rnd()*58;
      c.beginPath();c.arc(64+Math.cos(a)*d,64+Math.sin(a)*d,(1-d/59)**3*19*rnd()+.7,0,2*PI);c.fill();
    }
  });
  return impact.fx={smoke,drop,chip:new T.BoxGeometry(1,1,1),ring:new T.RingGeometry(.965,1,60),
    plane:new T.PlaneGeometry(1,1),rubble:[0x62544a,0x9e958d,0x403431,0xa57146,0x757779].map(color=>new T.MeshStandardMaterial({color,roughness:.97}))};
}
function impactFxDrop(e){
  e.o.removeFromParent();
  e.o.material.dispose();
}
function impactFx(o,p,v,span,kind,growth=0){
  const fx=impact.effects;
  if(fx.length>=180)impactFxDrop(fx.shift());
  o.position.copy(p);
  scene.add(o);
  fx.push({o,v,span,kind,growth,age:0,size:o.scale.x,opacity:o.material.opacity});
}
function impactCloud(p,v,r,span,flame=false){
  const m=new T.SpriteMaterial({map:impactMedia().smoke,color:flame?0xffdb64:0x393735,
    transparent:true,opacity:flame?.96:.58,depthWrite:false,rotation:Math.random()*PI,
    blending:flame?T.AdditiveBlending:T.NormalBlending});
  const o=new T.Sprite(m);
  o.scale.setScalar(r);
  impactFx(o,p,v,span,flame?'fire':'smoke',r*(flame?1.6:2.4));
}
function impactMark(p,blood,span) {
  const media=impactMedia();
  const m=new T.MeshBasicMaterial({color:blood?0x771318:0x201d1b,map:blood?media.drop:media.smoke,
    transparent:true,opacity:.83,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2});
  const o=new T.Mesh(media.plane,m);
  o.rotation.set(-PI/2,0,Math.random()*PI);
  o.position.set(p.x,templeWay(p.x,p.z)?.043:.008,p.z);
  o.scale.set(span,span*.78,1);
  if(impact.stains.length>=48)impactFxDrop(impact.stains.shift());
  impact.stains.push({o});
  scene.add(o);
}
function impactChips(p,blood=false,count=10){
  if(reduced)count=Math.min(count,4);
  for(let i=0;i<count;i++){
    const a=Math.random()*PI*2,r=Math.random()*(blood?2:8);
    const v=iv(Math.cos(a)*r,Math.random()*(blood?2.4:6),Math.sin(a)*r);
    const o=new T.Mesh(impactMedia().chip,new T.MeshBasicMaterial({
      color:blood?(i%2?0xa4121a:0x681217):i%4?0xffa633:0xffe596,transparent:true}));
    o.scale.setScalar(blood?.018+Math.random()*.014:.03);
    o.scale.z*=blood?1.5:5;
    o.lookAt(v);
    impactFx(o,p,v,.22+Math.random()*.46,'chip');
  }
}
function impactFire(p,k=1){
  const n=reduced?3:12;
  for(let i=0;i<n;i++) {
    const a=i*2.4,r=k*(i%4)*.47;
    const vel=iv(Math.cos(a)*r*2,1.9+i%3,Math.sin(a)*r*2);
    const pos=p.clone().addScaledVector(vel,.17);
    impactCloud(pos,vel,1.9*k,.42+Math.random()*.33,true);
    if(i%2===0)impactCloud(pos,vel.clone().multiplyScalar(.66),2*k,1.76+Math.random()*.7);
  }
  impactChips(p,false,26);
  if(!reduced){
    const ring=new T.Mesh(impactMedia().ring,new T.MeshBasicMaterial({color:0xffcf78,transparent:true,opacity:.68,depthWrite:false,side:T.DoubleSide}));
    ring.rotation.x=-PI/2;ring.scale.setScalar(.3);
    impactFx(ring,p,iv(),.39,'wave',7*k);
  }
  impactMark(p,false,5.4*k);
  const d=camera.position.distanceTo(p);
  impact.kick=Math.max(impact.kick,clamp(12/(d+1),.18,1));
  streetSound('blast',0,clamp(17/(d+2),.24,1),.88+Math.random()*.12);
}
function impactStepFx(dt) {
  const fx=impact.effects;
  for(let i=fx.length-1;i>=0;i--){
    const e=fx[i], o=e.o, t=(e.age+=dt)/e.span;
    if(t>=1){impactFxDrop(e);fx.splice(i,1);continue}
    o.position.addScaledVector(e.v,dt);
    if(e.kind==='chip'){
      e.v.y-=13*dt;
      if(o.position.y<.05){o.position.y=.05;e.v.y=Math.abs(e.v.y)*.23}
    } else {
      o.scale.setScalar(e.size+e.growth*Math.sqrt(t));
      if(e.kind==='fire')o.material.color.setRGB(1,.035+.69*(1-t)**3,.003+.19*(1-t)**5);
      if(e.kind==='smoke')o.material.rotation+=dt*.19;
    }
    o.material.opacity=e.opacity*(1-t*t);
  }
}
function impactRubble(point,k=1) {
  const media=impactMedia();
  for(let i=0;i<(reduced?3:9);i++){
    const mesh=new T.Mesh(media.chip,media.rubble[i%5]);
    const r=(.085+Math.random()*.24)*k;
    mesh.scale.set(r*1.7,r,r*.94);
    const body=new T.Group();
    body.add(mesh);
    body.position.copy(point).add(iv(Math.random()-.5,.31+Math.random()*.54,Math.random()-.5));
    body.rotation.set(Math.random(),Math.random(),Math.random());
    body.userData.impact=true;
    scene.add(body);
    const v=iv(Math.random()-.5,Math.random()*.58+.1,Math.random()-.5).multiplyScalar(10);
    impact.bodies.push({name:'Rubble',body,r,span:r*1.7,size:mesh.scale.clone(),v,spin:iv(3,2,4),age:0,rubble:true});
  }
}
