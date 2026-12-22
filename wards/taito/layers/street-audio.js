// Mechanical sounds and footsteps, generated locally and cached by name.
// Each one-shot ends with its own buffer. See street-mix.js for ambience.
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
  if(name==='blast'){
    layer(0,.18,.33,48);
    layer(.002,.13,.56,0,.17);
    layer(.021,.05,.32,0,.67);
    layer(.092,.19,.35,0,.043);
    for(let i=0;i<15;i++)layer(.09+rand()*.39,.016,.11,0,.57);
  } else if(name==='punch'){
    layer(.001,.044,.26,92);
    layer(0,.02,.31,0,.66);
    layer(.013,.075,.23,0,.16);
  } else if(name==='launch'){
    layer(0,.084,.29,74);
    layer(.007,.06,.52,0,.35);
    layer(.042,.14,.53,0,.076,.035);
    layer(.14,.04,.12,0,-.23,.025);
  } else if(name==='swipe'){
    layer(.002,.045,.34,0,.084,.039);
  } else if(name==='crunch'){
    for(let i=0;i<22;i++)layer(rand()*.31,.036,.083,0,.35);
    layer(.002,.28,.27,0,.053);
    layer(.02,.096,.14,62);
  } else if (name === 'step' || name === 'splash') {
    layer(0,.028,.093,97);
    layer(.006,.052,.32,0,.087);
    layer(.051,.032,.071,0,.46,.009);
    if (name === 'splash') {
      layer(.018,.08,.083,0,-.16,.024);
      for (let i=0;i<18;i++) layer(.04+rand()*.13,.008,.018,650+rand()*2060);
    }
  } else if(name==='wood') {
    layer(0,.049,.097,126);
    layer(.004,.064,.065,244);
    layer(.001,.023,.283,0,.31);
    layer(.051,.042,.061,0,.16);
  } else if(name==='road') {
    layer(0,.027,.064,86);
    layer(.004,.035,.34,0,.124);
    layer(.033,.062,.09,0,-.63,.013);
    for(let i=0;i<11;i++) layer(.02+rand()*.085,.005,.04,0,.54);
  } else if(name==='squeak') {
    layer(0,.041,.064,0,-.19,.011);
    for(let i=0;i<out.length;i++){
      const t=i/rate;
      out[i]+=.038*Math.sin(2*PI*(1050*t+810*t*t))*Math.min(1,t/.023)*Math.exp(-t*32);
    }
  } else if(name==='flutter') {
    layer(0,.21,.28,0,.036,.08);
    for(const t of [.015,.067,.133,.215,.329]){
      layer(t,.033,.14,0,.48,.009);
      layer(t+.012,.016,.065,0,-.42);
    }
  } else if(name==='cloth') {
    layer(.004,.045,.081,0,-.26,.031);
    layer(.074,.052,.069,0,.43,.027);
  } else if(name==='rattle') {
    for(const t of [0,.043,.069]) {
      layer(t,.023,.044,973+rand()*130);
      layer(t,.016,.055,2345);
      layer(t,.011,.068,0,.44);
    }
  } else if(name==='shutter') {
    for(const t of [0,.082]) {
      layer(t,.012,.19,0,-.36);
      layer(t,.021,.067,t?410:680);
    }
  } else if(name==='teacup') {
    layer(0,.012,.09,0,.6);
    layer(.002,.115,.121,1388);
    layer(.002,.066,.044,2617);
    layer(.003,.036,.028,4049);
  } else if(name==='chime') {
    layer(0,.211,.127,698.46);
    layer(0,.165,.054,1399);
    layer(.001,.078,.034,2591);
    layer(.002,.008,.068,0,.74);
  } else if(name==='pluck') {
    // Keep pitch stable for the fan's five-note scale.
    layer(0,.21,.128,293.665);
    layer(0,.11,.071,587.33);
    layer(.002,.06,.047,886);
    layer(0,.009,.039,0,-.19);
  } else if(name==='bloom') {
    layer(0,.15,.21,57,0,.013);
    layer(0,.11,.24,0,.044,.004);
    for(let i=0;i<20;i++)layer(.16+.29*rand(),.009,.059,0,-.55,.0008);
  } else if(name==='sizzle') {
    layer(0,.14,.115,0,-.35,.015);
    for(let i=0;i<24;i++) layer(.35*rand(),.004,.09,0,.84,.0005);
  } else if(name==='seal') {
    layer(0,.018,.18,138);
    layer(.001,.012,.14,0,.42);
    layer(.017,.128,.066,1320);
    layer(.021,.092,.039,2047);
  } else if(name==='tin') {
    layer(0,.025,.108,152);
    layer(0,.033,.19,0,.27);
    layer(.009,.053,.045,621);
    layer(.024,.051,.028,1459);
  } else if(name==='cycleBell' || name==='replyBell') {
    // A sprung thumb striker and two close rim modes that beat as they decay.
    layer(0,.009,.11,0,-.47);
    for(const f of [1728,1734,2842,4190]) layer(.006,.19,.064,f);
  } else if(name==='brake') {
    layer(0,.052,.19,0,.25);
    layer(.016,.045,.024,721);
  } else if(name==='bell') {
    for(const f of [1087,1643,2324,3161]) {
      layer(0,.158,.041,f);
      layer(.103,.114,.025,f*1.006);
    }
    layer(.002,.021,.068,0,.63);
  } else if(name==='cry') {
    // A sharp breath, a rising voiced vowel and a broken falling tail.
    layer(0,.065,.13,0,.57,.009);
    let phase=0;
    for(let i=0;i<out.length;i++){
      const t=i/rate;
      const f=344+257*Math.sin(t*6.4)+19*Math.sin(t*79)+rand()*12;
      phase+=2*PI*f/rate;
      const env=Math.min(1,t*17)*Math.max(0,1-(t-.205)*3.05);
      for(let j=1;j<=8;j++){
        const v=(j*f-1050)/380;
        out[i]+=env*Math.sin(j*phase)*(.07/j+.095*Math.exp(-v*v));
      }
    }
  } else if(name==='kinako'){
    let phase=0;
    for(let i=0;i<out.length;i++){
      const t=i/rate,u=t/.55;
      phase+=2*PI*(491+227*Math.sin(u*4.1)+9*Math.sin(t*58))/rate;
      const env=Math.min(1,t*15)*Math.min(1,(1-u)*2.3);
      out[i]=env*(.146*Math.sin(phase)+.068*Math.sin(2*phase)+
        .043*(1-u)*Math.sin(3*phase)+.022*Math.sin(4*phase));
    }
  } else if(name==='yarn'){
    layer(0,.03,.15,164);layer(0,.018,.175,0,.21);
  } else if(name==='mealTicket'){
    layer(.002,.046,.18,987);
    layer(.115,.027,.22,0,-.33);
    layer(.14,.052,.23,0,.24);
    layer(.23,.031,.13,190);
  } else if(name==='noodles'){
    layer(.01,.155,.14,0,-.48,.041);
    layer(.04,.128,.32,0,.112,.06);
    layer(.21,.065,.19,0,.27);
    layer(.33,.037,.102,716);
  } else if(name==='carDoor'){
    // Latch, panel resonance and a short rattle from the glass.
    layer(0,.018,.29,0,-.26);
    layer(.055,.068,.43,71);
    layer(.056,.05,.38,0,.086);
    layer(.073,.027,.11,366);
    layer(.113,.016,.086,0,.56);
  } else if(name==='carBrake'){
    layer(0,.11,.24,0,.15);
    layer(.032,.07,.056,1183,0,.04);
  } else if(name==='horn') {
    for(const f of [405,509])for(let i=0;i<4;i++)layer(i*.043,.066,.103,f,0,.012);
  } else if(name==='voice') {
    // A short two-vowel acknowledgment for the spatial mix. Optional
    // installed Japanese speech replaces this cue for full lines.
    layer(0,.045,.044,0,.34,.018);
    let phase=0;
    for(let i=0;i<out.length;i++){
      const t=i/rate;
      const vowel=T.MathUtils.smoothstep(t,.135,.236);
      const f=171+50*Math.sin(t*8)-33*vowel;
      phase+=2*PI*f/rate;
      const env=T.MathUtils.smoothstep(t,.032,.096)*(1-T.MathUtils.smoothstep(t,.22,.38));
      for(let j=1;j<19;j++){
        const hz=f*j;
        const peak=(center,width)=>Math.exp(-(((hz-center)/width)**2));
        const g=.29/j+.46*peak(764-464*vowel,117)+.22*peak(1270+1050*vowel,179)+.09*peak(2850,183);
        out[i]+=Math.sin(j*phase)*env*g*.103;
      }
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
  const box=$('streetSound');
  box.disabled=!window.AudioContext;
  const audioButton=$('impactAudio');
  audioButton.disabled=box.disabled;
  const syncSound=()=>{
    audioButton.setAttribute('aria-pressed',String(box.checked));
    audioButton.textContent=box.checked?'Sound on':'Sound off';
  };
  audioButton.onclick=()=>{box.checked=!box.checked;box.onchange();view.focus()};
  document.addEventListener('visibilitychange',()=>{
    const ctx=streetAudio?.ctx;
    if(!ctx) return;
    (document.hidden?ctx.suspend():ctx.resume()).catch(()=>{});
  });
  box.onchange=async()=>{
    syncSound();
    const old=streetAudio;
    streetAudio=null;
    if(old) old.ctx.close().catch(()=>{});
    if(!box.checked) return;
    let ctx;
    try {
      ctx=new AudioContext();
      streetAudio=makeStreetMix(ctx);
      await ctx.resume();
      if(streetAudio?.ctx===ctx) streetSound('stop');
    } catch {
      if(ctx && streetAudio && streetAudio.ctx!==ctx) return;
      if(ctx?.state!=='closed') ctx?.close().catch(()=>{});
      box.checked=false;
      syncSound();
      streetAudio=null;
      hint('Audio is unavailable in this browser');
    }
  };
}
const soundLabels = {
  kinako:'Cat meows',yarn:'Ball bounces',
  mealTicket:'Ticket printed',noodles:'Noodles slurp',
  carDoor:'Car door closes', carBrake:'Car brakes',
  teacup:'Porcelain clinks', cry:'Frightened shout', horn:'Car horn', cycleBell:'Bike bell', replyBell:'Cyclist rings back', brake:'Bike brakes',
  shutter:'Camera clicks', chime:'Wind chime', sizzle:'Senbei sizzles', seal:'Potter’s stamp', track:'Door slides', stop:'Door stops', bell:'Shop bell', tray:'Drink lands in tray',
  punch:'Hit', blast:'Explosion', launch:'Rocket away', crunch:'Debris falls', swipe:'Swing',
  tab:'Can opens', tin:'Tin set down', cloth:'Paper rustles', flutter:'Prints blow across the square', rattle:'Can rattles',
  emptyTile:'Empty can clatters', emptyRoad:'Empty can clatters',
  fullTile:'Can hits the tiles', fullRoad:'Can hits the road', boxRoad:'Carton drops', boxTile:'Carton drops',
};
let captionTimer;
function streetSound(name,pan=0,level=1,pitch=1,delay=0) {
  if (look.captions && soundLabels[name] && level >= .05) {
    const label = $('soundCaption');
    label.textContent = soundLabels[name] + (pan < -.35 ? ' · left' : pan > .35 ? ' · right' : '');
    label.hidden = false;
    clearTimeout(captionTimer);
    captionTimer = setTimeout(() => { label.hidden = true; }, 1600);
  }
  const a=streetAudio;
  if(!a || a.ctx.state!=='running' || level<.012 || a.active>=20) return;
  const {ctx,buffers}=a;
  if(!buffers.has(name)){
    const data=streetSample(name,ctx.sampleRate);
    const sound=ctx.createBuffer(1,data.length,ctx.sampleRate);
    sound.copyToChannel(data,0);
    buffers.set(name,sound);
  }
  const source=ctx.createBufferSource(), gain=ctx.createGain(), stereo=ctx.createStereoPanner();
  gain.gain.value=level;
  stereo.pan.value=pan;
  source.buffer=buffers.get(name);
  source.playbackRate.value=(name==='chime'||name==='pluck')?pitch:pitch*(.96+Math.random()*.08);
  source.connect(gain).connect(stereo).connect(a.bus);
  a.active++;
  source.onended=()=>{ a.active--; stereo.disconnect(); };
  source.start(ctx.currentTime+delay);
}
function soundAt(name,o,level=1,pitch=1,delay=0) {
  if((!streetAudio && !look.captions) || !o) return;
  const p=soundPose(o.x,o.z,3.4);
  if(p.d<20) streetSound(name,p.pan,level*p.gain,pitch,delay);
}
function shoeSurface(x,z) {
  const s=marketSite(x,z);
  if(s && s.depth>.3 && s.side<0 && s.bay===9) return 'wood';
  if(s || templeWay(x,z)) return 'step';
  // Use the surveyed road width, excluding its sidewalk on either side.
  for(let i=-1;i<=1;i++) for(let j=-1;j<=1;j++){
    for(const [a,b,c,d,k] of sectors.get(hash(x+i*size,z+j*size,size))?.roads || []) {
      const dx=c-a,dz=d-b;
      const t=clamp(((x-a)*dx+(z-b)*dz)/(dx*dx+dz*dz||1),0,1);
      if(Math.hypot(a+t*dx-x,b+t*dz-z)<widths[k]*.5) return 'road';
    }
  }
  return 'step';
}
function stepSound(x,z,side,wet) {
  if(!streetAudio) return;
  const pan=side*.145, surface=shoeSurface(x,z);
  // A single primary sound per heel strike. Wet rubber and loose
  // clothing add a quieter tail on alternate steps.
  streetSound(wet>.48?'splash':surface,pan,1,side>0?1.033:.976);
  if(wet>.32 && side>0 && surface==='step') streetSound('squeak',pan,.59);
  if(side<0) streetSound('cloth',-.1,.43);
}
