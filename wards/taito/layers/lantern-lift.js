// Nao repairs paper lanterns along Kaminarimon-dori. Coordinates follow
// the surveyed south kerb, independent of where players leave their cars.
function lanternBay(m,name){
  const x=52.983-.98567*m,z=-3.815-.16869*m;
  return {x,z,name,sign:[name,'Asakusa',x,z],foot:{x:x-.65,z:z+3.79}};
}
const lanternLift={
  key:'tokyo-walk:taito:lanterns',mask:0,reply:0,
  start:lanternBay(2,'Nao'),stops:[lanternBay(31,'Red lantern'),lanternBay(62,'Blue lantern')]
};
try{
  const n=Number(localStorage.getItem(lanternLift.key));
  if(Number.isInteger(n) && n>=0 && n<=3)lanternLift.mask=n;
}catch{}
function liftLanterns(){
  const f=lanternLift;
  for(const [i,b] of f.stops.entries()){
    const colour=i?0x46a8f4:0xf34022;
    at(b.foot.x-1.06,b.foot.z-.18,.1695,()=>{
      pole(0,.03,0,.22,.18,0x686866,10,.16);
      pole(0,.21,0,.054,2.72,0x332720);
      box(0,2.88,-.36,.088,.09,1,0x4b3024);
      strut([0,2.45,0],[0,2.88,-.41],.052,0x3c2b22);
      pole(0,2.68,-.67,.016,.22,0x241f1a);
      for(const h of [1.93,2.63])pole(0,h,-.67,.162,.07,0x262220);
      pole(0,2,-.67,.15,.12,colour,14,.245,'storeLamp');
      pole(0,2.12,-.67,.245,.39,colour,14,.245,'storeLamp');
      pole(0,2.51,-.67,.245,.12,colour,14,.15,'storeLamp');
      for(let j=0;j<5;j++)pole(0,2.12+j*.095,-.67,.248,.013,0x492e23,14);
      luminaire(0,-.67,.46,2.32);
      obstacle(0,0,.36,.36);
    });
    // Nao leaves a second string of small glowing lanterns at each
    // repaired stand. No new lights or animation work per frame.
    b.string=combine(()=>at(b.foot.x-1.06,b.foot.z-.18,.1695,()=>{
      box(0,2.78,.46,.06,.067,1.04,0x392d24);
      for(let k=0;k<3;k++){
        const z=.22+.31*k,h=2.1+k*.136;
        pole(0,h+.29,z,.012,2.79-h-.29,0x302420);
        pole(0,h,z,.118,.29,0xffdb86,10,.118,'storeLamp');
        for(const y of [h-.01,h+.28])pole(0,y,z,.09,.036,0x372920);
      }
    }));
    b.string.visible=!!(f.mask&(1<<i));
  }
}
function liftWaiting(x,z){
  const f=lanternLift,b=f.away||f.start;
  return (!f.away || f.mask!==3) && !impact.active && Math.hypot(x-b.x,z-b.z)<6.5;
}
function liftStep(dt){
  const f=lanternLift,b=f.away||f.start;
  const d=Math.hypot(player.x-b.foot.x,player.z-b.foot.z);
  if(f.away && !sprint.run?.passenger && d>90){
    f.away=null;
    return liftStep(dt);
  }
  const near=d<48 && !sprint.run?.passenger;
  if(near!==f.near){f.near=near;dirty=true}
  if(!near)return;
  const m=f.person??=localFigure(0xba5624,'Nao of Kaminarimon');
  if(m.x!==b.foot.x || d>8){
    m.x=b.foot.x;m.z=b.foot.z;m.h=.16;m.hy=0;
  }
  if(d>8 && !f.reply && !m.talk)return;
  f.reply=Math.max(0,f.reply-dt);
  const talking=f.reply>0;
  const eye=Math.atan2(player.x-m.x,m.z-player.z);
  // Turn the shoulders to address a visitor, then face the road again.
  const turn=peopleRemoteWrap((talking || d<3.35 ? eye : .16)-m.h);
  m.h+=turn*(1-Math.exp(-4*dt));
  const face=clamp(peopleRemoteWrap(m.h-eye),-.8,.8);
  m.hy+=(face-m.hy)*(1-Math.exp(-6*dt));
  if(talking || m.talk || Math.abs(turn)>.01 || Math.abs(face-m.hy)>.01)dirty=true;
  m.talk=talking;
}
function liftTarget(){
  const f=lanternLift;
  if(!f.near || impact.active || player.pitch<-.53 || player.pitch>.21)return;
  const dx=f.person.x-player.x,dz=f.person.z-player.z,d=Math.hypot(dx,dz);
  if(d>.14 && d<3.25 && dx*Math.sin(player.yaw)-dz*Math.cos(player.yaw)>.93*d &&
     streetReach(dx/d,dz/d,d-.32))return {kind:'lift',action:'Talk to Nao'};
}
function liftTalk(){
  const f=lanternLift;
  f.reply=3;
  soundAt('voice',f.person,1.1);
  hint('Nao · '+(f.away ? f.mask===3?'Both strings are up! I can see them from the crossing.':
    f.away===f.stops[0]?'This red one was my father’s first lantern.':'The blue one is for the night shift at the shops.':
    'I mend the lanterns. Stop a car here and honk to offer a lift.'),5200);
}
function liftStop(r){
  if(r.m-r.pickup<12)return null;
  return lanternLift.stops.find(b=>b!==lanternLift.away && Math.hypot(player.x-b.x,player.z-b.z)<7);
}
function liftGuide(){
  const r=sprint.run;
  if(!sprint.active || !r?.passenger)return;
  const [red,blue]=lanternLift.stops;
  if(lanternLift.away)return (lanternLift.away===red?blue:red).sign;
  return (player.x<red.x-6.9 ? blue : red).sign;
}
function liftPrompt(r){
  if(!r.passenger)return liftWaiting(player.x,player.z) && !r.speed?'Offer lift':'';
  const b=liftStop(r);
  if(b)return Math.abs(r.speed)>.7?'Brake':'Honk here';
  const g=liftGuide();
  return g[0].split(' ')[0]+' '+Math.round(Math.hypot(player.x-g[2],player.z-g[3]))+' m';
}
function liftHail(r){
  if(r.passenger){
    if(!liftDrop(r))hint('Nao · Stop at either lantern and honk. Red first, blue by the crossing.');
    return;
  }
  if(!liftWaiting(player.x,player.z))return;
  if(Math.abs(r.speed)>.7)return hint('Nao · Stop first, then honk for me!');
  r.passenger=true;
  r.pickup=r.m;
  lanternLift.near=false;
  if(r.pilot)r.pilot.passenger=true;
  streetSound('carDoor',-.6,.72,1.06,.35);
  streetSound('voice',-.34,.7,1,.57);
  drivePose(r);
  const from=lanternLift.away;
  hint(!from?'Nao · Red lantern or blue? Stop and honk at either one.':
    from===lanternLift.stops[0]?'Nao · Keep going to the blue one at the crossing.':
    'Nao · Back to the red lantern. You can reverse.',6000);
}
function liftDrop(r){
  const f=lanternLift,b=liftStop(r);
  if(!b || Math.abs(r.speed)>.7)return false;
  const i=f.stops.indexOf(b);
  f.away=b;
  f.mask|=1<<i;
  f.reply=3;
  b.string.visible=true;
  try{localStorage.setItem(f.key,String(f.mask))}catch{}
  r.passenger=false;
  if(r.pilot)r.pilot.passenger=false;
  liftStep(0);
  streetSound('carDoor',-.63,.65,1.1,.29);
  soundAt('voice',b.foot,1.18,1,.59);
  drivePose(r);
  const line=i?'The night shift gets a little light.':'Dad’s old lantern shines again.';
  hint('Nao · '+line+(f.mask===3?' · 2/2':' · 1/2 · Honk for the next stop'),5600);
  return true;
}
function liftLeave(r){
  r.passenger=false;
  hint('Nao · I’ll wait back at the kerb.',2900);
}
