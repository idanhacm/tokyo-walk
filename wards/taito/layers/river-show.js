// A short, playable performance at the actual river stop. Stars belong
// to layer zero only. Water glints are drawn independently so the normal
// low-rate reflection camera can't leave a frozen shell in the river.
const riverYaw=1.88;
function riverStage() {
  const root=new T.Group();
  function stream(size,material,dots) {
    const geo=new T.BufferGeometry();
    const xyz=new T.BufferAttribute(new Float32Array(size*3),3);
    const tint=new T.BufferAttribute(new Float32Array(size*3),3);
    geo.setAttribute('position',xyz.setUsage(T.DynamicDrawUsage));
    geo.setAttribute('color',tint.setUsage(T.DynamicDrawUsage));
    const mesh=dots?new T.Points(geo,material):new T.LineSegments(geo,material);
    mesh.frustumCulled=false;
    root.add(mesh);
    let n=0;
    return {
      vertex(x,y,z,col,light){
        if(n>=size) return;
        xyz.setXYZ(n,x,y,z);
        tint.setXYZ(n++,col.r*light,col.g*light,col.b*light);
      },
      submit(){
        geo.setDrawRange(0,n);
        for(const attr of [xyz,tint]) {
          attr.clearUpdateRanges();
          if(n) {attr.addUpdateRange(0,n*3); attr.needsUpdate=true}
        }
        mesh.visible=!!n;
        n=0;
      }
    };
  }
  const soft=paint(64,64,c=>{
    const g=c.createRadialGradient(32,32,0,32,32,32);
    g.addColorStop(0,'#fff');g.addColorStop(.22,'#ffffffea');
    g.addColorStop(.45,'#ffffff56');g.addColorStop(1,'#ffffff00');
    c.fillStyle=g;c.fillRect(0,0,64,64);
  });
  const opts={depthWrite:false,transparent:true,blending:T.AdditiveBlending,
    vertexColors:true,fog:false,toneMapped:false};
  const stars=stream(1350,new T.PointsMaterial({...opts,size:1.2,map:soft}),true);
  const tails=stream(10800,new T.LineBasicMaterial(opts),false);
  const spectrum=riverFan.colours.map(h=>new T.Color(h));
  scene.add(root);
  return {root,stars,tails,spectrum,gold:new T.Color('#ffc269'),white:new T.Color('#fff1db')};
}
function riverBurst(s,note,final=false) {
  const rnd=random(227*note+3571*(++s.count)+s.paper*79);
  const half=Math.atan(Math.tan(camera.fov*PI/360)*camera.aspect);
  const offset=(note-2)*Math.min(.143,half*.335);
  const yaw=riverYaw+offset, sin=Math.sin(yaw),cos=Math.cos(yaw);
  const range=62+9*rnd(), high=range*(.46-Math.abs(note-2)*.071+rnd()*.04);
  const pair=final && (note===0||note===4) && typeof flight==='object' && flight.book?.full;
  const emblem=pair?3:final && note===2?s.paper:0;
  const col=emblem===2?s.stage.white:s.stage.spectrum[note], rays=[];
  const count=look.quality==='speed'?64:112;
  const size=(final?1.18:1)*Math.min(1,half*3.25);
  // Five distinct silhouettes. The flower and double ring are oriented
  // towards the bank while the other blooms have real radial depth.
  for(let i=0;i<count;i++) {
    const a=i*2.39996323, z=2*rnd()-1, r=Math.sqrt(1-z*z);
    let x=r*Math.cos(a), y=r*Math.sin(a), depth=z;
    let v=9+rnd()*2.3, duration=1.35+rnd()*.82;
    if(note===0) {v*=.87; y=.48*y+.52;duration+=.45}
    if(note===1 || note===4) {
      x=Math.cos(a); y=Math.sin(a);
      depth=.1*z;
      v=9.8*(note===1?(i%2?1:.57):.76+.22*Math.cos(a*5))+.3*rnd();
    }
    if(note===2) {v=7+rnd()*4.2;duration+=.3}
    if(note===3) {v=i%3===0?5.4:10.4;y*=1.12}
    // The final shell carries the same sun or moon as the paper. Its
    // outline is in velocity space, so gravity and drag carry it whole.
    if(emblem===1) {
      const theta=(i%2?Math.floor(i/2)*2*PI/(count/2):Math.floor(i/2)%14*PI/7);
      x=Math.cos(theta);y=Math.sin(theta);depth=z*.04;
      v=i%2?6.25:7.6+Math.floor(i/28)*1.06;
      duration=2.14+rnd()*.24;
    } else if(emblem===2) {
      // Two circular arcs sharing endpoints. The inner arc returns
      // along the right side of a circle shifted up and left.
      const q=i/count, a=q<.6?1.932-q/.6*3.864:1.395-(q-.6)/.4*2.79;
      const dx=q<.6?Math.cos(a):-.52+.95*Math.cos(a);
      const dy=q<.6?Math.sin(a):.95*Math.sin(a);
      x=dx*.76+dy*.65; y=dy*.76-dx*.65; depth=z*.04;
      v=10+rnd()*.26; duration=2.17+rnd()*.27;
    }
    // Trace the folds with sparks. Mirrored birds flank the central
    // sun or moon, leaving the delivery ending intact.
    if(emblem===3) {
      const path=[[-1,.4],[-.24,.04],[-.65,.8],[.22,.025],[.59,.49],[.83,.47],[1,.29],[.68,.36],[.34,-.25],[.07,-.37],[-.69,-.84],[-.35,-.27],[-1,.4]];
      const k=i/count*12,edge=Math.floor(k);
      const a=path[edge],b=path[edge+1];
      x=(a[0]+(b[0]-a[0])*(k-edge))*(note===0?1:-1);
      y=a[1]+(b[1]-a[1])*(k-edge);
      depth=.008*z;v=8.68;duration=2.33;
    }
    v*=size;
    rays.push({x:v*(cos*x+sin*depth),z:v*(sin*x-cos*depth),y:v*y+2.2,
      duration,ink:i%9===0?s.stage.white:i%5===0?s.stage.gold:col});
  }
  if(s.bursts.length>=9)s.bursts.shift();
  s.bursts.push({x:s.x+sin*range,z:s.z-cos*range,high,rays,cos,sin,col,note,emblem,closing:final,
    seed:s.count*19,age:reduced?.72:-.59,sounded:false});
}
function riverTrace(s,b) {
  const {stars,tails,white,gold}=s.stage, t=b.age;
  if(t<0) {
    const y=k=>b.high*(1-(1-k)**1.58);
    const now=1+t/.59;
    stars.vertex(b.x,y(now),b.z,white,1.7);
    tails.vertex(b.x,y(Math.max(0,now-.23)),b.z,gold,0);
    tails.vertex(b.x,y(now),b.z,gold,1);
    return;
  }
  if(!b.sounded) {
    b.sounded=true;
    fanPlay(b.note);
    streetSound('bloom',(b.note-2)*.25,.53,1-.045*b.note);
    if(s.finale && b.note===2 && b.closing && !s.recorded) {
      s.recorded=true;
      riverFan.book.played=s.notes.slice();
      riverFan.book.lastPaper=s.paper;
      fanSave();
    }
    if(!s.walk && b.emblem!==3 && (!s.sign || b.emblem)) {
      s.sign=b.emblem;
      $('riverStatus').textContent=b.emblem===1?'Rising sun  ·  Isao’s sunset fan':
        b.emblem===2?'Crescent moon  ·  Rin’s indigo paper':riverFan.names[b.note]+'  ·  '+(b.note+1);
    }
  }
  // Closed-form linear drag and gravity, so a long frame doesn't bend
  // a trail. With reduced motion the flowers fade at their open radius.
  const age=reduced?.86:t;
  const motion=u=>(1-Math.exp(-.67*u))/.67;
  const k=motion(age), drop=9.81*(age-k)/.67;
  const u=Math.max(0,age-(b.emblem>=2?.038:.13)), k2=motion(u), drop2=9.81*(u-k2)/.67;
  const v=Math.max(0,age-(b.emblem>=2?.085:.34)), k3=motion(v), drop3=9.81*(v-k3)/.67;
  for(const p of b.rays){
    if(t>p.duration)continue;
    const fade=Math.min(1,(p.duration-t)*1.65)*Math.min(1,t*9);
    const x=b.x+p.x*k, y=b.high+p.y*k-drop, z=b.z+p.z*k;
    if(y<.3)continue;
    stars.vertex(x,y,z,p.ink,fade*2.25);
    tails.vertex(x,y,z,p.ink,fade*1.34);
    const mx=b.x+p.x*k2, my=b.high+p.y*k2-drop2, mz=b.z+p.z*k2;
    tails.vertex(mx,my,mz,p.ink,fade*.5);
    tails.vertex(mx,my,mz,p.ink,fade*.5);
    tails.vertex(b.x+p.x*k3,b.high+p.y*k3-drop3,b.z+p.z*k3,p.ink,0);
  }
  // A broken column on the water with a gentle drift parallel to the bank.
  if(t>=2.1)return;
  const rnd=random(b.seed);
  for(let i=0;i<48;i++){
    const d=15+37*rnd(), width=(.15+rnd()*.82)*d*.026;
    const side=(rnd()-.5)*d*.093+.24*Math.sin(3*age+i);
    const x=s.x+b.sin*d+b.cos*side,z=s.z-b.cos*d+b.sin*side;
    const light=Math.max(0,1-t/2.1)*rnd()*.68;
    tails.vertex(x,.032,z,b.col,light);
    tails.vertex(x+width*b.cos,.032,z+width*b.sin,b.col,light*.37);
  }
}
function riverStrike(i) {
  const s=riverFan.show;
  if(!s||s.paused||s.cooldown>0||!Number.isInteger(i)||i<0||i>4)return;
  s.cooldown=.16; s.sign=0;
  riverBurst(s,i);
  dirty=true;
}
function riverTick(dt,s=riverFan.show) {
  if(!s||s.paused||document.hidden) return;
  s.cooldown=Math.max(0,s.cooldown-dt);
  if(s.cursor<s.notes.length && (s.wait-=dt)<=0) {
    riverBurst(s,s.notes[s.cursor++]);
    s.wait=s.cursor%4===0?1.02:.66;
    if(s.cursor===s.notes.length) s.wait=1.82;
  } else if(s.cursor===s.notes.length && !s.finale && (s.wait-=dt)<=0) {
    s.finale=true;
    const flock=typeof flight==='object'&&flight.book?.full;
    for(const i of reduced&&!flock?[2]:[0,4,2])riverBurst(s,i,true);
  }
  if(!s.bursts.length)return;
  for(const b of s.bursts) { b.age+=dt; if(b.age<2.62) riverTrace(s,b); }
  s.bursts=s.bursts.filter(b=>b.age<2.62);
  if(!s.bursts.length && s.finale) {
    if(s.walk) riverQuiet();
    else $('riverStatus').textContent='Your turn  ·  Tap a colour or press 1–5';
  }
  s.stage.stars.submit();s.stage.tails.submit();
  dirty=true;
}
function riverPause() {
  const s=riverFan.show;
  if(!s)return;
  s.paused=!s.paused;
  $('riverPause').textContent=s.paused?'Resume':'Freeze';
  for(let i=0;i<5;i++) $('burst'+i).disabled=s.paused;
}
function riverReplay() {
  const s=riverFan.show;
  if(!s)return;
  if(s.paused)riverPause();
  Object.assign(s,riverTiming());
  s.stage.stars.submit();s.stage.tails.submit();
  $('riverStatus').textContent='Sumida River  ·  '+s.notes.length+' notes';
  dirty=true;
}
function riverTiming() {
  return {count:0,wait:.25,cursor:0,bursts:[],cooldown:0,finale:false,sign:0};
}
function riverQuiet() {
  const f=riverFan;
  if(!f.walk)return;
  f.walk=null;
  f.stage.root.visible=false;
  dirty=true;
}
// A tune you performed comes back once per visit. Use the same launcher
// positions with the real moving camera. Never move the walker or change
// the light, controls, or current task. No polling storage in the frame loop.
function riverWalk(dt) {
  const f=riverFan;
  if(!f.book?.unlocked || f.book.played.length<3)return;
  const [,,x,z]=stops[5],dx=player.x-x,dz=player.z-z;
  const d2=dx*dx+dz*dz;
  if(mode!==2 || d2>46*46 || sprint.active) {
    f.seen=false;
    return riverQuiet();
  }
  if(!f.walk && !f.seen && d2<=27*27 && Math.cos(player.yaw-riverYaw)>.78 && !reduced) {
    f.seen=true;
    f.stage??=riverStage();
    f.stage.root.visible=true;
    f.walk={...riverTiming(),walk:true,notes:f.book.played.slice(),x,z,stage:f.stage,paper:fanPaper()};
    f.stage.stars.submit();f.stage.tails.submit();
    dirty=true;
  }
  if(f.walk)riverTick(dt,f.walk);
}
function riverCanTravel() {
  if(streetObjects.seat||streetObjects.drink||samples.held||teaTrip.item?.transfer||
      teaTrip.item?.grip||grill.batch) {
    $('fanDetail').textContent='Stand up and finish what you’re holding before travelling. Your notes are saved here.';
    return false;
  }
  return true;
}
function riverBegin(notes) {
  const f=riverFan;
  if(f.show || !f.book?.unlocked || notes.length<3 || notes.length>12 || !riverCanTravel())return;
  const back={place:['Return','',player.x,player.z,player.yaw,player.pitch],mode,guide,
    photo:postcards.current,hunting:postcards.hunting,hud:$('hud').hidden};
  savePlace();
  riverQuiet();
  if(back.photo>=0) {
    $('photoProof').hidden=true;
    photoTrack(-1,false);
  }
  const stop=stops[5];
  travel([stop[0],stop[1],stop[2],stop[3],riverYaw,.257]);
  if(Math.hypot(player.x-stop[2],player.z-stop[3])>4) {
    travel(back.place);
    guide=back.guide;
    if(back.photo>=0){photoTrack(back.photo);postcards.hunting=back.hunting}
    return hint('The riverbank is blocked. Try again later.');
  }
  f.stage??=riverStage();
  f.show={back,notes:notes.slice(),paper:fanPaper(),x:player.x,z:player.z,stage:f.stage};
  guide=null;
  f.stage.root.visible=true;
  if(mode!==2)setLight(2);
  $('hud').hidden=$('riverLive').hidden=false;
  $('hint').hidden=true;
  riverReplay();
}
function riverEnd(returnToWalk) {
  const s=riverFan.show;
  if(!s)return;
  const {back}=s;
  riverFan.show=null;
  s.stage.root.visible=false;
  $('riverLive').hidden=true;
  $('hud').hidden=back.hud;
  if(mode!==back.mode)setLight(back.mode);
  if(returnToWalk) {
    travel(back.place);
    guide=back.guide;
    if(back.photo>=0){photoTrack(back.photo);postcards.hunting=back.hunting}
    $('hud').hidden=back.hud;
    riverFan.seen=true;
    followClock();
    savePlace();
  } else if(back.photo>=0) photoTrack(-1);
  dirty=true;
}
