// The six people who work on this stretch of Nakamise. A shop's side
// and bay are the same ones used to build its actual counter and door.
// Identity, proportions and tailoring stay stable across weather and LOD.
const shopkeepers = [
  { id:'nami', name:'Nami', work:'Tea seller', side:-1, bay:9, seed:917, height:1.57, size:.94, hair:'bun', age:1,
    coat:0x205e52, trim:0xe6c88a, head:0x2b1f1a, hat:0xcda453, speed:1.12, trip:7.6, offset:0,
    hello:'Have you tried the sencha? Let the water cool a little first.',
    again:'Back for another cup? The second steep is sweeter.',
    voice:'いらっしゃいませ。お茶はいかがですか。', pitch:1.06 },
  { id:'isao', name:'Isao', work:'Fan maker', side:1, bay:19, seed:8631, height:1.68, size:1.08, hair:'short', age:2,
    coat:0x353d68, trim:0x9d5642, head:0x98918a, hat:0x554236, speed:.93, trip:-8.1, offset:44,
    hello:'Hold a fan by the pivot. Listen to the bamboo as it opens.',
    again:'I saved the blue one for you. See the kingfisher between the folds?',
    voice:'どうぞ。竹の音を聞いてみてください。', pitch:.76 },
  { id:'rin', name:'Rin', work:'Textile dyer', side:1, bay:10, seed:433, height:1.72, size:.91, hair:'bob', age:0,
    coat:0xa64038, trim:0xead6b0, head:0x392522, hat:0x9b3032, speed:1.35, trip:6.7, offset:92,
    hello:'My fingertips are still blue. We dyed this cotton yesterday.',
    again:'Remember that cotton? A little sunshine brought the blue right out.',
    voice:'こんにちは。昨日染めたばかりです。', pitch:1.15 },
  { id:'jun', name:'Jun', work:'Senbei baker', side:1, bay:8, seed:1776, height:1.79, size:1.13, hair:'cap', age:1,
    coat:0x664635, trim:0xced4df, head:0x2a211d, hat:0xddd9c6, speed:1.26, trip:6.2, offset:128,
    hello:'The soy glaze goes on twice. That last coat is what you smell.',
    again:'Right on time. I just lifted the next batch off the grill.',
    voice:'焼きたてですよ。どうぞ。', pitch:.9 },
  { id:'toki', name:'Toki', work:'Potter', side:-1, bay:11, seed:2083, height:1.51, size:1.04, hair:'bob', age:2,
    coat:0x6c4461, trim:0xce8d45, head:0xa8a098, hat:0x573650, speed:.84, trip:6.4, offset:160,
    hello:'See those sample stands? I need a sun or a moon stamped on each piece.',
    again:'I remember you. Hold the bowl in both hands to feel its balance.',
    voice:'見本の器に太陽か月の印をお願いします。', pitch:.97 },
  { id:'ren', name:'Ren', work:'Confectioner', side:-1, bay:14, seed:7, height:1.83, size:.9, hair:'beanie', age:0,
    coat:0x334959, trim:0x84a1a6, head:0x1f1917, hat:0xad5929, speed:1.44, trip:-9.2, offset:204,
    hello:'I shape the sweets like leaves. Today they’re all tiny maples.',
    again:'You came back! I managed a ginkgo leaf this time.',
    voice:'今日はもみじのお菓子です。', pitch:1.01 },
];
const market = { people:[], elapsed:0, talking:null, until:0 };
function residentPost(side,bay) {
  const who=shopkeepers.find(r=>r.side===side && r.bay===bay);
  if(!who || market.people.some(m=>m.who===who)) return;
  const home=streetObject(0,0);
  const at=(x,z)=>({x:home.x+home.c*x-home.s*z,z:home.z+home.s*x+home.c*z});
  // The tea counter is on the left. Leave the path to the kettle open.
  const points=[at(who.id==='nami' ? .91 : .54,-1.59),at(0,-.66),at(0,.8),at(0,1.68),at(who.trip,1.68)];
  let length=0;
  const path=points.map((p,i)=>{
    if(i) length+=Math.hypot(p.x-points[i-1].x,p.z-points[i-1].z);
    return {...p,d:length};
  });
  const h=Math.atan2(-home.s,-home.c);
  const m={who,path,length,home,face:h,h,hy:0,x:path[0].x,z:path[0].z,on:false,
    speed:0,phase:0,pose:0,param:0,data:new Float32Array(28),dist:0,visited:[],wait:0};
  m.agent={staff:true,state:6,spread:0,v:0,seed:who.seed,bike:false,members:[m]};
  residentClothes(m);
  market.people.push(m);
}
function residentClothes(m) {
  const r=m.who, d=m.data, Z=PEOPLE_ZONES, F=PEOPLE_F2;
  // Start with the same facial variation and cloth shader as the crowd.
  crowdLook(random(r.seed),r.age===2?'elder':'adult',CROWD_TEMPLE,0,d,0);
  d[0]=r.height; d[1]=r.size; d[2]=+(r.hair==='bun'||r.hair==='bob');
  d[4]=Z[r.hair] && Z[r.hair]<20 ? 1<<Z[r.hair] : 0;
  if(r.id==='nami') d[4]|=1<<Z.bob;
  d[8]=r.id==='rin' ? 1.04 : .91;
  d[10]=r.age===2 ? .08 : .014;
  d[13]=r.head; d[14]=r.coat; d[15]=r.id==='jun'?0x393a39:0x232732;
  d[18]=r.trim;
  d[20]=1 | (r.age<<F.age) | (1<<F.lid) | (r.id==='jun'?1<<F.stubble:0);
  if(r.id==='isao') d[20]|=1<<F.bald;
  if(r.id==='toki') d[20]|=1<<F.curl;
  if(r.id==='nami') d[20]|=1<<F.partRight;
  // Weather can change the number of draws in crowdLook. Sample face
  // proportions independently so a new forecast never changes identity.
  const face=random(r.seed+93631);
  d[21]=face()*1.8-.9; d[22]=face()*1.8-.9;
  d[23]=0; d[24]=0xe9e3d8; d[25]=r.trim; d[26]=r.hat;
  d[27]=1 | (1<<(Z.scarf-8)) | (1<<PEOPLE_F3.pockets);
  if(r.hair==='beanie') d[27]|=1<<(Z.beanie-8);
  if(r.id==='rin') d[27]|=1<<(Z.scarfEnds-8);
}
function residentHour() {
  return look.clock ? new Date().getHours() : [10,17,20][mode];
}
function shopShift(hour) {
  return hour<7 || hour>=19 ? 'closing' : hour<10 ? 'opening' : hour>=12 && hour<14 ? 'lunch' : 'trade';
}
// Distance along a continuous out-and-back journey. Each cycle includes
// counter work, a visit to another bay and a stop to check the shutters.
// Streaming back in samples the same clock, without running missed frames.
function residentSchedule(m,seconds,hour) {
  const shift=shopShift(hour), t=(seconds+m.who.offset)%240;
  const away=shift==='closing'?m.path[2].d:shift==='opening'?m.path[3].d:m.length;
  const start=shift==='lunch'?21:shift==='trade'?105:52;
  const stay=shift==='lunch'?142:shift==='closing'?116:42;
  const travel=away/m.who.speed, back=start+travel+stay;
  const d=clamp(Math.min(t-start,back+travel-t)*m.who.speed,0,away);
  return {shift,d,returning:t>=back,away};
}
function residentPoint(m,d) {
  let i=1;
  while(i<m.path.length-1 && d>m.path[i].d) i++;
  const a=m.path[i-1], b=m.path[i], u=clamp((d-a.d)/(b.d-a.d),0,1);
  return {x:a.x+(b.x-a.x)*u,z:a.z+(b.z-a.z)*u,heading:Math.atan2(b.x-a.x,a.z-b.z)};
}
function residentDressForWeather(m,wet) {
  const mask=1<<PEOPLE_ZONES.umbrella;
  if(wet) m.data[4]|=mask;
  else m.data[4]&=~mask;
  const carrying=m.dist>m.path[1].d && m.shift==='trade' && !wet;
  m.data[20]=(m.data[20]&~(3<<PEOPLE_F2.item)) | (+carrying<<PEOPLE_F2.item);
}
function residentPlace(m,dt,hour,wet) {
  const {who:r,agent:a}=m, plan=residentSchedule(m,market.elapsed,hour);
  const talking=market.talking===m;
  m.shift=plan.shift;
  const was=m.on, delta=plan.d-m.dist;
  const far=Math.hypot(player.x-m.home.x,player.z-m.home.z)>PEOPLE_RANGE+m.length;
  if(far) { m.on=false; return; }
  // Only resample at a distance. A visible worker finishes their turn
  // and walks back even when the lighting preset changes in mid-stride.
  if(!was) {
    m.dist=plan.d;
    const p=residentPoint(m,m.dist);
    m.x=p.x; m.z=p.z; m.speed=0;
    m.h=m.dist<.02?m.face:p.heading+(plan.returning?PI:0);
    m.on=true;
    // After travel the street's doors have reset. Restore a doorway that
    // was in use off screen before the first frame of the return visit.
    if(doorBlocks(m.x,m.z,.21)) for(const door of streetObjects.doors) {
      if(Math.hypot(door.x-m.x,door.z-m.z)>.7) continue;
      door.goal=1; door.byResident=true; door.release=0;
      doorStep(door,1);
    }
  } else if(dt>0) {
    const dir=Math.sign(delta);
    const desired=talking?0:Math.min(r.speed,Math.sqrt(3.9*Math.abs(delta)));
    let v=m.speed+clamp(desired-m.speed,-2.2*dt,1.55*dt);
    const advance=Math.min(Math.abs(delta),dt*v);
    const p=residentPoint(m,m.dist+dir*advance);
    const dx=p.x-m.x, dz=p.z-m.z, moved=Math.hypot(dx,dz);
    const resting=m.dist<.03 ? m.face : m.face+PI;
    let heading=moved>.0001 ? Math.atan2(dx,-dz) : resting;
    if(talking) heading=Math.atan2(player.x-m.x,m.z-player.z);
    m.h+=clamp(crowdAngle(heading-m.h),-dt*3.6,dt*3.6);
    // Wait for a clear threshold, turning before stepping into the lane.
    let blocked=talking || (moved>.0001 && Math.abs(crowdAngle(heading-m.h))>1.16);
    const px=player.x-m.x,pz=player.z-m.z;
    if(px*dx+pz*dz>0 && Math.hypot(px-dx,pz-dz)<.73) blocked=true;
    if(moved>.0001 && !blocked) {
      blocked=residentYield(m,p,dx,dz) || !clear(p.x,p.z,.21);
    }
    if(blocked) { v=0; m.wait+=dt; }
    else {
      m.wait=0;
      m.dist+=dir*advance;
      m.x=p.x; m.z=p.z;
    }
    m.speed=v;
    if(moved>.0001 && !blocked) {
      const stride=crowdStride(m.data[0],v,false)*crowdStrideK(m.data[11]);
      const weight=Math.max(.3,T.MathUtils.smoothstep(v,.05,.42));
      m.phase=(m.phase+moved/(stride*weight))%1;
    }
  }
  m.param=talking?4:0;
  const toward=crowdAngle(Math.atan2(player.x-m.x,m.z-player.z)-m.h);
  const close=Math.hypot(m.x-player.x,m.z-player.z)<3.6;
  const turn=close && Math.abs(toward)<1.5 ? -clamp(toward,-.74,.74) : 0;
  m.hy+=(turn-m.hy)*Math.min(1,dt*5);
  a.x=m.x; a.z=m.z; a.h=m.h; a.v=m.speed;
  residentDressForWeather(m,wet);
}
function residentUpdate(dt) {
  market.elapsed+=dt;
  if(market.talking && (market.elapsed>market.until ||
      Math.hypot(player.x-market.talking.x,player.z-market.talking.z)>3.6)) endConversation();
  const hour=residentHour(), wet=(weatherUmbrellas(mode)?.[0]||0)>.3;
  for(const m of market.people) residentPlace(m,dt,hour,wet);
}
function residentYield(m,p,dx,dz) {
  // A shopkeeper opens the sliding door from either side and waits for
  // a person in the opening. Never walk straight through the glass.
  for(const door of streetObjects.doors) {
    if(Math.abs(door.x-p.x)>1.6 || Math.abs(door.z-p.z)>1.6) continue;
    const [u,v]=relativeTo(door,p.x,p.z);
    if(Math.abs(u)<.8 && Math.abs(v)<.97 && door.goal===0) {
      door.goal=1;
      door.byResident=true;
      dirty=true;
    }
  }
  for(const q of crowd.drawMembers || crowd.members) {
    if(!q.on || q===m || Math.abs(q.x-p.x)>1 || Math.abs(q.z-p.z)>1) continue;
    if((q.x-m.x)*dx+(q.z-m.z)*dz<=0) continue;
    if(Math.hypot(p.x-q.x,p.z-q.z)<(q.agent?.bike ? .82 : .49)) {
      // A browser at a display finishes looking when the seller needs
      // to pass. Never move the browser or push an entire queue aside.
      if (m.wait>.65 && q.agent?.state===1) q.agent.timer=Math.min(.25,q.agent.timer);
      return true;
    }
  }
  return false;
}

// Leave a gap for a seller coming through a curtain. A queue running
// parallel to a frontage must not seal the opening between two counters.
function marketEntrance(x,z,margin=.76) {
  for(const m of market.people) {
    if(Math.abs(m.home.x-x)>3.5 || Math.abs(m.home.z-z)>3.5) continue;
    const [u,v]=relativeTo(m.home,x,z);
    if(Math.abs(u)<margin && v>-.8 && v<2.25) return true;
  }
  return false;
}
function clearOfStaff(x,z,r) {
  for(const m of market.people) if(m.on && Math.abs(m.x-x)<r && (m.x-x)**2+(m.z-z)**2<r*r) return m;
  return null;
}
