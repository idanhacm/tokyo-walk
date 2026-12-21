// Nami's invitation never pauses the walk until the player asks to hear it.
// The same pocket slip offers directions and a way out anywhere in the ward.
function teaOffer() {
  return ['new','later','declined'].includes(teaTrip.job.stage);
}
function teaJournalPrompt() {
  const d=teaTrip.item;
  if(!d) return;
  const p=marketSite(player.x,player.z);
  const here=p?.side===-1 && p.bay===9 && p.depth>-.55;
  const first=here && !teaTrip.inside;
  teaTrip.inside=here;
  const offer=teaOffer(), talking=market.talking?.who.id==='nami';
  const show=overlay.hidden && !d.transfer && !d.inspect && (talking || here ||
    (!offer && !['paused','shared','mended','closed'].includes(teaTrip.job.stage)));
  const button=$('teaButton');
  button.hidden=!show;
  if(!show) return;
  const label=offer ? 'Nami’s request' : d.owner==='held' ? teaCondition() : 'Tea delivery';
  if(button.lastChild.textContent!==label) button.lastChild.textContent=label;
  if(first && teaTrip.job.stage==='new' && !market.talking) {
    hint('Nami · Could you take some tea to the fan maker?');
    soundAt('voice',teaTrip.home,.64,1.06);
  }
}
function teaJournal() {
  if (typeof sprintEnd === 'function') sprintEnd();
  const d=teaTrip.item;
  if(!d || d.transfer) return;
  const j=teaTrip.job, stage=j.stage;
  const here=marketSite(player.x,player.z);
  const nearNami=(here?.side===-1 && here.bay===9 && here.depth>-.55) ||
    market.talking?.who.id==='nami' || Math.hypot(player.x-teaTrip.home.x,player.z-teaTrip.home.z)<1.65;
  menu('tea');
  $('panelTitle').textContent='Tea for two';
  const actions=$('teaChoices');
  actions.replaceChildren();
  function choice(title,detail,run) {
    const b=document.createElement('button'), label=document.createElement('strong'), sub=document.createElement('span');
    label.textContent=title;
    sub.textContent=detail;
    b.append(label,sub);
    b.onclick=()=>{
      if($('teaJournal').hidden || overlay.hidden || d.transfer || j.stage!==stage) return;
      menu();
      run();
    };
    actions.append(b);
  }
  const direct='Follow the middle of the lane toward Hōzōmon. The red fan tray is on the right.';
  const cover='Stay under the left eaves. Pass the pottery, cross the open gap to the sweets, then turn right at the fans.';
  const pickup='Step inside the tea stall with navy curtains. Look down beside the tasting cups.';
  const accept=route=>()=>{
    j.route=route;
    if(d.owner==='home') j.stage='accepted';
    teaFollow();
    teaCheckpoint();
    hint(d.owner==='home' ? pickup : teaDirections());
  };
  const routes=()=>{
    choice(d.owner==='home'?'Accept · Center lane':'Center lane', 'Faster, exposed to rain. '+direct,accept('lane'));
    choice(d.owner==='home'?'Accept · Shop awnings':'Shop awnings','Longer, mostly sheltered. '+cover,accept('eaves'));
  };
  const follow=()=>{
    choice(guide && !teaGuiding()?'Replace map guide':'Guide me',teaDirections(),()=>{
      teaFollow(true);
      teaCheckpoint();
      hint(teaDirections());
    });
  };
  let line, by='Nami · Tea seller';
  if(teaOffer()) {
    line='“Isao promised to teach me to fold a fan after closing. Could you take this sencha to his fan stall? Please keep the paper dry. I wrote him a note on it.”';
    if(nearNami) {
      routes();
      choice('Maybe later','Leave the tin with Nami.',()=>teaDefer('later'));
      choice('Decline','End the request. You can ask Nami again.',()=>teaDefer('declined'));
    } else {
      line='Nami has a favor to ask at the tea shop, a few doors north of the Nakamise stop.';
      follow();
    }
  } else if(stage==='accepted' || stage==='carry' || stage==='paused') {
    by=stage==='carry'?teaCondition()+' · '+(j.route==='lane'?'Center lane':'Shop awnings'):'Nami · Tea seller';
    line=stage==='carry'?teaDirections()+' '+(j.wet>=1?'The ink has run. Isao can still use the tea.':'Keep the note dry. Listen for the chimes at the fan stall.'):
      (stage==='paused'?'Nami is holding your parcel. ':'')+pickup;
    if(stage==='paused') choice('Resume delivery','Return to Nami to pick up the same tin.',accept(j.route));
    else {
      follow();
      if(stage==='carry') routes();
      choice('Pause delivery','Leave the tin with Nami and free your hands.',()=>teaDefer('paused'));
    }
    choice('Abandon delivery','Return the parcel and clear the errand.',()=>teaDefer('declined'));
  } else {
    by='Isao · Fan maker';
    line=teaMessage();
    if(['invited','soaked','paper'].includes(stage)) {
      follow();
      if(stage!=='invited') choice('Leave it here','End the errand with the damaged note.',()=>teaDefer('closed'));
    }
    choice('Back to the street','Keep exploring Nakamise.',()=>{});
  }
  $('teaFrom').textContent=by;
  $('teaStory').textContent=line;
  $('teaStamp').hidden=!['invited','shared'].includes(stage);
  actions.firstElementChild.focus();
}
function teaDefer(stage) {
  const j=teaTrip.job;
  if(teaTrip.item.owner==='held') settleTea('home',stage);
  else {
    j.stage=stage;
    if(stage==='declined') j.wet=0;
    teaClearGuide();
    teaCheckpoint();
  }
  hint(stage==='paused'?'Tea left with Nami. Resume from the map.':
    stage==='later'?'Nami · I’ll keep it here for you.':'You’re free to explore.');
}
function teaMenuMove(offset) {
  const buttons=[...$('teaChoices').children];
  const current=buttons.indexOf(document.activeElement);
  buttons[(Math.max(0,current)+offset+buttons.length)%buttons.length]?.focus();
}
function bindTea() {
  $('teaMap').hidden=false;
  $('teaMap').onclick=$('teaButton').onclick=teaJournal;
}
