// Runs after checkResidents in the instrumented copy only. Walk both routes
// with real collision, input, rainfall and shop targets. No minimap needed.
module.exports=function checkDelivery(){
  const t=teaTrip, d=t.item;
  const check=(ok,msg)=>{if(!ok) throw Error(msg);};
  const point=(x,n)=>[t.frame.x+x*t.frame.c+n*t.frame.s,t.frame.z+x*t.frame.s-n*t.frame.c];
  const face=(o,move=true)=>{
    if(move) Object.assign(player,{x:o.x-o.s*1.15,z:o.z+o.c*1.15});
    Object.assign(player,{yaw:Math.atan2(o.s,o.c),pitch:-.48});
    placeCamera();
  };
  function use(action){
    check(streetTarget()?.action===action,'Expected '+action+', saw '+streetTarget()?.action);
    check(useStreet(),'Could not use '+action);
    streetStep(.65);
    placeCamera();
  }
  function saved(stage){
    savePlace();
    const s=savedPlace()?.scene;
    const j=readTeaJob(s);
    check(s?.version===2 && j.stage===stage && j.wet===t.job.wet && j.cart===t.job.cart,'Bad checkpoint '+stage);
    check(scene.children.filter(o=>o===d.can).length===1 && teaOwner(j.stage)===d.owner &&
      (d.owner==='held')===!!d.grip,'Inconsistent owner');
    check(s.time===lifeTime.value && s.market?.version===1 && s.climate.day===cloudDay.day,'Inconsistent scene');
    return s;
  }
  function choose(label) {
    teaJournal();
    const b=[...$('teaChoices').children].find(b=>b.firstElementChild.textContent===label);
    check(b && !overlay.hidden,'No option '+label);
    b.click();
    check(overlay.hidden,'Menu still open');
  }
  $('minimap').hidden=true;
  look.clock=look.life=false;
  travel(stops[1]);
  // The previous fixture finished a dry delivery. Reading, accepting and
  // revisiting must leave a single fan. A second read is harmless.
  face(t.destination);
  use('Read thank-you note');
  use('Join Isao for tea');
  use('Read thank-you note');
  check(t.fan.visible && saved('shared').tea.read,'Lost invitation');
  player.yaw-=Math.atan2(.375,1.115);
  check(streetTarget()?.kind==='fan','Sunset fan beside the note is unreachable');
  const isao=market.people.find(m=>m.who.id==='isao');
  t.job.day=teaDay()-1;
  check(residentLine(isao)[0].includes('sunset fan'),'Missing next-day memory');
  const results=[];
  for(const route of ['lane','eaves']) {
    settleTea('home');
    t.fan.visible=false;
    t.job=newTeaJob();
    freight.visible=freight.body.visible=false;
    guide=null;
    face(t.home);
    choose('Decline');
    saved('declined');
    choose('Maybe later');
    saved('later');
    choose(route==='lane'?'Accept · Center lane':'Accept · Shop awnings');
    check(guide===t.start,'Wrong pickup');
    const before=saved('accepted');
    check(readTeaJob({...before,tea:{...before.tea,owner:'destination'}}).stage==='new','Bad owner accepted');
    use('Take tea to fan stall');
    choose('Pause delivery');
    saved('paused');
    check(!d.grip && !teaGuiding(),'Pause held hand or guide');
    if(route==='lane') {
      // Leaving the job in Nami's care must free the ordinary action system.
      travel(stops[0]);
      const machine=[...streetObjects.machines.values()].flat().find(o=>Math.hypot(o.x+25,o.z+35)<10);
      check(machine,'Missing drink stop');
      face(machine);
      check(streetTarget()?.kind==='machine' && useStreet(),'Vending blocked while paused');
      streetStep(1);
      use('Take drink');
      check(streetObjects.drink?.state==='held','Drink not collected');
      travel(stops[9]);
      const seat=streetObjects.benches.find(o=>{
        face(o);
        return streetTarget()?.kind==='bench';
      });
      check(seat,'Bench blocked while paused');
      use('Sit down');
      check(streetObjects.seat && saveStreet().can,'Lost drink while sitting');
      cancelStreet(true);
      for(let i=0;i<120;i++) streetStep(.25);
      check(!freight.visible && t.job.cart===22,'Cart persisted while away');
      travel(stops[1]);
      face(t.home);
      choose('Abandon delivery');
      saved('declined');
      choose('Accept · Center lane');
      use('Take tea to fan stall');
      choose('Pause delivery');
    }
    choose('Resume delivery');
    use('Take tea to fan stall');
    check(guide===(route==='lane'?t.pin:t.eaves[0]),'Incorrect route');
    check(examineTea(),'Cannot inspect wrapper');
    turn(-12,0,1);
    check(d.angle<=-Math.PI/2,'Handwritten slip hidden');
    examineTea();
    changeWeather('rain');
    weatherStep(8);
    rainCoverPaint(...point(0,84));
    const start=walked;
    function walk([x,z]) {
      keys.add('KeyW');
      try {
        for(let i=0;i<520;i++) {
          const left=Math.hypot(player.x-x,player.z-z);
          if(left<.02) return;
          player.yaw=Math.atan2(x-player.x,player.z-z);
          const dt=Math.min(.05,left/2.64);
          streetStep(dt);
          step(dt);
        }
        throw Error('Blocked '+route+' at '+[player.x,player.z]+' to '+[x,z]);
      } finally { keys.clear(); }
    }
    walk(point(-3,61));
    walk(point(route==='lane'?0:-3,71));
    const middle=saved('carry');
    check(middle.climate.choice==='rain','Lost rain');
    if(route==='eaves') check(guide===t.eaves[1] && !t.job.wet,'First covered leg');
    if(route==='lane') {
      walk(point(-1.6,76));
      walk(point(-1.6,85.5));
    } else walk(point(-3,81));
    walk(point(route==='lane'?0:-3,87));
    if(route==='eaves') {
      check(guide===t.eaves[2],'Lost last turn');
      walk(point(-3,111));
    }
    walk(t.pin.slice(2));
    face(t.destination,false);
    check(guide===t.pin,'Missing last bearing');
    use('Deliver tea');
    results.push([route,walked-start,t.job.wet]);
    if(route==='lane') {
      saved('soaked');
      check(!t.fan.visible && guide===t.paper,'Wet delivery earned a reward');
      t.job.day=teaDay()-1;
      check(residentLine(isao)[0].includes('blurred'),'Forgot rain');
      face(t.stock);
      use('Take fresh paper');
      saved('paper');
      face(t.destination);
      use('Rewrap tea');
      saved('mended');
      use('Read thank-you note');
      player.pitch=-.22;
      check(streetTarget()?.kind==='fan','Fan rack above the note is unreachable');
      check(guide===null && !t.fan.visible && residentLine(isao)[0].includes('indigo'),'Repair failed');
    } else {
      saved('invited');
      check(!freight.visible,'Street never reopened');
    }
  }
  check(results[0][1]<results[1][1] && results[0][2]===1 && results[1][2]<1,'Route costs '+results);
  // A walker on the center line diverts before the bumper. Check both
  // walkers against the same solid and exercise the off-screen timeout.
  const o=t.cartHome;
  freight.visible=freight.body.visible=true;
  freight.x=o.x;
  freight.z=o.z;
  t.job.cart=8;
  check(!clear(o.x,o.z) && !crowdOpen(o.x,o.z),'Cart is not solid');
  for(const m of freight.body.children) {
    check(m.geometry.attributes.normal.array.every(n=>Math.abs(n)<1.01),'World-plane culling on moving cart');
  }
  const person={x:o.x-4*o.s,z:o.z+4*o.c,o:0,ot:0,spread:0};
  freightAvoid(person,o.s,-o.c);
  check(Math.abs(person.ot)>1 && person.squeeze>0,'Walker did not divert');
  check(clear(o.x+o.c*person.ot,o.z+o.s*person.ot),'Detour blocked');
  for(let i=0;i<120;i++) freightStep(.25);
  check(!freight.visible && clear(o.x,o.z),'Cart never released the lane');
  $('minimap').hidden=false;
  return results;
};
