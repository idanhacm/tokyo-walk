// Physical samples share their geometry and glaze. Only nearby counters
// have scene nodes. The counter and its sample use the same world frame.
const samples = {
  cells: new Map(), pool: [], nearby: [], styles: [], held: null, first: null, counters: [], marks: [0,0,0],
  names: ['indigo cup', 'tea caddy', 'porcelain vase'],
};
function sampleAt(x, z, seed, visit = false, y = 1.046, lip = .21) {
  const o = { ...streetObject(x, z), y, lip, style: Math.abs(seed) % 3 };
  o.part = partScope?.item;
  const k = hash(o.x, o.z);
  if (!samples.cells.has(k)) samples.cells.set(k, []);
  samples.cells.get(k).push(o);
  if (visit) {
    if (!samples.first) samples.first = o;
    samples.counters[o.style] ??= o;
  }
}
function sampleStand(...args) {
  return cityPart('Pedestal', () => drawSampleStand(...args));
}
function drawSampleStand(x, z) {
  box(x, .014, z, .32, .95, .258, 0x583627);
  box(x, .06, z, .344, .048, .27, 0x291f1c);
  box(x, .964, z, .38, .047, .305, 0xc49a65);
  box(x, 1.011, z, .274, .035, .206, 0x282828);
  box(x, .84, z+.133, .215, .081, .008, 0xf6e8cf);
  for (const i of [-1,0,1]) box(x+i*.052,.868,z+.138,.035,.012,.003,0x6c3b27);
}
// The lathe seam faces the camera at rest. A quarter turn brings one
// of the two seals to the front. Keep this independent of frame rate.
function sampleSeal(d) {
  if (d.returning || d.close < .95) return 0;
  const side = Math.sin(d.angle);
  return Math.abs(side) > .91 ? (side < 0 ? 1 : 2) : 0;
}
function sampleAction(d) {
  const seal = sampleSeal(d);
  if (seal && samples.marks[d.o.style] !== seal)
    return seal === 1 ? 'Stamp sun' : 'Stamp moon';
  return 'Put back ' + samples.names[d.o.style];
}
function markedCount() {
  return samples.marks.filter(Boolean).length;
}
function drawSeal(c, x, mark, ink, field) {
  c.fillStyle = field;
  c.beginPath(); c.arc(x,164,33,0,2*PI); c.fill();
  c.fillStyle = ink;
  c.beginPath(); c.arc(x,164,mark===1?15:23,0,2*PI); c.fill();
  if (mark===1) {
    c.save();
    c.translate(x,164);
    for(let i=0;i<8;i++) { c.fillRect(-2,19,4,9); c.rotate(PI/4); }
    c.restore();
  } else {
    c.fillStyle = field;
    c.beginPath(); c.arc(x+8,157,18,0,2*PI); c.fill();
  }
}
// Stamp the front across the UV seam. All stands of that design share
// the same canvas, so changing a mark costs no new meshes or materials.
function stampStyle(kind) {
  const map = samples.styles[kind]?.glaze.map, mark = samples.marks[kind];
  if (!mark || !map?.image) return;
  const c = map.image.getContext('2d');
  for(const x of [0,map.image.width]) drawSeal(c,x,mark,'#ffd787','#482738');
  map.needsUpdate = true;
}
function restoreMarks(marks) {
  if (!Array.isArray(marks) || marks.length!==3 || !marks.every(n=>[0,1,2].includes(n))) return;
  samples.marks = marks.slice();
  for(let i=0;i<3;i++) stampStyle(i);
}
function stampSample(d, mark) {
  const kind = d.o.style;
  samples.marks[kind] = mark;
  stampStyle(kind);
  streetSound('seal',0,.85,mark===1?1.18:.88);
  const count = markedCount();
  const next = ['an indigo cup','a tea caddy','a porcelain vase'][samples.marks.indexOf(0)];
  hint(count===3 ? 'Set complete · Show Toki or Rin in Nakamise' :
    'Toki’s set · '+count+'/3 · Find '+next+' or use Browse a shop');
  marketAdvance();
  savePlace();
}
function sampleStyle(kind) {
  if (samples.styles[kind]) return samples.styles[kind];
  // Millimetres above the foot, including the return down the inside
  // of the lip. Centre the grip on the body, below the neck of the vase.
  const profile = [
    [[0,0],[26,0],[26,6],[32,10],[37,77],[39,91],[39,94],[36,95],[35,92],[32,77],[28,18],[23,13],[0,13]],
    [[0,0],[31,0],[34,2],[34,5],[33,6],[33,88],[35,89],[35,92],[34,93],[34,116],[32,119],[29,119],[28,118],[0,118]],
    [[0,0],[24,0],[24,4],[33,10],[39,24],[38,48],[34,67],[22,87],[15,98],[14,132],[18,136],[18,140],[14,141],[11,137],[10,101],[16,87],[28,65],[32,36],[28,17],[0,11]],
  ][kind];
  const shape = new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r*.001,y*.001-.05)), 40);
  const uv = shape.attributes.uv;
  for (let i=0;i<uv.count;i++) uv.setY(i, profile[i%profile.length][1] / 144);
  const map = paint(512, 320, (c,w,h) => {
    const rnd=random(934+kind);
    c.fillStyle=['#183751','#963527','#ece2c9'][kind]; c.fillRect(0,0,w,h);
    const ink=kind===2?'#174975':'#fbebc8';
    for(let i=0;i<7500;i++){
      c.fillStyle=rnd()<.5?'#ffffff12':'#210f0916';
      c.fillRect(rnd()*w,rnd()*h,1+rnd()*2,1+rnd());
    }
    c.strokeStyle=ink; c.lineWidth=2;
    for(let j=0;j<5;j++) for(let i=-1;i<9;i++) for(let ring=0;ring<3;ring++){
      c.beginPath();
      c.arc((i+j%2*.5)*64,294-j*19,32-ring*7,Math.PI,Math.PI*2);
      c.stroke();
    }
    c.fillStyle=kind===2?'#ad462c':'#e9b763';
    for(const y of [6,10,kind===0?91:kind===1?88:132,kind===0?94:kind===1?116:137])
      c.fillRect(0,h-y*h/144,w,4);
    c.beginPath(); c.arc(256,164,29,0,PI*2); c.fill();
    drawSeal(c,128,1,'#ffda82','#602832');
    drawSeal(c,384,2,'#fff4d6','#163b68');
  });
  map.colorSpace=T.SRGBColorSpace;
  const glaze = new T.MeshStandardMaterial({map,roughness:kind===1 ? .38:.22,metalness:kind===1 ? .31:.04});
  samples.styles[kind] = { shape, glaze };
  stampStyle(kind);
  return samples.styles[kind];
}
function sampleView() {
  const { x, z } = player, near = samples.nearby;
  if (samples.x === x && samples.z === z) return;
  samples.x=x; samples.z=z;
  for(const o of near) { o.mesh.visible=false; o.mesh=null; }
  near.length=0;
  for(let i=-1;i<=1;i++) for(let j=-1;j<=1;j++) {
    for(const o of samples.cells.get(hash(x+i*16,z+j*16)) || []) {
      if(typeof impactMissing === 'function' && (impactMissing(o.part)||o.taken)) continue;
      if((o.x-x)**2+(o.z-z)**2>144) continue;
      const { shape, glaze }=sampleStyle(o.style);
      const n=near.length;
      if(!samples.pool[n]) {
        const m=new T.Mesh(shape,glaze);
        m.receiveShadow=true;
        samples.pool.push(m);
        scene.add(m);
      }
      const m=o.mesh=samples.pool[n];
      m.geometry=shape; m.material=glaze; m.visible=true;
      placeAt(o,m,0,o.y+.05,0);
      near.push(o);
    }
  }
}
// Aiming near a sample works with the action key. Tapping the actual
// object uses a narrower cone around the pointer ray instead.
function sampleTarget(ray) {
  const { x,z,yaw,pitch }=player;
  let best=Infinity, target=null;
  for(const o of samples.nearby) {
    const dx=o.x-x, dz=o.z-z, d=Math.hypot(dx,dz);
    if(d>1.92 || d<.05) continue;
    const dy=o.y+.05-camera.position.y;
    const cosine=ray ? (dx*ray.x+dy*ray.y+dz*ray.z)/Math.hypot(d,dy) :
      (dx*Math.sin(yaw)-dz*Math.cos(yaw))/d;
    // Clamp by the angular size of the sample. At a shallow angle a
    // nearby door must still be selectable beside it.
    if(cosine<(ray ? .989 : .926)) continue;
    if(o.lip>.25 && relativeTo(o,x,z)[1]<.2) continue;
    if(!ray && Math.abs(Math.atan2(dy,d)-pitch)>.48) continue;
    const score=d+10*(1-cosine);
    if(score>=best || !streetReach(dx/d,dz/d,d-o.lip)) continue;
    target={kind:'sample',o,action:'Pick up '+samples.names[o.style]};
    best=score;
  }
  return target;
}
function sampleTake(o) {
  const held=samples.held;
  if(held) {
    const mark=sampleSeal(held);
    if(mark && samples.marks[held.o.style]!==mark) stampSample(held,mark);
    held.returning=true;
    dirty=true;
    return;
  }
  endPull();
  samples.held={ o,can:o.mesh,grip:drinkGrip(),angle:0,tilt:0,close:0,
    from:o.mesh.position.clone(),rotation:o.mesh.quaternion.clone(),returning:false };
  hint('Toki’s set · Turn left or right to line up a sun or moon. Use to stamp.');
  glazing.revision++;
  dirty=true;
}
function sampleReset() {
  const d=samples.held;
  if(!d) return;
  placeAt(d.o,d.can,0,d.o.y+.05,0);
  releaseDrink(d.grip);
  samples.held=null;
  glazing.revision++;
  dirty=true;
}
function sampleStep(dt) {
  const d=samples.held;
  if(!d) return;
  if(Math.hypot(d.o.x-player.x,d.o.z-player.z)>2.1) return sampleReset();
  const old=d.close;
  d.close=clamp(old+(d.returning?-1:1)*(reduced?1:dt*3),0,1);
  if(d.returning && !d.close) return sampleReset();
  if(d.close!==old) dirty=true;
}
function samplePose() {
  // A jump via the map can change the nearby pool in one frame.
  if(samples.held && (player.x!==samples.x || player.z!==samples.z)) sampleReset();
  sampleView();
  const d=samples.held;
  if(!d) return;
  const lift=T.MathUtils.smoothstep(d.close,0,1);
  const m=d.can;
  m.position.set(0,-.018,-.292);
  carryPosition(m);
  m.position.lerp(d.from,1-lift);
  m.position.y+=.105*Math.sin(lift*PI);
  m.quaternion.copy(camera.quaternion);
  m.rotateX(.22+d.tilt);
  m.quaternion.slerp(d.rotation,1-lift);
  m.rotateY(d.angle*lift);
  holdDrink(d,lift);
}
function browseShop() {
  const o=samples.counters[samples.marks.indexOf(0)] || samples.first;
  if(!o) return;
  const distance=1.12;
  travel(['Nakamise counter','',o.x-o.s*distance,o.z+o.c*distance,Math.atan2(o.s,o.c),-.47]);
  hint('Toki’s set · '+markedCount()+'/3 · Pick up the '+samples.names[o.style]);
}
