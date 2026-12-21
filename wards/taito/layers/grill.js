// Jun lends the street-side brazier to the player. Its rack and coals
// share the market batch. Only a working grill needs a moving mesh.
const grill={spot:null, cake:null, batch:null, recipes:0, finish:null};
function grillStand(...args) {
  return cityPart('Grill', () => drawGrillStand(...args));
}
function drawGrillStand() {
  grill.spot=streetObject(0,0);
  obstacle(0,0,.64,.42);
  luminaire(0,.06,.24,1.32);
  box(0,.02,0,.62,.86,.4,0x522e22);
  box(0,.88,0,.7,.055,.46,0xd49959);
  box(0,.935,0,.54,.123,.38,0x282426);
  box(0,1.058,0,.49,.008,.34,0x6a2117);
  for(let i=-2;i<=2;i++) for(let j=-1;j<=1;j++)
    pole(i*.091,1.066,j*.098,.046,.015,(i+j)%2?0xdb5825:0xffab47,7,.036,j===0?'glow':undefined);
  for(let i=-8;i<=8;i++) box(i*.031,1.082,0,.008,.009,.38,0x726059);
  for(const z of [-.18,.18]) box(0,1.074,z,.55,.02,.016,0x484247);
  for(const x of [-.2,0,.2]) {
    box(x,.47,.204,.171,.29,.01,0x9a3021);
    quad(pos(x-.08,.57,.211),pos(x+.08,.57,.211),pos(x+.08,.65,.211),pos(x-.08,.65,.211),
      white,'packet',166/512,60/768,(170*(x<0?0:x>0?2:1)+2)/512,194/768);
  }
}
function visitGrill() {
  const o=grill.spot;
  if(!o) return;
  travel(['Jun’s senbei grill','',o.x-o.s*.92,o.z+o.c*.92,Math.atan2(o.s,o.c),-.56]);
  hint(streetObjects.drink || teaTrip.item?.grip ? 'Free your hands to grill' : 'Ren likes gold · Jun likes dark');
}
function grillInReach() {
  const o=grill.spot;
  if(!o || Math.abs(player.x-o.x)>1.65 || Math.abs(player.z-o.z)>1.65) return false;
  const dx=o.x-player.x, dz=o.z-player.z, d=Math.hypot(dx,dz);
  return d<=1.65 && relativeTo(o,player.x,player.z)[1]>.23 &&
    player.pitch<-.16 && dx*Math.sin(player.yaw)-dz*Math.cos(player.yaw)>.89*d &&
    streetReach(dx/d,dz/d,d-.39);
}
function grillCount() {
  return [1,2,4].filter(bit=>grill.recipes&bit).length;
}
function grillAction() {
  const b=grill.batch;
  if(!b) return 'Grill senbei · '+grillCount()+'/3';
  if(b.flip>0) return 'Turning…';
  const action=b.first?'Serve':'Flip';
  const label=['Heating…',action+' · Gold',action+' · Dark','Burnt · Retry'][b.stage];
  return b.first && b.stage!==3 ? label+' / '+(b.first===1?'gold':'dark') : label;
}
function grillCake() {
  if(grill.cake) return grill.cake;
  const map=paint(128,128,(c,w,h)=>{
    const rnd=random(814);
    c.fillStyle='#fff8e3';
    c.fillRect(0,0,w,h);
    for(let i=0;i<950;i++) {
      const x=rnd()*w,y=rnd()*h;
      c.fillStyle=i%5?'#ac61262b':'#78270460';
      c.beginPath(); c.ellipse(x,y,1+rnd()*4,1+rnd()*2,rnd()*PI,0,2*PI); c.fill();
      c.fillStyle='#fff9e5aa'; c.fillRect(x-1,y-1,2,1);
    }
    c.strokeStyle='#73391155'; c.lineWidth=2;
    for(let i=8;i<w;i+=16) { c.beginPath(); c.moveTo(i,0); c.lineTo(i,h); c.stroke(); }
    if(grill.finish==='jun') {
      // A strip of crisp nori folded over the edge.
      c.fillStyle='#15251d';
      c.fillRect(37,0,54,53);
      for(let i=0;i<120;i++){
        c.fillStyle=i%2?'#415e41':'#0c120b';
        c.fillRect(37+rnd()*51,rnd()*49,1,4);
      }
    } else if(grill.finish==='ren') {
      // Ren's maple stencil, dusted in red sugar.
      c.translate(w/2,h/2);
      c.fillStyle='#b72a15';
      c.beginPath();
      for(const [x,y] of [[-2,36],[-1,14],[-33,20],[-26,10],[-44,-9],[-21,-6],
        [-27,-32],[-9,-21],[0,-46],[9,-21],[27,-32],[21,-6],[44,-9],[26,10],[33,20],[1,14],[2,36]])
        c.lineTo(x,y);
      c.fill();
    }
  });
  map.colorSpace=T.SRGBColorSpace;
  const cake=new T.Mesh(new T.CylinderGeometry(.135,.135,.022,32),
    new T.MeshStandardMaterial({map,roughness:.61,emissive:0x331302}));
  cake.receiveShadow=true;
  scene.add(cake);
  return grill.cake=cake;
}
function grillReset() {
  if(!grill.batch) return;
  grill.batch=null;
  grill.cake.visible=false;
  glazing.revision++;
  dirty=true;
}
function useGrill() {
  const b=grill.batch;
  if(!b || b.stage===3) {
    grill.batch={first:0,time:0,stage:0,flip:0};
    const cake=grillCake();
    cake.visible=true;
    placeAt(grill.spot,cake,0,1.103,0);
    cake.material.color.setHex(0xffedc0);
    const missing=~grill.recipes;
    hint(missing&1?'Ren · Flip and serve at gold':missing&2?'Jun · Wait for dark on both sides':
      missing&4?'Try one gold side and one dark':'Flip at gold or dark');
    soundAt('sizzle',grill.spot);
    glazing.revision++;
  } else if(b.flip>0 || !b.stage) {
    hint('Wait for gold or dark');
    return;
  } else if(!b.first) {
    b.first=b.stage;
    b.flip=reduced?0:.42;
    if(reduced) glazing.revision++;
    b.time=b.stage=0;
    grill.cake.material.color.setHex(0xffedc0);
    soundAt('sizzle',grill.spot,.92,1.2);
  } else {
    const bit=b.first!==b.stage?4:b.first;
    const title=bit===4?'Two-tone crunch':bit===1?'Ren’s golden senbei':'Jun’s dark roast';
    grill.recipes|=bit;
    grillReset();
    soundAt('bell',grill.spot,.78,bit===4?1.3:1);
    hint(grill.recipes===7 && !grill.finish ? '3/3 · Ask Jun for nori or Ren for maple' :
      title+' · '+grillCount()+'/3');
    marketAdvance();
    savePlace();
  }
  dirty=true;
}
function grillStep(dt) {
  const b=grill.batch;
  if(!b) return;
  if(!grillInReach() || streetObjects.drink || samples.held || teaTrip.item?.grip) return grillReset();
  if(b.flip>0) {
    b.flip=Math.max(0,b.flip-dt);
    const k=1-b.flip/.42;
    grill.cake.rotation.x=PI*k;
    grill.cake.position.y=1.103+.19*Math.sin(PI*k);
    if(!b.flip) glazing.revision++;
    dirty=true;
    return;
  }
  if(b.stage===3) return;
  // Keep the timing windows playable on slow devices. Between browning
  // steps a stationary player need not redraw the street or the mirrors.
  b.time+=dt;
  const stage=b.time<1.6?0:b.time<3.6?1:b.time<5.6?2:3;
  if(stage===b.stage) return;
  b.stage=stage;
  grill.cake.material.color.setHex([0xffedc0,0xffae3d,0xa44c1c,0x351e18][stage]);
  soundAt('sizzle',grill.spot,.8,stage===1?1.4:stage===2?.78:.55);
  glazing.revision++;
  dirty=true;
}
// Only an explicit second action at a seller changes the house recipe.
function chooseFinish(person) {
  grill.finish=person.who.id;
  endConversation();
  grillReset();
  const cake=grill.cake;
  if(cake) {
    cake.removeFromParent();
    cake.material.map.dispose();
    cake.material.dispose();
    cake.geometry.dispose();
    grill.cake=null;
  }
  soundAt('cloth',person);
  hint((grill.finish==='jun'?'Nori':'Maple sugar')+' · Try it at Jun’s grill');
  savePlace();
}
