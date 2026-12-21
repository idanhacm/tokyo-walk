// Reuse the frontage fit and doorway guards of walk-in shops. A home
// belongs to the actual lot and stays on the same collision map.
const homes={rooms:new Map(),near:[],alarms:new Map()};
function openResidence(path,w,first,floors,seed,taken) {
  if(w<4.7 || w>16 || first<2.9 || seed%3===0 || !streetFacing())return;
  const room=storeRoom(path,Math.min(w,6.4),first,3,seed,taken);
  if(!room)return;
  storeRooms.delete(room.key);
  if(room.d<4)return;
  const {at:[x,z,c,s],bw,d,h}=room,L=bw/2;
  taken.push(room.guard);
  if(!homes.rooms.has(room.key))homes.rooms.set(room.key,{
    x,z,c,s,d,seed,width:bw,key:room.key,path,name:floors>2?'Apartment':'Townhouse'
  });
  const flat=floors>2;
  const timber=flat?0x554339:seed%2?0x784d39:0x584039;
  const paper=[0xeadac0,0xe7d4b8,0xe5dfd4,0xcdd4c7][(seed>>>5)%4];
  const sofa=[0x44615d,0x865446,0x4e6179,0x8b7048][seed%4];
  const solid=(x,z,w,d)=>{if(registering)obstacle(x,z,w,d)};
  if(registering)opening(path,[...world(-L,.35),...world(L,.35),...world(L,-d),...world(-L,-d)]);
  // Open genkan, frosted side lights, lintel and brass house plate.
  box(0,2.24,0,w,first-2.24,.18,paper);
  box(0,2.15,.08,bw,.14,.37,timber);
  for(const k of [-1,1]){
    const wing=(w-1.56)/2,centre=k*(.78+wing/2);
    box(centre,0,0,wing,2.25,.16,flat?0xb4aca1:timber);
    solid(centre,0,wing,.22);
    const width=L-1.07,mid=k*(L+.72)/2;
    box(mid,.74,0,width,1.22,.176,flat?0x7c969e:0xdabd94);
    box(mid,.69,.12,width+.08,.068,.25,timber);
    for(let i=-1;i<=1;i++)box(mid+i*width*.27,.74,0,.035,1.22,.207,timber);
    box(mid,1.37,0,width,.034,.21,timber);
    box(k*.8,0,.04,.11,2.23,.24,0x382c27);
    box(k*(L-.06),0,-d/2,.12,h,d,paper);
    solid(k*(L-.06),-d/2,.12,d);
  }
  if(flat){
    // Apartment mail slots beside the shared entrance.
    for(let i=0;i<3;i++){
      box(-1.1,.87+i*.18,.12,.52,.165,.198,0x7b7970);
      box(-1.1,.97+i*.18,.226,.39,.027,.02,0x302c25);
    }
  }else{
    // Ceramic planter on the sill.
    pole(-1.34,.763,.138,.082,.17,0x8e4934,8,.118);
    pole(-1.34,.93,.138,.116,.23,0x516039,8,.055);
  }
  box(.97,1.33,.125,.23,.39,.08,0xc58b48);
  box(.97,1.43,.172,.16,.16,.018,0xffdd8a,'storeLamp');
  box(0,2.13,.17,.51,.026,.11,0xffe4b2,'storeLamp');
  storeTiled(-L,L,-d,0,.018,'oak',2,seed%2?0xa98260:0xb99a73);
  storeTiled(-L,L,-d,0,h,'cedar',2,0xdbba96);
  box(0,0,-d+.055,bw,h,.11,paper);
  solid(0,-d+.055,bw,.11);
  floor(0,.029,-.44,1.51,.83,0x6e706a);
  floor(.17,.031,-d+1.74,3.12,1.63,0xb2a48a);
  box(0,h-.11,-d*.46,.84,.085,.53,0xffedc2,'storeLamp');
  luminaire(0,-d*.46,.72,h-.12);
  // Low sofa with separate cushions, throw pillows and a framed print.
  const back=-d+.63;
  box(0,.08,back,2.36,.24,.9,0x513b32);
  box(0,.27,back-.32,2.32,.71,.25,sofa);
  for(const k of [-1,1]){
    box(k*1.08,.16,back,.22,.49,.91,sofa);
    box(k*.49,.29,back+.12,.955,.155,.68,sofa);
    box(k*.76,.445,back-.09,.32,.32,.21,k===1?0xd99d58:0xd8c7ab);
  }
  solid(0,back,2.36,.86);
  box(0,1.21,-d+.141,1.34,.79,.057,timber);
  box(0,1.27,-d+.174,1.22,.67,.02,flat?0x475876:0xb7d6d6);
  box(-.23,1.54,-d+.188,.23,.23,.014,flat?0xf4ca8c:0xd88355);
  box(0,1.27,-d+.20,1.22,.17,.02,flat?0x29374b:0x587575);
  if(flat){
    for(let i=0;i<7;i++)box(.03+i*.084,1.43,-d+.215,.074,.05+((seed>>>i)%7)*.033,.016,0x243041);
  }
  // Side table, tea cups, books and a warm floor light.
  box(-1.1,.08,-d+1.89,.76,.28,.58,timber);
  box(-1.1,.36,-d+1.89,.88,.055,.7,0xa87954);
  solid(-1.1,-d+1.89,.88,.7);
  for(const v of [-1,1]){
    const x=-1.1+v*.17;
    pole(x,.418,-d+1.9,.05,.092,0xf2e4d0,10,.059);
    pole(x,.511,-d+1.9,.046,.003,0x69432a,10);
  }
  box(L-.42,0,-1.81,.53,.86,1.62,timber);
  solid(L-.42,-1.81,.53,1.62);
  for(let i=0;i<8;i++)box(L-.41,.86,-2.4+i*.1,.28,.25+(i%3)*.04,.08,[0x883f3d,0xcdb895,0x485462][i%3]);
  pole(1.71,.02,back,.18,.048,timber);
  pole(1.71,.06,back,.022,1.31,timber);
  pole(1.71,1.21,back,.242,.43,0xffcf8a,12,.158,'storeLamp');
  solid(1.71,back,.29,.29);
  return room;
}
function homePoint(o,u,v) {
  return [o.x+o.c*u-o.s*v,o.z+o.s*u+o.c*v];
}
function homeStream(){
  const dist=o=>Math.hypot(player.x-o.x,player.z-o.z);
  homes.near=Array.from(homes.rooms.values()).filter(o=>dist(o)<68)
    .sort((a,b)=>dist(a)-dist(b)).slice(0,16);
  for(const o of homes.near){
    if(o.m)continue;
    o.m=localFigure([0x637f9a,0x984932,0x7e7d47,0xc19576][o.seed%4],o.seed);
    o.m.data[23]=.445;
    o.m.y=.033;
    o.clock=o.seed%9;
    o.away=0;
    homePose(o,0);
  }
}
function homePose(o,t){
  const m=o.m, previous=o.away, end=o.d-1.23;
  if(o.alarm>0){
    o.alarm=impactMissing(o.path.part)?Math.max(.1,o.alarm-t):Math.max(0,o.alarm-t);
    if(o.alarm<8.5)o.away=Math.min(end+3.72,o.away+t*3.65);
  }else if(o.hello>0)o.hello-=t;
  else {
    o.clock=(o.clock+t)%26;
    const goal=o.clock>13 && o.clock<21?end-1.07:0;
    o.away+=clamp(goal-o.away,-t*1.04,t*1.04);
  }
  const v=o.away-end;
  const [x,z]=homePoint(o,.21+Math.max(0,v-1.42)*(o.seed%2?1:-1),Math.min(1.42,v));
  // Stay on the doorstep if a railing or street fixture blocks the exit.
  if(o.away>end && !clear(x,z,.21))o.away=previous;
  else {m.x=x;m.z=z}
  const sit=!o.away && !o.alarm;
  m.pose=m.agent.state=sit?3:0;
  m.param=sit && o.clock<7 && !(o.hello>0)?1:0;
  m.speed=t?Math.abs(o.away-previous)/t:0;
  m.h=Math.atan2(-o.s,-o.c)+(o.away<previous?PI:0);
  if(v>1.42)m.h+=(o.seed%2?-1:1)*PI/2;
  m.phase=(m.phase+Math.abs(o.away-previous)/1.53)%1;
  const eye=Math.atan2(player.x-m.x,m.z-player.z);
  m.hy=o.alarm>8.5 || o.hello>0?clamp(peopleRemoteWrap(eye-m.h),-1,1):.18*Math.sin(o.clock);
}
function homeCast(list){
  // A destroyed interior must not erase a person running out of it.
  for(const o of homes.near)if(o.alarm>0 || !impactMissing(o.path.part))list.push(o.m);
}
function visitHome(){
  if(impact.active)impactMode(false);
  const dist=o=>Math.hypot(o.x-player.x,o.z-player.z);
  const rows=Array.from(homes.rooms.values()).sort((a,b)=>dist(a)-dist(b));
  for(const o of rows){
    if(![1.8,1,.55,0,-.5,-1].every(v=>clear(...homePoint(o,0,v),.22)))continue;
    travel([o.name,'Taito',...homePoint(o,0,1.8),Math.atan2(o.s,o.c),-.07]);
    hint(o.name+' · Walk in through the open doorway');
    return;
  }
  hint('Look for a lit brass plaque on a residential street');
}
function neighbourTarget(){
  for(const o of homes.near){
    if(o.alarm>0 || o.returning && o.away>o.d-1.23)continue;
    const x=o.m.x-player.x,z=o.m.z-player.z,d=Math.hypot(x,z);
    if(d>.12 && d<2.8 && x*Math.sin(player.yaw)-z*Math.cos(player.yaw)>.65*d && streetReach(x/d,z/d,d-.25))
      return {kind:'neighbour',o,action:'Say hello'};
  }
}
function greetNeighbour(o){
  o.hello=3;
  const key='tokyo-walk:taito:hello:'+o.key;
  let met=false;
  try{met=!!localStorage.getItem(key);localStorage.setItem(key,'1')}catch{}
  soundAt('voice',o.m,.83);
  hint(met?'Welcome back! Have you seen the lanterns by the river?':
    ['I can hear the train from my sofa.','The sun warms this room all afternoon.','My neighbour folds a paper crane every morning.'][o.seed%3]);
  dirty=true;
}
function insideHome(x,z,margin=0){
  return homes.near.some(o=>{
    const dx=x-o.x,dz=z-o.z,v=dz*o.c-dx*o.s;
    return v<margin && v>-o.d && Math.abs(dx*o.c+dz*o.s)<o.width/2;
  });
}
// A startle, a short sprint away from the sound, then a cautious walk back
// along the same clear points. This also works for seated people, who have
// no navigation edge to reverse, and when the idle crowd is asleep.
function alarmNeighbours(x,z,radius){
  const voices=[];
  for(const o of homes.near){
    const m=o.m;
    if(Math.hypot(m.x-x,m.z-z)>radius || o.alarm>0)continue;
    o.alarm=8.84;o.hello=0;o.clock=0;o.returning=true;
    voices.push(m);
  }
  for(const a of crowd.agents){
    if(!a.on || a.bike || homes.alarms.has(a) || Math.hypot(a.x-x,a.z-z)>radius)continue;
    const people=a.members.map(m=>({m,x:m.x,z:m.z,h:m.h,pose:m.pose,hy:m.hy,
      way:[[m.x,m.z]],heading:Math.atan2(m.x-x,z-m.z)}));
    homes.alarms.set(a,{seed:a.seed,time:0,people});
    if(people.length)voices.push(people[0].m);
  }
  voices.sort((a,b)=>Math.hypot(a.x-x,a.z-z)-Math.hypot(b.x-x,b.z-z));
  voices.slice(0,3).forEach((m,i)=>soundAt('cry',m,1.34,.85+i*.17,.11+i*.138));
  if(voices.length)dirty=true;
}
function fleeStep(p,t,dt){
  const {m,way}=p;
  if(t<.31){m.hy=.82;m.speed=0;return}
  m.pose=0;
  m.hy=0;
  const run=t<3.35;
  let budget=dt*(run?3.9:1.55),moved=0;
  if(run || t>6)while(budget>.001){
    if(run){
      const d=Math.min(.16,budget);
      let found=false;
      for(const turn of [0,.56,-.56,1.16,-1.16,1.66,-1.66]){
        const h=p.heading+turn,x=m.x+d*Math.sin(h),z=m.z-d*Math.cos(h);
        if(!clear(x,z,.19))continue;
        m.x=x;m.z=z;m.h=p.heading=h;
        way.push([x,z]);
        found=true;
        break;
      }
      if(!found)break;
      budget-=d;moved+=d;
    }else{
      if(way.length<=1)break;
      const [x,z]=way[way.length-2],dx=x-m.x,dz=z-m.z,d=Math.hypot(dx,dz);
      const step=Math.min(d,budget);
      if(d>.0001){
        m.h=Math.atan2(dx,-dz);m.x+=dx*step/d;m.z+=dz*step/d;
      }
      if(d<=budget)way.pop();
      budget-=step;moved+=step;
    }
  }
  m.speed=moved/Math.max(.001,dt);
  m.phase=(m.phase+moved/1.62)%1;
  if(t>6 && way.length===1){
    Object.assign(m,{x:p.x,z:p.z,h:p.h,hy:p.hy,pose:p.pose,speed:0});
    return true;
  }
  return false;
}
function neighbourhoodStep(t){
  for(const o of homes.near){
    if(Math.hypot(player.x-o.x,player.z-o.z)>22)continue;
    if(o.alarm>0 || o.hello>0 || o.returning || look.life) {
      homePose(o,t);
      if(!o.away && !o.alarm)o.returning=false;
      if(o.alarm>0 || o.hello>0 || o.returning || (insideHome(player.x,player.z,1) && performance.now()-life.stirred<LIFE_REST))dirty=true;
    }
  }
  for(const [a,event] of homes.alarms){
    if(!a.on || a.seed!==event.seed || !a.members.includes(event.people[0]?.m)){
      homes.alarms.delete(a);continue;
    }
    if(a.members.some(m=>m.impactPose))continue;
    event.time+=t;
    let done=true;
    for(const p of event.people)if(!fleeStep(p,event.time,t))done=false;
    if(done)homes.alarms.delete(a);
    dirty=true;
  }
}
