// A visitor can point out a machine, but only while that same person
// is resting here. Only the four favourite drinks survive a new crowd.
const benchBreak={key:'tokyo-walk:taito:round',mask:0,guest:null};
try {
  const mask=Number(localStorage.getItem(benchBreak.key));
  if(Number.isInteger(mask) && mask>=0 && mask<=15) benchBreak.mask=mask;
} catch {}
function benchFavourite(m) {
  return (m.agent.seed+m.i)&3;
}
function benchVisitor() {
  if(player.pitch>.12 || player.pitch<-.95) return null;
  const fx=Math.sin(player.yaw),fz=-Math.cos(player.yaw);
  let best=Infinity,person;
  for(const m of crowd.members) {
    if(!m.on || m.pose!==3 || Math.abs(m.x-player.x)>3.8 || Math.abs(m.z-player.z)>3.8) continue;
    // The root is between the shoes. Aim at the seated torso behind them.
    const sx=Math.sin(m.h),sz=-Math.cos(m.h);
    const dx=m.x-.4*sx-player.x,dz=m.z-.4*sz-player.z;
    const d=dx*fx+dz*fz,side=Math.abs(dx*fz-dz*fx);
    if(d<.55 || d>3.65 || side>.34 || dx*sx+dz*sz>-.35*d) continue;
    const y=1.664+Math.tan(player.pitch)*d-m.data[23];
    if(y<-.24 || y>1.13 || side+.05*d>=best) continue;
    const dist=Math.hypot(dx,dz);
    if(!streetReach(dx/dist,dz/dist,dist-.45)) continue;
    best=side+.05*d;
    person=m;
  }
  if(!person) return null;
  const drink=streetObjects.drink, name=drinkTypes[benchFavourite(person)][0];
  const action=person.shared!=null ? 'Chat again' : drink ? 'Offer '+drinkTypes[drink.flavor][0] :
    benchBreak.guest===person ? 'Cancel · '+name : 'Chat · '+name+'?'+
    (benchBreak.mask&(1<<benchFavourite(person))?' ✓':'');
  return {kind:'visitor',person,action};
}
function benchGuide() {
  const m=benchBreak.guest;
  if(!m) return null;
  if(!m.on || m.pose!==3 || m.agent.seed!==benchBreak.seed || Math.hypot(m.x-player.x,m.z-player.z)>85) {
    benchBreak.guest=null;
    return null;
  }
  const d=streetObjects.drink;
  if(d && !d.box && (d.state==='held' || d.state==='raise')) {
    benchBreak.back[0]=d.flavor===benchFavourite(m)?'Offer '+drinkTypes[d.flavor][0]:'Visitor wants '+drinkTypes[benchFavourite(m)][0];
    return benchBreak.back;
  }
  return benchBreak.out;
}
function visitBench(m) {
  const b=benchBreak,want=benchFavourite(m),name=drinkTypes[want][0],d=streetObjects.drink;
  const count=()=>drinkTypes.filter((_,i)=>b.mask&(1<<i)).length+'/4';
  m.param=3;
  m.chat=4;
  m.hy=-clamp(crowdAngle(Math.atan2(player.x-m.x,m.z-player.z)-m.h),-.62,.62);
  soundAt('voice',m,.75,.9+.07*want);
  dirty=true;
  if(m.shared!=null) {
    hint(m.shared===want ? ['That tea goes well with a warm senbei.','Just what I needed after the ride here.',
      'Listen to the fizz. It sounds like the jets!','That tastes like summer. Thank you!'][want] : 'Next time I’d love '+name+'.');
  } else if(d) {
    const unlocked=b.mask===15;
    m.shared=d.flavor;
    m.data[20]=(m.data[20]&~(3<<PEOPLE_F2.item)) | (2<<PEOPLE_F2.item);
    removeDrink();
    b.guest=null;
    if(m.shared===want) {
      b.mask|=1<<want;
      try { localStorage.setItem(b.key,String(b.mask)); } catch {}
      if(!unlocked && b.mask===15) {
        soundAt('cycleBell',m,.6,1,.15);
        soundAt('cycleBell',m,.48,1.5,.33);
        hint('4/4 favourites · Two-tone bike bell unlocked');
      } else hint(unlocked?'My favourite! Thanks for stopping.':'My favourite! · '+count()+' for a two-tone bike bell');
    } else hint('I usually get '+name+'. I’ll try this instead!');
    savePlace();
  } else if(b.guest===m) {
    b.guest=null;
    hint('No worries. Enjoy your walk!');
  } else {
    b.guest=null;
    let best=80,machine;
    for(const bucket of streetObjects.machines.values()) for(const o of bucket) {
      const dist=Math.hypot(o.x-m.x,o.z-m.z);
      if(dist<best && clear(o.x-o.s,o.z+o.c,.23)) { best=dist; machine=o; }
    }
    if(machine) {
      b.guest=m;
      b.seed=m.agent.seed;
      b.out=['Find '+name,'Machine',machine.x,machine.z];
      b.back=['Offer '+name,'Visitor',m.x,m.z];
    }
    hint('I’d love '+name+'. '+(machine && !guide?'Follow the orange mark.':'Try a vending machine.'));
  }
  // Upload the changed pose even if ambient animation has gone to sleep.
  crowdLists();
}
