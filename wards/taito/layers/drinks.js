// Fictional can labels. The same art is on the sample behind the glass and
// wrapped around the can that comes out of the machine.
const drinkTypes = [
  ['green tea', '緑茶', '#437258', '#e6dc95'],
  ['coffee', '珈琲', '#512e25', '#efc89d'],
  ['soda', '炭酸', '#126280', '#c2f4f5'],
  ['orange juice', 'みかん', '#c95720', '#ffde81'],
];
function drinkArt(i) {
  const [, label, bg, ink] = drinkTypes[i];
  return paint(512, 288, (c, w, h) => {
    c.fillStyle = bg;
    c.fillRect(0, 0, w, h);
    c.fillStyle = ink;
    for (const y of [10, 16, 265, 271]) c.fillRect(0, y, w, 2);
    c.textAlign = 'center';
    for (let x of [128, 384]) {
      c.save();
      c.translate(x, 138);
      c.strokeStyle = ink;
      c.lineWidth = 2;
      c.beginPath();
      c.arc(0, -7, 91, 0, PI * 2);
      c.stroke();
      c.fillStyle = '#fff9e6';
      c.font = 'bold ' + (label.length > 2 ? 49 : 67) + 'px ' + font;
      c.fillText(label, 0, 13);
      c.fillStyle = ink;
      c.font = 'bold 15px ' + font;
      c.fillText('東京   •   350 mL', 0, 112);
      c.font = '14px Arial';
      c.fillText(drinkTypes[i][0].toUpperCase(), 0, 49);
      c.restore();
    }
  });
}
function vendingMaterials() {
  for (let i = 0; i < 4; i++) {
    const map = drinkArt(i);
    map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = 4;
    canLabels.push(new T.MeshStandardMaterial({ map, metalness: .32, roughness: .28 }));
  }
  const face = paint(1024, 1024, (c) => {
    c.fillStyle = '#283740';
    c.fillRect(0, 0, 1024, 1024);
    for (let j = 0; j < 3; j++) {
      const y = 6 + j * 338;
      const back = c.createLinearGradient(0, y, 0, y + 265);
      back.addColorStop(0, '#fff');
      back.addColorStop(1, '#aab3b7');
      c.fillStyle = back;
      c.fillRect(4, y, 1016, 266);
      for (let i = 0; i < 8; i++) {
        const x = 70 + i * 126;
        c.fillStyle = '#20293299';
        c.fillRect(x - 41, y + 130, 89, 126);
        const h = [184,149,188,171][i % 4];
        c.fillStyle = '#bec7cc';
        c.fillRect(x - 37, y + 242 - h, 74, h + 9);
        c.drawImage(canLabels[i % 4].map.image, 0, 0, 256, 288, x - 42, y + 248 - h, 84, h);
        const tint = c.createLinearGradient(x - 42, 0, x + 42, 0);
        for (const [u, a] of [[0,'#0009'],[.29,'#fff5'],[.45,'#fff1'],[1,'#0009']]) tint.addColorStop(u,a);
        c.fillStyle = tint;
        c.fillRect(x - 42, y + 248 - h, 84, h);
        c.fillStyle = '#dae8eb';
        c.fillRect(x - 36, y + 281, 72, 21);
        c.font = 'bold 17px ' + font;
        c.textAlign = 'center';
        c.fillStyle = '#152a3a';
        c.fillText('¥' + (i % 4 === 1 ? 130 : 150), x, y + 298);
        c.fillStyle = '#5fd6fe';
        c.fillRect(x - 33, y + 310, 66, 10);
      }
    }
  });
  material('drinks', face, { emissiveMap: face, emissive: 0xffffff, emissiveIntensity: .65 });
}
const canLabels = [];
function drinksMachine(...args) {
  return cityPart('Vending machine', () => drawDrinksMachine(...args));
}
function drawDrinksMachine(k) {
  const body = [0xab2c26, 0xf4f2e9, 0x215281][k % 3];
  box(0, .025, 0, 1.04, 1.87, .64, body);
  box(0, .023, 0, 1.08, .066, .72, 0x484747);
  box(0, .847, .32, .99, .993, .036, 0xb7bdbb);
  wall(0, .875, .341, .95, .938, white, 'drinks');
  wall(0, .875, .348, .95, .938, white, 'clearPane');
  for (const y of [.884, 1.194, 1.504]) box(0, y, .353, .958, .015, .022, 0x778288);
  box(0, .16, .333, .75, .25, .054, dark);
  box(0, .165, .383, .74, .025, .122, 0x979c9e);
  box(0, .37, .369, .74, .042, .086, 0x42484c);
  box(.269, .494, .341, .31, .282, .052, dark);
  box(.267, .669, .372, .218, .055, .015, 0x97ffc2, 'glow');
  box(.324, .557, .375, .126, .012, .01, 0x878584);
  for (let j = 0; j < 4; j++) box(-.335, .542 + j * .031, .323, .165, .009, .008, 0x363739);
  if (registering) registerMachine(0, .36);
}
// A pair at the starting plaza, next to the contribution board.
function plazaMachines() {
  const [, , x, z, yaw] = stops[0];
  combine(() => at(x, z, yaw, () => at(4.61, 5.24, PI, () => {
    for (const s of [-1, 1]) at(s * .54, 0, 0, () => {
      obstacle(0, 0, 1.04, .68);
      drinksMachine(s < 0 ? 1 : 0);
      registerMachine(0, .36);
    });
    parkBin(-1.47,0);
    parcelBox(-1.47,.62);
    glassFront(2.12, 1.86, .348);
    luminaire(0, .65, .36, 1.45);
  })));
}
function makeDrink(flavor) {
  const can = new T.Group();
  const metal = new T.MeshStandardMaterial({ color: 0xe1e3df, metalness: .74, roughness: .27 });
  function part(geometry, mat, y) {
    const mesh = new T.Mesh(geometry, mat);
    mesh.position.y = y;
    can.add(mesh);
    return mesh;
  }
  const profile = [[.028,-.061],[.029,-.059],[.033,-.054],[.033,.05],[.029,.056],[.028,.06]];
  part(new T.LatheGeometry(profile.map(([r, y]) => new T.Vector2(r, y)), 40), metal, 0);
  const label = part(new T.CylinderGeometry(.0331, .0331, .104, 40, 1, true), canLabels[flavor], -.002);
  label.rotation.y = -PI / 2;
  for (const sign of [-1, 1]) {
    part(new T.CylinderGeometry(.028,.028,.001,40),metal,sign*.0595);
    part(new T.TorusGeometry(.0278,.0013,8,40),metal,sign*.06).rotation.x = PI/2;
  }
  const tab = part(new T.TorusGeometry(.006,.0015,6,16),metal,.0618);
  tab.rotation.x = -PI/2;
  tab.scale.y = 1.55;
  tab.position.z = -.007;
  part(new T.CylinderGeometry(.0024,.0024,.0017,18),metal,.061);
  // Rolled inner recess catches a narrow moving highlight as the wrist turns.
  part(new T.TorusGeometry(.0248,.00065,8,48),metal,.0602).rotation.x = PI/2;
  const hole = part(new T.CircleGeometry(.008,20),new T.MeshBasicMaterial({color:0x1e1616}),.0602);
  hole.rotation.x = -PI/2;
  hole.position.z = .014;
  hole.scale.x = 1.22;
  hole.visible = false;
  scene.add(can);
  return { can, tab, hole, metal, flavor };
}
function dispense(machine, flavor, aim) {
  const d = streetObjects.drink = { ...makeDrink(flavor), machine, state: 'drop', t: 0, aim };
  // The selection light retracts as the can rolls into the delivery tray.
  d.button = new T.Mesh(new T.BoxGeometry(.058,.012,.014), new T.MeshBasicMaterial({color:0x9cfbff}));
  scene.add(d.button);
  const column = clamp(Math.floor((aim / machine.width + .5) * 8), 0, 7);
  placeAt(machine, d.button, (column - 3.5) * machine.width / 8, .895, .005);
  positionDrink(d);
}
function removeDrink(d=streetObjects.drink) {
  if (d.box) {
    if (d.grip) releaseDrink(d.grip);
    d.grip=null;
    d.inspect=false;
    d.close=0;
    d.can.position.copy(d.home);
    d.can.quaternion.identity();
    restShade(d);
    looseItems.push(d);
    streetObjects.drink=null;
    return;
  }
  if (d.grip) releaseDrink(d.grip);
  scene.remove(d.can);
  if (d.button) {
    scene.remove(d.button);
    d.button.geometry.dispose();
    d.button.material.dispose();
  }
  d.shade?.removeFromParent();
  d.can.children.forEach((m) => m.geometry.dispose());
  d.metal.dispose();
  d.hole.material.dispose();
  if (streetObjects.drink===d) streetObjects.drink = null;
}
function advanceDrink() {
  const d = streetObjects.drink;
  if (d.state === 'tray') {
    d.grip = drinkGrip();
    d.close = 0;
    d.state = 'raise';
    d.from = d.can.position.clone();
    d.rotation = d.can.quaternion.clone();
  } else if (d.state === 'held') d.state = 'sip';
  else if (d.state === 'empty') d.state = 'return';
  d.t = 0;
}
// A brief free fall, a smaller bounce, then a stationary can. No idle loop.
function drinkStep(t) {
  const d = streetObjects.drink;
  if (['drop','tray'].includes(d.state) && !nearMachine(d.machine)) {
    removeDrink();
    dirty = true;
    return;
  }
  if (d.grip) {
    const target = d.inspect && d.state === 'held' ? 1 : 0;
    const change = clamp(target - d.close, -t * 4, t * 4);
    if (change) {
      d.close = reduced ? target : d.close + change;
      dirty = true;
    }
  }
  if (['held','empty','tray'].includes(d.state)) return;
  const prev = d.t;
  d.t += reduced ? 2 : t;
  if (d.state === 'drop' && prev < .41 && d.t >= .41) soundAt('tray',d.machine);
  if (d.state === 'sip' && prev < .16 && d.t >= .16) streetSound('tab');
  if (d.state === 'drop' && d.t >= .62) d.state = 'tray';
  if (d.state === 'raise' && !d.resume && prev < .21 && d.t >= .21) streetSound('rattle',.12,.52);
  if (d.state === 'raise' && d.t >= .56) {
    d.state = d.resume || 'held';
    if(!d.resume && d.machine?.park && !benchBreak.guest)
      hint('Offer a drink to someone resting by the fountain');
  }
  if (d.state === 'sip' && d.t >= 1.62) d.state = 'empty';
  if (d.state === 'return' && d.t >= .42) removeDrink();
  if (d.state === 'recycle' && d.t >= .72) {
    soundAt('emptyTile',d.bin);
    removeDrink();
    hint('Can recycled.');
  }
  dirty = true;
}
function carryPosition(can, sipping = false) {
  // Draw held items in towards the chest before it hits a solid surface.
  const reach = can.position.clone().applyQuaternion(camera.quaternion);
  for (let f = .5; f <= 1; f += .125) {
    if (!clear(camera.position.x + reach.x*f, camera.position.z + reach.z*f, .05)) {
      can.position.multiplyScalar(Math.max(sipping ? 1 : .66, f - .125));
      break;
    }
  }
  can.position.applyQuaternion(camera.quaternion).add(camera.position);
}
function positionDrink(d) {
  const { t, can, state } = d;
  if (state === 'recycle') return recyclingPose(d);
  if (d.button) d.button.visible = state === 'drop' && t < .3;
  if (state === 'drop' || state === 'tray') {
    const f = clamp(t - .25, 0, .37), b = clamp(f - .16, 0, .105);
    const h = Math.max(0, .125 - 4.905 * f * f) + Math.max(0, .515 * b - 4.905 * b * b);
    placeAt(d.machine, can, .035 * Math.exp(-8*f), .224 + h, .052);
    can.visible = f > 0;
    can.rotateZ(PI/2);
    can.rotateY(f * 3);
    return;
  }
  can.visible = true;
  const lift = state === 'raise' ? T.MathUtils.smoothstep(t,.09,.56) : 1;
  const sip = state === 'sip' ? T.MathUtils.smoothstep(t,.25,.83) * (1-T.MathUtils.smoothstep(t,1.09,1.62)) : 0;
  const down = state === 'return' ? T.MathUtils.smoothstep(t,0,.42) : 0;
  if (d.hole) d.hole.visible = state === 'empty' || d.resume === 'empty' || state === 'return' || state === 'sip' && t > .16;
  if (d.tab) d.tab.rotation.x = -PI/2 + (state === 'sip' ? .8 * Math.sin(PI * clamp(t / .3,0,1)) : 0);
  const close = T.MathUtils.smoothstep(d.close,0,1);
  const sway = typeof bob === 'number' && !reduced ? bob * (1-close) * (1-sip) : 0;
  const side = Math.min(.112, camera.aspect * .088);
  can.position.set((side*(1-close)+.004*close)*(1-sip) + sway*.19, -.073+.062*close+.033*sip-.34*down-sway*.48, -.361+.217*sip+.103*close);
  carryPosition(can, sip > .15);
  can.quaternion.copy(camera.quaternion);
  can.rotateX(.19+1.37*sip-.15*close+sway*.42);
  can.rotateZ(-.12+.1*close);
  if (close) can.rotateY((.11 + (d.angle || 0)) * close);
  if (lift < 1) {
    can.position.lerp(d.from,1-lift);
    can.position.y += .11 * Math.sin(lift * PI);
    can.quaternion.slerp(d.rotation,1-lift);
  }
  holdDrink(d, state === 'raise' ? t * .22 / .09 : 1);
}
// A short focus pull to the near object, with the walking view kept clear.
function closeFocus() {
  const d = samples.held || streetObjects.drink || (typeof teaTrip === 'undefined' ? null : teaTrip.item);
  return d?.grip && !reduced ? T.MathUtils.smoothstep(d.close,0,1) : 0;
}
function examineDrink() {
  if(typeof market!=='undefined' && market.talking) return false;
  if (typeof examineTea === 'function' && examineTea()) return true;
  const d = streetObjects.drink;
  if (!overlay.hidden || d?.state !== 'held') return false;
  d.inspect = !d.inspect;
  d.angle = 0;
  dirty = true;
  return true;
}
