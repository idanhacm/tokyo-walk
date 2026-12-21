function craneAtGate() {
  if(typeof impact==='object' && impact.active)return false;
  if(!flight.shape||flight.run||riverFan.show||sprint.active||!overlay.hidden||guide||
     postcards.current>=0||streetObjects.seat||streetObjects.drink||samples.held||
     teaTrip.item?.grip||teaTrip.item?.transfer||market.talking||grill.batch)return false;
  const [u,v]=relativeTo(teaTrip.frame,player.x,player.z);
  return Math.abs(u)<2.5 && v>15.65 && v<21.8 && Math.cos(player.yaw-.076)>.78 && Math.abs(player.pitch)<.56;
}
function craneStreet(dt) {
  if(!flight.shape||flight.run)return;
  const f=flight,show=craneAtGate();
  if(f.shape.visible!==show){f.shape.visible=show;dirty=true}
  if(show){
    const p=cranePoint(Math.min(1.03,camera.aspect*.95),-14.18);
    f.shape.position.x=p.x;
    f.shape.position.z=p.z;
  }
  $('craneDock').hidden=!show;
  if((show||f.book.birds&&Math.hypot(player.x-teaTrip.home.x,player.z-teaTrip.home.z)<11)&&!reduced&&look.life) {
    f.t+=dt;
    // Do not keep an otherwise idle high-detail scene awake forever.
    if(f.t>9 && performance.now()-life.stirred>14000)return;
    if(show) {
      f.shape.position.y=2.08+.069*Math.sin(f.t*2.5);
      f.shape.rotation.y=-.81+.24*Math.sin(f.t*1.7);
      craneFlap(f.shape,f.t*4.3,.39);
    } else f.mobile.forEach((o,i)=>o.rotation.y=.71+.46*Math.sin(f.t*1.25+i));
    dirty=true;
  }
}
function craneHud(force=false) {
  const r=flight.run, b=flight.book;
  const tick=Math.floor(r.age*30);
  if(!force&&tick===r.hudTick&&!r.finished)return;
  r.hudTick=tick;
  const set=(id,text)=>{if($(id).textContent!==text)$(id).textContent=text};
  const result=r.finished,ready=r.ready,paused=r.paused;
  const panel=ready||result||paused;
  $('craneSheet').hidden=!panel;
  $('cranePlan').hidden=!result||r.mask===7;
  $('craneNext').hidden=!result||r.mask!==7;
  $('craneLive').classList.toggle('panelOpen',panel);
  $('craneSlow').hidden=$('cranePause').hidden=panel;
  $('craneRetry').hidden=$('craneGust').hidden=!result;
  $('craneFocus').style.width=r.focus/2.4*100+'%';
  $('craneSlow').classList.toggle('held',r.slow);
  $('craneSlow').classList.toggle('empty',!r.focus);
  $('craneSlow').setAttribute('aria-pressed',String(!!r.slow));
  $('craneDistance').style.width=((r.n-4.5)/56*100)+'%';
  set('cranePoints',String(r.score));
  set('craneMessage',r.age<r.until?r.line:r.slow?'Slow glide':r.at+' / 9');
  set('craneRoute',r.round?'Route '+(r.round+1):r.gust?'Gusts':'Paper wishes');
  for(let i=0;i<3;i++) {
    const n=r.counts[i];
    set('countBird'+i,n>=3?'✓':n+'/3');
    $('sealBird'+i).classList.toggle('folded',n>=3);
  }
  if(!panel)return;
  const pad=padButtons.length, touch=matchMedia('(pointer: coarse)').matches;
  let title='Fly to Nami’s tea shop';
  const controls=pad?'Steer with the left stick. Hold A to slow down.':touch?
    'Drag sideways to steer. Hold Slow with a second finger.':
    'Steer with ← → or drag. Hold Space to slow down.';
  let detail='Choose one seal per pair. Three matching seals make a crane. Get three of each for a flock.';
  let foot=controls;
  if(r.delivery){
    title='Fly Rin’s paper to Isao';
    detail='Land near the red tray to rewrap the tin. Try for three of each seal on the way.';
  }
  if(paused)title='Flight paused';
  if(r.plan)detail='The gold pointer marks the route you chose. Steer into the marked seals to follow it.';
  if(result) {
    const n=r.counts.filter(c=>c>=3).length;
    const found=flight.names.filter((_,i)=>r.fresh&(1<<i));
    title=n===3?'A perfect flock':n?n+' crane'+(n>1?'s':'')+' for Nami':'One more flight?';
    detail=found.length?found.join(' + ')+' now hang'+(found.length===1?'s':'')+' at Nami’s shop. ':
      n?'You brought '+(9-r.miss)+' seals to the tea shop. ':'Find three matching seals in one flight. ';
    if(n===3)detail+='Two paper cranes will fly through the River lights finale.';
    else if(b.birds===7&&!b.full)detail+='Fold all three in one flight to change the fireworks.';
    else if(b.full)detail+='Your crane finale is unlocked.';
    else detail+='Still missing '+flight.names.filter((_,i)=>!(b.birds&(1<<i))).join(' and ')+'.';
    if(r.delivery){
      title='Rin’s paper is dry';
      detail=n===3?'You folded all three cranes. Land at Isao’s stall and rewrap the tea.':
        'Land beside Isao’s red tray. Unfold your crane to rewrap the tea.';
    }
    if(n===3){
      set('craneNext',(pad?'LB  ·  ':'')+'New route');
    } else cranePlan();
    foot=(r.record?'New best! ':'Best '+b.best[+r.gust]+'   ·   ')+r.perfect+' perfect   ·   '+(r.temporary?'Session only':r.gust?'Gusts':'Calm');
  } else if(r.gust&&!r.plan)detail='The seals drift in the wind. A perfect catch restores a little slow flight.';
  if(r.round&&!result&&!paused){
    title=flight.names[r.rare]+' appears only three times';
    detail='Catch it every time. Split the other six between '+flight.names.filter((_,i)=>i!==r.rare).join(' and ')+'.'+(r.plan?' Gold marks your plan.':'');
  }
  set('craneTitle',title);
  set('craneIntro',detail);
  set('craneTip',foot);
  set('craneGo',(pad?'A  ·  ':'')+(result?(r.delivery?'Land by Isao':'Meet Nami'):paused?'Resume':'Launch'));
  set('craneRetry',pad?'X  ·  Retry':'Fly again');
  set('craneGust',(pad?'Y  ·  ':'')+(r.gust?'Calm':'Try gusts'));
  set('craneLeave',pad?'B  ·  Return':'Return');
}
function bindCranes() {
  const f=flight;
  try {f.book=craneBook(JSON.parse(localStorage.getItem(f.key)))}
  catch {f.book=craneBook(null)}
  f.t=0;
  f.shape=craneModel();
  const p=cranePoint(1.03,-14.18);
  f.shape.position.set(p.x,2.08,p.z);
  f.shape.rotation.set(-.09,-.81,.15);
  f.shape.scale.setScalar(.86);
  craneFlap(f.shape,0,0);
  f.shape.visible=false;
  scene.add(f.shape);
  f.mobile=f.names.map((name,i)=>{
    // Three silk loops under the lintel, beside the navy noren.
    const g=new T.Group(),bird=craneModel(i);
    bird.scale.setScalar(.29);
    craneFlap(bird,0,0);
    const length=.35+[.17,0,.09][i];
    const cord=new T.Mesh(new T.CylinderGeometry(.004,.004,length,5),new T.MeshBasicMaterial({color:0xffce73}));
    cord.position.y=length/2;
    g.add(bird,cord);
    const pin=cranePoint(-3.86,61.38+i*.323);
    g.position.set(pin.x,2.35-length,pin.z);
    g.rotation.y=.71;
    scene.add(g);
    const ctx=$('birdArt'+i).getContext('2d');
    ctx.save();ctx.scale(.25,.25);craneSeal(ctx,i);ctx.restore();
    return g;
  });
  for(let i=0;i<9;i++){
    const pick=$('cranePick'+i);
    pick.onclick=()=>craneFlip(i);
  }
  craneDisplay();
  $('craneMap').hidden=false;
  $('craneDock').onclick=$('craneMap').onclick=()=>craneStart();
  $('craneLeave').onclick=()=>craneExit(false);
  $('craneGo').onclick=cranePrimary;
  $('craneRetry').onclick=()=>craneRetry(f.run.gust);
  $('craneGust').onclick=()=>craneRetry(!f.run.gust);
  $('cranePause').onclick=cranePause;
  $('craneNext').onclick=craneNext;
  const slow=$('craneSlow'), field=$('craneField');
  slow.onkeydown=e=>{
    if(f.run&&(e.code==='Space'||e.code==='Enter'))f.run.touchSlow=true;
  };
  slow.onkeyup=slow.onblur=()=>{if(f.run)f.run.touchSlow=false};
  slow.onpointerdown=e=>{
    if(!f.run||e.button)return;
    slow.setPointerCapture(e.pointerId);
    f.run.touchSlow=true;
    e.preventDefault();
  };
  slow.onpointercancel=slow.onlostpointercapture=()=>{if(f.run)f.run.touchSlow=false};
  const steer=e=>{
    const r=f.run;
    if(!r||r.finished||r.paused||r.ready)return;
    const u=e.clientX/innerWidth-.5;
    // The far seal appears closer to the centre in perspective. A tap
    // each side chooses a line, a drag towards the edge trims the bank.
    r.aim=Math.sign(u)*Math.min(1.92,Math.abs(u)*2.26+Math.min(.83,Math.abs(u)*11));
    if(document.activeElement!==view)view.focus();
  };
  field.onpointerdown=e=>{
    if(e.button)return;
    field.setPointerCapture(e.pointerId);
    steer(e);
  };
  field.onpointermove=e=>{if(field.hasPointerCapture(e.pointerId))steer(e)};
  addEventListener('blur',()=>{if(f.run&&!f.run.paused)cranePause()});
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&f.run&&!f.run.paused)cranePause()});
  craneStreet(0);
}
// Edit the last route while it is fresh in memory. The little pointer is a
// reminder in the world only. Every seal still has to be caught by steering.
function craneFlip(i) {
  const r=flight.run;
  if(!r?.finished||r.mask===7)return;
  r.plan[i]^=1;
  cranePlan();
}
function cranePlan() {
  const r=flight.run, counts=[0,0,0];
  for(const [i,row] of r.course.entries()){
    const btn=$('cranePick'+i), side=r.plan[i], id=row.seals[side];
    counts[id]++;
    btn.firstElementChild.textContent=['☀','☾','✿'][id];
    btn.lastElementChild.textContent=side?'R':'L';
    btn.style.setProperty('--ink',flight.colors[id]);
    btn.setAttribute('aria-label','Pair '+(i+1)+', '+(side?'right ':'left ')+flight.names[id]+
      '. Switch to '+flight.names[row.seals[1-side]]);
    btn.classList.toggle('missed',row.choice<0);
  }
  const solved=counts.every(x=>x===3);
  $('craneTotals').textContent=counts.map((n,j)=>flight.names[j]+' '+n).join('    ·    ')+(solved?'   ✓':'');
  $('craneTotals').classList.toggle('solved',solved);
  $('cranePlanTitle').textContent=padButtons.length?'Plan 3 of each · ← → select, ↑ swaps':'Plan 3 of each · Tap a seal to swap sides';
}
