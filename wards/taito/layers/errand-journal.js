// Nami's invitation never pauses the walk until the player asks to hear it.
// The same pocket slip offers directions and a way out anywhere in the ward.
function teaOffer() {
  return ['new','later','declined'].includes(teaTrip.job.stage);
}
function teaJournalPrompt() {
  const d=teaTrip.item;
  if(!d) return;
  const p=marketSite(player.x,player.z);
  const here=p?.side===-1 && p.bay===9 && (p.depth>-.55 || p.depth> -1.94 && Math.abs(p.u)<1.6);
  const first=here && !teaTrip.inside;
  teaTrip.inside=here;
  const offer=teaOffer(), talking=market.talking?.who.id==='nami';
  const show=overlay.hidden && !d.transfer && !d.inspect && (talking || (here && d.owner==='held'));
  const button=$('teaButton');
  button.hidden=!show;
  if(!show) return;
  const risk=d.owner==='held'&&weatherAt(mode).rain>0&&teaTrip.job.wet<1;
  const status=risk?(!waterExposure(player.x,player.z)?'Sheltered':'In rain')+' · '+Math.ceil((1-teaTrip.job.wet)*100)+'% ink':teaCondition();
  const label=offer ? 'Nami’s request' : d.owner==='held' ? status : 'Tea delivery';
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
  const nearNami=(here?.side===-1 && here.bay===9 && (here.depth>-.55 || here.depth> -1.94 && Math.abs(here.u)<1.6)) ||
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
    if(typeof photoStop==='function') photoStop();
    j.route=route;
    if(d.owner==='home') j.stage='accepted';
    teaFollow(true);
    teaCheckpoint();
    hint(d.owner==='home' ? pickup : teaDirections());
  };
  const routes=()=>{
    choice(d.owner==='home'?'Accept · Center lane':'Center lane', 'Faster, exposed to rain. '+direct,accept('lane'));
    choice(d.owner==='home'?'Accept · Shop awnings':'Shop awnings','Longer, mostly sheltered. '+cover,accept('eaves'));
  };
  const follow=()=>{
    choice(guide && !teaGuiding()?'Replace map guide':'Guide me',teaDirections(),()=>{
      if(typeof photoStop==='function') photoStop();
      teaFollow(true);
      teaCheckpoint();
      hint(teaDirections());
    });
  };
  let line, by='Nami · Tea seller';
  if(teaOffer()) {
    line='“Isao promised to teach me the tune on his fan after closing. Could you take this sencha to his fan stall? Please keep the paper dry. I wrote him a note on it.”';
    if(nearNami && typeof flight==='object' && flight.book?.birds)
      line='“You brought my cranes back! I hung them by the curtains. Would you take this green tin to Isao at the fan stall? I wrote him a note. Keep the paper dry.”';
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
    if(['shared','mended','closed'].includes(stage)) {
      if(j.fans && typeof fanOpen==='function')
        choice('Play Isao’s fan',j.chosen===1?'A rising sun over the Sumida.':'A crescent moon over the Sumida.',fanOpen);
      if(!streetObjects.drink&&!streetObjects.seat&&!samples.held&&!grill.batch) {
        choice('Carry another tin','Return to Nami with the current weather. Keep your fans.',()=>teaAgain(false));
        if(!(j.fans&2)) choice('Try a rainy delivery','Switch to heavy rain. If the ink runs, ask Rin for indigo paper.',()=>teaAgain(true));
      }
    }
    choice('Back to the street','Keep exploring Nakamise.',()=>{});
  }
  $('teaFrom').textContent=by;
  $('teaStory').textContent=line;
  $('teaStamp').hidden=!['invited','shared'].includes(stage);
  actions.firstElementChild.focus();
}
// A replay starts a new parcel after a settled delivery only. It keeps
// both fan designs and reuses the original mesh and two tray positions.
function teaAgain(rain) {
  const t=teaTrip,d=t.item,j=t.job;
  if(!['shared','mended','closed'].includes(j.stage)||d.owner!=='destination'||d.transfer)return;
  if(rain && typeof changeWeather==='function' && changeWeather('rain')){
    $('weatherPick').value='rain';
    $('weatherApply').disabled=true;
  }
  photoStop();
  Object.assign(j,newTeaJob(),{fans:j.fans,chosen:j.chosen,crossing:null});
  if(t.fan)t.fan.visible=false;
  settleTea('home','new');
  guide=null;
  const p=cranePoint(-2.13,61);
  travel(['Nami’s tea shop','Nakamise',p.x,p.z,.076-PI/2,.09]);
  teaCheckpoint();
  teaJournal();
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
