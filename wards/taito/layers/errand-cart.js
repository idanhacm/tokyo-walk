// Low electric freight trolley at the break in the shop rows. Its chassis
// is built once in local metres. The wheels roll with displacement.
const freight={body:null,wheels:[],visible:false,age:0};
function buildFreight() {
  const body=freight.body=combine(()=>{
    const rail=0x727c7b, blue=0x244054, amber=0xffbe51;
    box(0,.164,0,1.54,.16,.79,blue);
    box(0,.313,0,1.55,.046,.8,rail);
    for(const s of [-1,1]) {
      box(s*.762,.175,0,.074,.078,.83,0x24262b);
      for(let n=-3;n<=3;n+=2) box(s*.772,.274,n*.087,.023,.026,.096,amber);
      for(const x of [-.64,.64]) box(x,.266,s*.398,.118,.041,.013,0xe59234);
    }
    for(const s of [-1,1]) {
      box(.69,.35,s*.31,.038,.63,.038,rail);
      box(.69,.761,s*.31,.046,.17,.046,blue);
    }
    box(.69,.944,0,.052,.044,.66,blue);
    box(.69,.994,0,.18,.052,.24,0x242320);
    box(.69,1.046,0,.065,.032,.095,amber);
    // Two strapped stacks of taped cartons with paper freight labels.
    for(let i=0;i<2;i++) {
      const x=-.381+.65*i;
      for(let n=0;n<2+i;n++) {
        const y=.361+n*.267;
        box(x,y,0,.61,.263,.68,n%2?0xb38554:0xcda575);
        box(x,y,0,.066,.264,.683,0xd7b178);
        for(const s of [-1,1]) {
          box(x+.121,y+.08,s*.343,.123,.116,.005,0xeee6cd);
          for(let k=0;k<7;k++) box(x+.079+k*.013,y+.103,s*.347,k%2?.004:.008,.041,.003,0x343533);
        }
      }
      for(const s of [-1,1]) box(x+s*.222,.36,0,.022,.267*(2+i),.699,0x20332d);
    }
  });
  // combine() encodes fixed world planes in long normals for closed-face
  // culling. A moving chassis has no fixed world planes.
  for(const m of body.children) {
    m.geometry.normalizeNormals();
    m.castShadow=false;
  }
  const rubber=new T.MeshStandardMaterial({color:0x201f21,roughness:.83});
  const hub=new T.MeshStandardMaterial({color:0xb2b9b1,metalness:.6});
  const tire=new T.CylinderGeometry(.118,.118,.085,18).rotateX(PI/2);
  const strip=new T.BoxGeometry(.128,.022,.098);
  for(const x of [-.51,.51]) for(const side of [-1,1]) {
    const wheel=new T.Mesh(tire,rubber);
    wheel.position.set(x,.13,side*.326);
    wheel.add(new T.Mesh(strip,hub));
    freight.wheels.push(wheel);
    body.add(wheel);
  }
  const shade=new T.Mesh(contactPlane,contactInk);
  shade.rotation.x=-PI/2;
  shade.position.y=.026;
  shade.scale.set(2.6,1.54,1);
  body.add(shade);
  body.visible=false;
}
// Find the widest free line through the ten-metre side street. This also
// works with the crowd paused. Store the chosen crossing in the checkpoint.
function planFreight() {
  const o=teaTrip.frame, j=teaTrip.job;
  if(!o) return;
  const people=[...crowd.members,...market.people].filter(m=>m.on)
    .map(m=>relativeTo(o,m.x,m.z)).filter(([u,v])=>u> -1.25 && u<7.5 && Math.abs(v+81)<6);
  let best=-Infinity;
  for(let n=77.5;n<=84.5;n+=.25) {
    const gap=Math.min(1.6,...people.map(([,z])=>Math.abs(n+z)))-.035*Math.abs(n-81);
    if(gap>best) { best=gap; j.crossing=n; }
  }
  freight.age=0;
}
function freightBlocks(x,z,r) {
  const f=freight;
  if(f.taken || !f.visible || Math.abs(x-f.x)>r+1 || Math.abs(z-f.z)>r+1) return false;
  const dx=x-f.x,dz=z-f.z,o=teaTrip.cartHome;
  return Math.abs(dx*o.c+dz*o.s)<.8+r && Math.abs(dz*o.c-dx*o.s)<.42+r;
}
function placeFreight(offset) {
  const o=teaTrip.cartHome, f=freight;
  const x=o.x+o.c*offset,z=o.z+o.s*offset;
  // Never materialise under a walker or push them with a moving bumper.
  const blocked=p=>{
    const dx=p.x-x,dz=p.z-z;
    return Math.abs(dx*o.c+dz*o.s)<1.12 && Math.abs(dz*o.c-dx*o.s)<.76;
  };
  if(blocked(player) || crowd.members.some(m=>m.on && blocked(m)) ||
     market.people.some(m=>m.on && blocked(m))) return false;
  f.x=x; f.z=z;
  f.visible=f.body.visible=true;
  placeAt(o,f.body,offset,0,0);
  for(const wheel of f.wheels) wheel.rotation.z=-offset/.118;
  dirty=true;
  return true;
}
function freightStep(dt) {
  if(freight.taken)return;
  const j=teaTrip.job, f=freight;
  if(!f.body || !j || j.cart>=22) return;
  // A crossing takes four seconds each way, with fourteen to unload.
  // This clock also advances outside the streamed-in crowd and when
  // ambient life is disabled. A blocked approach gets a bounded wait.
  const o=teaTrip.frame, crossing=j.crossing??81;
  teaTrip.cartHome.x=o.x+o.s*crossing;
  teaTrip.cartHome.z=o.z-o.c*crossing;
  const next=Math.min(22,j.cart+dt);
  const offset=6.2*(1-T.MathUtils.smoothstep(Math.min(next,22-next),0,4));
  if(next<22 && !(f.visible && next>=4 && next<18 && j.cart>=4) && !placeFreight(offset)) {
    f.age+=dt;
    if(f.age<5) return;
    j.cart=22;
  } else {
    if(j.cart<4 && next>=4) {
      soundAt('rattle',f,.84,.72);
      if(j.stage==='carry' && Math.hypot(player.x-f.x,player.z-f.z)<30)
        hint('Cart under the lanterns · Pass on the left or wait under cover.');
    }
    if(j.cart<18 && next>=18) soundAt('bell',f,.56,.78);
    j.cart=next;
  }
  if(j.cart>=22) {
    f.visible=f.body.visible=false;
    dirty=true;
  }
}
// Anticipate the cart before the regular short obstacle probe. Commit to
// one side along the crossing, including for groups walking abreast.
function freightAvoid(a,ux,uz) {
  const f=freight;
  if(!f.visible || Math.abs(a.z-f.z)>6 || Math.abs(a.x-f.x)>6) return;
  const dx=f.x-a.x, dz=f.z-a.z;
  const ahead=dx*ux+dz*uz, lateral=dx*uz-dz*ux;
  if(ahead<-.85 || ahead>4.6 || Math.abs(lateral)>2.4) return;
  const side=lateral>0?-1:1;
  const room=1.32+a.spread;
  if(Math.abs(lateral)<room) {
    a.ot=a.o+lateral+side*room;
    a.squeeze=1.3;
  }
}
