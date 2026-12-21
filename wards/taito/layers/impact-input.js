function impactTool(n) {
  if(!impact.active)impactMode(true);
  if(!impact.active)return;
  if(impact.held)impactThrow(true);
  impact.tool=n;
  impact.swing=0;
  dirty=true;
  impactHud();
}
function impactMode(on) {
  const s=impact;
  if(on===s.active)return;
  if(on){
    if(session || flight.run || sprint.active || riverFan.show) {
      hint('Return to a solo walk to use Impact.');
      return;
    }
    if(!overlay.hidden)menu();
    photoStop();
    sampleReset();
    endPull();
    if(market.talking)endConversation();
    streetObjects.seat=null;
    s.art??=impactArsenal();
    impactProps();
    s.active=true;
    // A held can, carton or tea tin can be the first throw.
    const carried=streetObjects.drink || (teaTrip.item?.grip && teaTrip.item);
    if(carried){
      if(carried.grip)for(const o of [carried.grip.hand,carried.grip.sleeve,carried.grip.upper])o.visible=false;
      s.held=impactLift({node:carried.can,o:carried,name:carried===teaTrip.item?'Tea tin':carried.box?'Carton':'Can'});
      s.held.facing=0;
    }
  }else{
    s.active=false;
    for(const b of [...s.bodies,...s.falls])impactDispose(b);
    for(const f of s.rockets)f.rocket.removeFromParent();
    for(const e of [...s.effects,...s.stains])impactFxDrop(e);
    for(const list of [s.bodies,s.falls,s.rockets,s.effects,s.stains])list.length=0;
    s.held=null;
    s.swing=s.chain=s.kick=s.cooldown=s.combo=s.feedback=s.hits=s.wrecks=0;
    $('impactFeed').hidden=true;
    impactRestore();
    const spot=safe(player.x,player.z);
    if(spot)[player.x,player.z]=spot;
  }
  for(const prop of s.props)prop.group.visible=on;
  s.art.group.visible=on;
  if(typeof craneStreet==='function')craneStreet(0);
  $('hud').classList.toggle('impact',on);
  $('impactDeck').hidden=!on;
  $('impactSwitch').hidden=false;
  $('impactMode').textContent=on?'Walk mode':'Impact mode';
  $('impactSwitch').setAttribute('aria-label',on?'Restore the city and walk':'Enter Impact mode');
  $('impactSwitch').title=on?'Restore the city and walk (0)':'Enter Impact mode (0)';
  reset();
  view.focus();
  if(on)impactHud();
  dirty=true;
}
function impactHud(){
  const s=impact;
  const cooling=s.cooldown>0;
  const state=[s.tool,!!s.held,cooling,s.kick>.16].join('-');
  $('impactReload').style.transform='scaleX('+clamp(1-s.cooldown/(s.tool===2?1.08:.31),0,1)+')';
  if(s.hudState===state)return;
  s.hudState=state;
  $('impactFists').setAttribute('aria-pressed',String(s.tool===1 && !s.held));
  $('impactTube').setAttribute('aria-pressed',String(s.tool===2 && !s.held));
  $('impactShoot').textContent=s.held?'Throw':s.tool===1?'Punch':cooling?'Reloading':'Fire';
  $('impactPick').textContent=s.held?'Throw':'Grab';
  $('impactReticle').classList.toggle('launcher',s.tool===2&&!s.held);
  $('impactReticle').classList.toggle('struck',s.kick>.16);
  $('impactDrop').hidden=!s.held;
}
function impactStep(dt) {
  const s=impact;
  if(!s.active || !overlay.hidden)return;
  if(keys.has('Space') && !s.held && s.cooldown<=.001)impactFireTool();
  if(!(s.cooldown || s.swing || s.held || s.kick || s.feedback || s.chain || s.rockets.length ||
    s.effects.length || s.falls.length || s.people.size || s.bodies.some(b=>!b.rest||b.fuse)))return;
  s.time+=dt;
  for(const k of ['cooldown','swing','feedback','chain'])s[k]=Math.max(0,s[k]-dt);
  s.kick=Math.max(0,s.kick-4.5*dt);
  if(!s.feedback)$('impactFeed').hidden=true;
  if(s.people.size)impactPeopleStep(dt);
  // Sweep projectiles even at a low frame rate. Substep gravity and floor contact.
  const count=Math.max(1,Math.ceil(dt/.042));
  for(let i=0;i<count;i++){
    if(s.rockets.length)impactRockets(dt/count);
    if(s.bodies.length)impactMoveBodies(dt/count);
  }
  impactCollapse(dt);
  impactStepFx(dt);
  impactHud();
  dirty=true;
}
function impactKey(e,k){
  if(!overlay.hidden || flight.run || sprint.active || riverFan.show || session)return false;
  const s=impact;
  const tool=k.match(/^(?:Digit|Numpad)([012])$/);
  if(tool){
    e.preventDefault();
    if(!e.repeat)tool[1]==='0'?impactMode(!s.active):impactTool(+tool[1]);
    return true;
  }
  if(!s.active)return false;
  if(['KeyB','KeyV','KeyI','KeyT','KeyL','KeyJ'].includes(k)){
    if(!e.repeat)impactMode(false);
    return false;
  }
  if(!['Space','KeyE','KeyQ','KeyX','Escape'].includes(k))return false;
  if(k==='Escape' && !s.held){impactMode(false);return true}
  e.preventDefault();
  if(e.repeat)return true;
  if(k==='Space'){if(!s.held)keys.add(k);impactFireTool()}
  else if(k==='KeyE')impactGrab();
  else if(k==='KeyQ')impactTool(3-s.tool);
  else impactThrow(true);
  return true;
}
function impactPad(pressed) {
  if(!overlay.hidden || session || sprint.active)return false;
  if(pressed(11)){impactMode(!impact.active);return true}
  if(!impact.active)return false;
  if(pressed(7))impactFireTool();
  else if(pressed(0))impactGrab();
  else if(pressed(4)||pressed(5))impactTool(3-impact.tool);
  else if(pressed(1))impact.held?impactThrow(true):impactMode(false);
  else if([12,13,14,15].some(pressed)){impactMode(false);return false}
  else return false;
  return true;
}
function bindImpact(){
  const buttons={
    impactSwitch:()=>impactMode(!impact.active),impactFists:()=>impactTool(1),
    impactTube:()=>impactTool(2),impactGrab,impactDrop:()=>impactThrow(true),
    impactTrigger:impactFireTool,impactReset:()=>{impactMode(false);impactMode(true);impactMessage('City restored')},
  };
  for(const [id,action] of Object.entries(buttons))$(id).onclick=()=>{action();view.focus()};
  $('impactSwitch').hidden=false;
  view.oncontextmenu=e=>{if(impact.active)e.preventDefault()};
}
