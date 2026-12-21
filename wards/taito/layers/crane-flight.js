// Nine pairs of floating seals on the way to Nami's. Each row contains one
// member of a guaranteed solution. Rotating a pair preserves that property.
const flight={
  key:'tokyo-walk:taito:paper-wishes:1', names:['Sun','Moon','Blossom'],
  colors:['#ffbf43','#61e4ec','#ff91ad'], run:null, kit:null, book:null,
};
function craneBook(raw) {
  const score=v=>Number.isInteger(v)&&v>0&&v<10000?v:0;
  return {birds:Number.isInteger(raw?.birds)&&raw.birds>=0&&raw.birds<=7?raw.birds:0,
    best:[score(raw?.best?.[0]),score(raw?.best?.[1])], full:raw?.full===true};
}
function craneRare(day,gust,round) {
  return round ? (day+round+Number(gust))%3 : -1;
}
function craneCourse(day,gust,round=0) {
  const roll=random(Math.imul(day,0x9e3779b1)^(gust?0x71e0a530:0x4ab024a3)^Math.imul(round,0x27d4eb2d));
  const rare=craneRare(day,gust,round);
  const line=[0,0,0,1,1,1,2,2,2];
  for(let i=8;i;i--){
    const j=Math.floor(roll()*(i+1));
    [line[i],line[j]]=[line[j],line[i]];
  }
  const rows=line.map((a,i)=>{
    // On follow-up routes the rare seal has no spare copies.
    let b=(a+1+Math.floor(roll()*2))%3;
    if(b===rare)b=3-a-rare;
    return {n:11+i*5.65, seals:roll()<.5?[a,b]:[b,a],
      spread:i===0?1.24:.91+.56*roll(), phase:roll()*2*PI};
  });
  // A valid solution must take both sides. If one side alone works,
  // swap a pair that breaks it without making the other side a winner.
  const straight=side=>[0,1,2].every(id=>rows.filter(r=>r.seals[side]===id).length===3);
  if(straight(0)||straight(1))for(const row of rows) {
    row.seals.reverse();
    if(!straight(0)&&!straight(1))break;
    row.seals.reverse();
  }
  return rows;
}
function craneNew(day,gust=false,round=0,delivery=false) {
  // Use a separate sequence on the second stretch without changing the
  // real calendar day used for records, retries and pauses.
  const seed=delivery?day+8537:day;
  return {day,gust,round,delivery,rare:craneRare(seed,gust,round),course:craneCourse(seed,gust,round),n:4.5,x:0,v:0,at:0,score:0,counts:[0,0,0],
    speed:0,age:0,links:0,perfect:0,mask:0,focus:2.4,slow:false,miss:0,
    ready:true,finished:false,paused:false,glints:[],line:'',until:0};
}
function craneLane(run,row,i) {
  return (i?1:-1)*row.spread+(run.gust ? .39*Math.sin(row.phase+run.age*2.25) : 0);
}
function craneTake(r,row) {
  const a=craneLane(r,row,0),b=craneLane(r,row,1);
  const left=r.x<=(a+b)/2, lane=left?a:b, error=Math.abs(r.x-lane);
  const hit=error<=(r.gust ? .56 : .68);
  row.choice=hit?Number(!left):-1;
  r.at++;
  r.until=r.age+.92;
  if(!hit) {
    r.miss++;
    r.links=0;
    r.line='Missed · '+(r.x<lane?'steer further right':'steer further left');
    return null;
  }
  const id=row.seals[left?0:1], perfect=error<=.24;
  const formed=++r.counts[id]===3;
  r.links++;
  if(perfect) {r.perfect++;r.focus=Math.min(2.4,r.focus+.38)}
  if(formed) r.mask|=1<<id;
  const points=100+(perfect?60:0)+10*(r.links-1)+(formed?300:0);
  r.score+=points;
  r.line=formed?flight.names[id]+' crane joins you!':(perfect?'Perfect':'Caught')+'   +'+points;
  r.glints.push({x:lane,n:row.n,id,age:0});
  return {id,formed,perfect};
}
// Integration and hit tests share the same clock. Slow flight spends real
// seconds, while the feathers, steering targets and forward speed slow down.
function craneMove(r,dt,steer,aim,focus,take) {
  if(r.ready||r.paused||r.finished||dt<=0)return;
  const steps=Math.ceil(dt*120), h=dt/steps;
  for(let i=0;i<steps&&!r.finished;i++){
    r.slow=focus && r.focus>0;
    if(r.slow)r.focus=Math.max(0,r.focus-h);
    const t=h*(r.slow ? .38 : 1);
    r.age+=t;
    const want=aim==null?steer:clamp((aim-r.x)*2.5,-1,1);
    r.v+=(want*5.2-r.v)*(1-Math.exp(-h*17));
    // Let a held direction catch an outside seal on the calm course.
    // Release early for a centred catch. Gusts need room for the drift.
    const limit=r.gust?1.93:1.768;
    r.x=clamp(r.x+r.v*h,-limit,limit);
    if(Math.abs(r.x)>=limit)r.v=0;
    r.speed=(r.gust?6.2:3.95)*(1+.16*r.at/9);
    r.n+=t*r.speed;
    for(const g of r.glints) g.age+=t;
    if(r.glints[0]?.age>.65)r.glints.shift();
    const row=r.course[r.at];
    if(row && r.n>=row.n) take(craneTake(r,row));
    if(r.n>=60.5) {r.finished=true;r.n=60.5;r.slow=false}
  }
}
function craneResult(r,b) {
  const slot=+r.gust;
  r.fresh=r.mask&~b.birds;
  r.record=r.score>b.best[slot];
  b.best[slot]=Math.max(r.score,b.best[slot]);
  b.birds|=r.mask;
  b.full||=r.mask===7;
}
function craneKey(e,k) {
  const r=flight.run;
  if(!r)return false;
  if(e.metaKey||e.altKey||e.ctrlKey)return true;
  if(k==='Tab'){
    const live=[...$('craneLive').querySelectorAll('button')].filter(b=>b.offsetParent&&!b.disabled);
    const index=live.indexOf(document.activeElement);
    if(live.length)live[(index+(e.shiftKey?-1:1)+live.length)%live.length].focus();
    e.preventDefault();
    return true;
  }
  if((k==='Space'||k==='Enter')&&e.target.tagName==='BUTTON')return true;
  e.preventDefault();
  if(['KeyA','KeyD','ArrowLeft','ArrowRight','Space'].includes(k)){
    keys.add(k);
    if(k!=='Space')r.aim=null;
    if(!r.paused&&r.ready){r.ready=false;craneHud(true)}
  }
  if(!e.repeat) {
    if(r.finished&&/^Digit[1-9]$/.test(k))craneFlip(+k.at(-1)-1);
    else if(k==='Escape') craneExit(false);
    else if(k==='KeyR') craneRetry(r.gust);
    else if(k==='KeyN')light();
    else if(k==='KeyP')photo();
    else if(k==='Enter'||k==='KeyE')cranePrimary();
    else if(k==='KeyF'&&r.finished)craneNext();
    else if(k==='KeyG'&&r.finished)craneRetry(!r.gust);
    else if(k==='KeyM')cranePause();
  }
  return true;
}
function cranePad(g,pressed,dead) {
  const r=flight.run;
  r.pad=dead(g.axes[0]||0)+Number(g.buttons[15].pressed)-Number(g.buttons[14].pressed);
  if(Math.abs(r.pad)>.05&&!r.ready)r.aim=null;
  r.padSlow=g.buttons[0].pressed&&!r.ready&&!r.paused;
  if(r.finished&&r.mask===7&&pressed(4))craneNext();
  else if(r.finished&&r.mask!==7&&(pressed(14)||pressed(15))){
    r.slot=((r.slot??(pressed(14)?0:8))+(pressed(14)?8:1))%9;
    $('cranePick'+r.slot).focus();
  } else if(r.finished&&r.slot!=null&&(pressed(12)||pressed(13)))craneFlip(r.slot);
  else if(pressed(1))craneExit(false);
  else if(pressed(2))craneRetry(r.gust);
  else if(pressed(3)&&r.finished)craneRetry(!r.gust);
  else if(pressed(9))cranePause();
  else if(pressed(0)&&(r.finished||r.ready||r.paused))cranePrimary();
}
function cranePause() {
  const r=flight.run;
  if(!r||r.finished||r.ready)return;
  r.paused=!r.paused;
  r.touchSlow=false;r.padSlow=false;
  reset();view.focus();craneHud(true);
}
function cranePrimary() {
  const r=flight.run;
  if(!r)return;
  if(r.finished)return craneExit(true);
  if(r.paused)return cranePause();
  r.ready=false;
  view.focus();
  craneHud(true);
}
function craneStart(delivery=false) {
  if(typeof impact==='object' && impact.active)impactMode(false);
  if(flight.run||riverFan.show||sprint.active)return;
  if(delivery && (teaTrip.job.stage!=='paper'||teaTarget()?.name!=='stock'))return;
  if(streetObjects.seat||streetObjects.drink||samples.held||grill.batch||teaTrip.item?.grip||
     teaTrip.item?.transfer||market.talking||(guide&&!delivery)||postcards.current>=0) {
    menu();
    hint('Finish your interaction and pause any active guide before flying.',3900);
    return;
  }
  menu();
  if(locked())document.exitPointerLock();
  flight.back={delivery,place:['Walk','',player.x,player.z,player.yaw,player.pitch],hud:$('hud').hidden};
  savePlace();
  riverQuiet();
  const [,,x,z,yaw]=stops[0];
  flight.back.traveled=!delivery&&Math.hypot(x-player.x,z-player.z)>25;
  if(flight.back.traveled)travel(['Kaminarimon','',x,z,yaw,0]);
  $('hud').hidden=$('craneLive').hidden=false;
  $('hint').hidden=true;
  flight.kit??=craneKit();
  flight.kit.root.visible=true;
  flight.kit.bird.visible=!delivery;
  flight.kit.indigo.visible=delivery;
  craneRetry(false);
}
function craneNext() {
  const r=flight.run;
  if(r?.finished&&r.mask===7)craneRetry(r.gust,true);
}
function craneRetry(gust,next=false) {
  reset();
  const old=flight.run,day=teaDay();
  const same=old && old.day===day && old.gust===gust;
  const delivery=flight.back.delivery;
  const r=flight.run=craneNew(day,gust,same?old.round+Number(next):0,delivery);
  if(same&&!next)r.plan=old.plan;
  $('craneSheet').scrollTop=0;
  $('craneDock').hidden=true;
  flight.shape.visible=false;
  for(const [j,row] of r.course.entries())for(let i=0;i<2;i++){
    const token=flight.kit.tokens[j*2+i];
    token.material=flight.kit.inks[row.seals[i]];
  }
  view.focus();
  cranePose(r);
  craneHud(true);
  dirty=true;
}
function craneExit(land,restore=true) {
  const r=flight.run;
  if(!r)return;
  flight.run=null;
  flight.kit.root.visible=false;
  $('craneLive').hidden=true;
  $('hud').hidden=flight.back.hud;
  reset();
  if(!restore)return;
  if(land&&r.finished&&r.delivery) {
    const tray=teaTrip.destination;
    travel(['Isao’s fan stall','Nakamise',tray.x-tray.s*1.23,tray.z+tray.c*1.23,.076+PI/2,-.51]);
    view.focus();
    hint('Rin’s paper is dry. Unfold it on the red tray.',3900);
  } else if(land&&r.finished) {
    const p=cranePoint(-2.13,61);
    travel(['Nami’s tea shop','Nakamise',p.x,p.z,.076-PI/2,.09]);
    view.focus();
    if(teaOffer())teaJournal();
    else hint(flight.book.birds?'Nami’s tea shop · Your cranes hang by the navy curtains.':'Nami’s tea shop',3800);
  } else if(flight.back.traveled)travel(flight.back.place);
  else view.focus();
  savePlace();
  dirty=true;
}
function craneStep(dt) {
  const r=flight.run;
  if(!r||r.finished||r.ready||r.paused||document.hidden)return;
  const steer=clamp(+keys.has('KeyD')+keys.has('ArrowRight')-keys.has('KeyA')-keys.has('ArrowLeft')+(r.pad||0),-1,1);
  craneMove(r,dt,steer,r.aim,keys.has('Space')||r.padSlow||r.touchSlow,event=>{
    if(event)streetSound('pluck',r.x*.34,.86,riverFan.pitches[event.id+(event.perfect?2:0)]);
    else streetSound('cloth',0,.7);
    if(event?.formed)streetSound('bell',r.x*.3,.59,1.24);
  });
  if(r.finished) {
    $('craneSheet').scrollTop=0;
    craneResult(r,flight.book);
    try {localStorage.setItem(flight.key,JSON.stringify(flight.book))}
    catch {r.temporary=true}
    r.plan=r.course.map((row,i)=>row.choice<0?(r.plan?.[i]??0):row.choice);
    craneDisplay();
    streetSound('seal',0,1.1);
  }
  cranePose(r);
  craneHud();
  dirty=true;
}
