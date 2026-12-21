// A photo walk from Kaminarimon to the incense court. The album, printed
// sheet and shop display all use the player's actual frames, kept locally.
const postcards = {
  key: 'tokyo-walk:taito:prints:1:', shots: [], prints: [], current: -1,
  selected: 0, light: ['Daylight','Golden hour','Night'], preview: null,
};
// Make the first objective visible while the city is being built. The
// player still spawns in free walk. No permission or extra click is needed.
function photoWelcome() {
  const cards=$('loadCards');
  for(const i of [1,0,4]) {
    const c=document.createElement('canvas');
    c.width=300;c.height=240;
    const ctx=c.getContext('2d');
    ctx.scale(.5,.5);
    sketchCard(ctx,i);
    cards.append(c);
  }
  cards.hidden=false;
  const story=$('loadStory');
  story.hidden=false;
  story.textContent='Walk, cycle or find a parked car. Look for a brass light beside an open home.';
  try {
    if(localStorage.getItem(postcards.key+'0')) story.textContent=
      'Open your album to see the prints in Nami’s shop. Three lucky cats hide above the market stalls.';
  } catch {}
}
function photoRoute() {
  const cup=samples.counters[0];
  const kettle=inspectables.find(it=>it.label==='kettle');
  // The tea shop's door faces east. Aim the approach at the gap in the
  // curtains first, then lead the walker inside, clear of the counter.
  const room=postcards.room;
  const point=(x,z)=>[room.x+x*room.c-z*room.s,room.z+x*room.s+z*room.c];
  postcards.lane=point(0,3.86);
  postcards.door=point(0,-.43);
  postcards.exit=point(0,2.52);
  postcards.gate=[axis(-344),-344];
  postcards.visit=['Tea shop','Nakamise',...point(.42,-1.9),Math.atan2(room.s,room.c)-PI/2,.133];
  postcards.shots=[
    { title:'Thunder Gate', place:'Kaminarimon', light:0, stop:0,
      pin:[axis(-42),-42], range:4.8, aim:[-24.3,3.85,-52],
      clue:'Walk closer to the big red lantern. Frame the writing between the pillars.' },
    { title:'Sun or moon', place:'Nakamise', stop:1,
      pin:[cup.x-cup.s*1.12,cup.z+cup.c*1.12], range:1.18, aim:[cup.x,cup.y+.05,cup.z],
      clue:'Pick up pottery from a wooden stand and turn it in your hands. Any piece will do.' },
    { title:'First steep', place:'Nami’s tea shop', light:1, stop:1,
      pin:point(-.51,-1.98), range:1.02, aim:[kettle.x,1.11,kettle.z],
      clue:'Slip through the navy curtains on the west side. Look down at the iron kettle on your left.' },
    { title:'After dark', place:'Hōzōmon', light:2, stop:2,
      pin:[axis(-311),-311], range:6.8, aim:[axis(-341),8,-341],
      clue:'At the far end of the shops, frame the upper gate above its three lanterns.' },
    { title:'Five roofs', place:'Five-story pagoda', light:1, stop:4,
      pin:[3,-366], range:13.8, aim:[-56,21,-373],
      clue:'Walk through the gate. Turn west and look up at the middle roof of the pagoda.' },
    { title:'Incense smoke', place:'Sensō-ji', light:0, stop:3,
      pin:[2.5,-405], range:3.3, aim:[groundsBurnerAt[0],1.72,groundsBurnerAt[1]],
      clue:'Find the bronze incense burner in front of the main hall. Frame the space above the bowl.' },
  ];
}
const photoCount=()=>postcards.prints.filter(Boolean).length;
function nextPhoto(after=-1) {
  const {prints,shots}=postcards;
  for(let n=1;n<=shots.length;n++) {
    const i=(after+n)%shots.length;
    if(!prints[i]) return i;
  }
  return -1;
}
function photoPin(i) {
  const [x,z]=relativeTo(postcards.room,player.x,player.z);
  if(i===2) {
    // Come level with the stall before turning in. Pointing at the
    // kettle from the lane leads straight into the counter and doorpost.
    if(Math.abs(x)>.85 && z>-.4) return postcards.lane;
    if(z>-.13) return postcards.door;
  } else if(Math.abs(x)<2.45 && z<1.35 && z> -3.86) return postcards.exit;
  if(i>=4 && player.z>-340 && player.z< -295) return postcards.gate;
  return postcards.shots[i].pin;
}
function photoBearing(x,z) {
  const a=Math.atan2(x-player.x,player.z-z)-player.yaw;
  return Math.atan2(Math.sin(a),Math.cos(a));
}
function photoDirection(a) {
  return Math.abs(a)>2.52?'Turn around':a<-.14?'Turn left':a>.14?'Turn right':'Walk ahead';
}
// An angular test alone would let someone take the shot through a wall
// from the other end of the ward. Each view has an open, tested approach.
// Check the centre and the light again at shutter time, even on slow frames.
function photoState(i) {
  const s=postcards.shots[i], pin=photoPin(i);
  const d=Math.hypot(player.x-pin[0],player.z-pin[1]);
  const wait=tip=>({tip,ready:false});
  const hand=samples.held;
  if(hand && i===1) {
    if(hand.returning || hand.close<.95) return wait('Hold the piece steady');
    const seal=sampleSeal(hand);
    return {ready:true,gold:!!seal,tip:seal?(seal===1?'Sun seal':'Moon seal')+' in frame':'Turn the piece for a sun or moon seal'};
  }
  if(hand) return wait('Put the pottery back first');
  if(streetObjects.drink?.inspect || teaTrip.item?.inspect) return wait('Lower the item first');
  if(i===1 && sampleTarget()) return wait(streetObjects.drink || teaTrip.item?.owner==='held'
    ? 'Free your hands to pick up a cup' : 'Use the stand to pick up the pottery');
  if(i===3) {
    const bonus=nearbyCat();
    if(bonus) return bonus;
  }
  if(d>s.range || pin!==s.pin) {
    const a=photoBearing(...pin);
    const stage=pin===postcards.door?'Navy curtains':pin===postcards.exit?'Exit the shop':
      pin===postcards.gate?'Through the gate':pin===postcards.lane?'Tea shop':'';
    return {ready:false,far:true,a,tip:photoDirection(a)+' · '+(stage?stage+' · ':'')+Math.ceil(d)+' m'};
  }
  const [x,y,z]=s.aim, h=Math.hypot(x-player.x,z-player.z);
  const dx=photoBearing(x,z), dy=Math.atan2(y-1.664-bob,h)-player.pitch;
  const turn=Math.abs(dx)>Math.abs(dy) ? (dx<0?'Look left':'Look right') : dy>0?'Look up':'Look down';
  if(i===1) {
    if(streetObjects.drink || teaTrip.item?.owner==='held') return wait('Free your hands to pick up a cup');
    return wait(Math.abs(dx)>.32 || Math.abs(dy)>.36 ? turn+' toward the stand' : 'Move closer to the pottery');
  }
  const err=Math.hypot(dx*Math.cos(player.pitch),dy);
  const centered=err<.065, ready=err<.16;
  const gold=centered && mode===s.light;
  const tip=!ready?turn+' · '+s.place:gold?'Perfect light and framing':
    mode!==s.light?'Try '+postcards.light[s.light].toLowerCase()+' for a seal':turn+' slightly for a seal';
  return {ready,gold,tip,dx,dy};
}
function photoGuide() {
  const i=postcards.current;
  if(i<0 || sprint.active) return null;
  const s=postcards.shots[i];
  return [s.title,s.place,...photoPin(i)];
}
function photoStatus() {
  const i=postcards.current, active=i>=0 && !sprint.active;
  const panel=$('photoCue'), ring=$('photoFocus'), btn=$('photoBtn');
  if(panel.hidden===active) {
    panel.hidden=!active;
    const title=active?'Take postcard (P)':'Save a photo (P)';
    btn.title=title;
    btn.setAttribute('aria-label',title);
  }
  if(!active) { if(!ring.hidden) ring.hidden=true; return; }
  const s=postcards.shots[i], state=photoState(i);
  const set=(id,value)=>{if($(id).textContent!==value) $(id).textContent=value};
  if(state.cat && postcards.chime!==state.cat) {
    postcards.chime=state.cat;
    soundAt('bell',state.cat,.85,1.18);
  } else if(!state.cat) postcards.chime=null;
  set('photoSubject',state.cat?'Lucky cat · '+catCount()+' of 3':s.title);
  set('photoTip',state.tip);
  set('photoAction',state.ready?'Take photo':'Find the shot');
  set('photoStage',state.cat?'BONUS':String(i+1).padStart(2,'0')+' / 06');
  panel.classList.toggle('ready',state.ready);
  panel.classList.toggle('gold',!!state.gold);
  const direction=$('photoDirection');
  direction.hidden=!state.far;
  if(state.far) direction.style.transform='rotate('+state.a+'rad)';
  ring.hidden=state.dx===undefined;
  if(!ring.hidden) {
    const angle=Math.atan2(-state.dy,state.dx);
    ring.style.setProperty('--direction',angle+'rad');
    ring.classList.toggle('ready',state.ready);
    ring.classList.toggle('gold',!!state.gold);
  }
}
function photoLabel() {
  const n=photoCount();
  $('photoLabel').textContent=n?'Album  '+n+'/6':'Photo walk';
}
function photoTrack(i,persist=true) {
  postcards.hunting=false;
  postcards.current=i;
  if(i>=0) {
    if(guide && !teaGuiding()) guide=null;
    postcards.selected=i;
    $('hud').hidden=false;
  }
  if(persist) try { localStorage.setItem(postcards.key+'active',String(i)); } catch {}
  photoStatus();
  dirty=true;
}
function photoStop() {
  if(postcards.current>=0) {
    $('photoProof').hidden=true;
    photoTrack(-1);
  }
}
function photoStart(i,jump=false) {
  if(typeof impact==='object' && impact.active)impactMode(false);
  const s=postcards.shots[i];
  if(jump) {
    // Map travel gets you to a public starting point. Never aim the camera
    // at the subject or pick anything up on the player's behalf.
    travel(stops[i===1?0:s.stop]);
  } else menu();
  photoTrack(i);
  hint(s.clue,4600);
}
function validPrint(p) {
  return p && typeof p.gold==='boolean' && [0,1,2].includes(p.mode) &&
    typeof p.url==='string' && p.url.length<420000 && /^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+=*$/.test(p.url);
}
function recallPhotos() {
  const a=postcards;
  try {
    const v=localStorage.getItem(a.key+'cats');
    if(/^[01]{3}$/.test(v)){
      luckyCats.forEach(cat=>cat.found=v[cat.index]==='1');
      paintAlbum();
    }
  } catch {}
  a.shots.forEach((s,i)=>{
    try {
      const p=JSON.parse(localStorage.getItem(a.key+i));
      if(!validPrint(p)) return;
      const im=document.createElement('img');
      im.onload=()=>{
        if(a.prints[i] || im.naturalWidth!==600 || im.naturalHeight!==480) return;
        a.prints[i]={...p,im};
        photoLabel();
        paintAlbum();
        if(!overlay.hidden && !$('album').hidden && $('albumReview').hidden && $('albumPaper').hidden) showCards();
      };
      im.src=p.url;
    } catch {}
  });
  try {
    const v=localStorage.getItem(a.key+'active');
    if(v!==null && /^[0-5]$/.test(v) && !guide && !linkedPlace()) photoTrack(+v);
  } catch {}
}
// Crop at the optical centre. Preserve extra height on narrow screens so
// that a portrait photo can include a full pagoda. The paper is the mat.
function contactPrint(view) {
  const c=document.createElement('canvas');
  c.width=600; c.height=480;
  const ctx=c.getContext('2d');
  const w=Math.min(view.width,view.height*1.25), h=Math.min(view.height,w*1.14);
  const scale=Math.min(600/w,480/h);
  ctx.fillStyle='#142931';
  ctx.fillRect(0,0,600,480);
  ctx.drawImage(view,(view.width-w)/2,(view.height-h)/2,w,h,(600-w*scale)/2,(480-h*scale)/2,w*scale,h*scale);
  return c;
}
function shootPostcard() {
  const a=postcards, i=a.current;
  if(i<0 || sprint.active) return false;
  const s=a.shots[i], state=photoState(i);
  if(!state.ready) { hint(state.far?s.clue:state.tip); return true; }
  placeCamera();
  reflectGlass(performance.now());
  renderView();
  let im,url;
  try {
    im=contactPrint(renderer.domElement);
    url=im.toDataURL('image/jpeg',.88);
    if(!validPrint({url,gold:!!state.gold,mode})) throw Error('Encoding failed');
  } catch {
    hint('The frame could not be printed. Try again.');
    return true;
  }
  if(state.cat) {
    const cat=state.cat;
    cat.found=true;
    try { localStorage.setItem(a.key+'cats',luckyCats.map(c=>+c.found).join('')); }
    catch { a.catsTemporary=true; }
    streetSound('shutter',0,.8);
    paintAlbum();
    $('proofImage').src=url;
    $('proofTitle').textContent=cat.name;
    $('proofDetail').textContent=catCount()+' / 3 · Lucky cats';
    $('photoProof').hidden=false;
    clearTimeout(a.preview);
    a.preview=setTimeout(()=>$('photoProof').hidden=true,3200);
    if(catCount()===3 && a.hunting) {
      photoStop();
      photoAlbum(3);
      previewSheet();
    } else {
      hint(catCount()===3?'Three stamps earned. Continue to the gate.':'Stamp earned! '+catClue(),3500);
      photoStatus();
    }
    return true;
  }
  const picture={url,gold:!!state.gold,mode};
  streetSound('shutter',0,.8);
  if(a.prints[i]) comparePrints(i,picture,im);
  else hangPrint(i,picture,im);
  return true;
}
// Retakes stay in memory until the player picks the new frame. Closing
// the panel, switching menus and reloading all preserve the earlier shot.
function comparePrints(i,picture,im) {
  const a=postcards;
  menu('album');
  $('panelTitle').textContent='Choose a print · '+a.shots[i].title;
  $('albumReview').hidden=false;
  $('albumTools').hidden=$('albumPaper').hidden=$('albumBody').hidden=$('albumTop').hidden=true;
  const caption=p=>a.light[p.mode]+(p.gold?'  ·  ★ Light seal':'');
  $('albumOld').src=a.prints[i].url;
  $('albumNew').src=picture.url;
  $('albumOldInfo').textContent=caption(a.prints[i]);
  $('albumNewInfo').textContent=caption(picture);
  $('albumKeep').onclick=()=>{
    menu();
    hint('Original kept. Take another shot or open the album.');
  };
  $('albumReplace').onclick=()=>{
    if(overlay.hidden || $('albumReview').hidden || a.current!==i) return;
    menu();
    hangPrint(i,picture,im);
  };
  $('albumKeep').focus({preventScroll:true});
  $('panel').scrollTop=0;
}
function closePrintReview() {
  if($('albumReview').hidden) return;
  $('albumReview').hidden=true;
  $('albumTools').hidden=$('albumTop').hidden=false;
  $('albumKeep').onclick=$('albumReplace').onclick=null;
  $('albumOld').removeAttribute('src');
  $('albumNew').removeAttribute('src');
}
function hangPrint(i,picture,im) {
  const a=postcards,s=a.shots[i];
  try { localStorage.setItem(a.key+i,JSON.stringify(picture)); }
  catch { picture.session=true; }
  a.prints[i]={...picture,im};
  photoLabel();
  paintAlbum();
  const next=nextPhoto(i);
  photoTrack(next);
  const proof=$('photoProof');
  clearTimeout(a.preview);
  $('proofImage').src=picture.url;
  $('proofTitle').textContent=s.title;
  $('proofDetail').textContent=(picture.gold?'★  ':'')+photoCount()+' / 6'+
    (picture.session?' · Session only':next<0?' · On display at Nami’s':' · '+postcards.light[picture.mode]);
  proof.hidden=false;
  a.preview=setTimeout(()=>{proof.hidden=true},3200);
  if(next<0) {
    proof.hidden=true;
    photoAlbum(i);
    previewSheet();
  } else if(i===1 && samples.held) {
    hint(sampleSeal(samples.held)?'Use again to stamp your piece.':'Use again to put it back.');
  } else if(i===2 && next===3) hint('Head north to Hōzōmon. '+catClue(),5200);
  else hint(a.shots[next].clue,4600);
  return true;
}

// Original ink illustrations double as subjects to look for in the street.
function sketchCard(c,i) {
  c.save();
  c.fillStyle=['#efb88d','#91baba','#ccb7a0','#8ba5b4','#e8bc79','#b0c0a2'][i];
  c.fillRect(0,0,600,480);
  c.translate(300,242);
  c.fillStyle=i===3?'#fece7b':'#fff2cc';
  c.beginPath(); c.arc(101,-87,69,0,2*PI); c.fill();
  c.strokeStyle='#193036'; c.lineWidth=9; c.lineCap='round'; c.lineJoin='round';
  const draw=(d,fill)=>{
    const path=new Path2D(d);
    if(fill) {c.fillStyle=fill; c.fill(path);}
    c.stroke(path);
  };
  const paper='#f9e8c6', red='#b83c28', ink='#193036';
  if(i===0) {
    draw('M-41 -137H41V-108H-41Z M-45 106H45V136H-45Z',ink);
    draw('M-56 -112Q-136 0 -56 112H56Q136 0 56 -112Z',red);
    c.lineWidth=5;
    for(let y=-84;y<=84;y+=21) {
      const w=93-y*y*.003;
      draw('M'+(-w)+' '+y+' Q0 '+(y+9)+' '+w+' '+y);
    }
    draw('M-35 -112Q-79 0 -35 112 M35 -112Q79 0 35 112');
  } else if(i===1) {
    draw('M-63 89H63V115H-63Z',ink);
    draw('M-106 -87L-86 71Q-80 104 0 104T86 71L106 -87Z',paper);
    draw('M-106 -87C-106 -120 106 -120 106 -87S-106 -54 -106 -87Z',ink);
    draw('M-89 36Q-45 -9 0 36T89 36 M-85 70Q-45 25 0 70T85 70');
  } else if(i===2) {
    draw('M-80 -13C-99 -168 99 -168 80 -13 M-104 34L-160 -24H-126L-70 0');
    draw('M-62 -27C-165 12 -110 110 0 110S165 12 62 -27Z',ink);
    draw('M-68 -27H68 M0 -30V-48 M-13 -48H13');
    c.strokeStyle=paper;
    draw('M-68 20Q-82 42 -62 61');
  } else if(i===3 || i===4) {
    const gate=i===3;
    c.translate(0,127);
    for(let j=0;j<(gate?2:5);j++) {
      const h=gate?94:38,w=(gate?137:101)-j*10;
      c.fillStyle=red;
      c.fillRect(-w,-h,w*2,h);
      for(const x of [-w,-w*.42,w*.42,w]) draw('M'+x+' 0 v-'+h);
      c.translate(0,-h);
      draw('M'+(-w-30)+' -29 Q0 -4 '+(w+30)+' -29 L'+w+' 0 H'+(-w)+' Z',ink);
      c.translate(0,-22);
    }
    if(!gate) draw('M0 0V-44 M-9 -17H9 M-6 -30H6');
  } else {
    draw('M-71 111H71 M-45 111V62 H45V111 M-111 -10Q-86 122 0 91Q86 122 111 -10Z',ink);
    draw('M-122 -15H122 M-38 -47 C-59 -91 4 -93 -29 -128 M16 -44 C-16 -90 55 -102 19 -152 M58 -43 Q80 -68 62 -92');
  }
  c.restore();
}
function drawPostcard(c,i) {
  const picture=postcards.prints[i];
  if(picture) c.drawImage(picture.im,0,0,600,480);
  else sketchCard(c,i);
}
function paintAlbum() {
  const a=postcards, sheet=a.sheet;
  if(!sheet || !a.shots.length) return;
  const c=sheet.getContext('2d');
  c.fillStyle='#f8efd9'; c.fillRect(0,0,2000,1350);
  c.fillStyle='#213639'; c.textAlign='left';
  c.font='bold 73px Georgia, serif'; c.fillText('Asakusa',52,96);
  c.font='bold 25px sans-serif'; c.fillText('T O K Y O    /    T A I T O',416,89);
  c.textAlign='right';
  c.fillStyle='#a43426'; c.font='bold 35px sans-serif';
  c.fillText('P H O T O   W A L K     •     '+photoCount()+' / 6',1948,88);
  for(const [i,s] of a.shots.entries()) {
    const p=a.prints[i];
    c.save(); c.translate(52+648*(i%3),145+589*Math.floor(i/3));
    drawPostcard(c,i);
    c.textAlign='left'; c.font='bold 31px Georgia, serif'; c.fillStyle='#203537';
    c.fillText(s.title,2,524);
    c.textAlign='right'; c.font='600 21px sans-serif'; c.fillStyle='#55544b';
    c.fillText(s.place.replaceAll('ō','o'),596,524);
    if(p?.gold) {
      c.translate(545,422); c.rotate(-.14); c.textAlign='center';
      c.fillStyle='#ae3829'; c.fillRect(-36,-36,72,72);
      c.strokeStyle='#fff0d0'; c.lineWidth=3; c.strokeRect(-31,-31,62,62);
      c.fillStyle='#fff0d0'; c.font='bold 42px sans-serif'; c.fillText('光',0,15);
    }
    c.restore();
  }
  for(const cat of luckyCats) if(cat.found) catPrint(c,cat);
  const wall=a.board.image;
  wall.getContext('2d').drawImage(sheet,0,0,wall.width,wall.height);
  a.board.needsUpdate=true;
  dirty=true;
}
// One wall hanging on the blank side of the shop. The physical contact
// sheet doubles as a local, downloadable memento. No per-frame updates.
function photoWall() {
  postcards.room=streetObject(0,0);
  at(-2.391,-1.91,-PI/2,()=>{
    // Upload a smaller copy. Only the exported sheet needs print resolution.
    const board=postcards.board=paint(1000,675,()=>{});
    const sheet=postcards.sheet=document.createElement('canvas');
    sheet.width=2000;
    sheet.height=1350;
    material('signPrints',board,{emissive:0xffffff,emissiveMap:board,emissiveIntensity:.42});
    box(0,1.336,0,2.052,1.412,.044,0x49271e);
    wall(0,1.367,.024,2,1.35,white,'signPrints');
    const [x,z]=world(0,.024);
    inspectable({x,z,nx:-frame[3],nz:frame[2],range:3.45,label:'photo album',album:true});
  });
}
function showCards() {
  const a=postcards, n=photoCount(), s=a.shots[a.selected], p=a.prints[a.selected];
  $('panelTitle').textContent=n===6?'Your Asakusa exhibition':'Postcards from Asakusa';
  const seals=a.prints.filter(p=>p?.gold).length;
  $('albumProgress').textContent=n+' of 6 photos   ·   '+seals+' light '+(seals===1?'seal':'seals');
  $('albumProgress').title='Photographs stay in this browser.';
  $('albumStorage').textContent=a.catsTemporary || a.prints.some(p=>p?.session)?'Storage full or blocked. New photos last for this session. Save the sheet to keep them.':
    n===6?'Nami hung the full set over her tasting counter. Visit the shop to see your work.':
    'Nami hangs your photos in her tea shop. Press P or tap the camera when the ring turns green or gold. Photos stay in this browser.';
  $('albumBody').hidden=false;
  $('albumBack').hidden=$('albumPaper').hidden=true;
  $('albumPreview').hidden=!n && !catCount();
  const gallery=$('albumCards');
  gallery.replaceChildren();
  for(const [i,subject] of a.shots.entries()) {
    const b=document.createElement('button'), card=document.createElement('canvas'), caption=document.createElement('span');
    card.width=600;card.height=480;
    drawPostcard(card.getContext('2d'),i);
    b.setAttribute('aria-pressed',String(i===a.selected));
    b.setAttribute('aria-label',subject.title+(a.prints[i]?.gold?', light seal':a.prints[i]?', photographed':', missing'));
    caption.textContent=(a.prints[i]?.gold?'★ ':a.prints[i]?'✓ ':'0'+(i+1)+'  ')+subject.title;
    b.append(card,caption);
    b.onclick=()=>{
      a.selected=i;
      showCards();
      gallery.children[i].focus({preventScroll:true});
    };
    gallery.append(b);
  }
  $('albumTitle').textContent=s.place;
  $('albumClue').textContent=s.clue;
  $('albumSeal').textContent=p?.gold?'★ Light seal earned':a.selected===1?'★ Turn the pottery until you see a sun or moon.':
    '★ Centre the subject in '+a.light[s.light].toLowerCase()+'. Change light with the sun button or N.';
  $('albumWalk').textContent=p?'Retake photo':a.current===a.selected?'Continue walk':'Guide me on foot';
  $('albumTravel').textContent='Travel to '+stops[a.selected===1?0:s.stop][0];
  $('albumSave').hidden=!n && !catCount();
  $('albumCats').hidden=!a.prints[2] && !catCount() && a.selected!==3;
  $('albumCats').textContent=catCount()===3?'✓ Three lucky cats':'Find lucky cats · '+catCount()+'/3';
  $('albumCats').title=catCount()===3?'View the stamp sheet':'Travel to the market to search for lucky cats';
  $('albumPause').hidden=a.current<0;
  $('albumVisit').hidden=!n;
}
function previewSheet() {
  const a=postcards;
  const paper=$('albumPaper');
  paper.getContext('2d').drawImage(a.sheet,0,0,2000,1350);
  $('albumBody').hidden=$('albumPreview').hidden=true;
  $('albumCats').hidden=true;
  $('albumBack').hidden=false;
  paper.hidden=false;
  $('albumBack').focus({preventScroll:true});
  $('panel').scrollTop=0;
}
function photoAlbum(i) {
  const a=postcards;
  if(sprint.active) sprintEnd();
  a.selected=i??(a.current>=0?a.current:Math.max(0,nextPhoto()));
  menu('album');
  showCards();
  $(photoCount()===6?'albumPreview':'albumWalk').focus({preventScroll:true});
  $('panel').scrollTop=0;
}
function photoMenuMove(dir) {
  const items=[...$('album').querySelectorAll('button')].filter(b=>!b.closest('[hidden]'));
  const j=items.indexOf(document.activeElement);
  items[(j+dir+items.length)%items.length]?.focus();
}
function bindPhotos() {
  photoRoute();
  paintAlbum();
  recallPhotos();
  photoLabel();
  for(const id of ['photoBook','albumMap']) {
    $(id).hidden=false;
    $(id).onclick=()=>photoAlbum();
  }
  $('albumWalk').onclick=()=>photoStart(postcards.selected);
  $('albumTravel').onclick=()=>photoStart(postcards.selected,true);
  $('albumPreview').onclick=previewSheet;
  $('albumBack').onclick=()=>{showCards();$('albumPreview').focus({preventScroll:true})};
  $('albumPause').onclick=()=>{photoStop();menu()};
  $('albumCats').onclick=()=>catCount()===3?previewSheet():findCats();
  $('albumVisit').onclick=()=>{photoStop();travel(postcards.visit)};
  $('albumSave').onclick=()=>{
    const a=document.createElement('a');
    a.href=postcards.sheet.toDataURL('image/png');
    a.download='tokyo-walk-asakusa.png';
    document.body.append(a); a.click(); a.remove();
  };
  $('photoCue').onclick=()=>{
    if(postcards.current<0) return;
    const state=photoState(postcards.current);
    if(state.ready) shootPostcard();
    else if(state.cat) hint('Look just above the shop posts. This bonus is optional.');
    else photoAlbum();
  };
  photoStatus();
}
