// River Lights. First see the notes on Isao's folding fan, then answer.
// The same note IDs drive the sound, five paper panels and river bursts.
// One small local record, no clocks running behind a closed dialog.
const riverFan = {
  key:'tokyo-walk:taito:river-lights:1', book:null, phase:'closed', show:null,
  colours:['#7ee5df','#ff9986','#ffcf70','#acaaff','#f8a8d0'],
  names:['Jade','Coral','Gold','Iris','Plum'], pitches:[1,9/8,4/3,3/2,16/9],
};
function fanPhrase(day,round) {
  const rnd=random(Math.imul(day,2654435761)^Math.imul(round+1,2246822519));
  const a=[Math.floor(rnd()*5)];
  // Adjacent notes always differ, so a visual echo is unambiguous with
  // sound off. Later phrases span more keys and change direction.
  while(a.length<Math.min(9,round+3)) {
    const choices=[0,1,2,3,4].filter(i=>i!==a.at(-1) && (a.length!==2 || i!==a[0]));
    a.push(choices[Math.floor(rnd()*choices.length)]);
  }
  return a;
}
function fanRecord(raw,day) {
  const valid=notes=>Array.isArray(notes) && notes.length<=12 && notes.every(i=>Number.isInteger(i)&&i>=0&&i<5)?notes.slice():[];
  const song=valid(raw?.song), played=valid(raw?.played);
  const num=(v,max)=>Number.isInteger(v)&&v>=0&&v<=max?v:0;
  const cleared=raw?.day===day?num(raw.cleared,99):0;
  return {day,cleared,played,lastPaper:num(raw?.lastPaper,2),found:num(raw?.found,7),practice:raw?.day===day && raw.practice===true,clean:num(raw?.day===day?raw.clean:0,Math.min(3,cleared)),song,
    best:Math.max(cleared,num(raw?.best,99)),unlocked:cleared>=3||raw?.unlocked===true};
}
function fanSave() {
  try {
    localStorage.setItem(riverFan.key,JSON.stringify(riverFan.book));
    riverFan.temporary=false;
  } catch { riverFan.temporary=true; }
}
function fanPaper() {
  const stage=teaTrip.job?.stage;
  const j=teaTrip.job;
  if(j?.chosen && (j.chosen&j.fans))return j.chosen;
  return stage==='shared'?1:stage==='mended'?2:0;
}
function fanPlay(i) {
  streetSound('pluck',(i-2)*.27,.92,riverFan.pitches[i]);
}
function fanStart() {
  const f=riverFan;
  f.round=f.book.cleared;
  f.notes=fanPhrase(f.book.day,f.round);
  f.attempts=f.book.practice?1:0;
  fanListen();
}
function fanListen() {
  const f=riverFan;
  f.phase='watch'; f.cursor=0; f.answer=[]; f.wait=.48;
  f.lit=-1; f.hold=0;
  fanScreen(true);
}
function fanRetry() {
  const f=riverFan;
  f.attempts++;
  if(f.attempts===1) {f.book.practice=true;fanSave()}
}
function fanPress(i) {
  const f=riverFan,b=f.book;
  if(!Number.isInteger(i)||i<0||i>4||!['echo','compose','ready'].includes(f.phase)) return;
  f.preview=null;
  f.lit=i;
  f.hold=.31;
  fanPlay(i);
  if(f.phase==='ready') return fanScreen();
  if(f.phase==='compose') {
    if(b.song.length<12) { b.song.push(i); fanSave(); }
    return fanScreen();
  }
  const want=f.notes[f.answer.length];
  if(i!==want) {
    f.phase='miss';
    fanRetry();
    f.wait=1.18;
    f.expected=want; f.wrong=i;
    f.hold=.58;
    fanScreen();
    return;
  }
  f.answer.push(i);
  if(f.notes.length===f.answer.length) {
    f.phase='won';
    b.cleared=f.round+1;
    b.practice=false;
    if(!f.attempts && f.round<3) b.clean++;
    if(b.cleared>=3) b.unlocked=true;
    b.best=Math.max(b.best,b.cleared);
    fanSave();
    fanLabel();
  }
  fanScreen(f.phase==='won');
}
// Use the walk clock, including its background-tab and long-frame limits.
// Never play two unseen notes in a single frame.
function fanStep(dt) {
  const f=riverFan;
  if(f.phase==='closed'||document.hidden) return;
  if(f.hold>0 && (f.hold-=dt)<=0) {
    f.lit=-1;
    fanPaint();
  }
  if(f.preview && f.phase==='compose' && (f.preview.wait-=dt)<=0) {
    const p=f.preview;
    f.lit=p.notes[p.beat++];
    f.hold=.27;
    p.wait=.38;
    fanPaint();
    fanPlay(f.lit);
    if(p.beat===p.notes.length) f.preview=null;
  }
  if(!['miss','watch'].includes(f.phase) || (f.wait-=dt)>0) return;
  if(f.phase==='miss') return fanListen();
  if(f.cursor>=f.notes.length) {
    f.phase='echo'; f.lit=-1;
    return fanScreen(true);
  }
  f.lit=f.notes[f.cursor++];
  f.hold=f.attempts>=2?.62:.43;
  f.wait=f.hold+.2;
  fanPlay(f.lit);
  fanScreen();
}
function fanLabel() {
  const b=riverFan.book;
  $('fanLabel').textContent=b?.unlocked?'Fireworks':'River lights';
}
function fanOpen() {
  const f=riverFan;
  if(f.show || sprint.active) return;
  // A fresh Tokyo day changes the challenge only on the next visit.
  if(f.book?.day!==teaDay()) f.book=fanRecord(f.book,teaDay());
  menu('fan');
  f.phase='ready'; f.lit=-1; f.hold=0;
  f.paper=fanPaper();
  if(typeof flight==='object'&&flight.book?.full&&!f.flock){f.cachePaper=-1;f.flock=true}
  f.notes=[]; f.answer=[];
  $('panelTitle').textContent='River lights';
  const name=['Paper fan','Sunset fan','Indigo fan'][f.paper];
  const gift=$('fanGift');
  gift.hidden=!!f.paper || teaTrip.job?.stage==='closed' || !teaTrip.item || !!teaTrip.item.transfer;
  $('fanFinale').hidden=!gift.hidden;
  $('fanFinale').textContent=['Isao’s workshop · Nakamise','Finale · Rising sun','Finale · Crescent moon'][f.paper];
  $('fanEdition').textContent=name+(f.flock?'  ·  Cranes':'')+'  ·  '+new Date(f.book.day*86400000).toLocaleDateString('en-GB',{day:'numeric',month:'short',timeZone:'UTC'})+' in Tokyo';
  fanLabel();
  fanScreen(true);
  $('panel').scrollTop=0;
}
function fanClose() {
  riverFan.preview=null;
  riverFan.phase='closed';
  riverFan.lit=-1;
}
function fanScore() {
  const f=riverFan,b=f.book;
  if(f.phase==='compose') return b.song;
  if(b.cleared<3 && b.played.length>=3) return b.played;
  // Today's first three phrases make a 12-note score. A returning player
  // can conduct another show even before attempting the new day's puzzle.
  return [0,1,2].flatMap(i=>fanPhrase(b.day,i));
}
function fanScreen(focus=false) {
  const f=riverFan,b=f.book, phase=f.phase, n=b.cleared;
  const composing=phase==='compose', ready=phase==='ready', won=phase==='won';
  const done=n>=3;
  const spoken=(n)=>String(n+1)+' · '+f.names[n];
  const step=Math.min(9,n+3);
  let line='', detail='', label='', action=null;
  if(ready) {
    line=done?'The river is yours':n?'Pick up the melody':'Play the fireworks';
    detail=done?'Play today’s song or write your own. It returns when you visit the river at night.':
      'Watch Isao’s fan and repeat the notes. Three melodies light up the Sumida.';
  } else if(phase==='watch') {
    line=f.cursor?'Watch  ·  '+spoken(f.notes[f.cursor-1]):'Watch the fan';
    detail=f.attempts?'Watch again. Your progress is safe.':'Repeat it on your first try for a clean mark.';
  } else if(phase==='echo') {
    line='Your turn  ·  '+f.answer.length+' / '+f.notes.length;
    detail='Tap the fan or press 1–5 in the same order. Take your time.';
    label='Play it again'; action=()=>{fanRetry();fanListen()};
  } else if(phase==='miss') {
    line='That was '+(f.lit>=0?f.lit+1:f.wrong+1)+'. Isao played '+(f.expected+1)+'.';
    detail='Listen again. Your finished melodies are safe.';
  } else if(won) {
    line=n===3?(b.clean===3?'Flawless performance':'The river is alight'):n>3?'Encore '+(n-3)+' complete':!f.attempts?'First try!':'Melody complete';
    detail=n===3?'All twelve notes are ready. Watch them bloom over the river.':
      n>3?'Best round '+b.best+'  ·  '+f.notes.length+' notes in a row.':
      n===2?'One more melody to light up the river.':'Two more melodies to light up the river.';
  } else if(composing) {
    line='Your song  ·  '+b.song.length+' / 12';
    detail=b.song.length===12?'Your song is full. Undo a note to change the ending.':
      b.song.length>8?'Finish with single notes. A street tune needs four spaces.':
      'Play 3–12 notes. Ring four bells at a landmark to add its tune here.';
    label='Undo'; action=()=>{f.preview=null;b.song.pop();fanSave();fanScreen()};
  }
  if(ready||won) {
    label=done?'Encore · '+step+' notes':(n?'Next melody':'Start')+' · '+step+' notes';
    action=fanStart;
  }
  const swap=$('fanSwap');
  swap.hidden=!ready||teaTrip.job?.fans!==3;
  swap.textContent=f.paper===1?'Use indigo fan':'Use sunset fan';
  $('fanLine').textContent=line;
  $('fanDetail').textContent=detail;
  $('fanScore').textContent=(n>3?'Round '+n:Math.min(n,3)+' / 3 melodies')+'   ·   '+b.clean+' clean'+(f.temporary?'   ·   Session only':'');
  const next=$('fanStart'), go=$('fanGo'), compose=$('fanCompose');
  next.hidden=!action || (done && n>=99 && !composing);
  next.disabled=composing&&!b.song.length;
  next.textContent=label;
  next.onclick=action;
  go.hidden=!b.unlocked || !(ready||won||composing);
  go.disabled=composing && b.song.length<3;
  go.textContent='Visit river at night';
  go.onclick=()=>riverBegin(fanScore());
  compose.hidden=!b.unlocked || !(ready||won||composing);
  compose.textContent=composing?'Back to lesson':'Write a song';
  compose.onclick=()=>{f.preview=null;f.phase=composing?'ready':'compose';f.lit=-1;fanScreen(true)};
  windTools(composing);
  $('fanSound').textContent=streetAudio?'Sound on':'Sound off';
  $('fanSound').setAttribute('aria-pressed',String(!!streetAudio));
  $('fanSound').disabled=$('streetSound').disabled;
  $('fanTrail').replaceChildren();
  const length=composing?12:ready?0:f.notes.length;
  for(let j=0;j<length;j++){
    const k=composing?b.song[j]:phase==='watch'?undefined:f.answer[j];
    const dot=document.createElement('span');
    if(k!==undefined) {
      dot.textContent=k+1;
      dot.style.background=f.colours[k];
    } else if(phase==='watch'&&j===f.cursor-1) dot.className='now';
    $('fanTrail').append(dot);
  }
  fanPaint();
  if(focus) {
    const target=phase==='echo'||composing?$('fanKey2'):phase==='watch'?$('fanLine'):done?go:next;
    target.focus({preventScroll:true});
  }
}
function fanMove(dir) {
  const buttons=[...$('lesson').querySelectorAll('button')].filter(b=>!b.closest('[hidden]')&&!b.disabled);
  const i=buttons.indexOf(document.activeElement);
  buttons[(i+dir+buttons.length)%buttons.length]?.focus();
}
function fanPick(x,y) {
  const a=Math.atan2(x-420,357-y),radius=Math.hypot(x-420,357-y);
  return Math.abs(a)<=1.24 && radius>80 && radius<364?clamp(Math.floor((a+1.24)*5/2.48),0,4):-1;
}
function bindRiver() {
  for(const id of ['fanOpen','fanMap']) {
    $(id).hidden=false;
    $(id).onclick=fanOpen;
  }
  try {riverFan.book=fanRecord(JSON.parse(localStorage.getItem(riverFan.key)),teaDay())}
  catch {riverFan.book=fanRecord(null,teaDay())}
  fanLabel();
  $('fanGift').onclick=()=>teaJournal();
  $('fanSwap').onclick=()=>{
    const j=teaTrip.job;
    if(j.fans!==3 || riverFan.phase!=='ready')return;
    j.chosen=3-j.chosen;
    teaCheckpoint();
    fanOpen();
    $('fanSwap').focus();
  };
  $('riverLive').addEventListener('click',e=>{if(e.detail>0 && riverFan.show)view.focus()});
  $('fanSound').onclick=async()=>{
    const sound=$('streetSound');
    sound.checked=!sound.checked;
    await sound.onchange();
    if(riverFan.phase!=='closed') {fanScreen();if(streetAudio)fanPlay(2)}
  };
  $('fanArt').onclick=e=>{
    const r=$('fanArt').getBoundingClientRect();
    fanPress(fanPick(840*(e.clientX-r.left)/r.width,392*(e.clientY-r.top)/r.height));
  };
  for(let i=0;i<5;i++) {
    const key=$('fanKey'+i),live=$('burst'+i);
    key.style.setProperty('--note',riverFan.colours[i]);
    live.style.setProperty('--note',riverFan.colours[i]);
    key.setAttribute('aria-label','Note '+(i+1)+', '+riverFan.names[i]);
    live.setAttribute('aria-label','Launch '+riverFan.names[i]);
    key.onclick=()=>fanPress(i);
    live.onclick=()=>riverStrike(i);
  }
  $('riverExit').onclick=()=>riverEnd(true);
  $('riverReplay').onclick=riverReplay;
  $('riverPhoto').onclick=photo;
  $('riverPause').onclick=riverPause;
}
