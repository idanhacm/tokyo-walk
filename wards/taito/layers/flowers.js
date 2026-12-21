// A cut-flower display belongs to one streamed shop. Keep only its latest
// layout and look it up by room, never by scanning every flower in Taitō.
const flowers={
  key:'tokyo-walk:taito:flowers', cells:new Map(), bunch:-1, dye:-1, artist:'',
  names:['red roses','pink roses','daffodils','marigolds','white asters','violets','sunflowers','mixed flowers'],
  colors:[0xd9223b,0xfa8bb4,0xffdb38,0xff7625,0xfff5e7,0x9964ce,0xffb91d,0xe44577],
};
try {
  const v=JSON.parse(localStorage.getItem(flowers.key));
  const valid=n=>Number.isInteger(n) && n>=0 && n<8;
  if(valid(v?.bunch)) flowers.bunch=v.bunch;
  if(valid(v?.dye) && ['rin','toki'].includes(v.artist)) {
    flowers.dye=v.dye;
    flowers.artist=v.artist;
  }
} catch {}
function flowerShop(room) {
  // Index every 16 m cell touched by the room, so aiming elsewhere
  // costs a single map lookup even after a long trip across the ward.
  const [x,z,c,s]=room.at;
  const cx=x+s*room.d/2,cz=z-c*room.d/2;
  const rx=(Math.abs(c)*room.w+Math.abs(s)*room.d)/2;
  const rz=(Math.abs(s)*room.w+Math.abs(c)*room.d)/2;
  for(const u of [cx-rx,cx+rx]) for(const v of [cz-rz,cz+rz]) {
    const k=hash(u,v);
    if(!flowers.cells.has(k)) flowers.cells.set(k,new Map());
    flowers.cells.get(k).set(room.key,room);
  }
  room.blooms=[];
}
function flowerBucket(room,x,z,y,color,front) {
  room.blooms.push({...streetObject(x,z),y,color,lip:front-z});
}
function flowerTarget() {
  if(player.pitch>-.06 || player.pitch<-1.45) return null;
  const rooms=flowers.cells.get(hash(player.x,player.z));
  if(!rooms) return null;
  const {x,z,yaw,pitch}=player,fx=Math.sin(yaw),fz=-Math.cos(yaw),slope=Math.tan(pitch);
  let choice=null,best=Infinity;
  for(const room of rooms.values()) {
    const [a,b,c,s]=room.at,u=(x-a)*c+(z-b)*s,v=(z-b)*c-(x-a)*s;
    if(v>-.04 || v<-room.d || Math.abs(u)>room.w/2) continue;
    for(const o of room.blooms) {
      const dx=o.x-x,dz=o.z-z,d=dx*fx+dz*fz;
      if(d<.14 || d>2.45) continue;
      const side=Math.abs(dx*fz-dz*fx),height=Math.abs(1.664+d*slope-o.y);
      if(side>.23 || height>.42) continue;
      const score=side+height*.56+d*.035;
      if(score>=best) continue;
      // Stop at the face of the stand. Reject a different island in
      // the way, the back of the case and shoppers outside the glass.
      const approach=dx*o.s-dz*o.c,dist=Math.hypot(dx,dz);
      if(approach<=o.lip || !streetReach(dx/dist,dz/dist,dist*(1-o.lip/approach)-.04)) continue;
      best=score;
      const same=flowers.bunch===o.color;
      choice={kind:'flowers',color:same?-1:o.color,action:(same?'Return ':flowers.bunch<0?'Wrap ':'Swap for ')+flowers.names[o.color]};
    }
  }
  return choice;
}
function flowerSave() {
  const {key,bunch,dye,artist}=flowers;
  try { localStorage.setItem(key,JSON.stringify({bunch,dye,artist})); } catch {}
  if(sprint.kit) flowerFit(sprint.kit.bike);
  if(sprint.parked) flowerFit(sprint.parked);
  dirty=true;
}
function wrapFlowers(color) {
  flowers.bunch=color;
  flowerSave();
  streetSound('cloth',0,1.3,.84);
  if(color>=0) streetSound('cloth',.1,1.1,1.28,.16);
  if(color>=0 && typeof houseTea==='object' && houseTea.route) return hint('Bring the bouquet back to the vase');
  hint(color<0?'Basket empty':'In your bike basket · Talk to Rin or Toki in Nakamise for a new frame colour');
}
function flowerOffer(m) {
  if(flowers.bunch<0 || !['rin','toki'].includes(m.who.id)) return null;
  return {kind:'gift',person:m,action:m.who.id==='rin'?'Give flowers · Bright dye':'Give flowers · Deep glaze'};
}
function giveFlowers(m) {
  if(!flowerOffer(m)) return;
  flowers.artist=m.who.id;
  flowers.dye=flowers.bunch;
  flowers.bunch=-1;
  flowerSave();
  endConversation();
  const name=flowers.names[flowers.dye];
  talkTo(m,flowers.artist==='rin' ?
    ['These '+name+' are lovely! I matched your bike to the petals. Take it into the sunlight.','素敵なお花！自転車を花びらの色に染めました。'] :
    ['Thank you for the '+name+'. I gave your bike a deeper shade, like a twice-fired glaze.','お花をありがとう。二度焼きのような深い色に仕上げました。']);
  streetSound('seal',0,.7,.87);
}
// One vertex-colour mesh per bouquet. Fold the paper and fan out the
// stems from a shared tie, inside the wire basket at y=.745 to .975.
function flowerMesh(color,unwrapped=false) {
  const p=[],rgb=[];
  function tri(a,b,c,tint) {
    p.push(...a,...b,...c);
    for(let i=0;i<3;i++) rgb.push(tint.r,tint.g,tint.b);
  }
  const point=(r,h,a)=>[r*Math.cos(a),h,r*Math.sin(a)];
  const paper=new T.Color(0xd4ac79),green=new T.Color(0x55833c);
  if(!unwrapped)for(let i=0;i<16;i++) {
    const a=i*PI/8,b=a+PI/8,lo=t=>point(.035,.757,t),hi=t=>point(.112,.963+.018*Math.sin(3*t),t);
    tri(lo(a),lo(b),hi(a),paper);
    tri(hi(a),lo(b),hi(b),paper);
  }
  for(let i=0;i<13;i++) {
    const a=i*2.4,r=.031*Math.sqrt(i),h=1.11-.55*r+.009*Math.cos(5*i);
    const [x,,z]=point(r,h,a),core=[x,h,z];
    const tint=new T.Color(flowers.colors[color===7?i%7:color]).multiplyScalar(.77+.23*Math.cos(i));
    tri([-.01,.81,0],[x+.008,h,z],[x-.008,h,z+.006],green);
    const leaf=point(.075,.94,a),tip=point(.144,h-.041,a),fold=point(.11,h-.063,a);
    for(const side of [-1,1]) {
      const edge=point(.105,h-.071,a+side*.22);
      tri(leaf,edge,fold,green);
      tri(fold,edge,tip,green);
    }
    const rim=(t,w,y)=>[x+w*Math.cos(t),h+y+-w*r*5*Math.cos(t-a),z+w*Math.sin(t)];
    const seed=new T.Color(color===6?0x593522:0xf8b338);
    for(let j=0;j<10;j++) {
      const t=j*PI/5,l=rim(t,.014,0),right=rim(t+PI/5,.014,0);
      tri(core,l,right,seed);
      const tip=rim(t+.31,.04,.012),edge=rim(t,.032,.008);
      tri(l,edge,tip,tint);
      tri(l,tip,right,tint);
      tri(right,tip,rim(t+PI/5,.032,.008),tint);
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(p,3));
  g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
  g.computeVertexNormals();
  const mesh=new T.Mesh(g,new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.86}));
  mesh.position.z=.55;
  mesh.receiveShadow=true;
  return mesh;
}
function flowerFit(group) {
  const {bunch,dye,artist}=flowers;
  const old=group.getObjectByName('bouquet');
  if(old) {
    group.remove(old);
    old.geometry.dispose();
    old.material.dispose();
  }
  if(bunch>=0) {
    const mesh=flowerMesh(bunch);
    mesh.name='bouquet';
    group.add(mesh);
  }
  if(dye<0) return;
  // Both frames use the same colour buffer. Leave chrome, tyres and
  // saddle alone. Apply from the original swatch, never compound a tint.
  const attrs=group.getObjectByName('cycleFrame').geometry.attributes;
  const shade=new T.Color(flowers.colors[dye]);
  if(artist==='toki') shade.lerp(new T.Color(0x19284b),.64);
  // The follow camera shares a draw call with other riders. The shader
  // consumes packed sRGB, while the first-person frame stores linear RGB.
  group.userData.frameColour=shade.getHex();
  for(let i=0;i<attrs.color.count;i++) if(attrs.pBike.getY(i)===0)
    attrs.color.setXYZ(i,shade.r,shade.g,shade.b);
  attrs.color.needsUpdate=true;
}
