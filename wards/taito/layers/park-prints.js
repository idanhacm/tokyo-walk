// A gust at the south approach to Fountain Square. The three sheets are
// the same size in the air, on the sand and in the painter's portfolio.
const folio={
  key:'tokyo-walk:taito:park-prints',titles:['Fountain','Lotus','Last train'],
  offsets:[[.4,42.6],[-3.4,36.2],[1.4,31.7]],sheets:[],walls:new Map(),
  found:0,lead:-1,show:-1,time:0,help:false,reply:0
};
function readFolio(raw) {
  const valid=i=>Number.isInteger(i) && i>=0 && i<3;
  const found=Number.isInteger(raw?.found) && raw.found>=0 && raw.found<=7?raw.found:0;
  const lead=valid(raw?.lead) && (found&(1<<raw.lead))?raw.lead:[0,1,2].find(i=>found&(1<<i))??-1;
  return {found,lead,show:found===7 && valid(raw.show)?raw.show:-1};
}
try {Object.assign(folio,readFolio(JSON.parse(localStorage.getItem(folio.key))))}catch{}
function saveFolio() {
  const {found,lead,show}=folio;
  try {localStorage.setItem(folio.key,JSON.stringify({found,lead,show}))}catch{}
  dirty=true;
}
function folioCount(){return (folio.found&1)+((folio.found>>1)&1)+(folio.found>>2)}
function parkEasel(){
  const f=folio;
  f.pages=f.offsets.map(([u,v])=>streetObject(u,v));
  // Leave the east approach to the wind chimes and the middle to riders.
  const across=-6.2,along=40.5;
  f.board=streetObject(across,along);
  f.artist=streetObject(across+1.04,along+.23);
  at(across,along,0,()=>{
    const oak=0x895330;
    for(const s of [-1,1]){
      strut([s*.49,0,.06],[s*.37,1.5,-.17],.055,oak);
      strut([s*.43,0,-.37],[s*.37,1.5,-.17],.055,oak);
    }
    box(0,.75,-.075,1.28,.77,.067,0x523220);
    box(0,.78,-.041,1.22,.71,.035,0xe7c895);
    box(0,.73,.03,1.35,.06,.176,oak);
    box(0,1.495,-.02,.15,.076,.14,0x725334);
    box(0,1.55,.085,.036,.095,.29,0x49372b);
    box(0,1.605,.23,.54,.052,.087,0x3e382f);
    box(0,1.596,.23,.5,.01,.072,0xffe7bc,'storeLamp');
    luminaire(0,.32,.48,1.55);
    box(0,.42,-.16,.88,.052,.38,oak);
    for(let i=0;i<3;i++)pole(-.32+i*.123,.472,-.09,.048,.12,[0x195d73,0xab4240,0xe7954b][i],10);
    obstacle(0,-.11,1.3,.48);

  });
}
// A small edition of three woodcuts, one texture per design shared by
// fallen sheets, easel and home prints. Build only when a print is seen.
function printPaper(i) {
  const tex=paint(512,288,c=>{
    const rnd=random(718+i),ink='#1b283d';
    const rect=(t,x,y,w,h)=>{c.fillStyle=t;c.fillRect(x,y,w,h)};
    const oval=(t,x,y,w,h,a=0)=>{
      c.fillStyle=t;c.beginPath();c.ellipse(x,y,w,h,a,0,PI*2);c.fill();
    };
    rect('#fff0d4',0,0,512,288);
    c.save();c.beginPath();c.rect(13,13,486,262);c.clip();
    const sky=c.createLinearGradient(0,0,0,200);
    sky.addColorStop(0,['#1d698e','#3f7469','#222851'][i]);
    sky.addColorStop(1,['#f3db9e','#e6c885','#ff7b54'][i]);
    rect(sky,0,0,512,288);
    oval(i===2?'#fff3b1':'#e54837',i===2?371:168,92,49,49);
    for(let j=0;j<70;j++)rect('#ffefd739',rnd()*512,rnd()*169,8+rnd()*70,rnd()*3);
    for(let j=0;j<62;j++){
      const h=12+rnd()*64;
      rect('#38405b',j*9,213-h,14,h);
      if(i===2)for(let y=202;y>216-h;y-=8)if(rnd()<.6)rect('#ffd46a',j*9+2,y,4,3);
    }
    rect(['#276583','#124e59',ink][i],0,196,512,100);
    if(i===2){
      for(let k=0;k<4;k++){
        rect(ink,k*175,48,5,126);
        rect(ink,k*175-33,60,70,3);
        rect('#fae7ce',k*123,106,120,44);
        rect('#be363b',k*123,134,120,9);
        for(let x=4;x<112;x+=19)rect(ink,k*123+x,112,15,16);
        rect(ink,k*175,164,22,90);
      }
      rect(ink,0,68,512,2);rect(ink,0,150,512,19);
    } else {
      for(let k=0;k<160;k++)rect(k%2?'#efc78183':'#78b8a976',rnd()*510,198+rnd()*77,4+rnd()*69,1+rnd()*3);
      for(let k=0;k<110;k++){
        const x=rnd()*512;
        oval(k%2?'#184945':'#386553',x,182-Math.abs(256-x)*rnd()*.32,8+rnd()*28,25);
      }
      if(!i)for(let j=-2;j<=2;j++){
        const x=256+94*j,h=141-39*Math.abs(j);
        oval('#98dbd9',x,224,44,6);
        for(let k=0;k<320;k++){
          const t=rnd();
          oval('#fff8daab',x+(rnd()-.5)*(3+56*t),215-h*4*t*(1-t)+rnd()*9,1,1+rnd()*3);
        }
      }
      if(i)for(const [x,y,r] of [[98,174,40],[393,156,57],[259,194,31]]){
        oval('#649244',x,y+52,r*2,.47*r);
        rect(ink,x-2,y,4,52);
        for(let k=-4;k<=4;k++)oval(k%2?'#fcc4ab':'#d55266',x+k*r*.22,y-9+Math.abs(k)*6,r*.28,r*.81,k*.34);
        oval('#edac33',x,y+12,r*.32,7);
      }
    }
    c.restore();
    rect('#bb382d',461,220,22,37);
    for(let j=0;j<4;j++)rect('#ffdfae',466,225+j*8,j%2?6:12,3);
    for(let j=0;j<12500;j++)rect(j%2?'#14080815':'#fff0ba1a',rnd()*512,rnd()*288,1+rnd()*3,1);
  });
  tex.colorSpace=T.SRGBColorSpace;
  tex.anisotropy=4;
  return new T.MeshStandardMaterial({map:tex,side:T.DoubleSide,roughness:.93});
}
function folioPrint(i,w){
  const cache=folio.ink??=[];
  const mesh=new T.Mesh(folio.plane??=new T.PlaneGeometry(1,1),cache[i]??=printPaper(i));
  mesh.scale.set(w,w*9/16,1);
  mesh.receiveShadow=true;
  return mesh;
}
function showEdition(){
  const f=folio;
  if(f.show<0 || !f.board)return;
  if(!f.picture){
    f.picture=folioPrint(f.show,1.16);
    placeAt(f.board,f.picture,0,1.136,.006);
    scene.add(f.picture);
  }
  f.picture.material=folio.ink[f.show]??=printPaper(f.show);
}
function scatterPages(){
  const f=folio;
  for(const [i,p] of f.pages.entries()){
    if(f.found&(1<<i))continue;
    const sheet=folioPrint(i,.56);
    // A soft rectangle follows the four edges instead of a round can shadow.
    f.shadow??=new T.MeshBasicMaterial({transparent:true,depthWrite:false,map:paint(96,54,c=>{
      for(let n=1;n<=8;n++){
        c.fillStyle='#130d0816';c.fillRect(n,n,96-2*n,54-2*n);
      }
    })});
    const shade=new T.Mesh(contactPlane,f.shadow);
    shade.rotation.set(-PI/2,i*1.36+4.1,0,'YXZ');
    shade.scale.set(.635,.36,1);
    shade.position.set(p.x,.009,p.z);
    f.sheets.push({i,p,sheet,shade});
    scene.add(sheet,shade);
  }
  f.started=true;
  if(!f.sheets.length)f.time=4.5;
  if(!reduced && f.sheets.length){
    soundAt('flutter',f.board,1.4);
    soundAt('flutter',f.pages[0],1.05,1.12,.44);
  }
}
function driftPage(t,i) {
  const u=clamp((t-.34*i)/(2.25+i*.74),0,1);
  // An initial updraft gives way to a glide and two short skips.
  const skip=Math.max(0,(u-.74)/.26);
  const glide=Math.min(1,u/.74);
  const y=1.21*(1-glide)+.83*Math.sin(PI*glide)+.18*Math.sin(5*PI*glide)*(1-glide);
  return [u,skip?Math.abs(Math.sin(2.5*PI*skip))*(1-skip)*.33:y];
}
function folioStep(dt){
  const f=folio,o=f.board;
  if(!o)return;
  const near=Math.abs(player.x-o.x)<42 && Math.abs(player.z-o.z)<42;
  if(!near && !f.near)return;
  if(near!==f.near){
    f.near=near;
    f.greeted=false;
    if(near){
      f.person??=Object.assign(localFigure(0x2d6589,'Yuri of Ueno'),{x:f.artist.x,z:f.artist.z,h:parkFrame.a+PI});
      showEdition();
    }
    if(f.picture)f.picture.visible=near;
    for(const a of f.sheets)a.shade.visible=a.sheet.visible=near && !(f.found&(1<<a.i));
    dirty=true;
  }
  if(!near)return;
  const m=f.person,dist=Math.hypot(player.x-m.x,player.z-m.z);
  if(f.escape){
    f.escape.time+=dt;
    if(fleeStep(f.escape,f.escape.time,dt))f.escape=null;
    dirty=true;
  }
  if(!f.started && dist<13 && !sprint.active && !impact.active && !f.escape){
    scatterPages();
    if(f.sheets.length && !guide && !streetObjects.drink){
      hint('Yuri · My prints! Look down for the sheets on the sand.',4200);
      f.reply=3;
    }
  }
  if(f.started && f.time<4.5){
    f.time=reduced?4.5:Math.min(f.time+dt,4.5);
    for(const {i,sheet,p,shade} of f.sheets){
      if(!sheet.visible)continue;
      const [u,y]=driftPage(f.time,i),wave=Math.sin(u*PI);
      sheet.position.set(o.x+(p.x-o.x)*u+wave*Math.sin(7*u+i),.016+y,o.z+(p.z-o.z)*u);
      sheet.rotation.set(-PI/2+.45*wave*Math.cos(u*17),i*1.36+u*4.1,.84*wave*Math.sin(u*14),'YXZ');
      shade.visible=u===1;
    }
    dirty=true;
  }
  if(!f.escape && (f.reply>0 || dist<7 || m.talk)){
    f.reply=Math.max(0,f.reply-dt);
    m.talk=f.reply>0;
    const want=dist<7?clamp(peopleRemoteWrap(m.h-Math.atan2(player.x-m.x,m.z-player.z)),-.75,.75):0;
    m.hy+=(want-m.hy)*(1-Math.exp(-5*dt));
    if(m.talk || Math.abs(want-m.hy)>.01)dirty=true;
  }
}
function folioGuide(){
  const f=folio;
  if(!f.help || !f.near || f.show>=0)return null;
  let best=Infinity,target;
  for(const [i,p] of f.pages.entries()){
    if(f.found&(1<<i))continue;
    const d=Math.hypot(player.x-p.x,player.z-p.z);
    if(d<best){best=d;target=p}
  }
  return target?['Prints · '+folioCount()+'/3','Sand',target.x,target.z]:
    ['Return prints','Yuri',f.artist.x,f.artist.z];
}
function folioTarget(){
  const f=folio;
  if(!f.near || impact.active)return;
  const fx=Math.sin(player.yaw),fz=-Math.cos(player.yaw),slope=Math.tan(player.pitch);
  const aimed=(p,h,w,t,limit)=>{
    const dx=p.x-player.x,dz=p.z-player.z,d=dx*fx+dz*fz;
    return d>.12 && d<limit && Math.abs(dx*fz-dz*fx)<w &&
      Math.abs(1.664+slope*d-h)<t && streetReach(fx,fz,d-.36);
  };
  for(const a of f.sheets){
    if(a.shade.visible && aimed(a.p,.02,.42,.55,2.65))
      return {kind:'folio',page:a,action:'Pick up · '+f.titles[a.i]};
  }
  if(f.escape)return;
  if(aimed(f.artist,1.26,.43,.64,3.2))
    return {kind:'folio',action:f.show>=0?'Talk to Yuri':f.found===7?'Return prints':f.help?'Stop guiding':'Ask Yuri'};
  if(aimed(f.board,1.14,.62,.46,2.7))
    return {kind:'folio',swap:f.show>=0,action:f.show>=0?'Show '+f.titles[(f.show+1)%3]:f.found===7?'Return prints':f.help?'Stop guiding':'Ask Yuri'};
}
function useFolio(target){
  if(target.home)return giveEdition(target.home);
  const f=folio,a=target.page;
  if(a){
    a.shade.visible=a.sheet.visible=false;
    if(f.lead<0)f.lead=a.i;
    f.found|=1<<a.i;
    f.help=true;
    soundAt('cloth',a.p,1.18);
    hint(f.found===7?'All three · Bring them to Yuri by the easel':f.titles[a.i]+' · '+folioCount()+'/3 on the sand');
  }else{
    f.reply=4;
    soundAt('voice',f.artist,.83);
    if(f.show>=0){
      if(target.swap){
        f.show=(f.show+1)%3;
        showEdition();
        soundAt('cloth',f.board,1,.84);
        hint(f.titles[f.show]+' · Hang a copy over a neighbour’s sofa.',4400);
      }else hint(['I painted the spray with an old toothbrush.','The lotus opens before the first boats go out.','The last train was gone before I could finish the windows.'][f.show],4200);
    }else if(f.found===7){
      f.show=f.lead;
      f.help=false;
      showEdition();
      soundAt('pluck',f.artist,.65,1.5,.2);
      hint('Thank you! I put '+f.titles[f.show]+' up first. Hang a copy over a neighbour’s sofa.',5200);
    }else{
      f.help=!f.help;
      hint(f.help?'Three sheets blew over the sand towards the jets. Will you look?':'I’ll stay with my easel. Come back anytime.');
    }
  }
  saveFolio();
}
// The host keeps the specific edition you gave them. Changing the easel
// later affects only new gifts. The original landscape remains underneath.
function wallPrintTarget(o){
  const f=folio;
  if(f.show<0 || player.pitch<-.23 || player.pitch>.38 || o.alarm>0 || o.returning || impactMissing(o.path.part))return;
  const [u,v]=relativeTo(o,player.x,player.z);
  if(v>-.15 || v<-o.d || Math.abs(u)>o.width/2)return;
  const angle=player.yaw-Math.atan2(o.s,o.c),c=Math.cos(angle);
  if(c<.35)return;
  const d=(v+o.d-.18)/c,x=u+d*Math.sin(angle),y=1.664+d*Math.tan(player.pitch);
  if(d<.3 || d>3.6 || Math.abs(x)>.61 || y<1.44 || y>1.97)return;
  return {kind:'folio',home:o,action:o.tea.print===f.show?'Restore landscape':'Hang '+f.titles[f.show]};
}
function giveEdition(o){
  const i=folio.show;
  o.hello=4;o.gift=false;
  if(o.tea.print===i){
    delete o.tea.print;
    hint('I missed that view of the pagoda.');
  }else{
    o.tea.print=i;
    hint(['I used to meet my friends by those jets.','Lotus season already? Let’s take an early walk.','That was my train home after every late shift.'][i],4100);
  }
  streetSound('cloth');
  soundAt('voice',o.m,.72,1,.25);
  saveHomeTea(o);
  frameEditions();
}
function frameEditions(){
  const f=folio;
  if(f.show<0)return;
  for(const [o,mesh] of f.walls){
    if(!homes.near.includes(o) || o.tea.print!==mesh.userData.edition || impactMissing(o.path.part)){
      scene.remove(mesh);
      f.walls.delete(o);
    }
  }
  for(const o of homes.near){
    if(o.tea?.print==null || f.walls.has(o) || impactMissing(o.path.part))continue;
    const mesh=folioPrint(o.tea.print,1.22);
    mesh.scale.y=.67;
    mesh.userData.edition=o.tea.print;
    placeAt(o,mesh,0,1.605,-o.d+.18);
    f.walls.set(o,mesh);
    scene.add(mesh);
  }
}
// A rider can get a greeting before dismounting. A loud incident sends
// Yuri along the same reversible escape path as the other walkers.
function folioBell(){
  const f=folio;
  if(!f.near || f.escape || f.greeted)return;
  const m=f.person,dx=m.x-player.x,dz=m.z-player.z,d=Math.hypot(dx,dz);
  if(d<.35 || d>10 || dx*Math.sin(player.yaw)-dz*Math.cos(player.yaw)<.64*d ||
     !streetReach(dx/d,dz/d,d-.3))return;
  f.greeted=true;
  f.reply=3;
  soundAt('voice',m,.85,1.12,.36);
  hint(f.show>=0?'Yuri · Next time, I’ll paint your bike!':'Yuri · Stop by my easel if you have a moment!',3200);
}
function alarmArtist(x,z,radius,voices){
  const f=folio,m=f.person;
  if(!f.near || f.escape || Math.hypot(m.x-x,m.z-z)>radius)return;
  f.escape={m,x:m.x,z:m.z,h:m.h,hy:0,pose:0,way:[[m.x,m.z]],heading:Math.atan2(m.x-x,z-m.z),time:0};
  m.talk=false;
  f.reply=0;
  voices.push(m);
}
