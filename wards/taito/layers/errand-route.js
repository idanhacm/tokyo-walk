// All cues refer to the same coordinates as the market bays. X runs across
// the lane and -Z heads toward Hōzōmon. A guide suggests a path, but only
// actual time in the rain affects the paper.
function teaStreet() {
  teaTrip.frame=streetObject(0,0);
  const point=(name,detail,x,north)=>[name,detail,...world(x,-north)];
  teaTrip.eaves=[
    point('Pottery','Left eaves',-3,70),
    point('Sweets','Left eaves',-3,86),
    point('Fan crossing','Turn right',-3,111)
  ];
  teaTrip.cartHome=streetObject(0,-81);
}
function teaPin(label,detail,o) {
  return [label,detail,o.x-o.s*1.15,o.z+o.c*1.15];
}
function teaGuiding() {
  const t=teaTrip;
  return !!guide && (guide===t.pin || guide===t.start || guide===t.paper || !!t.eaves?.includes(guide));
}
function teaClearGuide() {
  if(teaGuiding()) guide=null;
}
function teaNorth() {
  return teaTrip.frame ? -relativeTo(teaTrip.frame,player.x,player.z)[1] : 0;
}
function teaGoal() {
  const t=teaTrip, j=t.job;
  if(j.stage==='carry' && j.route==='eaves' && t.eaves) {
    const north=teaNorth();
    if(north<69) return t.eaves[0];
    if(north<85) return t.eaves[1];
    if(north<110) return t.eaves[2];
  }
  if(j.stage==='soaked') return t.paper;
  if(['paper','carry','invited'].includes(j.stage)) return t.pin;
  return t.start;
}
function teaFollow(explicit=false) {
  if(!teaTrip.item || (!explicit && guide && !teaGuiding())) return;
  if(explicit || ['carry','accepted','soaked','paper'].includes(teaTrip.job.stage)) guide=teaGoal();
}
function teaCondition() {
  const wet=teaTrip.job.wet;
  return wet>=1?'Soaked note':wet>.1?'Damp note':'Dry note';
}
function teaDirections() {
  const t=teaTrip, j=t.job, target=teaGoal();
  const dist=Math.round(Math.hypot(player.x-target[2],player.z-target[3]));
  const lead=target[0]+' · '+dist+' m · ';
  if(target===t.start) return lead+'Navy curtains on the west side of Nakamise. Look down beside the cups.';
  if(target===t.paper) return lead+'Find the paper stack outside Rin’s textile stall, across from the tea shop.';
  if(target===t.eaves?.[0]) return lead+'Face the temple gate. Keep left under the awnings to the pottery.';
  if(target===t.eaves?.[1]) return lead+'Cross the open gap to the sweets stall on the left.';
  if(target===t.eaves?.[2]) return lead+'Stay close to the left shops until you see the fans opposite.';
  if(dist<=4) return lead+'Look down at the small red tray.';
  if(j.route==='eaves' && j.stage==='carry' && teaNorth()<114) return lead+'Cross to the east side for the red tray.';
  return lead+'East side of Nakamise. Look for the folding fans and listen for the chime.';
}
function teaGuideStep(dt) {
  const t=teaTrip, j=t.job;
  if(j.stage!=='carry') return;
  const target=teaGoal();
  if(teaGuiding() && guide!==target) guide=target;
  if(t.lastCue!==target) {
    t.lastCue=target;
    if(teaGuiding()) hint(teaDirections());
  }
  // A glass wind bell at the fan stall, audible only on approach.
  t.bell=(t.bell||0)-dt;
  if(t.bell<=0 && Math.hypot(player.x-t.destination.x,player.z-t.destination.z)<12) {
    soundAt('bell',t.destination,.68,1.3);
    t.bell=4.6;
  }
  const rain=typeof weatherAt==='function'?weatherAt(mode).rain:0;
  if(!rain || j.wet===1 || !waterExposure(player.x,player.z)) return;
  const old=teaCondition();
  j.wet=Math.min(1,j.wet+dt*rain/12);
  teaPaperLook();
  if(old!==teaCondition()) {
    hint(j.wet===1?'The ink has run. Deliver the sealed tea anyway.':'The note is getting wet. Step under the awnings.');
    teaCheckpoint();
  }
}
// Printed on the side between the two sencha seals. Repaint the slip
// only as the ink changes state, without another texture or draw call.
function paintTeaNote(d,j) {
  const state=j.stage==='mended'?'new':j.wet>=1?'run':'dry';
  if(state===d.slip) return;
  d.slip=state;
  const ctx=d.wrap.map.image?.getContext?.('2d');
  if(!ctx) return;
  ctx.save();
  ctx.translate(256,128);
  ctx.rotate(-.042);
  ctx.fillStyle=state==='new'?'#253e69':'#eddeb7';
  ctx.fillRect(-52,-100,104,200);
  ctx.textAlign='center';
  ctx.font='22px '+font;
  ctx.fillStyle=state==='new'?'#ffe6b0':'#302a26';
  const lines=state==='new'?['感謝を込めて','なみ']:['閉店後にお茶を','なみ'];
  for(let i=0;i<2;i++) for(let k=0;k<lines[i].length;k++) {
    const x=24-48*i,y=(i?19:-72)+24*k;
    const drops=state==='run'?14:1;
    ctx.globalAlpha=state==='run'?.065:1;
    for(let n=0;n<drops;n++) ctx.fillText(lines[i][k],x+Math.sin(n*17+k)*Math.min(n,4),y+n*1.55);
  }
  ctx.fillStyle='#b32e22';
  ctx.globalAlpha=state==='run'?.45:1;
  ctx.fillRect(-36,58,23,24);
  ctx.restore();
  d.wrap.map.needsUpdate=true;
}
function teaPaperLook() {
  const {job:j,item:d}=teaTrip;
  // Water darkens the fibres, leaving a sheen. A replacement is indigo.
  paintTeaNote(d,j);
  d.wrap.color.setHex(j.stage==='mended'?0x88b2ff:0xffffff).multiplyScalar(1-.62*j.wet);
  d.wrap.roughness=.72-.5*j.wet;
  dirty=true;
}
function teaPaperStand() {
  const x=-1.48,z=.21;
  box(x,.09,z,.44,.84,.32,0x582a19);
  box(x,.93,z,.47,.036,.35,0x233956);
  obstacle(x,z,.44,.32);
  for(let n=0;n<6;n++) box(x,.966+.009*n,z,.27,.009,.19,n%2?0xf6e5bc:0x2c4974);
  box(x,1.02,z,.036,.004,.195,0xbe4331);
  teaTrip.stock=streetObject(x,z);
  teaTrip.paper=teaPin('Rin’s shop','Paper stack',teaTrip.stock);
}
function teaDay() {
  return Math.floor((Date.now()+9*3600000)/86400000);
}
function teaMessage() {
  switch(teaTrip.job.stage) {
    case 'soaked': return '“The tea is fine, but the ink ran. Could you fetch a fresh sheet from Rin’s textile stall? Look for the indigo stack across from Nami.”';
    case 'paper': return '“That’s the paper. Bring it to my red tray and we’ll wrap the tea again.”';
    case 'mended': return '“That indigo paper makes a fine wrapper. Thank you for coming back.”';
    case 'closed': return '“The note blurred in the rain. I’ll ask Nami what she wrote when we close.”';
    case 'shared': return '“Thank you for the tea. The sunset fan is yours. Open it slowly, one rib at a time.”';
    default: return '“Thank you for keeping Nami’s note dry. Come back to the red tray for tea and a lesson in fan folding.”';
  }
}
function teaRecall(witnessed) {
  const j=teaTrip.job, tomorrow=teaDay()===j.day+1;
  if(tomorrow) {
    if(j.stage==='mended') return ['I kept yesterday’s indigo wrapper. It’ll make a beautiful fan.','昨日の藍色の包み紙、扇子にしますね。'];
    if(j.stage==='soaked'||j.stage==='paper'||j.stage==='closed')
      return ['Yesterday’s rain blurred the note, but the sencha brewed beautifully.','昨日の雨で手紙はにじみましたが、お茶はおいしかったです。'];
    if(j.stage==='shared') return ['Yesterday’s tea was lovely. How does the sunset fan open today?','昨日のお茶、おいしかったですね。夕焼けの扇子はどうですか。'];
    return ['The note on yesterday’s tea stayed dry. There’s still a place for you at my table.','昨日のお茶の手紙、無事でした。一緒にお茶を飲みましょう。'];
  }
  if(!witnessed) return null;
  if(j.stage==='soaked'||j.stage==='paper') return [teaMessage(),'包み紙を一枚、お願いできますか。'];
  if(j.stage==='mended') return [teaMessage(),'包み直してくれて、ありがとう。'];
  if(j.stage==='invited') return [teaMessage().slice(1,-1),'手紙を守ってくれて、ありがとう。一緒にお茶を飲みましょう。'];
  if(j.stage==='shared') return [teaMessage(),'この夕焼けの扇子をどうぞ。'];
  return null;
}
