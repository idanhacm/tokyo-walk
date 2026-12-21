// Injected into a disposable offline copy by people.cjs. Run last, with
// real fixtures, geometry and crowd movers, while the live clock is off.
module.exports = function checkResidents() {
  const check = (ok, msg) => { if (!ok) throw Error(msg); };
  look.clock = look.voices = false;
  if (mode !== 0) setLight(0);
  market.elapsed = 0;
  for (const m of market.people) m.on = false;
  travel(stops[1]);
  placeCamera();
  const staff = market.people;
  const byId = (id) => staff.find(m => m.who.id === id);
  const nami = byId('nami'), isao = byId('isao'), jun = byId('jun');
  check(staff.length === 6 && new Set(staff.map(m => m.who.id)).size === 6, 'Duplicate or missing resident');
  const mover = lifeMovers.find(m => m.people), dt = 1 / 15;
  const visited = new Set(), back = new Set();
  // A resident can be partway home on arrival. Allow one new cycle
  // plus the longest outward journey, shop visit and return.
  for (let tick = 0; tick < 330 / dt && back.size < 6; tick++) {
    const before = staff.map(m => [m.x, m.z]);
    lifeTime.value += dt;
    streetStep(dt);
    mover.move(dt, lifeTime.value);
    staff.forEach((m, i) => {
      const id = m.who.id;
      check(m.on && clear(m.x, m.z, .209), id + ' walked into a wall or door');
      check(Math.hypot(before[i][0] - m.x, before[i][1] - m.z) <= m.who.speed * dt + 1e-6, id + ' jumped');
      if (m.dist >= m.length - .01) visited.add(id);
      if (visited.has(id) && m.dist <= .01) back.add(id);
    });
  }
  check(visited.size === 6 && back.size === 6, 'Unfinished rounds ' + [...visited] + ' / ' + [...back]);
  check(cycleClearance(3, 3, 1.2, 0, -1.4) < 2, 'Missed a crossing pedestrian');
  check(cycleClearance(3, 3, 1.2, 0, 1.4) === Infinity, 'Braked for retreating pedestrian');
  check(cycleClearance(3, 1.2, 0, 0, 0) === 0, 'No stopping margin for front wheel');

  // A single-file stretch down the lane in front of the tea stall.
  // The player steps into it, stands still, then steps back out.
  const start = {x:player.x, z:player.z};
  const z = nami.home.z+4, x = axis(z);
  const bike = {x,z,h:0,hs:0,bike:true,dir:1,edge:0,next:-1,spread:0,
    o:0,ot:0,lean:0,seed:22,v:3,v0:3,check:0,timer:30,members:[{}]};
  const lane = [{a:crowd.nodes.length,ux:0,uz:-1,len:15,lo:0,hi:0}];
  crowd.nodes.push({x,z});
  try {
    Object.assign(player,{x,z:z-3.4});
    const cells = new Map();
    for(let i=0;i<90;i++) {
      crowdWalk(bike,1/30,lane,cells);
      check(bike.z-player.z>1.50, 'Bicycle wheel reached player');
    }
    check(bike.v<.03 && bike.z<z-1, 'Cyclist did not brake to a stop');
    player.x+=2;
    for(let i=0;i<30;i++) crowdWalk(bike,1/30,lane,cells);
    check(bike.v>1, 'Cyclist did not resume');
  } finally {
    crowd.nodes.pop();
    Object.assign(player,start);
  }

  // Stream out of range and back at four hours. Keep the original objects.
  const home = { x:player.x, z:player.z };
  for (const [hour,shift,seconds,dist] of [[8,'opening',80,nami.path[3].d],
    [10,'trade',135,nami.length], [12,'lunch',70,nami.length], [20,'closing',90,nami.path[2].d]]) {
    player.x += 2000;
    residentPlace(nami, 0, hour, true);
    check(!nami.on, 'Stayed active off screen');
    Object.assign(player, home);
    market.elapsed = seconds;
    residentPlace(nami, 0, hour, true);
    check(nami.on && nami.shift === shift && Math.abs(nami.dist - dist) < .001, 'Wrong return at ' + hour);
    check(saveStreet().marketPhase === seconds, 'Lost schedule during save');
  }
  const door = streetObjects.doors.find(o => Math.hypot(o.x-jun.home.x,o.z-jun.home.z) < .3);
  jun.on = false;
  door.byResident = false;
  door.goal = 0;
  doorStep(door, 1);
  market.elapsed = 240 - jun.who.offset + 105 + (jun.path[1].d + .775) / jun.who.speed;
  residentPlace(jun, 0, 10, true);
  check(door.open === 1 && !doorBlocks(jun.x, jun.z, .21), 'Returned inside a closed door');

  for (const m of staff) {
    m.on = false;
    m.visited = [];
    market.elapsed = 240 - m.who.offset;
    residentPlace(m, 0, 10, true);
    check(crowdFurl(m,-1) === 1, 'Open umbrella indoors');
    const u = m.home;
    Object.assign(player, { x:m.x-u.s*1.16, z:m.z+u.c*1.16, yaw:Math.atan2(u.s,u.c), pitch:-.15 });
    placeCamera();
    check(streetTarget()?.person === m && useStreet() && market.talking === m, 'Could not talk to ' + m.who.name);
    check($('speech').textContent === m.who.hello && heardMarket(m,'met'), 'Missing first greeting');
    cancelStreet();
    check(!market.talking && residentLine(m)[0] !== m.who.hello, 'Greeting did not change');
  }
  for (const [tray, action] of [[teaTrip.home,'Take tea to fan stall'],[teaTrip.destination,'Deliver tea']]) {
    Object.assign(player, { x:tray.x-tray.s*1.15,z:tray.z+tray.c*1.15,yaw:Math.atan2(tray.s,tray.c),pitch:-.48 });
    placeCamera();
    check(streetTarget()?.action === action && useStreet(), 'Unable to ' + action);
    streetStep(1);
    if(tray===teaTrip.home) window.checkLiveWeather();
  }
  for (const m of staff) m.visited = [];
  recallMarket();
  check(heardMarket(nami,'pickup') && !heardMarket(nami,'delivery'), 'Tea seller memory leak');
  check(!heardMarket(isao,'pickup') && heardMarket(isao,'delivery'), 'Fan maker missed delivery');
  check(residentLine(isao)[0].startsWith('Thank you'), 'Missing thanks');
  localStorage.setItem(marketSave, JSON.stringify({version:1, notes:{isao:[['delivery',Date.now()-5],['invalid',Date.now()+9000]]}}));
  recallMarket();
  check(!isao.visited.length && !residentLine(isao)[0].startsWith('Thank you'), 'Expired memory used');
  for(let i=0;i<40;i++) rememberMarket(isao,'met');
  check(isao.visited.length === 1, 'Repeated greetings grew memory');
  localStorage.setItem(marketSave, 'broken');
  recallMarket();
  return 'Six completed routes, four shifts, sliding door, cycling clearance, dialogue and witnessed tea delivery passed';
};
