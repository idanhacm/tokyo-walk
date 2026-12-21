// Synthetic events in a fresh test page. Check the same delivery using
// the bound controls and the real collision and transfer logic.
module.exports = function checkInputs(method) {
  const t = teaTrip, pad = $('pad'), touch = method === 'touch', controller = method === 'controller';
  function check(value, message) { if (!value) throw Error(method + ' · ' + message); }
  const simulate = { mapping: 'standard', axes: [0,0,0,0], buttons: Array.from({length:17}, () => ({pressed:false})) };
  const button = (i) => {
    simulate.buttons[i].pressed = true;
    gamepad(.01);
    simulate.buttons[i].pressed = false;
    gamepad(.01);
  };
  const key = (code, down = true) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', {code}));
  const old = Object.getOwnPropertyDescriptor(navigator, 'getGamepads');
  Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>controller ? [simulate] : []});
  const pointer = (node, type, x, y) => node.dispatchEvent(new PointerEvent(type, {
    pointerId: 4, pointerType: touch ? 'touch' : 'mouse', clientX:x, clientY:y, button:0,
  }));
  // Synthetic pointers aren't active OS pointers and cannot capture.
  const capture = view.setPointerCapture, stickCapture = pad.setPointerCapture;
  try {
    pad.setPointerCapture = view.setPointerCapture = () => {};
    look.life = false;
    travel(stops[1]);
    settleTea('home');
    t.job = newTeaJob();
    const original = camera.fov;
    $('fieldView').value = '6';
    $('fieldView').oninput();
    check(Math.abs(camera.fov - original - 6) < .01, 'Field of view');
    $('fieldView').value = '0';
    $('fieldView').oninput();
    for (const id of ['soundText','largeText','lessMotion']) {
      $(id).checked = true;
      $(id).onchange();
    }
    streetSound('bell', -.75);
    check(reduced && $('headBob').disabled && document.body.classList.contains('larger') &&
      !$('soundCaption').hidden && $('soundCaption').textContent.includes('left'), 'Accessibility options');
    for (const id of ['soundText','largeText','lessMotion']) {
      $(id).checked = false;
      $(id).onchange();
    }
    const remap = (index, letter) => {
      const select = $('keyPrefs').children[index].lastElementChild;
      select.value = letter;
      select.onchange();
    };
    remap(0,'S');
    check(walkKey('KeyW') === 'KeyS', 'Duplicate keys must swap');
    remap(0,'I');
    remap(4,'O');
    check(walkKey('KeyI') === 'KeyW' && walkKey('KeyO') === 'KeyE' && !walkKey('KeyE'), 'Remap');
    const a = player.yaw;
    if (controller) {
      simulate.axes[2] = .7;
      gamepad(.05);
      simulate.axes[2] = 0;
    } else {
      pointer(view,'pointerdown',90,80);
      pointer(view,'pointermove',125,80);
      pointer(view,'pointerup',125,80);
    }
    check(player.yaw > a, 'Look');
    const face = (o) => {
      player.yaw = Math.atan2(o.s,o.c);
      player.pitch = -.48;
      placeCamera();
      promptStreet();
    };
    const use = () => {
      if (touch) $('useObject').click();
      else if (controller) button(0);
      else key('KeyO');
      streetStep(.65);
      placeCamera();
    };
    Object.assign(player,{x:t.home.x-t.home.s*1.15,z:t.home.z+t.home.c*1.15});
    face(t.home);
    if (controller) button(12);
    else if (touch) $('teaButton').click();
    else key('KeyT');
    check(!overlay.hidden && !$('teaJournal').hidden, 'Journal');
    if (controller) button(0);
    else $('teaChoices').firstElementChild.click();
    check(t.job.stage === 'accepted', 'Acceptance');
    face(t.home);
    use();
    check(t.job.stage === 'carry', 'Pickup');
    const point = (x,n) => [t.frame.x+x*t.frame.c+n*t.frame.s,t.frame.z+x*t.frame.s-n*t.frame.c];
    const b = pad.getBoundingClientRect();
    if (touch) pointer(pad,'pointerdown',b.left+53,b.top+15);
    else if (controller) simulate.axes[1] = -1;
    else key('KeyI');
    const start = walked;
    for (const [x,z] of [point(-3,61),point(0,71),point(-1.6,76),point(-1.6,85.5),point(0,87),t.pin.slice(2)]) {
      for(let i=0; i<520; i++) {
        const dist = Math.hypot(x-player.x,z-player.z);
        if (dist<.02) break;
        check(i<519, 'Walking blocked');
        player.yaw = Math.atan2(x-player.x,player.z-z);
        const dt = Math.min(.05,dist/2.64);
        streetStep(dt);
        step(dt);
      }
    }
    if (touch) pointer(pad,'lostpointercapture',0,0);
    else if (controller) simulate.axes[1] = 0;
    else key('KeyI',false);
    const end = walked;
    step(.1);
    check(Math.abs(walked-end)<.001 && end-start>40, 'Release');
    face(t.destination);
    use();
    check(t.job.stage === 'invited' && t.item.owner === 'destination', 'Delivery');
    return {method, distance:end-start, stage:t.job.stage};
  } finally {
    if (old) Object.defineProperty(navigator,'getGamepads',old);
    else delete navigator.getGamepads;
    view.setPointerCapture = capture;
    pad.setPointerCapture = stickCapture;
    $('restoreKeys').click();
    reset();
  }
};
