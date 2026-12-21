// Called with the real parcel in hand in the disposable people fixture.
// Use the same simulation clock at steady and uneven frame rates.
module.exports = function checkLiveWeather() {
  const check = (ok, message) => { if (!ok) throw Error(message); };
  const tin=teaTrip.item, grip=tin.grip, target=guide;
  const pose=()=>[player.x,player.z,player.yaw,player.pitch].join();
  const before=pose(), people=crowd.members.filter(m=>m.on).map(m=>[m,m.agent,m.x,m.z,m.data[11]]);
  const previousLife=look.life;
  check(tin.owner==='held' && grip && target===teaTrip.pin,'No active delivery');
  check(!changeWeather('unknown'),'Accepted unknown weather');
  for(const preset of ['drizzle','rain','fair']) {
    check(changeWeather(preset),'Rejected '+preset);
    for(let i=0;i<125;i++) weatherStep(i%2?.11:.035);
    check(!weather.change && weatherAt(mode).name===preset,'Weather did not settle');
    check(guide===target && teaTrip.item===tin && tin.grip===grip && tin.owner==='held','Lost parcel');
    check(pose()===before,'Weather moved player');
    check(people.every(([m,a,x,z,id])=>m.agent===a && m.on && m.x===x && m.z===z && id===m.data[11]),'Weather replaced crowd');
    if(preset==='rain'){
      rainCoverPaint(player.x,player.z);
      const n=market.people.find(m=>m.who.id==='nami'), x=axis(n.z);
      check(waterExposure(x,n.z)===1 && waterExposure(n.x,n.z)===0,'Shelter mismatch');
      check(shoeSurface(n.x,n.z)==='wood' && shoeSurface(x,n.z)==='step','Wrong ground sound');
      if(!reduced) {
        const original={x:player.x,z:player.z};
        resetWaterTrail();
        Object.assign(player,{x,z:n.z});
        footContact(1);
        Object.assign(player,{x:n.x,z:n.z});
        footContact(-1);
        Object.assign(player,original);
        check(streetWater.events.value[0].w>0 && streetWater.events.value[1].w<0,'Roof left a ripple');
        for(let j=0;j<65;j++) waterTick(.1,false);
        check(!waterTick(.1,false),'Footprint kept animating');
      }
    }
  }
  check(surfaceWet.value>.9 && rainState.amount===0,'Water vanished with the rain');
  look.life=true;
  for(let i=0;i<1080;i++) {
    lifeTime.value+=.1;
    weatherStep(.1);
    if(i===500) check(surfaceWet.value>.4 && surfaceWet.value<.6,'Unexpected drying rate');
  }
  look.life=previousLife;
  check(surfaceWet.value===0,'Street never dried');
  check(!streetAudio,'Audio started without a gesture');
};
