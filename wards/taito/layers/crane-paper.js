// Folded wings pivot around their creases. The flight reuses the street birds
// through clones. Bright paper is readable even in the shadow of the gate.
function craneModel(id=-1) {
  const bird=new T.Group();
  const dye=id<0?0xeb382b:[0xe88318,0x088fa5,0xd73d73,0x566af2][id];
  const ink=id<0?0x981826:[0xa43912,0x114974,0x95204a,0x222167][id];
  const paper=0xfff5da, gold=id===3?0x87daff:0xffc353;
  const mat=new T.MeshBasicMaterial({side:T.DoubleSide,vertexColors:true,toneMapped:false});
  function piece(build) {
    const v=[],c=[];
    build((a,b,d,tone)=>{
      v.push(...a,...b,...d);
      const col=new T.Color(tone);
      for(let i=0;i<3;i++)col.toArray(c,c.length);
    });
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(v,3));
    geo.setAttribute('color',new T.Float32BufferAttribute(c,3));
    const mesh=new T.Mesh(geo,mat);
    bird.add(mesh);
    return mesh;
  }
  // Front points down -Z, the head doubles back to form a short beak.
  piece(face=>{
    const breast=[0,.012,-.165], back=[0,.005,.167], peak=[0,.112,-.018], low=[0,-.104,0];
    for(const s of [-1,1]) {
      const hip=[s*.076,.002,.025],n=[s*.022,.244,-.327],ridge=[0,.281,-.322];
      face(hip,breast,peak,s===1?paper:0xffd18a);
      face(hip,peak,back,s===1?gold:paper);
      face(hip,low,breast,ink);
      face(hip,back,low,dye);
      face(n,breast,[s*.045,-.04,-.066],dye);
      face(n,ridge,breast,s>0?paper:gold);
      face(ridge,n,[0,.186,-.438],ink);
      face(n,[0,.199,-.414],[0,.172,-.443],gold);
      face([s*.046,-.041,.04],back,[0,.164,.409],ink);
      face([s*.046,-.041,.04],[0,.164,.409],[0,.047,.077],s===1?dye:paper);
    }
  });
  for(const s of [-1,1]){
    piece(face=>{
      const a=[0,0,-.153], b=[0,0,.21],tip=[s*.56,.064,.154];
      const fold=[s*.19,-.086,.016],stripe=[s*.344,.016,.139];
      const mix=(p,q,f)=>p.map((u,i)=>u+(q[i]-u)*f);
      face(a,b,fold,ink);face(a,fold,tip,dye);
      face(fold,b,stripe,0xffdfa1);face(stripe,fold,tip,gold);
      face(stripe,b,tip,paper);
      // Thin parallel bands inset in the leading edge.
      for(const [f,w,tone] of [[.10,.16,paper],[.23,.255,gold]]){
        const p=mix(a,fold,f),q=mix(a,fold,w);
        face(p.map((v,i)=>i===1?v+.001:v),q.map((v,i)=>i===1?v+.001:v),
          [tip[0],tip[1]+.001,tip[2]],tone);
      }
    });
  }
  return bird;
}
function craneFlap(model,t,amount) {
  const a=reduced ? .45 : .48+amount*.83*Math.sin(t);
  model.children[1].rotation.z=-a;
  model.children[2].rotation.z=a;
}
function cranePoint(x,n) {
  const o=teaTrip.frame;
  return {x:o.x+o.c*x+o.s*n,z:o.z+o.s*x-o.c*n};
}
function craneDisplay() {
  for(let i=0;i<3;i++) flight.mobile[i].visible=!!(flight.book.birds&(1<<i));
}
function craneSeal(c,id) {
  const color=flight.colors[id],dark=['#a24c0a','#0a6076','#97173e'][id];
  const disk=(x,y,r,ink)=>{
    c.beginPath();c.arc(x,y,r,0,2*PI);c.fillStyle=ink;c.fill();
  };
  c.save();c.translate(128,128);
  const glow=c.createRadialGradient(0,0,73,0,0,128);
  glow.addColorStop(0,color+'f5');glow.addColorStop(1,color+'00');
  disk(0,0,128,glow);
  disk(0,0,89,'#24182a');disk(0,0,85,'#fff9dc');disk(0,0,80,color);
  disk(0,0,74,dark);disk(0,0,69,'#172233');
  if(id===0) {
    for(let i=0;i<12;i++){
      c.rotate(PI/6);c.fillStyle=color;c.fillRect(-3,40,6,17);
    }
    disk(0,0,33,color);disk(-6,-8,19,'#ffe492');
  } else if(id===1){
    disk(0,0,50,color);disk(19,-15,44,'#172233');
    for(const [x,y,r] of [[23,-11,8],[8,8,4],[42,9,4]])disk(x,y,r,'#fff7df');
  } else {
    for(let i=0;i<5;i++){
      c.rotate(PI*.4);
      c.beginPath();c.moveTo(0,-3);c.bezierCurveTo(-33,-25,-18,-52,-6,-55);
      c.lineTo(0,-47);c.lineTo(6,-55);c.bezierCurveTo(18,-52,33,-25,0,-3);
      c.fillStyle=color;c.fill();
    }
    disk(0,0,10,'#ffe599');
  }
  c.restore();
}
function craneKit() {
  const root=new T.Group(), bird=flight.shape.clone();
  // Two short silk streamers trace recent wing positions in world space.
  const ribbon=new T.BufferGeometry(), points=[], ink=[], tris=[];
  for(let j=0;j<2;j++)for(let i=0;i<=12;i++){
    const start=points.length/3;
    const col=new T.Color(j?0xffb530:0xfff1c1);
    for(let q=0;q<2;q++){
      points.push(0,0,0);
      ink.push(col.r,col.g,col.b,(1-i/12)**1.35*.86);
    }
    if(i<12)tris.push(start,start+1,start+2,start+1,start+2,start+3);
  }
  ribbon.setAttribute('position',new T.Float32BufferAttribute(points,3).setUsage(T.DynamicDrawUsage));
  ribbon.setAttribute('color',new T.Float32BufferAttribute(ink,4));
  ribbon.setIndex(tris);
  const silk=new T.Mesh(ribbon,new T.MeshBasicMaterial({transparent:true,vertexColors:true,
    side:T.DoubleSide,toneMapped:false,depthWrite:false}));
  silk.frustumCulled=false;
  root.add(silk);
  bird.visible=true;
  const indigo=craneModel(3);
  root.add(bird,indigo);
  const wings=flight.mobile.map(g=>{
    const side=g.children[0].clone();
    side.scale.setScalar(.43);
    root.add(side);
    return side;
  });
  const inks=flight.names.map((_,i)=>{
    const map=paint(256,256,c=>craneSeal(c,i));
    map.colorSpace=T.SRGBColorSpace;
    return new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,toneMapped:false});
  });
  const face=new T.PlaneGeometry(1,1);
  const tokens=Array.from({length:18},()=>{
    const t=new T.Mesh(face,inks[0]);
    root.add(t);return t;
  });
  const petals=new T.InstancedMesh(new T.OctahedronGeometry(.042),new T.MeshBasicMaterial({toneMapped:false}),64);
  petals.frustumCulled=false;
  const shade=new T.Color();
  const flag=new T.Mesh(new T.ConeGeometry(.139,.214,4),new T.MeshBasicMaterial({color:0xfff1b2,toneMapped:false}));
  flag.rotation.z=PI;
  root.add(flag);
  for(let i=0;i<64;i++)petals.setColorAt(i,shade.set(i%3?0xffbe4d:0xfff4e2));
  root.add(petals);
  scene.add(root);
  return {root,bird,indigo,silk,wings,flag,inks,tokens,petals,flake:new T.Object3D()};
}
// Give a portrait screen room to see both paths even at the narrowest FOV.
function craneDistance() {
  return Math.max(3.46,2.65/(Math.tan(camera.fov*PI/360)*camera.aspect));
}
// In portrait, move the entire flight's starting viewpoint past the
// low gate. Ease this offset out before reaching the shop.
function craneLead() {
  const n=flight.run.n;
  // The indigo crane starts by the textile stall, north of the gate.
  if(flight.run.delivery)return 52;
  return Math.max(0,craneDistance()-3.5)*clamp((60.5-n)/56,0,1);
}
function craneCamera(r) {
  const d=craneDistance(), p=cranePoint(r.x*.32,r.n-d+craneLead());
  camera.position.set(p.x,3.54,p.z);
  camera.rotation.set(-.085,-.076,0,'YXZ');
}
function cranePose(r) {
  const k=flight.kit,t=r.age, lead=craneLead(), n=r.n+lead;
  const p=cranePoint(r.x,n),bird=r.delivery?k.indigo:k.bird;
  const drift=reduced?0:.044*Math.sin(t*4.6);
  bird.position.set(p.x,2.75+drift,p.z);
  bird.rotation.set(-.215,-.076-r.v*.065,reduced?0:-r.v*.084,'YXZ');
  bird.scale.setScalar(Math.min(1.23,.89*craneDistance()/3.46));
  craneFlap(bird,t*6,.43);
  k.silk.visible=!reduced && !r.ready;
  if(k.silk.visible) {
    r.history??=[];
    if(!r.history.length||r.n-r.history[0].n>=.055){
      r.history.unshift({x:r.x,n:r.n,y:bird.position.y,v:r.v});
      if(r.history.length>13)r.history.pop();
    }
    const buf=k.silk.geometry.attributes.position;
    for(let j=0;j<2;j++)for(let i=0;i<=12;i++) {
      const a=r.history[Math.min(r.history.length-1,i)], side=j?1:-1;
      const y=a.y+.018+Math.sin(t*7-i*.44)*.024-.006*i-a.v*side*.009;
      for(let w=0;w<2;w++) {
        const q=cranePoint(a.x+side*(.054+.008*i)+(w-.5)*.055,a.n-.104);
        buf.setXYZ(j*26+i*2+w,q.x,y+w*.017,q.z);
      }
    }
    buf.needsUpdate=true;
  }
  const next=r.course[r.at];
  for(let j=0;j<r.course.length;j++) for(let i=0;i<2;i++){
    const row=r.course[j],token=k.tokens[2*j+i],delta=j-r.at;
    token.visible=delta>=0&&delta<=2;
    if(!token.visible)continue;
    const u=craneLane(r,row,i), pin=cranePoint(u,row.n+lead);
    token.position.set(pin.x,2.78,pin.z);
    token.rotation.y=-.076;
    const lit=delta===0 && Math.abs(r.x-u)<=(r.gust ? .56 : .68);
    token.scale.setScalar((delta===0?(lit?1.42:1.19):delta===1 ? .98 : .72)*Math.min(1.28,craneDistance()/3.46));
  }
  k.flag.visible=!!(next && r.plan);
  if(k.flag.visible){
    k.flag.position.copy(k.tokens[r.at*2+r.plan[r.at]].position);
    k.flag.position.y+=.72;
  }
  // Each folded crane keeps its own place in formation.
  for(let i=0;i<3;i++) {
    const m=k.wings[i];
    m.visible=!!(r.mask&(1<<i));
    if(!m.visible)continue;
    const wing=cranePoint(r.x*.73+[-.72,.72,0][i],n-(i===2?1.02:.57));
    m.position.set(wing.x,2.72+drift+(i===2?.36:0),wing.z);
    m.rotation.set(0,-.076-r.v*.032,reduced?0:-r.v*.05,'YXZ');
    craneFlap(m,t*6+i*.73,.56);
  }
  const s=k.flake;
  let count=0;
  function fleck(x,y,n,a,size) {
    const q=cranePoint(x,n);
    s.position.set(q.x,y,q.z);
    s.rotation.set(a,.076,a*2);
    s.scale.set(size,size*1.58,size*.52);s.updateMatrix();
    k.petals.setMatrixAt(count++,s.matrix);
  }
  if(!reduced)for(const g of r.glints) for(let j=0;j<24;j++) {
    const d=.17+g.age*(j%2?1.11:1.95),a=j*2.4;
    fleck(g.x+d*Math.cos(a),2.75+d*Math.sin(a)+g.age*.38,g.n+g.age*.7+lead,a+t*5,1.35-2*g.age);
  }
  // A fine trail on the chosen flight line previews alignment before contact.
  if(next)for(let j=1;j<=9;j++) {
    const u=j/10;
    fleck(r.x,2.75,n+u*(next.n-r.n),j*.33,.46+.17*u);
  }
  k.petals.count=count;
  k.petals.instanceMatrix.needsUpdate=true;
}
