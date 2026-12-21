// Private notes belong to one fictional character. Save event codes only,
// never spoken text, names supplied by a player, a recording or a route.
const marketSave='tokyo-walk:taito:shopkeepers';
const marketEvents=['met','pickup','returned','delivery'];
function recallMarket(record=savedPlace()?.scene) {
  try {
    const saved=record?.version===2 ? record.market : JSON.parse(localStorage.getItem(marketSave));
    if(saved?.version!==1) return;
    for(const m of market.people) {
      const entries=saved.notes?.[m.who.id];
      if(!Array.isArray(entries)) continue;
      const now=Date.now();
      m.visited=entries.slice(-16).filter(e=>Array.isArray(e) && e.length===2 &&
        marketEvents.includes(e[0]) && Number.isFinite(e[1]) && e[1]>now && e[1]<=now+86400000);
    }
  } catch {}
}
function marketNotes() {
  const notes=Object.fromEntries(market.people.map(m=>[m.who.id,m.visited]));
  return {version:1,notes};
}
function rememberMarket(m,event) {
  const now=Date.now();
  m.visited=m.visited.filter(([type,expiry])=>expiry>now && type!==event).slice(-15);
  m.visited.push([event,now+(event==='delivery'||event==='met'?86400000:600000)]);
}
function heardMarket(m,event) {
  return m.visited.some(([type,expiry])=>type===event && expiry>Date.now());
}
function witnessMarket(event,source) {
  // The caller checkpoints the witnessed action and ownership together.
  for(const m of market.people) {
    if(!m.on || Math.hypot(m.x-source.x,m.z-source.z)>4.2) continue;
    // Stop just short of a solid counter or bin. A wall or a shut
    // sliding door between the resident and the source blocks sight.
    const dx=source.x-m.x,dz=source.z-m.z,dist=Math.hypot(dx,dz);
    let seen=true;
    for(let d=.1;d<dist-.35;d+=.08) {
      if(!clear(m.x+dx*d/dist,m.z+dz*d/dist,.02)) { seen=false; break; }
    }
    if(!seen) continue;
    rememberMarket(m,event);
  }
}
function residentLine(m) {
  const r=m.who, known=heardMarket(m,'met');
  if(grill.recipes===7 && r.id==='ren') return grill.finish==='ren' ?
    ['Look at those golden edges under the maple sugar. Keep the stencil!','もみじの型は差し上げます。'] :
    ['Three roasts! Want my maple stencil for the next batch? Jun can wrap them in nori instead.','三種類も！もみじの型を使ってみますか。'];
  if(r.id==='jun') {
    if(grill.recipes===7) return grill.finish==='jun' ?
      ['Listen to that nori crackle. Ren has a maple stencil if you fancy something sweet.','海苔がパリパリですね。'] :
      ['All three! Shall we wrap the next batch in nori? Ren has a maple stencil at the sweets stall.','三種類、見事です。次は海苔を巻きますか。'];
    if(grill.recipes===6) return ['Ren is waiting for two golden sides. Flip as soon as you hear the high sizzle.','両面きつね色に焼いてみてください。'];
    if(grill.recipes&2) return ['That deep roast takes patience. Can you get gold on just one side?','いい焼き色ですね。片面だけ薄く焼けますか。'];
    if(known || grill.recipes) return ['Try the grill outside. Ren likes both sides golden. I wait for dark on both.','店先で焼いてみませんか。僕は両面こんがりが好きです。'];
  }
  if(r.id==='ren' && (grill.recipes&1))
    return ['Two golden sides! That gentle crunch is just right for my maple sweets.','両面きつね色ですね。もみじのお菓子にぴったりです。'];
  if(r.id==='rin' && chimes.round) {
    if(chimes.tune && markedCount()===3) return samples.marks.filter(n=>n===1).length>=2 ?
      ['When I hear your tune I think of the saffron cloth around your sun cups.','あなたの曲を聞くと、太陽の器を包んだ山吹色の布を思い出します。'] :
      ['Hear that? I think your tune and the indigo silk around your moon set go so well together.','あなたの曲と月の器を包む藍色の絹はよく合いますね。'];
    if(chimes.tune) return ['That’s your tune I hear when the doors open! Play three new notes to change it.','お店の戸を開けると、あなたの曲が聞こえますね。'];
    if(chimes.round===3) return ['Now make it yours. Play any three notes and I’ll hang them over the sliding doors.','好きな音を三つ選んでください。店の戸に飾りましょう。'];
    return ['I’ve got a longer tune for you. Look for my three wind chimes above the indigo paper.','次は少し長い曲ですよ。藍色の紙の上の風鈴を見てください。'];
  }
  if(r.id==='toki' || r.id==='rin') {
    const count=markedCount();
    if(count===3) {
      const dawn=samples.marks.filter(n=>n===1).length>=2;
      if(r.id==='rin') return dawn ?
        ['I’ll dye the wrapping cloth saffron to match your suns.','お日さまに合わせて、山吹色に染めますね。'] :
        ['Your moons deserve indigo silk. I’ll save the last length for you.','お月さまには藍色の絹が似合いますね。'];
      return dawn ?
        ['Let’s call your set First Light. I’ll put it in the east window.','朝日の器ですね。東の窓に飾りましょう。'] :
        ['Moon Tide. That’s what I’ll call your set. Look how the waves catch the light.','月の潮ですね。波がきらきらしています。'];
    }
    if(r.id==='toki' && (known || count)) {
      if(count) return ['Still missing the '+samples.names[samples.marks.indexOf(0)]+'. Turn it until you see a seal, then stamp it.','残りの器にも印をつけてくださいね。'];
      return ['Help me design a set? Turn a cup, caddy and vase on the stands. Stamp a sun or moon on each.','湯のみと茶筒と花瓶に、太陽か月の印をお願いします。'];
    }
  }
  if(r.id==='isao' && typeof riverFan==='object' && riverFan.book?.played.length>=3 && (teaOffer() || ['mended','shared'].includes(teaTrip.job?.stage))) {
    const b=riverFan.book;
    if(b.found===7 && windTunes.every(t=>b.played.join('').includes(t.notes.join(''))))
      return ['All three little tunes in one song! I heard the gate, the pagoda and the fountain.','雷門と五重塔と噴水。三つの音が一つの曲になりましたね。'];
    if(b.lastPaper===1 && teaTrip.job?.stage==='shared')
      return ['I painted a sun on your fan. You drew a much bigger one over the river.','扇子に描いた太陽が、川の上で大きく咲きましたね。'];
    if(b.lastPaper===2 && teaTrip.job?.stage==='mended')
      return ['Who knew a scrap of indigo paper could put a moon in the sky?','藍色の紙が夜空の三日月になりましたね。'];
    if(teaOffer())return ['Have you tried the chimes by the fountain in Ueno Park? I put those four notes together on a rainy walk.','上野公園の噴水のそばに風鈴がありますよ。'];
  }
  if(r.id==='isao' && teaTrip.item?.owner==='destination') {
    const response=teaRecall(heardMarket(m,'delivery'));
    if(response) return response;
  }
  if(r.id==='nami' && teaTrip.job?.stage==='accepted') return ['The tin is by the cups. Take it north to Isao’s red tray at the fan stall.','湯のみの横の缶を、扇子屋さんへお願いします。'];
  if(r.id==='isao' && prints.lead>=0) return [
    ['That red lantern ties the whole fan together. I’ll use a scarlet cord.','赤い提灯に合わせて、赤い紐にしましょう。'],
    ['The tower rises right out of the bamboo ribs. That’s my favourite.','竹の骨から塔が伸びているみたいですね。'],
    ['Open it quickly. The fountain looks like it’s spraying over the paper!','さっと開くと、噴水の水が飛び出しそうですね。']
  ][prints.lead];
  if(r.id==='isao' && printCount()===3)
    return ['Look above my right counter. Pick the picture that belongs in the middle.','右の扇子に飾る写真を選んでください。'];
  if(r.id==='isao' && teaTrip.item?.owner==='destination') {
    if(heardMarket(m,'delivery')) return ['Thank you for carrying that tea. I’ll put the kettle on as soon as we close.','お茶を届けてくれて、ありがとう。'];
    return ['There’s a tin of sencha on the tray. A nice surprise for closing time.','お茶が届いていますね。'];
  }
  if(r.id==='nami' && teaTrip.item?.owner==='held' && heardMarket(m,'pickup'))
    return ['The fan stall is up the lane on the right. Leave the tin on the little red tray.','右手の扇子屋さんまでお願いします。'];
  if(r.id==='nami' && teaTrip.item?.owner==='home' && heardMarket(m,'returned'))
    return ['I’ll keep the tea here until you’re ready.','ここに置いておきますね。'];
  if(r.id==='isao' && typeof fieldBook!=='undefined' && !prints.active && birdPhotos().some(Boolean)) {
    if(fieldBook.pick<0) return ['That picture deserves a frame. Hang it above the tea tray on the left.','左のお茶の上に、写真を飾りましょう。'];
    if(fieldBook.pick<3) return ['I like the street birds best. My morning visitors, here before I open the shutters.','朝、店を開ける前から小鳥たちが来るんですよ。'];
    return ['Look at the ripples. I could paint those in silver across a navy fan.','波紋を紺の扇子に銀で描きたいですね。'];
  }
  if(r.id==='isao' && (known || prints.active))
    return ['I need three views for a fan. Find Photo walk on the map. Try a different light for each picture.','扇子に使う写真を三枚、違う時間帯に撮ってきてください。'];
  if(r.id==='nami' && typeof photoCount==='function' && photoCount()===6)
    return ['All six are up, just above the kettle. I keep looking at the one you took here.','六枚そろいましたね。やっぱりこの店の写真が好きです。'];
  if(r.id==='nami' && teaOffer() && typeof flight==='object' && flight.book?.birds) {
    return flight.book.full ? ['Three cranes on the same breeze. Isao promised me he’d put them in the fireworks.','三羽も一緒に飛んできたんですよ。花火が楽しみですね。'] :
      ['There’s your paper crane, right beside the curtain. Could you take this tin to Isao?','折り鶴をのれんの横につるしました。お茶を届けてくださいませんか。'];
  }
  if(!known) return [r.hello,r.voice];
  if(heardMarket(m,'delivery')) return ['I saw you bring the tea over. Isao has been working since sunrise.','お茶を届けてくれたんですね。'];
  if(m.shift==='lunch') return ['I have a few minutes for lunch. Then it’s back to the counter.','今はちょっとお昼休みです。'];
  if(m.shift==='opening') return ['You’re early today. Give me a minute to get the shutters up.','お早いですね。もうすぐ開けます。'];
  if(m.shift==='closing') return ['I’m just closing up. See you here tomorrow?','また明日、お待ちしています。'];
  if(r.id==='nami' && teaTrip.item?.owner==='home') return ['Could you take that green tin to the fan seller? It’s right by the tasting cups.','このお茶を扇子屋さんに届けてもらえますか。'];
  return [r.again,'また来てくれたんですね。'];
}
function residentTarget() {
  if(market.talking) {
    const id=market.talking.who.id;
    if(id==='isao' && typeof fanOpen==='function' && (['shared','mended'].includes(teaTrip.job?.stage)||teaOffer()))
      return {kind:'fan',action:'Play Isao’s fan'};
    if(grill.recipes===7 && grill.finish!==id && (id==='jun' || id==='ren'))
      return {kind:'finish',action:id==='jun'?'Choose nori':'Choose maple',person:market.talking};
    if(market.talking.who.id==='nami' && teaOffer()) return {kind:'tea',action:'Hear Nami’s request'};
    const offer=typeof flowerOffer==='function' && flowerOffer(market.talking);
    if(offer) return offer;
    return {kind:'talk',action:'Say goodbye',person:market.talking};
  }
  if(player.pitch<-.46 || player.pitch>.23) return null;
  let best=2.65, person=null;
  const fx=Math.sin(player.yaw),fz=-Math.cos(player.yaw);
  for(const m of market.people) {
    if(!m.on) continue;
    const dx=m.x-player.x,dz=m.z-player.z,d=Math.hypot(dx,dz);
    if(d<.15 || d>=best || dx*fx+dz*fz<.948*d) continue;
    if(!streetReach(dx/d,dz/d,d-.04)) continue;
    best=d;
    person=m;
  }
  return person ? {kind:'talk',action:'Talk',person} : null;
}
function endConversation() {
  if(!market.talking) return;
  clearTimeout(market.timer);
  if(market.spoken) {
    try { window.speechSynthesis.cancel(); } catch {}
    market.spoken=false;
  }
  market.talking=null;
  $('conversation').hidden=true;
  dirty=true;
}
function speakMarket(m,line) {
  if(!look.voices || typeof SpeechSynthesisUtterance==='undefined') return;
  try {
    // Voices backed by a network service are never selected.
    const engine=window.speechSynthesis;
    const voices=engine.getVoices().filter(v=>v.localService && /^ja([-_]|$)/i.test(v.lang));
    if(!voices.length) return;
    const voice=new SpeechSynthesisUtterance(line);
    voice.voice=voices[shopkeepers.indexOf(m.who)%voices.length];
    voice.lang=voice.voice.lang;
    voice.pitch=m.who.pitch;
    voice.rate=.78+m.who.speed*.16;
    engine.speak(voice);
    market.spoken=true;
  } catch {}
}
function talkTo(m,response) {
  if(market.talking) return endConversation();
  const [line,japanese]=response || residentLine(m);
  market.talking=m;
  market.until=market.elapsed+8;
  market.timer=setTimeout(endConversation,8000);
  $('speaker').textContent=m.who.name+' · '+m.who.work;
  $('speech').textContent=line;
  $('conversation').hidden=false;
  rememberMarket(m,'met');
  savePlace();
  speakMarket(m,japanese);
  if(!market.spoken) soundAt('voice',m,.79,m.who.pitch);
  dirty=true;
}
