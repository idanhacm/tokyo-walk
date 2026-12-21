// Short mechanical sounds, synthesised once when enabled in Help. No files,
// microphone or running oscillator. Each one-shot ends with its own buffer.
let streetAudio = null;
function streetSample(name, rate) {
  const out = new Float32Array(Math.ceil(rate * (name === 'track' ? .88 : .55)));
  const rand = random(419 + name.length);
  // A damped resonance (Hz), impacts on hard surfaces and filtered friction.
  function layer(at, decay, gain, hz, noise = 0, attack = .002) {
    let low = 0;
    const start = Math.round(at * rate);
    for (let i = start; i < out.length; i++) {
      const t = (i - start) / rate;
      const env = Math.min(1, t / attack) * Math.exp(-t / decay) * Math.min(1, (out.length-i-1) / (rate*.018));
      const n = 2 * rand() - 1;
      low += (n - low) * Math.abs(noise);
      const sample = !noise ? Math.sin(2*PI*hz*t) : noise < 0 ? n - low : low;
      out[i] += env * gain * sample;
    }
  }
  if (name === 'step' || name === 'splash') {
    layer(0,.028,.093,97);
    layer(.006,.052,.32,0,.087);
    layer(.051,.032,.071,0,.46,.009);
    if (name === 'splash') {
      layer(.018,.08,.083,0,-.16,.024);
      for (let i=0;i<18;i++) layer(.04+rand()*.13,.008,.018,650+rand()*2060);
    }
  } else if (name === 'track') {
    layer(0,.025,.075,264);
    layer(0,.39,.17,0,.093,.12);
    for (let i=0; i<10; i++) layer(.062*i+.032,.024,.055,0,.23);
  } else if (name === 'stop') {
    layer(0,.032,.09,166);
    layer(.008,.018,.12,0,.32);
  } else if (name === 'tray') {
    for (const [t, g] of [[0,1],[.104,.43]]) {
      layer(t,.02,.21*g,0,.43);
      for (const f of [208,461,1092,1783]) layer(t,.045,.038*g,f);
    }
  } else if (name.endsWith('Tile') || name.endsWith('Road')) {
    const road=name.endsWith('Road'), box=name.startsWith('box'), full=name.startsWith('full');
    const hz=box ? 116 : full ? 282 : 890;
    layer(0,box?.046:.015,.19,0,road?.16:.52);
    layer(.002,box?.025:full?.047:.088,road?.048:.08,hz);
    if(!box) layer(.008,full?.02:.06,.046,hz*2.73);
    if(road) layer(.021,.046,.09,0,.13);
  } else if (name === 'tab') {
    layer(0,.009,.19,0,.88);
    layer(.017,.026,.045,2470);
    layer(.024,.016,.056,1056);
    layer(.026,.115,.11,0,-.41,.012);
  }
  return out;
}
function bindStreetAudio() {
  const box = $('streetSound');
  box.disabled = !window.AudioContext;
  box.onchange = async () => {
    if (!box.checked) {
      const old = streetAudio;
      streetAudio = null;
      if (old) await old.ctx.close();
      return;
    }
    try {
      const ctx = new AudioContext();
      streetAudio = { ctx, buffers: new Map() };
      await ctx.resume();
      if (streetAudio?.ctx === ctx) streetSound('stop');
    } catch {
      box.checked = false;
      streetAudio = null;
      hint('Audio is unavailable in this browser');
    }
  };
}
function streetSound(name, pan = 0) {
  if (!streetAudio) return;
  const { ctx, buffers } = streetAudio;
  if (ctx.state !== 'running') return;
  if (!buffers.has(name)) {
    const data = streetSample(name, ctx.sampleRate);
    const sound = ctx.createBuffer(1, data.length, ctx.sampleRate);
    sound.copyToChannel(data, 0);
    buffers.set(name, sound);
  }
  const source = ctx.createBufferSource();
  source.buffer = buffers.get(name);
  source.playbackRate.value = .95 + Math.random()*.1;
  if (pan && ctx.createStereoPanner) {
    const stereo = ctx.createStereoPanner();
    stereo.pan.value = pan;
    source.connect(stereo).connect(ctx.destination);
  } else source.connect(ctx.destination);
  source.start();
}

// On a footfall only, sample the same shelter map as the falling rain.
// The red channel stores the height of the canopy above the pavement.
function streetWetStep() {
  if (!streetAudio || typeof rainState === 'undefined' || rainState.weather.wet < .5) return false;
  const { coverAt, coverCanvas } = rainState;
  if (!coverAt || !coverCanvas) return true;
  const k = coverCanvas.width / RAIN_COVER_SIZE;
  const u = Math.floor(coverCanvas.width / 2 + (player.x - coverAt[0]) * k);
  const v = Math.floor(coverCanvas.height / 2 + (player.z - coverAt[1]) * k);
  return coverCanvas.getContext('2d').getImageData(u,v,1,1).data[0] < 12;
}
