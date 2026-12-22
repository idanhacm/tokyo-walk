function marker(i) {
  const [dx, dz] = markerOffsets[i] || [0, 0];
  return [px(stops[i][2]) + dx, pz(stops[i][3]) + dz];
}
let mapImage,
  keys = new Set(),
  rideTaps = new Set(),
  stick = [0, 0],
  drag = null,
  bob = 0,
  stride = 0,
  clock = 0,
  drewLastTick = false,
  spotHash = '', // the spot link the walker was last placed by
  lastX,
  lastZ,
  hintTimer,
  guide = null;
const overlay = $('overlay'),
  view = $('view'),
  locked = () => document.pointerLockElement === view;
// Life (people, traffic and trees in the wind; see lifeTime in src/engine.js)
// wakes when you walk, look around, travel or close a menu, and sleeps two
// minutes after the last of these, while a menu is open and with "Moving
// people and traffic" off, so a view left alone still ends up drawing
// nothing. While the view itself rests, life draws at most 30 frames a
// second, and only on a device that draws a frame within 50 ms: a slower one
// moves life in the frames it draws anyway, rather than spend every frame it
// can draw on people walking past a view that does not move.
const LIFE_REST = 120000,
  life = { stirred: -Infinity, last: 0, x: NaN, z: NaN, pace: 0 };
// Advances life in a tick; true when a mover moved something in view. since
// is the time from the last tick, which drew a frame when drew is true.
function lifeStep(now, moved, since, drew) {
  const l = life;
  // The interval between frames drawn back to back: up at once, down slowly.
  if (drew) l.pace = !l.pace || since > l.pace ? since : l.pace * 0.9 + since * 0.1;
  if (moved || player.x !== l.x || player.z !== l.z) l.stirred = now;
  l.x = player.x;
  l.z = player.z;
  if (!look.life || !overlay.hidden || now - l.stirred > LIFE_REST || !lifeMovers.length) {
    l.last = now;
    return false;
  }
  if (!moved && !dirty && (!l.pace || l.pace > 50 || now - l.last < 1000 / 30 - 4)) return false;
  const dt = clamp((now - l.last) / 1000, 0, 0.25);
  l.last = now;
  lifeTime.value += dt;
  let busy = false;
  for (const m of lifeMovers) if (m.move(dt, lifeTime.value)) busy = true;
  return busy;
}
const px = (x) => (x + mapFrame[0]) / mapFrame[2],
  pz = (z) => (z + mapFrame[1]) / mapFrame[2];
function path(c, p) {
  c.beginPath();
  for (let i = 0; i < p.length; i += 2) c.lineTo(px(p[i]), pz(p[i + 1]));
}
function makeMap() {
  mapImage = document.createElement('canvas');
  mapImage.width = mapImage.height = 3600;
  let c = mapImage.getContext('2d');
  c.scale(3, 3);
  path(c, data.border);
  c.fillStyle = '#343f43';
  c.fill();
  c.save();
  c.clip();
  c.fillStyle = '#3d6450';
  for (let [x, z, w, h] of parks) {
    c.beginPath();
    c.ellipse(px(x), pz(z), w / mapFrame[2], h / mapFrame[2], 0, 0, PI * 2);
    c.fill();
  }
  for (let rings of data.water) {
    rings.forEach((r, i) => {
      path(c, r);
      c.fillStyle = i ? '#52635c' : '#337090';
      c.fill();
    });
  }
  c.fillStyle = '#202c31';
  for (let [k, ...p] of data.buildings) {
    path(c, p);
    c.fill();
  }
  c.lineCap = 'round';
  for (let [k, ...p] of data.roads) {
    path(c, p);
    c.strokeStyle = k > 2 ? '#d4c9ad' : '#87908a';
    c.lineWidth = widths[k] / mapFrame[2];
    c.stroke();
  }
  c.strokeStyle = '#a39786';
  c.lineWidth = 1;
  for (let p of data.rail) {
    path(c, p);
    c.stroke();
  }
  c.restore();
  path(c, data.border);
  c.closePath();
  c.strokeStyle = '#dde9df';
  c.lineWidth = 2;
  c.stroke();
}
function arrow(c, x, y, r) {
  c.save();
  c.translate(x, y);
  c.rotate(player.yaw);
  c.scale(r, r);
  c.beginPath();
  c.moveTo(0, -24);
  c.lineTo(-15, 17);
  c.lineTo(0, 10);
  c.lineTo(15, 17);
  c.closePath();
  c.strokeStyle = '#18212a';
  c.lineWidth = 6;
  c.stroke();
  c.fillStyle = '#ffca62';
  c.fill();
  c.restore();
}
function bigMap() {
  const c = $('big').getContext('2d');
  c.clearRect(0, 0, 1200, 1200);
  c.drawImage(mapImage, 0, 0, 1200, 1200);
  c.font = 'bold 25px Arial';
  c.textAlign = 'center';
  c.fillStyle = '#c4d8d8';
  c.fillText('N ↑', 1120, 70);
  stops.forEach((stop, i) => {
    const [name, area, x, z] = stop,
      [u, v] = marker(i);
    if (markerOffsets[i]) {
      c.strokeStyle = '#ffca79';
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(px(x), pz(z));
      c.lineTo(u, v);
      c.stroke();
    }
    if (stop === guide) {
      // Ring the stop you are walking to.
      c.beginPath();
      c.arc(u, v, 32, 0, PI * 2);
      c.strokeStyle = '#ff8f5c';
      c.lineWidth = 8;
      c.stroke();
    }
    c.beginPath();
    c.arc(u, v, 22, 0, PI * 2);
    c.fillStyle = stop === guide ? '#ff8f5c' : '#ffbf64';
    c.fill();
    c.strokeStyle = '#17242e';
    c.lineWidth = 4;
    c.stroke();
    c.fillStyle = '#13232b';
    c.fillText(i + 1, u, v + 9);
  });
  if (guide && !stops.includes(guide)) {
    c.beginPath();
    c.arc(px(guide[2]), pz(guide[3]), 16, 0, PI * 2);
    c.fillStyle = '#ff8f5c';
    c.fill();
    c.strokeStyle = '#fff';
    c.lineWidth = 5;
    c.stroke();
  }
  arrow(c, px(player.x), pz(player.z), 1.12);
}
function hud() {
  // A nearby visitor's directions never replace a map pin or saved route.
  const visitor=typeof benchGuide==='function' && benchGuide();
  const destination=guide || (typeof liftGuide==='function' && liftGuide()) || visitor || (typeof houseTeaGuide==='function' && houseTeaGuide()) ||
    (typeof folioGuide==='function' && folioGuide());
  const markerGuide=(typeof photoGuide==='function' && photoGuide()) || destination;
  const { x, z, yaw } = player,
    c = $('mini').getContext('2d');
  c.fillStyle = '#13242e';
  c.fillRect(0, 0, 360, 360);
  c.drawImage(mapImage, px(x) * 3 - 69, pz(z) * 3 - 69, 138, 138, 0, 0, 360, 360);
  if (markerGuide) {
    // Mark the guided stop on the north-up minimap, pinned to the rim when
    // it lies beyond the visible area.
    const k = (3 * 360) / 138,
      gx = (px(markerGuide[2]) - px(x)) * k,
      gz = (pz(markerGuide[3]) - pz(z)) * k,
      far = Math.hypot(gx, gz),
      r = far > 160 ? 160 / far : 1;
    c.beginPath();
    c.arc(180 + gx * r, 180 + gz * r, 13, 0, 2 * PI);
    c.fillStyle = '#ff8f5c';
    c.fill();
    c.lineWidth = 4;
    c.strokeStyle = '#fff';
    c.stroke();
  }
  arrow(c, 180, 180, 1.76);
  const d = (yaw * 180) / PI,
    ctx = $('compass').getContext('2d');
  ctx.clearRect(0, 0, 612, 100);
  ctx.font = 'bold 23px Arial';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff';
  ctx.fillRect(10, 58, 592, 1);
  for (let i = Math.floor(d / 11.25) - 8; i <= d / 11.25 + 8; i++) {
    let X = 306 + (i * 11.25 - d) * 2.97;
    ctx.fillRect(X - 1, 58 - (i % 4 ? 8 : 15), 2, i % 4 ? 9 : 20);
    if (i % 4 === 0 && X > 15 && X < 597)
      ctx.fillText(['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][(((i / 4) % 8) + 8) % 8], X, 34);
  }
  if (markerGuide) {
    // Bearing to the guided stop, clockwise from north (z points south).
    const b = (Math.atan2(markerGuide[2] - x, -(markerGuide[3] - z)) * 180) / PI,
      off = ((((b - d) % 360) + 540) % 360) - 180,
      gx = 306 + clamp(off, -98, 98) * 2.97;
    ctx.fillStyle = '#ff8f5c';
    ctx.beginPath();
    if (Math.abs(off) <= 98) {
      ctx.moveTo(gx, 40);
      ctx.lineTo(gx + 8, 49);
      ctx.lineTo(gx, 58);
      ctx.lineTo(gx - 8, 49);
    } else {
      const s = Math.sign(off);
      ctx.moveTo(gx + s * 6, 49);
      ctx.lineTo(gx - s * 6, 40);
      ctx.lineTo(gx - s * 6, 58);
    }
    ctx.fill();
  }
  ctx.fillStyle = '#ffcb6c';
  ctx.beginPath();
  ctx.moveTo(306, 64);
  ctx.lineTo(297, 79);
  ctx.lineTo(315, 79);
  ctx.fill();
  let nearest = Infinity,
    stop;
  for (let s of stops) {
    let n = Math.hypot(s[2] - x, s[3] - z);
    if (n < nearest) {
      nearest = n;
      stop = s;
    }
  }
  const override = (typeof ramen==='object' && (ramen.active?.label || ramen.sign)) || localStop(x, z);
  if (override) {
    stop = override;
    nearest = 0;
  }
  // Count a stop as visited once you stand within 35 m of it.
  const index = stops.indexOf(stop);
  if (nearest < 35 && index >= 0 && !visited.has(index)) {
    visited.add(index);
    try {
      localStorage.setItem(visitedKey, JSON.stringify([...visited]));
    } catch {}
  }
  const place = nearest < 175 ? stop[0] : ward.name + ' Ward';
  const title = document.querySelector('h1');
  if (title.textContent !== place) {
    title.textContent = place;
    // Screen readers hear each new place once, not every frame.
    $('announce').textContent = place + ', ' + (nearest < 175 ? stop[1] : ward.japanese);
  }
  $('street').textContent = nearest < 175 ? stop[1] : 'Tokyo · ' + ward.japanese;
  if (destination && destination!==guide) {
    const left=Math.hypot(destination[2]-x,destination[3]-z);
    $('street').textContent=destination[0]+' · '+Math.round(left)+' m';
  } else if (destination) {
    const left = Math.hypot(destination[2] - x, destination[3] - z);
    const delivery = typeof teaGuiding === 'function' && teaGuiding();
    if ((delivery && left < 3) || (guide.marketTrail && left < 1.8)) $('street').textContent = destination[0] + ' · ' + destination[1];
    else if (!delivery && !guide.marketTrail && left < 15) {
      hint('You reached ' + (stops.includes(guide) ? destination[0] : 'the map pin'));
      guide = null;
    } else $('street').textContent = destination[0] + ' · ' + (delivery || guide.marketTrail ? Math.round(left) + ' m' : left < 1000 ? Math.round(left / 10) * 10 + ' m' : (left / 1000).toFixed(1) + ' km');
  }
}
// Puts the camera at the player's eye.
function placeCamera() {
  if(typeof followView==='object')followView.shown=false;
  if(typeof flight==='object' && flight.run){
    craneCamera(flight.run);
    if(typeof crowd==='object' && crowd.ready && crowd.local)crowdLists();
    return;
  }
  const { x, z, yaw, pitch } = player;
  camera.position.set(x, 1.664 + bob, z);
  camera.rotation.set(pitch, -yaw, 0, 'YXZ');
  if (typeof sprint !== 'undefined' && sprint.active) sprintCamera();
  else if(typeof impact==='object' && impact.active){
    sampleView();
    impactCamera();
  } else if (typeof streetCamera === 'function') streetCamera();
  if(typeof followCamera==='function')followCamera();
  if(typeof crowd==='object' && crowd.ready && crowd.local)crowdLists();
}
// Save the current view as a PNG named after the ward, the nearest stop and
// the local time. The frame is rendered and read in the same task, so the
// drawing buffer is still intact without preserveDrawingBuffer.
function photo() {
  if (typeof shootPostcard==='function' && shootPostcard()) return;
  placeCamera();
  if (typeof reflectGlass === 'function') reflectGlass(performance.now());
  renderView();
  const show=typeof riverFan==='object' && riverFan.show;
  let url;
  try {
    url=(show?riverCard(renderer.domElement,show):renderer.domElement).toDataURL('image/png');
    if(!url.startsWith('data:image/png'))throw Error();
  } catch {
    return hint('The photo could not be saved. Try a smaller window.');
  }
  if(show)streetSound('shutter',0,.6);
  const place = show?'Sumida River':document.querySelector('h1').textContent,
    slug = (t) =>
      t
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, ''),
    d = new Date(),
    two = (n) => String(n).padStart(2, '0'),
    stamp = d.getFullYear() + two(d.getMonth() + 1) + two(d.getDate()) + '-' + two(d.getHours()) + two(d.getMinutes()),
    a = document.createElement('a');
  a.href = url;
  const where = slug(place).startsWith(slug(ward.name)) ? slug(place) : slug(ward.name) + '-' + slug(place);
  a.download = 'tokyo-walk-' + where + '-' + stamp + '.png';
  document.body.append(a);
  a.click();
  a.remove();
  hint((show?'Postcard saved · ':'Photo saved · ') + place);
  return a.download;
}
function hint(text,duration=2200) {
  clearTimeout(hintTimer);
  $('hint').textContent = text;
  $('hint').hidden = false;
  hintTimer = setTimeout(() => ($('hint').hidden = true), duration);
}
// Read-only objects a ward can register with inspectable() from landmarks().
// Each has a position, the outward normal of its readable face, a range in
// metres, a short label and a title and text for the panel.
const inspectables = [];
let inspectTarget = null;
function inspectable(item) {
  const n = Math.hypot(item.nx, item.nz) || 1;
  inspectables.push({ range: 3.5, ...item, nx: item.nx / n, nz: item.nz / n });
}
// The prompt appears only in range, in front of the readable face and while
// looking within about 35 degrees of the object.
function nearInspectable() {
  if (!overlay.hidden) return null;
  const { x, z, yaw } = player,
    fx = Math.sin(yaw),
    fz = -Math.cos(yaw);
  let best = null,
    bestDistance = Infinity;
  for (const it of inspectables) {
    const dx = it.x - x,
      dz = it.z - z,
      d = Math.hypot(dx, dz);
    if (it.album) {
      if (player.pitch<.015 || player.pitch>.8) continue;
      const room=marketSite(x,z);
      if(room?.side!==-1 || room.bay!==9 || room.depth<.1) continue;
    }
    if (it.label==='kettle' && player.pitch>=.015) continue;
    if (d > it.range || d < 0.2 || d >= bestDistance) continue;
    if (-(dx * it.nx + dz * it.nz) < 0.3 * d) continue;
    if (dx * fx + dz * fz < 0.82 * d) continue;
    best = it;
    bestDistance = d;
  }
  return best;
}
function promptInspect(target) {
  if (target === inspectTarget) return;
  inspectTarget = target;
  $('inspectBtn').hidden = !target;
  if (target) $('inspectBtn').lastChild.textContent = 'Inspect ' + target.label;
}
function inspect() {
  if (typeof sprint !== 'undefined' && sprint.active) {
    if (sprint.run.free) bikeBell();
    return;
  }
  if (overlay.hidden && typeof useStreet === 'function' && useStreet()) return;
  if(!inspectTarget && typeof craneAtGate==='function' && craneAtGate())return craneStart();
  if (!inspectTarget) return;
  const target = inspectTarget;
  if (target.album) {
    photoAlbum();
    if(photoCount() || catCount()) previewSheet();
    return;
  }
  menu('inspect');
  $('panelTitle').textContent = target.title;
  $('inspectText').textContent = target.text;
  $('inspectClose').focus();
}
function reset() {
  promptInspect(null);
  keys.clear();rideTaps.clear();
  drag = null;
  stick = [0, 0];
  $('pad').firstChild.style.transform = '';
  clock = 0;
}
function menu(name) {
  if(typeof birdLens==='function') birdLens(false);
  if(name && !['map','help'].includes(name) && typeof impact==='object' && impact.active)impactMode(false);
  if(typeof fanClose==='function') fanClose();
  $('lesson').hidden=name!=='fan';
  if(typeof closePrintReview==='function') closePrintReview();
  if (typeof endConversation==='function') endConversation();
  reset();
  overlay.hidden = !name;
  $('streetActions').hidden = $('useObject').hidden = true;
  dirty = true;
  if (!name) {
    view.focus();
    dirty = true;
    life.stirred = performance.now();
    return;
  }
  if (locked()) document.exitPointerLock();
  $('panelTitle').textContent = { map: ward.name + ' Ward', together: 'Walk together' }[name] || 'How to walk';
  $('album').hidden = name !== 'album';
  $('teaJournal').hidden = name !== 'tea';
  $('mapLayout').hidden = name !== 'map';
  $('help').hidden = name !== 'help';
  if (name === 'help') {
    if(typeof birdAlbum==='function') birdAlbum();
    showWalked();
    $('resetProgress').textContent = 'Reset';
  }
  $('inspect').hidden = name !== 'inspect';
  $('together').hidden = name !== 'together';
  if (name === 'map') {
    if(typeof streetRiding==='function') {
      $('bikeMap').hidden=sprint.active && !streetRiding();
      $('bikeMap').textContent=streetRiding()?'Dismount':'Cycle from here';
    }
    if(typeof houseTea==='object') $('homeMap').textContent=houseTea.route?'Return to host':'Open home';
    if(typeof marketMap==='function') marketMap();
    if(typeof printMap==='function') printMap();
    $('stopSearch').value = '';
    $('stopSearch').oninput?.();
    $('shareNote').textContent = 'Anyone who opens the link starts where you stand.';
    $('destinations')
      .querySelectorAll('button')
      .forEach((b, i) => {
        b.classList.toggle('guiding', stops[i] === guide);
        b.classList.toggle('visited', visited.has(i));
        // Straight-line distance from where you stand.
        const d = Math.hypot(stops[i][2] - player.x, stops[i][3] - player.z);
        b.querySelector('.dist').textContent = ' · ' + (d < 1000 ? Math.round(d / 10) * 10 + ' m' : (d / 1000).toFixed(1) + ' km');
      });
    if (guide) $('guideMe').checked = true;
    bigMap();
  }
  $('closeBtn').focus();
}
function safe(x, z, limit = 50) {
  if (clear(x, z)) return [x, z];
  for (let i = 0.5; i <= limit; i += 0.5)
    for (let j = 0; j < 32; j++) {
      const a = x + i * Math.cos((j * PI) / 16),
        b = z + i * Math.sin((j * PI) / 16);
      if (clear(a, b)) return [a, b];
    }
}
// Guide mode marks a stop on the compass and counts down the distance
// instead of jumping there. Choosing the same stop again, or R, clears it.
function setGuide(s) {
  if (typeof sprintEnd === 'function' && !sprint.run?.free) sprintEnd();
  if (typeof photoStop==='function') photoStop();
  guide = guide === s ? null : s;
  menu();
  hint(guide ? (typeof streetRiding==='function' && streetRiding() ? 'Ride to ' : 'Walk to ') + (stops.includes(s) || s.marketTrail ? s[0] : 'the map pin') + '. Follow the orange mark on the compass' : 'Guide cleared');
}
function travel(stop) {
  for (const _ of journey(stop));
}
// travel() in pieces. The loader pauses at each yield while it builds the
// first city around the starting spot.
function* journey([name, area, x, z, yaw, pitch], snapshot) {
  if(typeof flight==='object' && flight.run)craneExit(false,false);
  if(typeof riverEnd==='function') riverEnd(false);
  if (typeof photoStop==='function') photoStop();
  if (typeof sprintEnd === 'function') sprintEnd();
  if(snapshot && typeof restoreDoors==='function') restoreDoors(snapshot);
  const p = safe(x, z);
  if (!p) return;
  Object.assign(player, { x: p[0], z: p[1], yaw, pitch });
  if (typeof cancelStreet === 'function' && !(typeof impact==='object' && impact.active)) cancelStreet(true,true);
  if(snapshot && typeof restoreDoors==='function') restoreDoors(snapshot);
  bob = stride = 0;
  if (typeof resetWaterTrail==='function') resetWaterTrail();
  menu();
  cityStop();
  yield* cityWork(true);
  const adjusted = safe(...p) || p;
  player.x = lastX = adjusted[0];
  player.z = lastZ = adjusted[1];
  dirty = true;
}
// Look preferences apply to mouse, touch, arrow keys and gamepad alike.
const remappable = { W: 'Forward', A: 'Left', S: 'Back', D: 'Right', E: 'Use', Q: 'Inspect item', X: 'Drop', T: 'Delivery',
  ...(typeof sprintStart === 'function' ? { B: 'Race', V: 'Free ride' } : {}),
  ...(typeof switchView === 'function' ? { Y: 'Camera' } : {}),
  ...(typeof fanOpen === 'function' ? { L: 'River lights' } : {}),
  ...(typeof photoAlbum === 'function' ? { I: 'Photo album' } : {}) };
const letterKeys = 'ABDEIKLOQSTUVWXYZ';
function validKeys(input) {
  const map = {};
  for (const action of Object.keys(remappable)) {
    // Preserve custom controls when introducing an action. Keep keys
    // reserved by an existing entry, even if it comes later in the list.
    const free=k=>!Object.values(map).includes(k) && !Object.values(input||{}).includes(k);
    const letter = (action==='B' || action==='V' || action==='I' || action==='L' || action==='Y') && !input?.[action]
      ? free(action) ? action : [...letterKeys].find(free)
      : input?.[action];
    if (typeof letter !== 'string' || letter.length !== 1 || !letterKeys.includes(letter) ||
        Object.values(map).includes(letter)) return {};
    map[action] = letter;
  }
  return map;
}
function walkKey(code) {
  if (!code.startsWith('Key') || !look.bindings?.W) return code;
  for (const action in look.bindings) if (look.bindings[action] === code.slice(3)) return 'Key' + action;
  return remappable[code.slice(3)] ? '' : code;
}
const lookKey = 'tokyo-walk:look';
// Head bob starts off when the system asks for reduced motion. Rich effects
// (bloom and grading, src/post.js), the 60 fps limit and moving people and
// traffic start on.
let look = { quality: 'balanced', speed: 1, invert: false, bob: !reduced, clock: false, rich: true, cap: true, life: true };
try {
  const saved = JSON.parse(localStorage.getItem(lookKey));
  if (saved && Number.isFinite(saved.speed)) look = {
      speed: clamp(saved.speed, 0.4, 2.5),
      invert: !!saved.invert,
      bob: typeof saved.bob === 'boolean' ? saved.bob : !reduced,
      clock: !!saved.clock,
      stats: !!saved.stats,
      quality: ['speed', 'high'].includes(saved.quality) ? saved.quality : 'balanced',
      rich: saved.rich !== false,
      cap: saved.cap !== false,
      life: saved.life !== false,
      voices: saved.voices === true,
      bindings: validKeys(saved.bindings),
      fov: Number.isFinite(saved.fov) ? clamp(saved.fov, -12, 18) : 0,
      large: saved.large === true,
      captions: saved.captions === true,
      reduced: typeof saved.reduced === 'boolean' ? saved.reduced : reduced,
    };
} catch {}
reduced = look.reduced ?? reduced;
function bindLook() {
  const speed = $('lookSpeed'),
    invert = $('invertY'),
    bobBox = $('headBob'),
    clockBox = $('lightClock'),
    statsBox = $('showStats'),
    qualityBox = $('graphicsQuality'),
    richBox = $('richEffects'),
    capBox = $('frameCap'),
    lifeBox = $('movingLife'),
    voicesBox = $('marketVoices'),
    show = () => ($('lookSpeedOut').textContent = look.speed.toFixed(1) + '×');
  const motion = $('lessMotion'), large = $('largeText'), captions = $('soundText'), fov = $('fieldView');
  const bindings = Object.fromEntries(Object.keys(remappable).map((a) => [a, look.bindings?.[a] || a]));
  const selectors = {};
  const prompts = [...document.querySelectorAll('kbd')].map(k => [k, k.textContent]);
  function refreshKeys() {
    keys.clear();rideTaps.clear();
    for (const a in selectors) selectors[a].value = bindings[a];
    for (const [k, a] of prompts) if (bindings[a]) k.textContent = bindings[a];
  }
  for (const [a, label] of Object.entries(remappable)) {
    const row = document.createElement('label'), select = document.createElement('select');
    selectors[a] = select;
    for (const letter of letterKeys) select.add(new Option(letter, letter));
    row.append(label, select);
    $('keyPrefs').append(row);
    select.onchange = () => {
      const other = Object.keys(bindings).find(k => bindings[k] === select.value);
      if (other) bindings[other] = bindings[a];
      bindings[a] = select.value;
      refreshKeys();
      save();
    };
  }
  $('restoreKeys').onclick = () => {
    for (const a in bindings) bindings[a] = a;
    refreshKeys();
    save();
  };
  refreshKeys();
  motion.checked = reduced;
  large.checked = !!look.large;
  captions.checked = !!look.captions;
  fov.value = look.fov || 0;
  document.body.classList.toggle('larger', large.checked);
  bobBox.disabled = reduced;
  speed.value = look.speed;
  invert.checked = look.invert;
  bobBox.checked = look.bob;
  clockBox.checked = look.clock;
  statsBox.checked = look.stats;
  qualityBox.value = look.quality;
  richBox.checked = look.rich;
  capBox.checked = look.cap;
  lifeBox.checked = look.life;
  voicesBox.checked = !!look.voices;
  voicesBox.disabled = !window.speechSynthesis;
  $('stats').hidden = !look.stats;
  show();
  const save = () => {
    const rich = look.rich, previousQuality = look.quality, previousFov = look.fov || 0;
    reduced = motion.checked;
    bobBox.disabled = reduced;
    if (reduced) bob = 0;
    document.body.classList.toggle('larger', large.checked);
    if (!captions.checked) $('soundCaption').hidden = true;
    look = {
      bindings, reduced, large: large.checked, captions: captions.checked, fov: +fov.value,
      speed: +speed.value,
      invert: invert.checked,
      bob: bobBox.checked,
      clock: clockBox.checked,
      stats: statsBox.checked,
      quality: qualityBox.value,
      rich: richBox.checked,
      cap: capBox.checked,
      life: lifeBox.checked,
      voices: voicesBox.checked,
    };
    $('stats').hidden = !look.stats;
    // The practical lights burn brighter with the effects on.
    if (rich !== look.rich || previousQuality !== look.quality) setLight(mode);
    if (previousQuality !== look.quality) postRelease();
    if (previousFov !== look.fov || previousQuality !== look.quality) fit();
    dirty = true;
    show();
    followClock();
    try {
      localStorage.setItem(lookKey, JSON.stringify(look));
    } catch {}
  };
  qualityBox.onchange = speed.oninput = invert.onchange = bobBox.onchange = clockBox.onchange = statsBox.onchange = richBox.onchange = capBox.onchange =
    motion.onchange = large.onchange = captions.onchange = fov.oninput = voicesBox.onchange = lifeBox.onchange = save;
  if (typeof reflectGlass === 'function' && Number(ward.code) === 13106) {
    $('reflectionStops').hidden = false;
    const visit = (stop) => {
      travel(stop);
      hint(look.rich ? 'Step sideways to follow the reflections' : 'Turn on Rich effects in Controls for live reflections');
    };
    $('visitChimes').onclick = visitChimes;
    $('visitGrill').onclick = visitGrill;
    $('browseShop').onclick = browseShop;
    $('windowStreet').onclick = () => visit(['Kaminarimon windows', '', -16, -12, 1.98, .36]);
    $('windowShop').onclick = () => visit(['Nakamise glass doors', '', -9.6954, -209.5258, 2.6468, -.12]);
  }
}
// Optional frame time readout for checking smoothness on a real device. The
// game draws only when something changes, so it shows the median interval
// between drawn frames over the last two seconds, or "Still" when idle, with
// the draw calls and triangles of the last frame.
const frameStats = { t: [], shown: 0, calls: 0, tris: 0 };
function showFrameStats(now, drew) {
  if (!look.stats) return;
  const s = frameStats;
  if (drew) {
    s.t.push(now);
    s.calls = renderer.info.render.calls;
    s.tris = renderer.info.render.triangles;
  }
  while (s.t.length && now - s.t[0] > 2000) s.t.shift();
  if (now - s.shown < 500) return;
  s.shown = now;
  const gaps = s.t
    .slice(1)
    .map((v, i) => v - s.t[i])
    .sort((a, b) => a - b);
  const shape = s.calls + ' draws · ' + Math.round(s.tris / 1000) + 'k triangles';
  $('stats').textContent = gaps.length
    ? Math.round(gaps[gaps.length >> 1]) + ' ms a frame (' + Math.round(1000 / gaps[gaps.length >> 1]) + ' fps) · ' + shape
    : 'Still · ' + shape;
}
// With "Light follows my clock", daylight runs 07:00-16:59, golden hour
// 17:00-18:59 and 05:00-06:59, and night the rest, in the player's time zone.
function clockMode(hour = new Date().getHours()) {
  return hour >= 7 && hour < 17 ? 0 : (hour >= 17 && hour < 19) || (hour >= 5 && hour < 7) ? 1 : 2;
}
function followClock() {
  if (!look.clock || clockMode() === mode || (typeof riverFan==='object' && riverFan.show)) return;
  setLight(clockMode());
  dirty = true;
}
function turn(dx, dy, speed) {
  speed *= look.speed;
  if(typeof fieldBook!=='undefined' && fieldBook.raised) speed/=camera.zoom;
  if (typeof samples === 'object' && samples.held) {
    samples.held.angle += dx * speed * 2.5;
    samples.held.tilt = clamp(samples.held.tilt + dy * speed * 1.4, -.86, .84);
    dirty=true;
    return;
  }
  const held = typeof streetObjects === 'undefined' ? null : streetObjects.drink || (typeof teaTrip !== 'undefined' && teaTrip.item);
  if (held?.inspect && !(typeof impact==='object' && impact.active)) {
    const d = held;
    const limit=d.owner==='held'?1.94:.54;
    d.angle = clamp(d.angle + dx * speed, -limit, limit);
    dirty = true;
    return;
  }
  if (look.invert) dy = -dy;
  turnedSinceTick=true;
  if (typeof sprint !== 'undefined' && sprint.active) {
    sprint.run.hold=.55;
    sprint.run.look=clamp(sprint.run.look+dx*speed,-1.24,1.24);
    player.yaw=(sprint.run.free?sprint.run.heading:sprint.heading)+sprint.run.look;
  } else player.yaw += dx * speed;
  player.pitch = clamp(player.pitch - dy * speed, -1.45, 1.46);
  dirty = true;
}
function light() {
  setLight((mode + 1) % 3);
  // Choosing a light by hand stops it following the clock.
  const following = look.clock;
  if (following) {
    $('lightClock').checked = false;
    $('lightClock').onchange();
  }
  hint(['Daylight', 'Golden hour', 'Night'][mode] + (following ? '. Light no longer follows your clock' : ''));
}
function bind() {
  if(typeof bindImpact==='function')bindImpact();
  if(typeof bindRiver==='function') bindRiver();
  if (typeof bindPhotos==='function') bindPhotos();
  if (typeof bindSprint === 'function') bindSprint();
  if (typeof bindBike === 'function') bindBike();
  if(typeof switchView==='function'){
    $('viewSwitch').onclick=switchView;
    $('carMap').onclick=()=>kerbVisit('car');
    $('cycleMap').onclick=()=>kerbVisit('borrow');
    $('homeMap').onclick=()=>visitHome();
    if(typeof ramenVisit==='function')$('ramenMap').onclick=ramenVisit;
  }
  if (typeof bindTea === 'function') bindTea();
  if(typeof bindCranes==='function')bindCranes();
  if (typeof weatherAt === 'function') {
    const pick = $('weatherPick'), apply = $('weatherApply');
    const url = new URL(location.href);
    $('weatherChoice').hidden = false;
    pick.value = weather.choice ?? url.searchParams.get('weather') ?? '';
    if (pick.selectedIndex < 0) pick.value = '';
    let previous = pick.value;
    pick.onchange = () => { apply.disabled = pick.value === (weather.choice ?? previous); };
    apply.onclick = () => {
      changeWeather(pick.value);
      previous = pick.value;
      apply.disabled = true;
      // Do not navigate, even if file: history changes are disallowed.
      try {
        const next = new URL(location.href);
        if (pick.value) next.searchParams.set('weather', pick.value);
        else next.searchParams.delete('weather');
        history.replaceState(history.state, '', next.href);
      } catch {}
      menu(null);
      hint(pick.options[pick.selectedIndex].textContent);
    };
  }
  if (typeof bindStreetAudio === 'function') bindStreetAudio();
  if (typeof examineDrink === 'function') $('examineDrink').onclick = () => {
    examineDrink();
    view.focus();
  };
  if (typeof dropCarried === 'function') $('dropItem').onclick = () => {
    dropCarried();
    view.focus();
  };
  if (typeof cancelStreet === 'function') $('cancelCarry').onclick = () => {
    if (typeof teaTrip !== 'undefined' && teaTrip.item?.owner === 'held') cancelStreet();
    view.focus();
  };
  if (typeof useStreet === 'function') $('useObject').onclick = () => {
    useStreet();
    if (overlay.hidden) view.focus();
  };
  $('creditsBtn').onclick = seeCredits;
  $('shareBtn').onclick = shareSpot;
  // Guide to the closest stop not yet visited, as the crow flies.
  $('nextStopBtn').onclick = () => {
    const next = stops
      .filter((s, i) => !visited.has(i))
      .sort((a, b) => Math.hypot(a[2] - player.x, a[3] - player.z) - Math.hypot(b[2] - player.x, b[3] - player.z))[0];
    if (!next) return void hint('You have visited every stop in ' + ward.name);
    guide = null;
    setGuide(next);
  };
  // Reset the walked distance and visited stops; the first press asks to confirm.
  $('resetProgress').onclick = () => {
    const button = $('resetProgress');
    if (button.textContent === 'Reset') return void (button.textContent = 'Press again to reset');
    walked = 0;
    visited.clear();
    try {
      localStorage.removeItem(walkedKey);
      localStorage.removeItem(visitedKey);
    } catch {}
    button.textContent = 'Reset';
    showWalked();
  };
  // Unticking the guide box while guiding stops the guide.
  $('guideMe').onchange = () => {
    if ($('guideMe').checked || !guide) return;
    guide = null;
    $('destinations')
      .querySelectorAll('button.guiding')
      .forEach((b) => b.classList.remove('guiding'));
    bigMap();
    dirty = true;
    hint('Guide cleared');
  };
  bindLook();
  stops.forEach((s, i) => {
    let button = document.createElement('button');
    button.innerHTML =
      '<span class="number">' + (i + 1) + '</span><span>' + s[0] + '<small>' + s[1] + '<span class="dist"></span></small></span>';
    button.onclick = () => ($('guideMe').checked ? setGuide(s) : travel(s));
    $('destinations').append(button);
  });
  // Filter stops by name or area; Enter travels to the first match and the
  // up and down arrows move between the listed stops.
  const search = $('stopSearch'),
    listed = () => [...$('destinations').querySelectorAll('button')].filter((b) => !b.hidden);
  const fold = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  search.oninput = () => {
    const q = fold(search.value.trim());
    $('destinations')
      .querySelectorAll('button')
      .forEach((b) => (b.hidden = !!q && !fold(b.textContent.replace(b.querySelector('.dist').textContent, '')).includes(q)));
  };
  search.onkeydown = (e) => {
    if (e.key === 'Enter') listed()[0]?.click();
    if (e.key === 'ArrowDown') {
      listed()[0]?.focus();
      e.preventDefault();
    }
  };
  $('destinations').addEventListener('keydown', (e) => {
    if (e.target.tagName !== 'BUTTON' || !/^Arrow(Up|Down)$/.test(e.key)) return;
    const list = listed(),
      i = list.indexOf(e.target) + (e.key === 'ArrowDown' ? 1 : -1);
    (i < 0 ? search : list[Math.min(i, list.length - 1)]).focus();
    e.preventDefault();
    e.stopPropagation();
  });
  $('big').onclick = (e) => {
    const b = e.target.getBoundingClientRect(),
      x = (((e.clientX - b.left) * 1200) / b.width) * mapFrame[2] - mapFrame[0],
      z = (((e.clientY - b.top) * 1200) / b.height) * mapFrame[2] - mapFrame[1];
    let nearest = stops
      .map((s, i) => [Math.hypot(marker(i)[0] - px(x), marker(i)[1] - pz(z)), s])
      .sort((a, b) => a[0] - b[0])[0];
    const guiding = $('guideMe').checked;
    if (nearest[0] < 26) return guiding ? setGuide(nearest[1]) : travel(nearest[1]);
    if (!inside(x, z, data.border)) return;
    let best = Infinity,
      target;
    for (let [k, ...p] of data.roads)
      edges(p, (a, b, c, d) => {
        const t = clamp(((x - a) * (c - a) + (z - b) * (d - b)) / ((c - a) ** 2 + (d - b) ** 2), 0, 1);
        const u = a + t * (c - a),
          v = b + t * (d - b),
          dist = Math.hypot(x - u, z - v);
        if (dist < best && clear(u, v)) {
          target = [null, null, u, v, Math.atan2(c - a, b - d), 0.035];
          best = dist;
        }
      });
    // With the guide box ticked, a street tap drops a pin to walk to.
    if (target) guiding ? setGuide(['Map pin', '', target[2], target[3]]) : travel(target);
  };
  $('mapBtn').onclick = $('minimap').onclick = () => menu('map');
  $('helpBtn').onclick = () => menu('help');
  $('lightBtn').onclick = light;
  $('photoBtn').onclick = photo;
  $('closeBtn').onclick = $('resume').onclick = $('inspectClose').onclick = () => menu();
  $('inspectBtn').onclick = inspect;
  $('togetherBtn').onclick = () => menu('together');
  $('joinBtn').onclick = joinRoom;
  $('leaveBtn').onclick = leaveRoom;
  overlay.onclick = (e) => {
    if (e.target === overlay) menu();
  };
  addEventListener('keydown', (e) => {
    if (e.metaKey || e.altKey || e.ctrlKey) return;
    if (['INPUT', 'SELECT'].includes(e.target.tagName) && !['Escape', 'Tab'].includes(e.code)) return;
    const k = walkKey(e.code);
    if(typeof impactKey==='function' && impactKey(e,k))return;
    if(typeof craneKey==='function' && craneKey(e,k))return;
    if(typeof riverFan==='object') {
      const note=/^(Digit|Numpad)[1-5]$/.test(k)?Number(k.at(-1))-1:-1;
      if(riverFan.show) {
        if(k==='Tab'||k==='Enter'||k==='Space'&&e.target.tagName==='BUTTON') return;
        e.preventDefault();
        if(e.repeat)return;
        if(note>=0)riverStrike(note);
        else if(k==='Escape'||k==='KeyL')riverEnd(true);
        else if(k==='KeyP')photo();
        else if(k==='KeyR')riverReplay();
        else if(k==='Space')riverPause();
        return;
      }
      if(!e.repeat && overlay.hidden && k==='KeyL') return fanOpen();
      if(!overlay.hidden && !$('lesson').hidden) {
        if(note>=0){e.preventDefault();if(!e.repeat) fanPress(note);return}
        if(/^Arrow/.test(k)){
          e.preventDefault();
          return fanMove(k==='ArrowUp'||k==='ArrowLeft'?-1:1);
        }
        if(k==='KeyL'&&!e.repeat)return menu();
        if(!['Tab','Escape'].includes(k)) return;
      }
    }
    if (k === 'Tab' && !overlay.hidden) {
      const a = [...overlay.querySelectorAll('button,a,input,select')].filter((t) => t.offsetParent && !t.disabled);
      a[(a.indexOf(document.activeElement) + (e.shiftKey ? -1 : 1) + a.length) % a.length].focus();
      e.preventDefault();
      return;
    }
    if (!overlay.hidden && !$('teaJournal').hidden && /^Arrow/.test(k)) {
      e.preventDefault();
      return teaMenuMove(k==='ArrowUp' || k==='ArrowLeft' ? -1 : 1);
    }
    if (!overlay.hidden && !$('album').hidden && /^Arrow/.test(k)) {
      e.preventDefault();
      return photoMenuMove(k==='ArrowUp' || k==='ArrowLeft' ? -1 : 1);
    }
    if (!e.repeat) {
      if (k==='KeyI' && typeof photoAlbum==='function') return overlay.hidden ? photoAlbum() : menu();
      if (overlay.hidden && typeof sprint !== 'undefined') {
        if(k==='KeyY' && typeof switchView==='function')return switchView();
        if (k==='KeyV') return bikeMount();
        if (k==='KeyB') return sprintStart();
        if (sprint.active && !sprint.run.free && k==='Space' && e.target.tagName!=='BUTTON') {
          e.preventDefault();
          return sprintSwitch();
        }
        if (sprint.active && k==='Escape') return sprintEnd();
      }
      if (k==='KeyT' && typeof teaJournal==='function') return overlay.hidden ? teaJournal() : menu();
      if (overlay.hidden && k === 'Escape' && typeof cancelStreet === 'function') cancelStreet();
      if (k === 'Escape' && !overlay.hidden) return menu();
      if (k === 'KeyM' || k === 'Slash')
        return menu(overlay.hidden ? (k === 'KeyM' ? 'map' : 'help') : null);
      if (k === 'KeyX' && typeof dropCarried === 'function' && dropCarried()) return;
      if (k === 'KeyQ' && typeof examineDrink === 'function' && examineDrink()) return;
      if (k === 'KeyE' && overlay.hidden) return inspect();
      if (k === 'KeyJ') return menu(overlay.hidden ? 'together' : null);
      if (k === 'KeyC') return seeCredits();
      if (k === 'KeyR') {
        if(typeof folio==='object')folio.help=false;
        if(typeof houseTea==='object')houseTea.route=null;
        guide = null;
        return travel(stops[0]);
      }
      if (k === 'KeyP' && overlay.hidden) return photo();
      if (k === 'KeyG') return $('nextStopBtn').onclick();
      if (k === 'KeyH') $('hud').hidden = !$('hud').hidden;
      if (k === 'KeyN') light();
      if (k === 'KeyF')
        (document.fullscreenElement
          ? document.exitFullscreen()
          : document.documentElement.requestFullscreen?.()
        )?.catch(() => hint('Fullscreen unavailable'));
    }
    if (overlay.hidden && /^(Key[WASD]|Arrow|Shift)/.test(k)) {
      e.preventDefault();
      keys.add(k);
      if(!e.repeat && /^Key[WASD]$/.test(k) && typeof streetRiding==='function' && streetRiding())
        rideTaps.add(k);
    }
  });
  addEventListener('keyup', (e) => keys.delete(walkKey(e.code)));
  addEventListener('blur', reset);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) session?.resume();
    reset();
    dirty = true;
  });
  addEventListener('resize', fit);
  document.addEventListener('pointerlockchange', () => {
    reset();
    $('look').textContent = locked() ? 'Esc to release' : 'Drag to look';
  });
  view.onpointerdown = (e) => {
    if(typeof flight==='object' && flight.run)return;
    if(typeof riverFan==='object' && riverFan.show)return;
    if (typeof impact==='object' && impact.active && overlay.hidden){
      if(e.button===2){impactGrab();return}
      if(!e.button && locked()){impactFireTool();return}
    }
    if (e.button) return;
    if (locked()) {
      if (overlay.hidden && typeof useStreet==='function') useStreet();
      return;
    }
    view.focus();
    view.setPointerCapture(e.pointerId);
    drag = { x: e.clientX, y: e.clientY, moved: false };
  };
  view.onpointermove = (e) => {
    if (!drag || locked()) return;
    let dx = e.clientX - drag.x,
      dy = e.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 3) return;
    drag = { x: e.clientX, y: e.clientY, moved: true };
    turn(dx, dy, 0.004);
  };
  view.onpointercancel = () => (drag = null);
  view.onpointerup = (e) => {
    if (drag && !drag.moved && overlay.hidden) {
      if(typeof impact==='object' && impact.active){
        drag=null;
        impactFireTool();
        if(e.pointerType==='mouse')view.requestPointerLock?.()?.catch(()=>{});
        return;
      }
      const u=e.clientX/innerWidth, v=e.clientY/innerHeight;
      let used=false;
      if ((typeof sprint==='undefined' || !sprint.active) && typeof samples==='object' && !streetObjects.drink && !streetObjects.seat &&
          !(typeof fieldBook==='object' && fieldBook.raised) && !market.talking && !teaTrip.item?.transfer && teaTrip.item?.owner!=='held') {
        const ray=new T.Vector3(2*u-1,1-2*v,.5).unproject(camera).sub(camera.position).normalize();
        const hit=samples.held || sampleTarget(ray);
        if(hit) { sampleTake(hit.o); used=true; }
      }
      if(!used && Math.hypot(u-.5,v-.5)<.14 && typeof useStreet==='function') used=useStreet();
      if(!used && e.pointerType==='mouse')
        view.requestPointerLock?.()?.catch(() => hint('Drag to look'));
    }
    drag = null;
  };
  document.addEventListener('mousemove', (e) => {
    if (locked() && overlay.hidden) turn(e.movementX, e.movementY, 0.0021);
  });
  const pad = $('pad');
  function moveStick(e) {
    let b = pad.getBoundingClientRect(),
      a = e.clientX - b.left - 53,
      d = e.clientY - b.top - 53,
      n = Math.max(33, Math.hypot(a, d));
    stick = [a / n, -d / n];
    pad.firstChild.style.transform = 'translate(' + 33 * stick[0] + 'px,' + -33 * stick[1] + 'px)';
  }
  pad.onpointerdown = (e) => {
    pad.setPointerCapture(e.pointerId);
    moveStick(e);
  };
  pad.onpointermove = (e) => {
    if (pad.hasPointerCapture(e.pointerId)) moveStick(e);
  };
  pad.onpointercancel = pad.onlostpointercapture = () => {
    stick = [0, 0];
    pad.firstChild.style.transform = '';
  };
}
// Optional shared walk (multiplayer/client). Solo play never connects.
let session = null;
function togetherStatus(text, joined) {
  if (joined && text !== $('togetherStatus').textContent) hint(text);
  $('togetherStatus').textContent = text;
  $('joinBtn').hidden = !!session;
  $('leaveBtn').hidden = !session;
}
function joinRoom() {
  if (session) return;
  try {
    session = Together.createSession({
      T,
      scene,
      ward: ward.code,
      url: $('relayUrl').value.trim(),
      room: $('roomName').value.trim().toLowerCase(),
      pose: () => ({ x: player.x, z: player.z, yaw: player.yaw, pitch: player.pitch }),
      status: togetherStatus,
    });
    togetherStatus('Connecting…', false);
  } catch (err) {
    session = null;
    togetherStatus(err.message, false);
  }
}
function leaveRoom() {
  const s = session;
  session = null;
  s?.leave();
  togetherStatus('Walking solo', false);
  dirty = true;
}
let padButtons = [];
// Standard-mapping gamepad: left stick walks, right stick looks, LT or L3 runs,
// Start toggles the map, Back toggles help, B closes menus, Y changes the light.
function gamepad(t) {
  const g = [...(navigator.getGamepads?.() || [])].find((p) => p && p.mapping === 'standard');
  if (!g) {
    if(typeof flight==='object'&&flight.run){flight.run.pad=0;flight.run.padSlow=false}
    padButtons=[];return {move:[0,0],run:false};
  }
  const dead = (v) => (Math.abs(v) < 0.15 ? 0 : (v - Math.sign(v) * 0.15) / 0.85),
    down = g.buttons.map((b) => b.pressed),
    before = padButtons,
    pressed = (i) => down[i] && !before[i];
  padButtons = down;
  if(typeof flight==='object'&&flight.run){cranePad(g,pressed,dead);return {move:[0,0],run:false}}
  if(typeof riverFan==='object' && riverFan.show) {
    const s=riverFan.show;
    if(pressed(1)) riverEnd(true);
    else if(pressed(2)) photo();
    else if(pressed(3)) riverReplay();
    else if(pressed(9)) riverPause();
    else if(pressed(14)||pressed(15)){
      s.selected=clamp((s.selected??2)+(pressed(14)?-1:1),0,4);
      $('burst'+s.selected).focus();
    } else if(pressed(0)) riverStrike(s.selected??2);
    return {move:[0,0],run:false};
  }
  if (typeof impactPad==='function' && impactPad(pressed)){}
  else if (pressed(9)) menu(overlay.hidden || $('mapLayout').hidden ? 'map' : null);
  else if (pressed(8)) menu(overlay.hidden || $('help').hidden ? 'help' : null);
  else if (pressed(1) && !overlay.hidden) menu();
  else if (pressed(1) && typeof sprint !== 'undefined' && sprint.active) sprintEnd();
  else if (pressed(7) && overlay.hidden && typeof switchView==='function')switchView();
  else if (pressed(15) && overlay.hidden && typeof bikeMount==='function') bikeMount();
  else if(pressed(14) && overlay.hidden && typeof fanOpen==='function' && !sprint.active)fanOpen();
  else if(!overlay.hidden && !$('lesson').hidden && [12,13,14,15].some(pressed))
    fanMove(pressed(12)||pressed(14)?-1:1);
  else if (pressed(14) && overlay.hidden && !sprint.run?.free && typeof sprintSwitch==='function') sprintSwitch();
  else if (pressed(13) && overlay.hidden && typeof sprintStart==='function') sprintStart();
  else if (pressed(1) && typeof cancelStreet === 'function') cancelStreet();
  else if (pressed(4) && overlay.hidden && typeof examineDrink === 'function') examineDrink();
  else if (pressed(5) && overlay.hidden && typeof dropCarried === 'function') dropCarried();

  else if (!overlay.hidden && !$('album').hidden && [12,13,14,15].some(pressed))
    photoMenuMove(pressed(12)||pressed(14)?-1:1);
  else if (pressed(12) && overlay.hidden && typeof teaJournal==='function') teaJournal();
  else if (!overlay.hidden && !$('teaJournal').hidden && [12,13,14,15].some(pressed))
    teaMenuMove(pressed(12)||pressed(14)?-1:1);
  else if (!overlay.hidden && (!$('mapLayout').hidden || !$('help').hidden) && [12,13,14,15].some(pressed)) {
    const items=[...overlay.querySelectorAll('button,input[type=checkbox],summary')].filter(el=>el.offsetParent && !el.disabled);
    const index=Math.max(0,items.indexOf(document.activeElement));
    const delta=pressed(12)||pressed(14)?-1:1;
    items[(index+delta+items.length)%items.length]?.focus();
  }
  else if (pressed(3) && $('lesson').hidden) light();
  // A inspects the sign in front of you, or presses the focused menu button;
  // X saves a photo of the view.
  else if (pressed(0)) overlay.hidden ? inspect() : document.activeElement?.closest('#overlay button,#overlay input[type=checkbox],#overlay summary')?.click();
  else if (pressed(2) && overlay.hidden) photo();
  if (!overlay.hidden) return { move: [0, 0], run: false };
  const lx = dead(g.axes[2] || 0),
    ly = dead(g.axes[3] || 0);
  if (lx || ly) turn(lx, ly, t * 2.4);
  return { move: [dead(g.axes[0] || 0), -dead(g.axes[1] || 0)], run: down[6] || down[10] };
}
// A push straight into an angled pane used to creep along one world
// axis until the walker slipped around the end. Slide along the nearest
// edge of the fixture instead, checking the projected move for corners.
function walkSlide(x,z,dx,dz,contact) {
  contact.path=null;
  if (clear(x+dx,z+dz,.21,contact)) {
    player.x=x+dx;
    player.z=z+dz;
    return;
  }
  const p=contact.path;
  if (p && p.length===8 && !openings.has(p) && !inside(x,z,p)) {
    let nearest=Infinity, sx=0, sz=0;
    for (let i=0;i<8;i+=2) {
      const j=(i+2)%8, u=p[j]-p[i], v=p[j+1]-p[i+1], length2=u*u+v*v;
      if (!length2) continue;
      const a=x-p[i], b=z-p[i+1], t=clamp((a*u+b*v)/length2,0,1);
      const d=(a-t*u)**2+(b-t*v)**2;
      if (d>=nearest) continue;
      nearest=d;
      const slide=(dx*u+dz*v)/length2;
      sx=u*slide;
      sz=v*slide;
    }
    if (nearest<Infinity && sx*sx+sz*sz<1e-14) return;
    if (nearest<Infinity && clear(x+sx,z+sz)) {
      player.x=x+sx;
      player.z=z+sz;
      return;
    }
  }
  if (clear(x+dx,z)) player.x+=dx;
  if (clear(player.x,z+dz)) player.z+=dz;
}
function step(t) {
  const pad = gamepad(t);
  if(typeof flight==='object'&&flight.run)return craneStep(t);
  if (!overlay.hidden || (typeof riverFan==='object' && riverFan.show)) return;
  // A complete tap between two slow frames should still nudge the
  // pedals or bars, without turning it into a quarter-second hold.
  const key = k=>keys.has(k)?1:rideTaps.has(k)?Math.min(1,.075/Math.max(.001,t)):0,
    ax = key('ArrowRight') - key('ArrowLeft'),
    ay = key('ArrowDown') - key('ArrowUp');
  if (ax || ay) turn(ax, ay, t * 1.62);
  const forward = key('KeyW') - key('KeyS') + stick[1] + pad.move[1],
    side = key('KeyD') - key('KeyA') + stick[0] + pad.move[0],
    len = Math.hypot(forward, side);
  if(t>0)rideTaps.clear();
  if (typeof sprint !== 'undefined' && sprint.active)
    return sprint.run.free ? bikeStep(t,forward,side) : sprintInput(sprint.run,t,forward,side);
  if (len>.12 && typeof birdLens==='function') birdLens(false);
  if (typeof samples === 'object' && samples.held && len > .12) sampleReset();
  if (typeof streetObjects !== 'undefined' && streetObjects.drink?.inspect && len > .12) examineDrink();
  if (typeof teaTrip !== 'undefined' && teaTrip.item?.inspect && len > .12) examineTea();
  if (typeof streetObjects !== 'undefined' && streetObjects.seat) {
    if (len > .12) streetObjects.seat.goal = 0;
    bob = 0;
    return;
  }
  const startX = player.x, startZ = player.z;
  if (len) {
    const c = Math.sin(player.yaw),
      s = Math.cos(player.yaw),
      dist = t * (key('ShiftLeft') || key('ShiftRight') || pad.run ? 6.15 : 2.64),
      n = Math.ceil(dist / 0.13) || 1;
    const dx = ((forward * c + side * s) * dist) / (Math.max(1, len) * n),
      dz = ((side * c - forward * s) * dist) / (Math.max(1, len) * n);
    const contact = {};
    for (let i = 0; i < n; i++) {
      const { x, z } = player;
      walkSlide(x,z,dx,dz,contact);
      if (!inside(x + dx, z + dz, data.border)) hint(ward.name + ' ward boundary');
    }
  }
  const distance = Math.hypot(player.x - startX, player.z - startZ);
  if (typeof followView==='object') {
    if(!distance && followView.speed)dirty=true;
    followView.speed=distance/Math.max(.001,t);
  }
  if (distance) {
    walked += distance;
    const foot = Math.floor(stride / (2 * PI));
    stride += distance * 4.19;
    if (typeof footContact === 'function' && stride >= (foot + 1) * 2 * PI)
      footContact(foot % 2 ? 1 : -1);
    dirty = true;
  }
  const goal = distance && look.bob && !reduced ? 0.021 * Math.sin(stride) : 0;
  if (Math.abs(bob - goal) > 0.0004) {
    bob += (goal - bob) * Math.min(1, t * 16);
    dirty = true;
  }
}
// Dynamic resolution. While the view moves in frames that come back to back
// (walking, turning) and they come clearly slower than the target rate, the
// scene draws at a smaller scale (postScale in src/post.js). A short
// foreground action can borrow this when frames are severely delayed.
// A still view and a reflection fading alone always draw at full scale. The
// median of the last six intervals between back-to-back moving frames
// decides: well over the target drops one level, and a level must keep the
// target for a while before the next finer one is tried. A try that fails
// within 3 s doubles that wait (up to 32 s), so the scale does not hunt.
// Slowness the scale cannot cure, a frame whose own script time already
// fills the interval, leaves it alone. The target is 60 fps with "Limit to
// 60 fps" and the screen's refresh rate without.
const dynamicRes = {
  scales: [1, 0.85, 0.7, 0.56],
  level: 0,
  gaps: [],
  // The screen's refresh interval: the shortest recent gap between ticks
  // that followed an undrawn tick.
  refresh: 1000 / 60,
  tick: 0,
  idle: false,
  held: 0,
  wait: 2000,
  raised: -Infinity,
  script: 0,
  // The scale of the last drawn frame.
  drawn: 1,
};
// The scale for a frame in which the view moves; since is the time from the
// last tick.
function dynamicResScale(now, since) {
  const d = dynamicRes;
  // The first frame after a pause draws at full scale: it may be the only one.
  if (!drewLastTick || !postEnabled()) {
    d.gaps.length = 0;
    return 1;
  }
  const target = look.cap ? Math.max(1000 / 60, d.refresh) : d.refresh;
  d.gaps.push(since);
  if (d.gaps.length > 6) d.gaps.shift();
  // Three consecutive GPU-bound stalls are long enough to cost a turn.
  // Skip the intermediate resolution only when every sample is severe.
  // Reserve the coarsest scale for sustained sub-12 fps motion. On a
  // software renderer the GPU queue can stall inside render() itself.
  const last=d.scales.length-1;
  const n=d.gaps.length;
  const slow=n>=3?Math.min(d.gaps[n-1],d.gaps[n-2],d.gaps[n-3]):0;
  const severe=slow>85 && (d.script<70 || softwareRendered());
  const limit=severe?last:last-1;
  if (d.level < limit && (severe || slow>Math.max(65, target*3, d.script*1.5))) {
    d.level = limit;
    d.gaps.length = 0;
    d.held = 0;
  } else if (d.gaps.length === 6) {
    const median = [...d.gaps].sort((a, b) => a - b)[3];
    if (median > target * 1.25 && d.level < limit && d.script < median * 0.8) {
      if (now - d.raised < 3000) d.wait = Math.min(d.wait * 2, 32000);
      d.level++;
      d.gaps.length = 0;
      d.held = 0;
    } else if (median <= target * 1.1 || (d.level===last && median<49)) {
      d.held += since;
      if (d.level && d.held >= d.wait) {
        d.level--;
        d.raised = now;
        d.gaps.length = 0;
        d.held = 0;
      }
    } else d.held = 0;
  }
  return d.scales[d.level];
}
// Pointer events change yaw between ticks, before the player snapshot.
let turnedSinceTick=false;
function tick(now) {
  const entered = performance.now();
  // The refresh interval, from ticks that drew nothing before them.
  const gap = now - dynamicRes.tick;
  if (dynamicRes.idle && gap > 2 && gap < 50)
    dynamicRes.refresh = gap < dynamicRes.refresh ? gap : dynamicRes.refresh + (gap - dynamicRes.refresh) * 0.02;
  dynamicRes.tick = now;
  dynamicRes.idle = true;
  // "Limit to 60 fps" skips a refresh that comes less than about 12.7 ms after
  // the last tick. A 120 Hz or faster screen would otherwise draw on every
  // refresh while walking: about twice the GPU work for motion that looks the
  // same. The next tick moves the player over the whole time since the last.
  // A time before the last tick (the first frame after a direct call) counts
  // as a new frame.
  const since = now - clock;
  if (look.cap && clock && since >= 0 && since < 1000 / 60 - 4) {
    requestAnimationFrame(tick);
    return;
  }
  // Keep full walking speed down to 4 frames a second on slow devices, while
  // a long gap such as a hidden tab still moves at most a quarter second.
  const t = clamp((now - clock) / 1000, 0, 0.25),
    { x: x0, z: z0, yaw: yaw0, pitch: pitch0 } = player,
    bob0 = bob;
  if (session?.frame()) dirty = true;
  if(clock && typeof riverFan==='object') {
    if(!overlay.hidden)fanStep(t);
    else if(riverFan.show)riverTick(t);
    else {riverWalk(t);windStep(t)}
  }
  if (clock && overlay.hidden && typeof weatherStep==='function' && weatherStep(t)) dirty=true;
  if (overlay.hidden && clock && typeof streetStep === 'function' && !(typeof impact==='object' && impact.active)) streetStep(t);
  if (overlay.hidden && clock) step(t);
  else if (clock) gamepad(t);
  if(typeof craneStreet==='function' && overlay.hidden)craneStreet(t);
  clock = now;
  // Only frames where the view itself moves may draw at a smaller scale.
  const flying=typeof flight==='object' && flight.run;
  const moved = turnedSinceTick || (flying && !flying.paused && !flying.ready && !flying.finished) ||
    player.x !== x0 || player.z !== z0 || player.yaw !== yaw0 || player.pitch !== pitch0 || bob !== bob0;
  turnedSinceTick=false;
  const lifeBefore=lifeTime.value;
  if (lifeStep(now, moved, since, drewLastTick)) dirty = true;
  if(typeof impactStep==='function')impactStep(t);
  if(overlay.hidden && typeof ramenStep==='function')ramenStep(t);
  if(overlay.hidden && typeof kinakoStep==='function')kinakoStep(t);
  if(overlay.hidden && typeof liftStep==='function')liftStep(t);
  if(overlay.hidden && typeof folioStep==='function')folioStep(t);
  if(overlay.hidden && typeof neighbourhoodStep==='function')neighbourhoodStep(t);
  if(overlay.hidden && typeof waterTick==='function' && waterTick(t,lifeTime.value!==lifeBefore)) dirty=true;
  if(typeof streetMixTick==='function') streetMixTick();
  // After each 25 m walked the city streams in and out around you, a piece
  // at a time between frames (cityStep in src/city.js) rather than all of it
  // in one frame: a fifth of the time between frames, from 4 to 12 ms, and no
  // more than leaves this tick's script within about 22 ms with the frame's
  // own. A view at rest draws once more when the work is done.
  if (!cityJob && Math.hypot(player.x - lastX, player.z - lastZ) > 25) {
    cityStart();
    lastX = player.x;
    lastZ = player.z;
  }
  const room = 22 - dynamicRes.script - (performance.now() - entered);
  if (cityJob && !cityStep(clamp(Math.min((life.pace || 1000 / 60) * 0.2, room), 4, 12))) dirty = true;
  // A view drawn at a smaller scale draws again at full scale once it rests.
  const rest = !dirty && dynamicRes.drawn < 1;
  if (dirty || rest) {
    const begun = performance.now();
    placeCamera();
    shadow();
    // A reflection cross-fade keeps drawing frames until it completes.
    const indoor=typeof shopViewLimit==='function' && shopViewLimit(camera);
    const glassPending = !indoor && typeof reflectGlass === 'function' && reflectGlass(now);
    const fading = !indoor && typeof reflectWard === 'function' && reflectWard(drewLastTick);
    const horizon=camera.far;
    // Losing the catch or a serving animation to a stalled GPU is
    // particularly noticeable at arm's length. Leave ambient motion,
    // captions, photos, paused views and the last resting frame sharp.
    const closeAction=dirty && overlay.hidden && life.pace>85 && (
      (typeof kinako==='object' && kinako.play) ||
      (typeof ramen==='object' && ramen.active?.kit && ramen.active.stage!=='ready'));
    postScale = moved ? dynamicResScale(now,since) :
      closeAction ? Math.max(.7,dynamicResScale(now,since)) : 1;
    try {
      if(indoor){
        camera.far=indoor;
        camera.updateProjectionMatrix();
      }
      dynamicRes.drawn = renderView();
      if (typeof printFrame === 'function') printFrame();
      if (typeof birdFrame === 'function') birdFrame();
    } finally {
      postScale = 1;
      if(indoor){
        camera.far=horizon;
        camera.updateProjectionMatrix();
      }
    }
    hud();
    if (typeof photoStatus==='function') photoStatus();
    if (typeof promptStreet === 'function') promptStreet();
    if (typeof teaJournalPrompt === 'function') teaJournalPrompt();
    if (typeof teaTrace === 'function') teaTrace();
    promptInspect($('useObject').hidden ? nearInspectable() : null);
    // The clouds may ask for a few more frames to settle (src/clouds.js).
    dirty = glassPending || fading || (typeof skySettling === 'function' && skySettling(drewLastTick));
    // And the eye, to finish adapting (src/post.js).
    if (typeof postSettling === 'function' && postSettling(drewLastTick)) dirty = true;
    drewLastTick = true;
    dynamicRes.idle = false;
    dynamicRes.script = dynamicRes.script * 0.8 + (performance.now() - begun) * 0.2;
    showFrameStats(now, true);
  } else {
    drewLastTick = false;
    showFrameStats(now, false);
  }
  requestAnimationFrame(tick);
}
const savedKey = 'tokyo-walk:' + ward.code,
  walkedKey = savedKey + ':walked',
  visitedKey = savedKey + ':visited';
// Indexes of the stops you have stood at, kept in this browser.
const visited = new Set();
try {
  for (const i of JSON.parse(localStorage.getItem(visitedKey)) || []) if (Number.isInteger(i)) visited.add(i);
} catch {}
// Metres walked on foot in this ward, kept in this browser. Travel by map
// does not count.
let walked = 0;
try {
  walked = Math.max(0, +localStorage.getItem(walkedKey) || 0);
} catch {}
function showWalked() {
  $('walked').textContent =
    'Walked in ' + ward.name + ': ' + (walked < 1000 ? Math.round(walked) + ' m' : (walked / 1000).toFixed(1) + ' km') +
    ' · Stops visited: ' + [...visited].filter((i) => stops[i]).length + ' of ' + stops.length;
}
// A spot link carries the position in the hash, e.g. #at=12.3,-45.6,90 with
// x and z in metres and the heading in degrees clockwise from north.
function spotLink() {
  const { x, z, yaw } = player,
    deg = Math.round(((((yaw * 180) / PI) % 360) + 360) % 360);
  return location.href.split('#')[0] + '#at=' + x.toFixed(1) + ',' + z.toFixed(1) + ',' + deg;
}
function linkedPlace() {
  const m = /^#at=(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)$/.exec(location.hash);
  if (!m) return null;
  const [x, z, deg] = m.slice(1).map(Number);
  return inside(x, z, data.border) ? { x, z, yaw: (deg * PI) / 180, pitch: 0 } : null;
}
function shareSpot() {
  const link = spotLink();
  history.replaceState(null, '', link);
  spotHash = location.hash;
  const done = () => ($('shareNote').textContent = 'Link copied. It is also in the address bar.'),
    fallback = () => ($('shareNote').textContent = 'Copy the link from the address bar.');
  navigator.clipboard?.writeText(link).then(done, fallback) ?? fallback();
}
function savePlace() {
  if(typeof impact==='object' && impact.active)return;
  if(typeof flight==='object'&&flight.run)return;
  // The performance is a temporary viewpoint. Keep the walk's checkpoint.
  if(typeof riverFan==='object' && riverFan.show)return;
  const { x, z, yaw, pitch } = player;
  if(typeof streetRiding==='function' && streetRiding() && !sprint.run.car) bikeCheckpoint();
  // Drop a spot link from the address bar once you walk away, so a reload
  // resumes where you are rather than where the link pointed. A new link
  // whose hashchange has not been handled yet stays: dropping it then would
  // leave the walker where they were.
  const linked = location.hash === spotHash && linkedPlace();
  if (linked && Math.hypot(linked.x - x, linked.z - z) > 3) {
    history.replaceState(null, '', location.href.split('#')[0]);
    spotHash = '';
  }
  try {
    // A street pin is kept as its own field; stop guides stay an index.
    const pin = guide?.marketTrail ? { marketTrail:true } : guide && !stops.includes(guide) && !(typeof teaGuiding === 'function' && teaGuiding()) ? { pin: [+guide[2].toFixed(2), +guide[3].toFixed(2)] } : {};
    const street = typeof saveStreet==='function' ? saveStreet() : undefined;
    const scene = typeof saveScene==='function' ? saveScene() : undefined;
    const teaMuted = !!scene && !guide;
    localStorage.setItem(savedKey, JSON.stringify({ x, z, yaw, pitch, mode, guide: stops.indexOf(guide), ...pin, street, scene, teaMuted }));
    localStorage.setItem(walkedKey, walked.toFixed(1));
  } catch {}
}
// A saved street pin, if it is a finite point inside the ward that a walker
// could stand on; otherwise none, leaving the saved viewpoint usable.
function savedPin(pin) {
  if (!Array.isArray(pin) || pin.length !== 2 || !pin.every(Number.isFinite)) return null;
  const [x, z] = pin;
  return inside(x, z, data.border) && clear(x, z) ? ['Map pin', '', x, z] : null;
}
function savedPlace() {
  try {
    const p = JSON.parse(localStorage.getItem(savedKey));
    if (![p.x, p.z, p.yaw, p.pitch].every(Number.isFinite) || !inside(p.x, p.z, data.border)) return null;
    return p;
  } catch {
    return null;
  }
}
// Every texture the scene's materials draw with, for sending to the GPU
// ahead of the first frame. Textures that a ward's shader changes add while
// compiling (onBeforeCompile) are sent when they are first drawn.
function sceneTextures() {
  const found = new Set(),
    add = (t) => t?.isTexture && !t.isRenderTargetTexture && t.image && found.add(t);
  scene.traverse((o) => {
    for (const m of [o.material].flat())
      if (m) for (const v of [...Object.values(m), ...Object.values(m.uniforms || {}).map((u) => u?.value)]) add(v);
  });
  return [...found];
}
// Compiles the programs that the view from the camera can draw (compileView
// in src/post.js). A mesh wholly out of view, or hidden (three.js compiles
// hidden meshes too, such as the night's glows by day), has its material set
// aside for the call, and compiles after the loading card hides
// (compileLater), so the load links no program that its first view does not
// draw.
const seenFrustum = new T.Frustum(),
  seenMatrix = new T.Matrix4();
function compileSeen() {
  scene.updateMatrixWorld();
  camera.updateMatrixWorld();
  seenFrustum.setFromProjectionMatrix(seenMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  const aside = [],
    shown = new Set();
  scene.traverseVisible((o) => shown.add(o));
  scene.traverse((o) => {
    if (!o.material || !(o.isMesh || o.isLine || o.isPoints || o.isSprite)) return;
    if (shown.has(o) && (!o.frustumCulled || (o.isSprite ? seenFrustum.intersectsSprite(o) : seenFrustum.intersectsObject(o)))) return;
    aside.push(o, o.material);
    o.material = null;
  });
  const ready = compileView();
  for (let i = 0; i < aside.length; i += 2) aside[i].material = aside[i + 1];
  return ready;
}
// After the loading card: the programs that compileSeen() left out, a
// material at a time when the page is idle. Where the browser links in the
// background (KHR_parallel_shader_compile), no frame waits for them.
function compileLater() {
  const waiting = new Map();
  scene.traverse((o) => {
    if (!(o.isMesh || o.isLine || o.isPoints || o.isSprite)) return;
    for (const m of [o.material].flat())
      if (m && !renderer.properties.has(m)) {
        if (!waiting.has(m)) waiting.set(m, new Set());
        waiting.get(m).add(o);
      }
  });
  const idle = (fn) => (window.requestIdleCallback ? requestIdleCallback(fn, { timeout: 1000 }) : setTimeout(fn, 50)),
    next = () => {
      const [m, users] = waiting.entries().next().value || [];
      if (!m) return;
      waiting.delete(m);
      if (!renderer.properties.has(m)) {
        const aside = [];
        scene.traverse((o) => {
          if (o.material && !users.has(o) && (o.isMesh || o.isLine || o.isPoints || o.isSprite)) {
            aside.push(o, o.material);
            o.material = null;
          }
        });
        compileView();
        for (let i = 0; i < aside.length; i += 2) aside[i].material = aside[i + 1];
      }
      idle(next);
    };
  idle(next);
}
// Draws the first view behind the loading card. Each step waits for the GPU
// without blocking the page: compile the shader programs, send the textures,
// then draw every pass of the view but the last, which the first tick adds.
async function firstView() {
  await loadStep('shaders');
  // A ward may let materials that differ only in their maps share programs.
  if (typeof sharePrograms === 'function') sharePrograms();
  await compileSeen();
  await loadGpu();
  // Reading a program's uniforms waits for the GPU to finish linking it.
  // Doing that here, one program at a time between pauses, spares the first
  // draw from waiting on every program at once.
  for (const program of renderer.info.programs || []) {
    program.getUniforms?.();
    await loadPause();
  }
  await loadStep('textures');
  const list = sceneTextures();
  for (const [i, t] of list.entries()) {
    renderer.initTexture(t);
    await loadPause(i / list.length);
  }
  await loadGpu();
  await loadStep('light');
  placeCamera();
  shadow();
  if (typeof reflectGlass === 'function') reflectGlass(performance.now());
  if (typeof reflectWard === 'function') reflectWard();
  renderView(true);
  await loadGpu();
}
async function start() {
  if(typeof photoWelcome==='function') photoWelcome();
  await setup();
  await loadStep('blocks');
  prepare();
  await loadStep('skyline');
  farCity();
  await loadStep('landmarks');
  await landmarks();
  if(typeof buildChimes==='function')buildChimes();
  if (typeof recallMarket==='function') recallMarket();
  hallOfFame();
  await loadStep('map');
  makeMap();
  const linked = linkedPlace(),
    saved = linked ? null : savedPlace();
  let place = stops[0];
  if (linked) {
    place = [null, null, linked.x, linked.z, linked.yaw, 0];
    spotHash = location.hash;
  } else if (saved) {
    if ([0, 1, 2].includes(saved.mode) && saved.mode !== mode) setLight(saved.mode);
    if (typeof restoreClimate==='function') restoreClimate(saved.scene);
    place = [null, null, saved.x, saved.z, saved.yaw, saved.pitch];
    const phase=saved.street?.marketPhase;
    if(typeof market!=='undefined' && saved.street?.version===1 &&
       Number.isFinite(phase) && phase>=0 && phase<240) market.elapsed=phase;
  }
  // Start compiling what the scene holds so far and the first view can
  // draw. The GPU works on it while the street plan and the first sectors
  // are made; firstView() waits for it.
  camera.position.set(place[2], 1.664, place[3]);
  camera.rotation.set(place[5] || 0, -place[4], 0, 'YXZ');
  if (typeof sharePrograms === 'function') sharePrograms();
  compileSeen();
  // The ward's street plan comes before the first sector registers anything.
  if (typeof planWard === 'function') {
    await loadStep('furniture');
    await planWard();
  }
  await loadStep('buildings');
  for (const _ of journey(place,saved?.scene)) await loadPause();
  // Keep guiding to the stop or street pin you were walking to before the reload.
  if (saved && typeof restoreStreet==='function') restoreStreet(saved.street);
  // Follow a shared location without importing a saved seat or held can.
  if (linked && typeof restoreShops==='function') restoreShops(savedPlace()?.street);
  if (saved && typeof restoreGround==='function') restoreGround(saved.scene);
  if (saved && typeof freightStep==='function') freightStep(0);
  if (saved) guide = Number.isInteger(saved.guide) && stops[saved.guide] ? stops[saved.guide] : savedPin(saved.pin);
  if (saved?.marketTrail===true && !guide && typeof marketGoal==='function') guide=marketGoal();
  if (!guide && typeof teaFollow === 'function' && !linked && !saved?.teaMuted) {
    const active=['carry','accepted','soaked','paper','invited'].includes(teaTrip.job?.stage);
    teaFollow(active && saved?.scene?.version===2);
  }
  followClock();
  setInterval(followClock, 60000);
  setInterval(savePlace, 5000);
  addEventListener('pagehide', savePlace);
  await firstView();
  // Controls come last, so no key or click acts on a half-built ward.
  bind();
  if(typeof impactMode==='function' && new URLSearchParams(location.search).has('impact'))impactMode(true);
  tick(performance.now());
  $('loading').hidden = true;
  compileLater();
  addEventListener('hashchange', () => {
    const p = linkedPlace();
    spotHash = p ? location.hash : '';
    if (!p) return;
    // A spot link rounds coordinates to a decimetre. Turning in the
    // same place should not rebuild the city or replace its pedestrians.
    if (Math.hypot(player.x-p.x,player.z-p.z)<.075 && overlay.hidden &&
        (typeof streetObjects==='undefined' || !streetObjects.seat)) {
      player.yaw=p.yaw;
      player.pitch=0;
      dirty=true;
    } else travel([null,null,p.x,p.z,p.yaw,0]);
  });
  if (linked) hint('Arrived at a shared spot. Press R to return to ' + stops[0][0]);
  else if (saved)
    hint(
      guide
        ? 'Welcome back. Still walking to ' + (stops.includes(guide) || guide.marketTrail || (typeof teaGuiding==='function' && teaGuiding()) ? guide[0] : 'the map pin')
        : 'Welcome back. Press R to return to ' + stops[0][0],
    );
}
start().catch((err) => {
  console.error(err);
  $('loadBar').hidden = true;
  $('loadText').textContent = 'Could not open the 3D view. Use a current browser with WebGL 2 enabled.';
});
