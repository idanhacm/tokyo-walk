// Rin's dyed streamers hang above the paper stack. The bells are part of
// the market batch. One reusable ring marks the note even with audio off.
const chimes={
  spot:null, bells:[], ring:null, flash:0, round:0, tune:'',
  names:['Blue','Red','Gold'], songs:['132','2312','31213'],
  play:null
};
function chimeStand() {
  chimes.spot=streetObject(0,0);
  box(0,2.49,0,1.22,.055,.065,0x492117);
  for(const x of [-.55,.55]) {
    pole(x,2.53,0,.012,.67,gold,6);
    box(x,2.475,0,.06,.084,.078,gold);
  }
  for(let i=0;i<3;i++) {
    const x=(i-1)*.39, tint=[0x2262a8,0xd33c32,0xf4a829][i];
    chimes.bells.push(streetObject(x,0));
    pole(x,1.57,0,.006,.93,0x412522,6);
    pole(x,2.039,0,.026,.041,gold);
    pole(x,1.846,0,.125,.025,gold,16,.136);
    pole(x,1.871,0,.136,.081,tint,16,.13);
    pole(x,1.952,0,.13,.061,tint,16,.087);
    pole(x,2.013,0,.087,.026,tint,16,.031);
    pole(x,1.793,0,.029,.047,gold);
    pole(x,1.889,0,.137,.009,0xffeed4,16,.136,'glow');
    box(x,1.478,0,.082,.258,.009,tint);
    for(let j=0;j<=i;j++) box(x,1.595+.032*(j-i/2),.006,.061,.016,.005,0xffeed4,'glow');
  }
}
function visitChimes() {
  const o=chimes.spot;
  if(!o) return;
  travel(['Rin’s wind chimes','',o.x-o.s*1.28,o.z+o.c*1.28,Math.atan2(o.s,o.c),.21]);
  hint(streetObjects.drink || teaTrip.item?.grip ? 'Free your hands to play' :
    chimes.round===3?'Play three notes to change the shop bells':'Watch the rings, then aim and repeat');
}
function chimeTarget() {
  const c=chimes,o=c.spot;
  if(!o || Math.abs(player.x-o.x)>2.6 || Math.abs(player.z-o.z)>2.6) return null;
  const [u,v]=relativeTo(o,player.x,player.z);
  const fx=Math.sin(player.yaw),fz=-Math.cos(player.yaw),f=fx*o.s-fz*o.c;
  if(v<.22 || f<.35) return null;
  const d=v/f, x=u+d*(fx*o.c+fz*o.s), y=1.664+d*Math.tan(player.pitch);
  if(d>2.1 || Math.abs(x)>.62 || y<1.51 || y>2.34 || !streetReach(fx,fz,d-.08)) return null;
  const note=x<-.195?1:x>.195?3:2, name=c.names[note-1], p=c.play;
  let action;
  if(c.round===3) action='Compose · '+name+' '+((p?.index||0)+1)+'/3';
  else if(!p) action='Hear Rin’s tune · '+(c.round+1)+'/3';
  else if(p.listen) action='Watch · '+c.names[p.song[p.index]-1]+' '+(p.index+1)+'/'+p.song.length;
  else action='Echo · '+name+' '+(p.index+1)+'/'+p.song.length;
  return {kind:'chime',note,action};
}
function ringChime(note) {
  const c=chimes,o=c.bells[note-1];
  if(!c.ring) {
    c.ring=new T.Mesh(new T.TorusGeometry(.164,.012,6,32),
      new T.MeshBasicMaterial({color:0xfff0a3,toneMapped:false}));
    // Keep the gameplay cue out of the glass and water capture cameras.
    camera.layers.enable(3);
    c.ring.layers.set(3);
    scene.add(c.ring);
  }
  placeAt(o,c.ring,0,1.94,.066);
  c.ring.visible=true;
  c.flash=.52;
  soundAt('chime',o,1,[1,1.25,1.5][note-1]);
  dirty=true;
}
function chimeReset() {
  chimes.play=null;
  chimes.flash=0;
  if(chimes.ring) chimes.ring.visible=false;
  dirty=true;
}
function useChime(note) {
  const c=chimes;
  if(c.round===3) {
    const p=c.play ??= {index:0,song:''};
    ringChime(note);
    p.song+=note;
    if(++p.index===3) {
      c.tune=p.song;
      c.play=null;
      hint('Shop bells set · Open a sliding door');
      marketAdvance();
      savePlace();
    }
    return;
  }
  if(!c.play) {
    c.play={song:c.songs[c.round],index:0,listen:true,time:0};
    ringChime(c.play.song[0]);
    return;
  }
  const p=c.play;
  if(p.listen) return;
  ringChime(note);
  if(note!==Number(p.song[p.index])) {
    c.play=null;
    hint('Rin · Try again from the first note');
  } else if(++p.index===p.song.length) {
    c.play=null;
    c.round++;
    hint(c.round===3?'Rin · Pick three notes for our shop doors':'Rin · Perfect! Ready for a longer tune?');
    marketAdvance();
    savePlace();
  }
}
function chimeStep(dt) {
  const c=chimes,p=c.play;
  if(!p && !c.flash) return;
  if(Math.hypot(player.x-c.spot.x,player.z-c.spot.z)>2.85 || streetObjects.drink ||
      samples.held || teaTrip.item?.grip || market.talking) return chimeReset();
  if(c.flash && (c.flash=Math.max(0,c.flash-dt))===0) {
    c.ring.visible=false;
    dirty=true;
  }
  if(!p?.listen) return;
  p.time+=dt;
  // Never skip a cue on a slow frame. There is no time limit to answer.
  if(p.time<.88) return;
  p.time=0;
  if(++p.index<p.song.length) ringChime(p.song[p.index]);
  else {
    p.listen=false;
    p.index=0;
    hint('Aim at each bell and repeat the tune');
    dirty=true;
  }
}
function shopBell(o) {
  if(!chimes.tune || !marketSite(o.x,o.z)) return soundAt('bell',o,.68);
  for(let i=0;i<3;i++) soundAt('chime',o,.73,[1,1.25,1.5][chimes.tune[i]-1],i*.19);
}
