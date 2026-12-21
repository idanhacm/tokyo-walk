// Isao's commission. Keep the pictures separate from the frequent position
// checkpoints. The only pixels read are from the game's own drawing buffer.
const prints={
  key:'tokyo-walk:taito:three-lights:1',
  shots:[null,null,null], lead:-1, active:false, pending:null,
  spot:null, fan:null, paper:null,
  lights:['Day','Gold','Night'],
  views:[
    ['Lantern','Kaminarimon',-24.3,3.85,-52],
    ['Skytree','Sumida River',1283,320,59],
    ['Fountain','Ueno Park',-1951,2,-692]
  ]
};
function printCount() { return prints.shots.filter(Boolean).length; }
function printSave() {
  try {
    const {shots,lead,active}=prints;
    localStorage.setItem(prints.key,JSON.stringify({shots,lead,active}));
    return true;
  } catch { return false; }
}
function printLoad() {
  try {
    const data=JSON.parse(localStorage.getItem(prints.key));
    if(!Array.isArray(data?.shots) || data.shots.length!==3) return;
    const seen=new Set();
    prints.shots=data.shots.map(s=>{
      if(!s || ![0,1,2].includes(s.light) || seen.has(s.light) ||
         typeof s.src!=='string' || s.src.length>200000 || !/^data:image\/jpeg;base64,[a-zA-Z0-9+/]+=*$/.test(s.src)) return null;
      seen.add(s.light);
      return {light:s.light,src:s.src};
    });
    prints.lead=seen.size===3 && [0,1,2].includes(data.lead)?data.lead:-1;
    prints.active=data.active===true && seen.size<3;
  } catch {}
}
function printStand() {
  printLoad();
  prints.spot=streetObject(1.55,.24);
  if(printCount()===3) printFan(true);
}
function printFan(inStall=false) {
  const p=prints;
  if(!p.fan) {
    const paper=p.paper=document.createElement('canvas');
    paper.width=960;
    paper.height=320;
    const map=new T.CanvasTexture(paper);
    map.colorSpace=T.SRGBColorSpace;
    materials.triptych=new T.MeshLambertMaterial({map,vertexColors:true,emissiveMap:map,emissive:0x686158});
    const o=p.spot;
    // Build in the fixture frame even if the final shot was taken in Ueno.
    p.fan=combine(()=>{
      at(...(inStall?[1.55,.24,0]:[o.x,o.z,Math.atan2(o.s,o.c)]),()=>{
        for(const x of [-.44,.44]) pole(x,1.51,-.15,.009,1.23,gold,6);
        box(0,1.47,-.15,1.07,.04,.33,wood);
        displayFan(0,1.51,0,.54,0,0,true);
      });
    });
  }
  const ctx=p.paper.getContext('2d'), order=printOrder();
  ctx.fillStyle='#ecd6a4';
  ctx.fillRect(0,0,960,320);
  order.forEach((i,col)=>{
    const img=new Image();
    img.onload=()=>{
      if(printOrder()[col]!==i) return;
      // Lift shadows on night prints so the paper stays legible under the awning.
      ctx.filter=p.shots[i].light===2?'brightness(185%)':'none';
      ctx.drawImage(img,col*320+3,5,314,310);
      materials.triptych.map.needsUpdate=dirty=true;
      glazing.view=null;
    };
    img.src=p.shots[i].src;
  });
}
function printOrder() {
  const mid=prints.lead<0?1:prints.lead;
  return [(mid+2)%3,mid,(mid+1)%3];
}
function printMap() {
  const b=$('printMap'),p=prints,n=printCount();
  b.hidden=false;
  $('printCard').hidden=p.lead<0;
  $('printCard').onclick=printCard;
  b.textContent=n===3?'Isao’s photo fan · Visit':'Photo walk · '+n+'/3 · '+p.views[p.shots.indexOf(null)][1];
  b.onclick=()=>{
    if(n===3) {
      const o=p.spot;
      travel(['Photo fan','Nakamise',o.x-o.s*1.13,o.z+o.c*1.13,Math.atan2(o.s,o.c),.18]);
      hint('Isao · Aim at a picture to put it in the middle');
    } else {
      travel(stops.find(s=>s[0]===p.views[p.shots.indexOf(null)][1]));
      p.active=true;
      printSave();
      hint('Isao · One picture in each light. Change with the sun button.');
    }
  };
}
function printTarget() {
  const p=prints;
  if(p.fan) {
    if(Math.abs(p.spot.x-player.x)>2.6 || Math.abs(p.spot.z-player.z)>2.6) return null;
    const [u,v]=relativeTo(p.spot,player.x,player.z);
    const a=player.yaw-Math.atan2(p.spot.s,p.spot.c);
    if(v<.32 || v>2 || Math.cos(a)<.45) return null;
    const d=v/Math.cos(a),x=u+Math.sin(a)*d,y=1.664+d*Math.tan(player.pitch);
    if(Math.abs(x)>.53 || y<1.51 || y>2.14 || !streetReach(Math.sin(player.yaw),-Math.cos(player.yaw),d-.28)) return null;
    const i=printOrder()[x<-.14?0:x>.14?2:1];
    return {kind:'print',i,action:p.lead===i?'Featured · '+p.views[i][0]:'Feature '+p.views[i][0]};
  }
  if(!p.active || p.pending) return null;
  for(let i=0;i<3;i++) {
    if(p.shots[i]) continue;
    const [name,stop,x,y,z]=p.views[i],s=stops.find(o=>o[0]===stop);
    if(Math.hypot(player.x-s[2],player.z-s[3])>8) continue;
    const dx=x-player.x,dz=z-player.z,a=Math.atan2(dx,-dz)-player.yaw;
    const yaw=Math.atan2(Math.sin(a),Math.cos(a));
    const pitch=Math.atan2(y-1.664,Math.hypot(dx,dz))-player.pitch;
    const dir=Math.abs(yaw)>.10 ? yaw>0?'right':'left' : Math.abs(pitch)>.10 ? pitch>0?'up':'down' : '';
    if(dir) return {kind:'print',dir,i,action:name+' · Look '+dir};
    if(p.shots.some(s=>s?.light===mode)) return {kind:'print',switch:true,i,action:'Light used · Change light'};
    return {kind:'print',i,action:'Capture '+name+' · '+p.lights[mode]};
  }
  return null;
}
function usePrint(t) {
  const p=prints;
  if(p.fan) {
    if(p.lead===t.i) return hint('Map → Save postcard');
    p.lead=t.i;
    printFan();
    streetSound('cloth');
    hint(printSave()?'Isao · '+p.views[t.i][0]+' takes centre stage':'Fan changed for this session');
  } else if(t.dir) hint('Turn '+t.dir+' until the capture prompt appears');
  else if(t.switch) light();
  else p.pending={i:t.i,light:mode};
  dirty=true;
}
// Read once just after rendering, before WebGL discards the frame. No
// extra scene draw or permanent preserveDrawingBuffer on slower devices.
function printFrame() {
  const p=prints,job=p.pending;
  if(!job) return;
  p.pending=null;
  const target=streetTarget();
  if(target?.kind!=='print' || target.dir || target.switch || target.i!==job.i || job.light!==mode) return;
  const view=renderer.domElement, side=Math.min(view.width,view.height);
  try {
    const tile=document.createElement('canvas');
    tile.width=tile.height=320;
    tile.getContext('2d').drawImage(view,(view.width-side)/2,(view.height-side)/2,side,side,0,0,320,320);
    p.shots[job.i]={light:mode,src:tile.toDataURL('image/jpeg',.86)};
  } catch { return hint('Could not capture this view. Try again.'); }
  streetSound('shutter');
  const n=printCount();
  if(n===3) { p.active=false; printFan(); }
  hint(!printSave()?'Photo kept for this session only':n===3?'Fan ready · Map → Isao’s photo fan':
    n+'/3 · Map → Photo walk · '+p.views[p.shots.indexOf(null)][1]);
}

// Lay out the three original square exposures in the order on the fan.
// Only an explicit press on the map downloads a file.
async function printCard() {
  const card=document.createElement('canvas');
  card.width=1080; card.height=486;
  const c=card.getContext('2d'), order=printOrder();
  c.fillStyle='#f7f0de';
  c.fillRect(0,0,1080,486);
  c.fillStyle='#192f3d';
  c.font='bold 29px serif';
  c.fillText('Taitō   /   Three Lights',36,49);
  c.textAlign='right';
  c.font='bold 17px sans-serif';
  c.fillText('TOKYO WALK     •     NAKAMISE',1044,47);
  c.textAlign='left';
  try {
    await Promise.all(order.map(async (i,col)=>{
      const img=new Image(),shot=prints.shots[i],x=36+344*col;
      img.src=shot.src;
      await img.decode();
      c.drawImage(img,x,76);
      c.fillStyle=col===1?'#a53525':'#192f3d';
      c.font='bold 22px serif';
      c.fillText(prints.views[i][1],x,430);
      c.font='16px sans-serif';
      c.fillText(prints.views[i][0]+'  /  '+prints.lights[shot.light],x,455);
    }));
    const a=document.createElement('a');
    a.download='tokyo-walk-three-lights.png';
    a.href=card.toDataURL('image/png');
    a.click();
  } catch { $('shareNote').textContent='Could not read the saved pictures.'; }
}
