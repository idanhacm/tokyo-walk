// Weather lives in the ward, independently of the movement clock. Only
// explicit changes run with moving life disabled. No player, city or NPC
// state is re-created, even when the next choice interrupts a transition.
function changeWeather(name) {
  if(!['','fair','overcast','drizzle','mist','rain','after'].includes(name)) return false;
  const query = new URLSearchParams(typeof location==='object'?location.search:'');
  if(name) query.set('weather',name);
  else query.delete('weather');
  weather.choice=name;
  const to=weatherPlan(cloudDay.day,cloudDay.warm,'?'+query);
  const from=weather.plan.lights.map(w=>({...w}));
  weather.plan={...to,lights:from.map(w=>({...w}))};
  weather.change={to,from,time:0,duration:reduced ? .35 : 7,paint:0};
  weather.moisture=surfaceWet.value;
  weather.drying=false;
  dirty=true;
  return true;
}
function weatherStep(dt) {
  const front=weather.change;
  if(!front && !weather.drying) return false;
  if(front) {
    front.time+=dt;
    front.paint-=dt;
    const t=clamp(front.time/front.duration,0,1);
    if(front.paint>0 && t<1) return true;
    front.paint=1/15;
    // Cloud builds first. Rain trails it on the way in, falls away
    // first on the way out. Water lingers after the last falling drop.
    for(let n=0;n<3;n++) {
      const a=front.from[n], b=front.to.lights[n], w=weather.plan.lights[n];
      for(const k of ['rain','fine','mist','cover','wet']) {
        const fall=k==='rain'||k==='wet';
        const delay=fall ? (b.rain>a.rain ? .19 : 0) : (b.cover<a.cover ? .18 : 0);
        const f=T.MathUtils.smoothstep(t,delay,delay+.81);
        w[k]=a[k]+(b[k]-a[k])*f;
      }
      w.name=t<.5?a.name:b.name;
    }
    if(t>=1) {
      weather.change=null;
      weather.plan=front.to;
      if (typeof glazing === 'object') glazing.revision++;
      weather.lastLife=lifeTime.value;
    }
    const w=weatherAt(mode);
    weather.moisture=Math.max(weather.moisture,w.wet);
    if(t>=1) {
      weather.residual=w.name==='after' ? 0 : w.wet;
      weather.drying=weather.moisture>weather.residual;
    }
    const s=weatherSky(mode,skyModes[mode]);
    skyUniformsFor(mode);
    scene.environmentIntensity=s.env;
    scene.fog.color.setRGB(...s.away);
    farUniforms.farBeacon.value.y=scene.fog.density=s.density;
    weatherLight(mode,true);
    cloudState.wanted=CLOUD_SETTLE;
    if(t>=1) {
      skyRefreshProbe(mode);
      cloudReset();
      if(!weather.drying) weather.moisture=null;
    }
    if(crowd.ready && crowd.drawMembers) {
      for(const m of crowd.members) if(m.on) weatherClothing(m,w);
      for(const m of market.people) residentDressForWeather(m,w.rain>.19);
      crowdLists();
    }
    return true;
  }
  if(!look.life) return false;
  if(!(weather.moisture>0)) { weather.drying=false; weather.moisture=null; return false; }
  // Slow enough for a block's walk. Drying has no idle animation cost.
  const elapsed=lifeTime.value-weather.lastLife;
  if(elapsed<.1 && elapsed>=0) return false;
  weather.lastLife=lifeTime.value;
  const w=weatherAt(mode);
  weather.moisture=Math.max(weather.residual,weather.moisture-clamp(elapsed,0,.5)/105);
  if(w.name==='after') w.wet=weather.moisture;
  if(weather.moisture===weather.residual) {
    weather.drying=false;
    weather.moisture=null;
    rainWeather(true);
  }
  return true;
}
function weatherClothing(m,w) {
  const Z=PEOPLE_ZONES,F=PEOPLE_F3,d=m.data;
  const occupied=(d[27]&((1<<(Z.walker-8))|(1<<(Z.suitcase-8))|(1<<(Z.stick-8)))) ||
    ((d[20]>>PEOPLE_F2.item)&3) || m.hold;
  if(m.agent.bike || m.kind==='child' || m.pose===3 || m.kimono || occupied) return;
  const open=w.rain>(.09+.97*((m.agent.seed*.01319+m.i*.77)%1));
  const mask=1<<Z.umbrella;
  if(open) {
    if(!(d[4]&mask)) {
      m.furl=1;
      d[4]|=mask;
      d[27]&=~((1<<(Z.folded-8))|(1<<F.pockets));
    }
  } else if(d[4]&mask) {
    d[4]&=~mask;
    d[27]|=1<<(Z.folded-8);
  }
}
