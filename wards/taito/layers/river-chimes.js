// Four hanging bells per phrase. The lacquer frame is one static batch.
// Each bell turns on the point where its cord meets the crossbeam.
const windTunes=[
  {name:'Gate',stop:0,side:5.45,ahead:7,notes:[0,2,1,3]},
  {name:'Pagoda',stop:4,side:4.2,ahead:11,notes:[4,3,1,2]},
  {name:'Ueno',stop:9,side:4.8,ahead:13,notes:[2,4,1,0]}
];
function buildChimes() {
  const brown=0x562a1c, vermilion=0xb82c20, gilt=0xffc45f, ivory=0xfff3cc;
  const dyes=[0x10a298,0xe94137,0xffaf1d,0x6863dd,0xcf458d];
  for(const [i,t] of windTunes.entries()) {
    const [,,sx,sz,a]=stops[t.stop];
    const x=sx+t.side*Math.cos(a)+t.ahead*Math.sin(a);
    const z=sz+t.side*Math.sin(a)-t.ahead*Math.cos(a);
    Object.assign(t,{x,z,bit:1<<i,bells:[],yaw:Math.atan2(x-sx,sz-z)});
    t.part={name:'Chime stand',id:'chimes:'+i};
    t.frame=combine(()=>cityPart(t.part.name,()=>at(x,z,t.yaw,()=>{
      for(const s of [-1,1]){
        const u=.76*s;
        box(u,.03,0,.29,.18,.48,0x746761);
        box(u,.18,0,.21,.17,.29,0x373940);
        box(u,.35,0,.115,1.97,.115,brown);
        for(const v of [.35,.46,1.96,2.19])box(u,v,0,.13,.036,.133,gilt);
        strut([u,1.94,0],[s*.51,2.195,0],.062,vermilion);
      }
      box(0,2.19,0,1.99,.116,.165,vermilion);
      box(0,2.31,0,2.06,.06,.24,brown);
      box(0,2.295,0,1.97,.016,.19,gilt);
      box(0,.49,0,1.47,.081,.093,brown);
      obstacle(0,0,1.73,.35);
    }),t.part));
    for(const [j,n] of t.notes.entries()){
      const u=(j-1.5)*.34, h=-.43+n*.037, tint=dyes[n];
      const bell=combine(()=>cityPart('Wind chime',()=>{
        pole(0,h,0,.006,-h,vermilion,6);
        pole(0,h-.09,0,.118,.012,gilt,20);
        pole(0,h-.078,0,.116,.116,tint,20,.104);
        pole(0,h+.038,0,.104,.061,ivory,20,.056);
        pole(0,h+.097,0,.055,.019,gilt,16,.03);
        pole(0,h-.137,0,.024,.067,brown);
        pole(0,h-.266,0,.005,.14,gilt,6);
        // A coloured paper slip, with the key number in punched dots.
        box(0,h-.656,0,.131,.395,.006,tint);
        for(const s of [-1,1]){
          box(0,h-.642,s*.004,.106,.365,.003,ivory);
          for(let k=0;k<=n;k++)pole(0,h-.341-k*.055,s*.006,.017,.032,tint,8);
          box(0,h-.627,s*.006,.104,.018,.005,gilt);
        }
      },t.part));
      bell.position.set(x+u*Math.cos(t.yaw),2.19,z+u*Math.sin(t.yaw));
      bell.rotation.order='YXZ';
      bell.rotation.y=-t.yaw;
      t.bells.push(bell);
    }
  }
}
function riverChimeTarget(){
  if(Math.abs(player.pitch)>.94)return;
  for(const o of windTunes) {
    const dx=o.x-player.x,dz=o.z-player.z;
    if(Math.abs(dx)>3.2||Math.abs(dz)>3.2)continue;
    const d=Math.hypot(dx,dz);
    if(d<.2||d>3.2||dx*Math.sin(player.yaw)-dz*Math.cos(player.yaw)<d*.79)continue;
    if(!streetReach(dx/d,dz/d,d-.46))continue;
    return {kind:'riverChime',action:'Ring '+o.name+' chimes',o};
  }
}
function ringChimes(t) {
  const f=riverFan, b=f.book;
  const fresh=!(b.found&t.bit);
  b.found|=t.bit;
  if(fresh)fanSave();
  f.ringing={t,beat:0,age:0,next:0};
  const notes=t.notes.map(n=>n+1).join(' · ');
  hint(t.name+'   '+notes+'   —   '+(b.unlocked?'Choose Fireworks, then Write a song':'Learn three melodies in River lights to use this tune'),4600);
  dirty=true;
}
function windStep(dt) {
  const f=riverFan,r=f.ringing;
  if(!r)return;
  const t=r.t;
  const left=Math.hypot(player.x-t.x,player.z-t.z)>13;
  r.age+=dt;
  if(!left && r.beat<4 && r.age>=r.next) {
    soundAt('pluck',t,1.16,f.pitches[t.notes[r.beat++]]);
    r.next=r.age+.36;
  }
  const end=left||r.age>=3.5;
  if(!reduced || end) {
    t.bells.forEach((bell,j)=>{
      const u=Math.max(0,r.age-j*.36);
      bell.rotation.z=end?0:.141*Math.sin(u*9.7)*Math.exp(-1.82*u)*(j%2?1:-1);
    });
    dirty=true;
  }
  if(end)f.ringing=null;
}
function windTools(composing) {
  const f=riverFan,b=f.book;
  $('fanTunes').hidden=!composing;
  windTunes.forEach((t,i)=>{
    const button=$('fanTune'+i);
    const known=b.found&t.bit;
    button.textContent=(known?'+ ':'Visit ')+t.name;
    button.disabled=!!known && b.song.length>8;
    button.title=known?'Add '+t.notes.map(n=>n+1).join(' · '):'Travel to '+stops[t.stop][0]+' to find the wind chimes';
    button.onclick=()=>{
      if(f.phase!=='compose')return;
      if(known) {
        if(b.song.length>8)return;
        b.song.push(...t.notes);
        f.preview={notes:t.notes,beat:0,wait:0};
        fanSave();
        fanScreen();
      } else {
        if(!riverCanTravel())return;
        if(guide || postcards.current>=0) {
          $('fanDetail').textContent='Finish or pause your guide before visiting the chimes. Your song is safe.';
          return;
        }
        const [title,area,x,z]=stops[t.stop];
        travel([title,area,x,z,t.yaw,0]);
        hint('Walk up to the four hanging bells. Face them and use the Ring prompt.',5700);
      }
    };
  });
}
