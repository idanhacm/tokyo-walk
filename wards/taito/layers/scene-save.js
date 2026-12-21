// One atomic localStorage value per ward. Position, map guide, light, held
// drink, bench and shift phase live beside this record in savePlace().
// Transient hand poses always reload at the last completed handoff.
function saveScene() {
  const t=teaTrip, front=weather.change;
  const climate={
    day:cloudDay.day,
    choice:weather.choice??new URLSearchParams(location.search).get('weather')??'',
    moisture:weather.moisture??null, drying:!!weather.drying,
    wet:weatherAt(mode).wet
  };
  if(front) climate.front={from:front.from,progress:front.time/front.duration};
  const doors=[];
  for(const o of streetObjects.doors) {
    if(o.open || o.goal) doors.push([o.x,o.z,o.open,o.goal,!!o.byResident]);
  }
  const ground=looseItems.slice(0,9).map(d=>[d.box?-1:d.flavor,d.resume==='empty',
    d.can.position.x,d.can.position.z,d.can.rotation.y]);
  const tea={...t.job,owner:t.item.owner};
  return {version:2,tea,climate,doors,ground,box:!!streetObjects.drink?.box,
    time:lifeTime.value,market:marketNotes()};
}
function restoreClimate(s) {
  if(s?.version!==2) return;
  if(Number.isFinite(s.time) && s.time>=0 && s.time<1e8) lifeTime.value=s.time;
  const c=s.climate, query=new URLSearchParams(location.search);
  // A new day's weather or an explicit URL forecast takes precedence.
  if(!c || c.day!==cloudDay.day || (query.has('weather') && query.get('weather')!==c.choice)
      || !['','fair','overcast','drizzle','mist','rain','after'].includes(c.choice)) return;
  const unit=x=>Number.isFinite(x) && x>=0 && x<=1;
  const f=c.front;
  if(!changeWeather(c.choice)) return;
  if(f && unit(f.progress) && Array.isArray(f.from) && f.from.length===3 &&
      f.from.every(w=>w && ['fair','overcast','mist','rain','after','drizzle'].includes(w.name) &&
        ['rain','fine','mist','cover','wet'].every(k=>unit(w[k])))) {
    weather.change.from=f.from;
    weather.change.time=weather.change.duration*f.progress;
    weather.moisture=unit(c.moisture)?c.moisture:0;
    weatherStep(0);
  } else {
    weather.plan=weather.change.to;
    weather.change=null;
    weather.drying=c.drying===true && unit(c.moisture);
    weather.moisture=weather.drying?c.moisture:null;
    weather.lastLife=lifeTime.value;
    if(weatherAt(mode).name==='after' && unit(c.wet)) weatherAt(mode).wet=c.wet;
  }
  setLight(mode);
}
function restoreDoors(s) {
  if(s?.version!==2 || !Array.isArray(s.doors)) return;
  for(const row of s.doors.slice(0,streetObjects.doors.length)) {
    if(!Array.isArray(row)) continue;
    const [x,z,open,goal,auto]=row;
    if(!Number.isFinite(open) || open<0 || open>1 || ![0,1].includes(goal)) continue;
    const o=streetObjects.doors.find(o=>o.x===x && o.z===z);
    if(!o) continue;
    o.open=open;
    o.goal=goal;
    o.byResident=auto===true;
    o.release=0;
    for(const {side,leaf} of o.leaves) leaf.position.set(o.c*side*.91*open,0,o.s*side*.91*open);
  }
}
function restoreGround(s) {
  if(s?.version!==2 || !Array.isArray(s.ground)) return;
  let box=looseItems.find(d=>d.box);
  if(box && s.box===true && !streetObjects.drink && !teaTrip.item.grip) {
    looseItems.splice(looseItems.indexOf(box),1);
    box.shade?.removeFromParent();
    streetObjects.drink=Object.assign(box,{state:'held',grip:drinkGrip(),t:0,close:0});
    box=null;
  }
  for(const row of s.ground.slice(0,9)) {
    if(!Array.isArray(row) || looseItems.length>=9) continue;
    const [flavor,empty,x,z,yaw]=row;
    if(![x,z,yaw].every(Number.isFinite) || !Number.isInteger(flavor) || flavor< -1 ||
        flavor>=drinkTypes.length || typeof empty!=='boolean' || !clear(x,z,.045)) continue;
    let d;
    if(flavor===-1) {
      if(!box) continue;
      d=box;
      box=null;
    } else {
      d={...makeDrink(flavor),state:'loose',resume:empty?'empty':'held',grip:null,t:0,close:0};
      d.hole.visible=empty;
      looseItems.push(d);
    }
    const h=dropFloor(x,z).y+(d.box?.066:.0332);
    d.can.position.set(x,h,z);
    d.can.rotation.set(0,yaw,d.box?0:PI/2,'YXZ');
    restShade(d);
  }
}
