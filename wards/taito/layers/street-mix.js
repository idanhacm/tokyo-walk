// Local, procedural ambience. One shared room return, four bounded stereo
// loops and short positional one-shots. Silence until explicitly enabled.
function soundPose(x,z,radius=5) {
  const dx=x-player.x,dz=z-player.z,d=Math.hypot(dx,dz);
  return {pan:clamp((dx*Math.cos(player.yaw)+dz*Math.sin(player.yaw))/Math.max(1,d),-.96,.96),
    gain:1/(1+(d/radius)**2), d};
}
function streetRoom() {
  const room=typeof insideHome==='function' && insideHome(player.x,player.z);
  const shade=room?1:marketShade(player.x,player.z);
  let shut=room ? .58 : 0;
  for(const door of streetObjects.doors) {
    if(Math.abs(door.x-player.x)>6 || Math.abs(door.z-player.z)>6) continue;
    const [u,v]=relativeTo(door,player.x,player.z);
    if(Math.abs(u)<2.43 && v<0 && v>-4)
      shut=Math.max(shut,(1-door.open)*T.MathUtils.smoothstep(-v,.01,.38));
  }
  return {shade,shut,gain:(1-.34*shade)*(1-.69*shut),
    cutoff:16500*(1-.53*shade)*(1-.85*shut)};
}
function ambientSample(kind,rate) {
  const rnd=random(113+kind.charCodeAt(0)*53), frames=rate*4, data=new Float32Array(frames);
  let bass=0,mid=0,treble=0,tap=0;
  for(let i=0;i<frames;i++) {
    const t=i/rate, n=2*rnd()-1;
    bass+=(n-bass)*Math.min(.9,640/rate);
    mid+=(n-mid)*Math.min(.9,5300/rate);
    treble+=(n-treble)*Math.min(.9,19300/rate);
    let v;
    if(kind==='rail') {
      const beat=Math.exp(-26*(t%.5))+.63*Math.exp(-30*((t+.38)%.5));
      v=bass*(.82+beat)+mid*(.045+.21*beat)+.028*Math.sin(2*PI*77*t)+.014*Math.sin(2*PI*153*t);
    } else if(kind==='motor') {
      const phase=2*PI*41*t+.24*Math.sin(PI*3*t);
      v=.14*Math.sin(phase)+.1*Math.sin(2*phase)+.037*Math.sin(5*phase)+.34*bass;
    } else if(kind==='cycle') {
      const tick=Math.exp(-270*(t%.03125));
      v=(mid-bass)*.21+(n-treble)*tick*.11+tick*.035*Math.sin(2*PI*1350*t);
    } else {
      const roof=kind==='awning';
      if(rnd()<(roof?116:285)/rate) tap=.1+.9*rnd();
      tap*=Math.exp(-(roof?99:210)/rate);
      v=roof ? (.18*mid+.12*bass)+tap*(.29*mid+.08*Math.sin(2*PI*791*t)) :
        mid*.125+.06*(treble-mid)+tap*.09*(n-mid);
    }
    data[i]=v*Math.min(1,i/(rate*.015),(frames-i-1)/(rate*.015));
  }
  return data;
}
function makeStreetMix(ctx) {
  const bus=ctx.createGain(), outside=ctx.createBiquadFilter(), room=ctx.createGain(), master=ctx.createGain();
  const mix={ctx,bus,outside,room,master,buffers:new Map(),loops:{},next:0,active:0};
  master.gain.value=.84;
  master.connect(ctx.destination);
  bus.connect(master);
  outside.type='lowpass';
  outside.frequency.value=16500;
  outside.Q.value=-3;
  outside.connect(bus);
  // Early reflections and a short diffuse tail, louder inside timber rooms.
  const ir=ctx.createBuffer(2,Math.floor(ctx.sampleRate*.38),ctx.sampleRate);
  for(let k=0;k<2;k++) {
    const ch=ir.getChannelData(k),rand=random(817+k);
    for(let i=0;i<ch.length;i++){
      const t=i/ctx.sampleRate;
      if(t>.019) ch[i]=(2*rand()-1)*.065*Math.exp(-t*17);
    }
    for(const [d,g] of [[.012,.6],[.019,-.41],[.033,.28],[.056,-.17]])
      ch[Math.round((d+k*.0017)*ctx.sampleRate)]=g;
  }
  const echo=ctx.createConvolver();
  echo.normalize=false;
  echo.buffer=ir;
  room.gain.value=.02;
  bus.connect(echo).connect(room).connect(master);
  return mix;
}
function ambientVoice(a,kind,level,pan,rate=1) {
  let channel=a.loops[kind];
  if(!channel && level<=.001) return;
  const ctx=a.ctx;
  if(!channel) {
    const source=ctx.createBufferSource(), stereo=ctx.createStereoPanner(), gain=ctx.createGain();
    const data=ambientSample(kind,ctx.sampleRate);
    source.buffer=ctx.createBuffer(1,data.length,ctx.sampleRate);
    source.buffer.copyToChannel(data,0);
    source.loop=true;
    gain.gain.value=0;
    source.connect(gain).connect(stereo).connect(kind==='awning'?a.bus:a.outside);
    source.start();
    channel=a.loops[kind]={source,gain,stereo};
  }
  const time=ctx.currentTime;
  if(level<=.001) {
    channel.quiet??=time;
    if(time-channel.quiet>.9) {
      channel.source.stop();
      channel.stereo.disconnect();
      delete a.loops[kind];
      return;
    }
  } else channel.quiet=null;
  channel.gain.gain.setTargetAtTime(level,time,.103);
  channel.stereo.pan.setTargetAtTime(pan,time,.082);
  channel.source.playbackRate.setTargetAtTime(rate,time,.12);
}
function streetMixTick() {
  const a=streetAudio;
  if(!a || a.ctx.state!=='running') return;
  const time=a.ctx.currentTime;
  if(time<a.next) return;
  a.next=time+.065;
  const room=streetRoom(), w=rainState.weather;
  a.outside.frequency.setTargetAtTime(room.cutoff,time,.11);
  a.room.gain.setTargetAtTime(.025+.21*room.shade,time,.13);
  const site=marketSite(player.x,player.z);
  const inside=w.rain>0 && waterExposure(player.x,player.z)===0;
  const lip=site ? Math.abs(site.depth+1.34) : 99;
  const pan=site ? -site.side*Math.cos(player.yaw-.076)*Math.sign(site.depth+1.34) : 0;
  ambientVoice(a,'rain',w.rain*(inside?.19:.56)*room.gain,0,.96-.17*w.fine);
  ambientVoice(a,'awning',w.rain*(site?.41/(1+(lip/2.6)**2):inside?.14:0)*(1-.55*room.shut),pan*.68);
  const moving=look.life && overlay.hidden && performance.now()-life.stirred<LIFE_REST;
  let bike=null,pace=1;
  if(moving) for(const b of crowd.agents) {
    if(!b.on || !b.bike || b.v<.55) continue;
    const p=soundPose(b.x,b.z,3.8);
    if(p.d<18 && (!bike || p.d<bike.d)) {bike=p;pace=b.v;}
  }
  const own=overlay.hidden && typeof streetRiding==='function' && streetRiding() ? (sprint.run.car?0:Math.abs(sprint.run.speed)) : 0;
  if(own>.45) ambientVoice(a,'cycle',Math.min(.31,own*.065)*room.gain,0,clamp(.58+own*.134,.6,1.8));
  else ambientVoice(a,'cycle',bike?.gain*.43*room.gain||0,bike?.pan||0,clamp(pace/3,.6,1.62));
  const car=overlay.hidden && typeof streetRiding==='function' && streetRiding() && sprint.run.car;
  const speed=car?Math.abs(sprint.run.speed):0;
  ambientVoice(a,'motor',car ? .13+.016*speed : 0,0,.81+speed*.13);
  const rail=moving && trains.audible;
  const p=rail && Math.abs(lifeTime.value-rail.time)<.75 ? soundPose(rail.x,rail.z,44):null;
  ambientVoice(a,'rail',p?.gain*.52*room.gain||0,p?.pan||0);
}
