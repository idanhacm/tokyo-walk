// The layout is shared with the actual dining furniture. Register just
// the bar and ticket machine, and show the staff through nearby open fronts.
const ramen={
  shops:new Map(),fronts:new Map(),outside:[],key:'tokyo-walk:taito:ramen',mask:0,
  names:['Shoyu','Miso'],kits:[],active:null
};
try{
  const n=Number(localStorage.getItem(ramen.key));
  if(Number.isInteger(n) && n>=0 && n<=7)ramen.mask=n;
}catch{}
function ramenRegister(room,path){
  if(room.kind!=='ramen' || ramen.shops.has(room.key))return;
  const plan=storePlan(room),bar=plan.find(o=>o.t==='bar'),machine=plan.find(o=>o.t==='machine');
  if(!bar || !machine || bar.len<2.5 || bar.W<1.13)return;
  const door=(room.door[0]+room.door[1])/2;
  const shop={key:room.key,part:path.part,room,door,at:streetObject(0,0)};
  at(...machine.f,()=>shop.panel=streetObject(0,.205));
  at(...bar.f,()=>{
    const front=bar.W+bar.C,n=1+Math.floor((bar.len-.5)/.58);
    shop.stool=-bar.open*(n-1)*.29;
    shop.bar=streetObject(0,front-.112);
    shop.cook=streetObject(0,bar.W-.29);
    shop.guest=streetObject(shop.stool,front+.055);
  });
  ramen.shops.set(room.key,shop);
  const [x,z]=homePoint(shop.at,door,0);
  shop.entry={x,z};
  const cell=hash(x,z);
  if(!ramen.fronts.has(cell))ramen.fronts.set(cell,[]);
  ramen.fronts.get(cell).push(shop);
}
function ramenAt(x,z){
  const room=shopInteriorAt(x,z);
  return room && ramen.shops.get(room.key);
}
function ramenVisit(){
  if(impact.active)impactMode(false);
  const dist=o=>Math.hypot(o.at.x-player.x,o.at.z-player.z);
  const shops=Array.from(ramen.shops.values()).sort((a,b)=>dist(a)-dist(b));
  for(const o of shops){
    if(![1.35,1,.6,.3,0,-.35,-.7,-1.05].every(v=>clear(...homePoint(o.at,o.door,v),.22)))continue;
    const {c,s}=o.at;
    travel(['Ramen','Taito',...homePoint(o.at,o.door,1.35),Math.atan2(s,c),-.19]);
    hint('Walk under the red curtain · Look right for the ticket machine',4900);
    return;
  }
  hint('Look for a red ramen curtain near Kaminarimon');
}
function ramenStaff(o){
  if(o.staff)return o.staff;
  const angle=Math.atan2(o.bar.s,o.bar.c);
  const cook=Object.assign(localFigure(0xeae1cc,'cook'+o.key),o.cook,{h:angle+PI});
  // A light work jacket, without outdoor gloves or a hood.
  cook.data[27]=0;
  cook.data[20]|=3; // shirt with a folded collar
  cook.data[4]&=~((1<<PEOPLE_ZONES.shoulderBag)|(1<<PEOPLE_ZONES.backpack)|(1<<PEOPLE_ZONES.cap));
  const guest=Object.assign(localFigure(0x234968,'guest'+o.key),o.guest,{h:angle,pose:3});
  guest.agent.state=3;guest.data[23]=.66;
  guest.h+=-.23*Math.sign(o.stool);
  guest.x+=.47*Math.sin(guest.h);
  guest.z-=.47*Math.cos(guest.h);
  return o.staff={cook,guest,angle};
}
// A pair can be seen before walking under the noren. Crossing the sill
// keeps their poses but starts a fresh order. Never scan the whole ward.
function ramenFront(){
  const f=ramen,{x,z}=player;
  f.outside.length=0;
  f.sign=null;
  if(f.active || impact.active)return;
  const cell=hash(x,z);
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
    const shops=f.fronts.get(cell+i*10000+j);
    if(!shops)continue;
    for(const o of shops){
      const dx=x-o.entry.x,dz=z-o.entry.z;
      if(dx*dx+dz*dz>100 || impactMissing(o.part))continue;
      const v=dz*o.at.c-dx*o.at.s;
      if(v<0)continue;
      const {cook,guest}=ramenStaff(o);
      f.outside.push(cook,guest);
      if(!sprint.active && v<2.3 && Math.abs(dx*o.at.c+dz*o.at.s)<1.12)
        f.sign=o.sign??=['Ramen','Step under the red curtain'];
    }
  }
}
function ramenEnter(o){
  const f=ramen;
  if(f.ticket)f.ticket.visible=false;
  if(f.active?.kit)f.active.kit.root.visible=false;
  if(f.active)for(const m of [f.active.cook,f.active.guest]){
    m.talk=false;m.param=0;
  }
  f.active=null;
  dirty=true;
  if(!o)return;
  const {cook,guest,angle}=ramenStaff(o);
  const wants=Math.abs(Math.round(o.at.x*20))%2;
  let remembered=false;
  try{remembered=localStorage.getItem(f.key+':guest:'+o.key)==='1'}catch{}
  f.active={o,cook,guest,wants,angle,remembered,order:-1,stage:'choose',reply:0,time:0,
    label:['Ramen',f.mask===7?'House regular':'Tickets · Look right']};
  if(!guide && !streetObjects.drink && !samples.held && teaTrip.item?.owner!=='held')
    hint('Ticket machine · Aim high for shoyu or low for miso',4500);
}
function ramenTarget(){
  const a=ramen.active;
  if(!a || impact.active || ramenAt(player.x,player.z)!==a.o)return;
  if(a.stage==='giving' || a.stage==='eating' || a.stage==='cooking')return;
  const {o,stage}=a,fx=Math.sin(player.yaw),fz=-Math.cos(player.yaw);
  const hit=(p,width,limit)=>{
    const dx=p.x-player.x,dz=p.z-player.z,d=dx*fx+dz*fz;
    if(d<.07 || d>limit || Math.abs(dx*fz-dz*fx)>width)return;
    return 1.664+d*Math.tan(player.pitch);
  };
  const target=(act,action,dish)=>({kind:'ramen',act,action,dish});
  const h=hit(o.panel,.34,2.05);
  if(h>=.52 && h<1.84 && relativeTo(o.panel,player.x,player.z)[1]>.03 && stage!=='ready' && stage!=='cooking'){
    const i=h<1.17?1:0;
    return target('ticket',(a.order===i?'Cancel':ramen.names[i])+' ticket',i);
  }
  const [u,v]=relativeTo(o.bar,player.x,player.z);
  if(v<.26 || v>2.16)return;
  const meal=hit(o.bar,.38,2.05),guest=hit(o.guest,.4,2.55),cook=hit(o.cook,.63,2.8);
  if(stage==='ready' && meal>.55 && meal<1.35 && Math.abs(u)<1.65)
    return target('eat','Eat '+ramen.names[a.order].toLowerCase());
  if(guest>.78 && guest<1.98 && Math.abs(u-o.stool)<2.1)
    return stage==='ready'?target('share','Share your bowl'):target('ask','Talk to diner');
  if(cook>.69 && cook<2.1 || meal>.55 && meal<1.65){
    if(stage==='ticket')return target('order','Hand over ticket');
    if(stage!=='cooking')return target('chat','Talk to cook');
  }
}
function ramenSay(a,who,line){
  a.speaker=who;a.reply=2.6;
  soundAt('voice',who,.95,who===a.cook?.9:1.08);
  hint(line,4900);
  dirty=true;
}
function ramenUse({act,dish}){
  const f=ramen,a=f.active,{o,cook,guest,wants}=a;
  const request=wants?'Miso reminds me of home.':'I miss that clear shoyu broth.';
  if(act==='ask')return ramenSay(a,guest,a.remembered?
    'I remember you! They still make my favourite '+f.names[wants].toLowerCase()+' here.':
    'Last train’s delayed. '+request);
  if(act==='chat' && a.stage==='choose' && typeof kinako==='object' && o.key===kinako.shop)
    return ramenSay(a,cook,kinako.friend?'Kinako waits for you by the curtain now. Look for her in your next bowl!':
      kinako.shy?'Bells scare Kinako. Speak softly to her by the sign.':
      'Kinako lost her blue ball behind the bike in the alley. Tickets are by the door.');
  if(act==='chat')return ramenSay(a,cook,a.stage==='ready'?'Look down to eat, or offer the bowl to my neighbour.':
    f.mask===7?'Welcome back. The extra egg is on me.':'Tickets by the door. Shoyu above, miso below.');
  if(act==='ticket'){
    a.order=a.order===dish?-1:dish;
    a.stage=a.order<0?'choose':'ticket';
    a.label[1]=a.order<0?'Shoyu ↑ · Miso ↓':f.names[dish]+' · Face the cook';
    if(a.order>=0)ramenTicket(o,dish);
    else if(f.ticket)f.ticket.visible=false;
    soundAt('mealTicket',o.panel,.9,dish?.94:1.12);
    hint(a.order<0?'Ticket returned':f.names[dish]+' ticket · Bring it to the cook behind the counter',4700);
    dirty=true;
    return;
  }
  if(act==='order'){
    a.stage='cooking';a.time=0;
    if(f.ticket)f.ticket.visible=false;
    a.kit=ramenBowl(a.order);
    a.kit.egg.visible=f.mask===7;
    if(a.kit.fishcake)a.kit.fishcake.visible=typeof kinako==='object' && kinako.friend && o.key===kinako.shop;
    a.kit.root.visible=true;
    a.label[1]='At the counter';
    soundAt('sizzle',o.bar,.64);
    ramenSay(a,cook,a.kit.fishcake?.visible?'A little Kinako fish cake, for finding her ball!':
      f.names[a.order]+' coming up. Eat here or share with the diner.');
    ramenPlate(a);
    return;
  }
  if(a.stage!=='ready')return;
  const gift=act==='share',liked=gift && a.order===wants;
  const before=f.mask;
  f.mask|=gift?(liked?4:0):1<<a.order;
  if(liked)a.remembered=true;
  try{
    localStorage.setItem(f.key,String(f.mask));
    if(liked)localStorage.setItem(f.key+':guest:'+o.key,'1');
  }catch{}
  const line=gift?(liked?'Just like home. I’ll remember this!':'Thank you. '+request):
    a.order?'Toasted miso, sweet corn and scallions.':'Clear soy broth with a hint of ginger.';
  const missing=!(f.mask&1)?'Taste shoyu':!(f.mask&2)?'Taste miso':'Share the diner’s favourite';
  ramenSay(a,gift?guest:cook,line+(f.mask===7?(before===7?'':' · Extra egg unlocked'):' · '+missing));
  a.stage=gift?'giving':'eating';a.time=0;
  a.label[1]=f.mask===7?'House regular':missing;
  soundAt(gift?'teacup':'noodles',o.bar,.87);
}
function ramenStep(dt){
  const o=!impact.active && !sprint.active && ramenAt(player.x,player.z);
  if((o||null)!==(ramen.active?.o||null))ramenEnter(o);
  ramenFront();
  const a=ramen.active;
  if(!a)return;
  const talking=a.reply>0;
  a.reply=Math.max(0,a.reply-dt);
  for(const m of [a.cook,a.guest]){
    const say=a.speaker===m && a.reply>0;
    const seat=m===a.guest?o.guest:m;
    const eye=Math.atan2(player.x-seat.x,seat.z-player.z);
    if(m===a.guest){
      // Swivel on the stool to accept an offer. Turn towards the aisle,
      // even when the visitor is directly behind the seat.
      const nearby=Math.hypot(player.x-seat.x,player.z-seat.z)<1.85;
      const side=-Math.sign(o.stool);
      const target=a.angle+side*(nearby || say ? 2.16 : .23);
      const delta=peopleRemoteWrap(target-m.h);
      m.h+=delta*(1-Math.exp(-5*dt));
      // The seated pose is rooted at the feet, 47 cm ahead of the hips.
      // Keep the hips centred on the stool through the whole swivel.
      m.x=seat.x+.47*Math.sin(m.h);
      m.z=seat.z-.47*Math.cos(m.h);
      if(Math.abs(delta)>.012)dirty=true;
    }
    const face=clamp(peopleRemoteWrap(m.h-eye),-.81,.81);
    m.hy+=(face-m.hy)*(1-Math.exp(-6*dt));
    m.talk=say;
    m.param=say?3:a.stage==='giving'?1:0;
    if(talking || Math.abs(face-m.hy)>.01)dirty=true;
  }
  if(!a.kit)return;
  a.time+=dt;
  if(a.stage==='cooking' && a.time>=1.12){
    a.stage='ready';a.time=0;
    soundAt('teacup',o.bar,.93);
    a.label[1]='Eat or share';
    hint('Look down at the bowl to eat · Face the diner to share',5600);
  }
  if((a.stage==='giving' || a.stage==='eating') && a.time>=2){
    a.kit.root.visible=false;
    a.stage='choose';a.kit=null;a.order=-1;
    dirty=true;
    return;
  }
  if(a.stage!=='ready' || a.time<3.2)ramenPlate(a);
}
function ramenTicket(o,dish){
  // One paper slip in the machine's output slot, with a coloured tear-off.
  if(!ramen.ticket){
    ramen.ticket=combine(()=>{
      box(0,0,0,.16,.086,.002,0xfff6ce);
      for(let i=0;i<3;i++)box(-.023,.052+.009*i,.001,.084-i*.015,.003,.002,0x3d352c);
      for(let i=0;i<12;i++)box(-.064+.011*i,.016,.001,.003,.019,.002,0x392d21);
    });
    ramen.stub=new T.Mesh(new T.BoxGeometry(.031,.065,.003),new T.MeshBasicMaterial());
    ramen.stub.position.set(.055,.041,.002);
    ramen.ticket.add(ramen.stub);
  }
  ramen.stub.material.color.setHex(dish?0xe37343:0xffce66);
  placeAt(o.panel,ramen.ticket,0,.608,.031);
  ramen.ticket.visible=true;
}
// One reusable place setting per broth. Food, strips of nori and garnish
// share a batch. Only chopsticks, steam and the loyalty egg need to move.
function ramenBowl(i){
  if(ramen.kits[i])return ramen.kits[i];
  const root=new T.Group(),rnd=random(234+i);
  scene.add(root);
  const rim=i?0x163b56:0xa02b1c;
  const dish=combine(()=>{
    pole(0,0,0,.048,.012,0xebe3cb,30);
    pole(0,.012,0,.046,.072,0xf9f5e6,32,.112);
    pole(0,.049,0,.081,.006,rim,32,.087);
    pole(0,.064,0,.095,.003,rim,32,.098);
    pole(0,.084,0,.112,.012,rim,32,.113);
    pole(0,.096,0,.109,.001,0xffefd2,32);
    pole(0,.097,0,.103,.001,i?0xcd7b2f:0x6a3319,32);
    for(let j=0;j<14;j++){
      const x=(j-7)*.009;
      for(let k=-3;k<3;k++){
        const point=n=>[x+.006*Math.sin(n*2+j),.099+.002*Math.cos(n+j),n*.021];
        strut(point(k),point(k+1),.0045,0xf6cf76);
      }
    }
    for(let j=0;j<36;j++){
      const a=rnd()*PI*2,r=.052+.041*rnd();
      const x=Math.sin(a)*r,z=Math.cos(a)*r;
      if(i && x<0)box(x,.103,z,.009,.009,.01,0xffc931);
      else pole(x,.102,z,.005,.005,j%3?0x5f9827:0xb7d665,7);
    }
    for(const x of [-.041,.008]){
      box(x,.097,-.071,.043,.069,.003,0x28362a);
      box(x+.012,.1,-.069,.002,.059,.001,0x566441);
    }
    if(!i){
      pole(-.044,.104,.013,.036,.006,0xd6a07d,18);
      pole(-.044,.11,.013,.029,.001,0xa8604b,18);
      pole(-.044,.111,.013,.023,.001,0xe1aa82,18);
    }
  });
  const egg=combine(()=>{
    pole(.042,.103,.01,.031,.009,0xfff1cf,20,.034);
    pole(.042,.112,.01,.021,.007,0xf69721,18,.019);
  });
  // A hand-cut cat face in white fish cake with nori eyes and pink ears.
  const fishcake=combine(()=>{
    pole(0,0,0,.038,.009,0xfff3de,24);
    for(const s of [-1,1]){
      pole(s*.024,0,-.027,.019,.009,0xfff3de,3);
      pole(s*.024,.009,-.027,.011,.001,0xf58374,3);
      pole(s*.013,.009,-.006,.004,.001,0x302021,8);
      for(const z of [.002,.009])box(s*.025,.009,z,.014,.001,.002,0x412a24);
    }
    pole(0,.009,.005,.005,.001,0xe25457,3);
  });
  fishcake.position.set(-.039,.117,.032);
  const sticks=combine(()=>{
    for(const x of [-1,1])strut([-.028,0,x*.004],[.177,.072,x*.024],.006,0xd4a668);
  });
  const strands=combine(()=>{
    for(let i=0;i<5;i++){
      const p=j=>[.005*i-.011+.005*Math.sin(j+i),j*.029,.004*Math.cos(i+j)];
      for(let j=0;j<8;j++)strut(p(j),p(j+1),.0032,0xe9b854);
    }
  });
  strands.position.set(-.01,.105,.029);
  const shadow=ramen.shade??=paint(64,64,c=>{
    const g=c.createRadialGradient(32,32,0,32,32,32);
    g.addColorStop(0,'#100700ca');g.addColorStop(.47,'#10070073');g.addColorStop(1,'#10070000');
    c.fillStyle=g;c.fillRect(0,0,64,64);
  });
  const shade=new T.Mesh(new T.PlaneGeometry(.305,.305),new T.MeshBasicMaterial({map:shadow,transparent:true,depthWrite:false}));
  shade.rotation.x=-PI/2;
  const map=ramen.mist??=paint(96,128,c=>{
    c.filter='blur(5px)';
    const g=c.createLinearGradient(0,128,0,0);
    g.addColorStop(0,'#fff0');g.addColorStop(.23,'#fff');g.addColorStop(1,'#fff0');
    c.strokeStyle=g;c.lineWidth=12;
    for(let i=0;i<3;i++){
      c.beginPath();
      for(let j=0;j<64;j++)c.lineTo(26+i*21+Math.sin(j*.14+i)*10,128-j*2);
      c.stroke();
    }
  });
  const steam=new T.Sprite(new T.SpriteMaterial({map,transparent:true,depthWrite:false}));
  root.add(dish,egg,sticks,steam,shade,strands,fishcake);
  return ramen.kits[i]={root,egg,sticks,steam,shade,strands,fishcake};
}
function ramenPlate(a){
  const {root,steam,sticks,shade,strands}=a.kit,t=a.time;
  const serve=a.stage==='cooking'?1-T.MathUtils.smoothstep(t,0,1.12):0;
  const share=a.stage==='giving'?T.MathUtils.smoothstep(t,0,1.16):0;
  const eat=a.stage==='eating'?Math.sin(Math.min(t/2,1)*PI):0;
  const lift=reduced?0:Math.sin(share*PI)*.245;
  placeAt(a.o.bar,root,a.o.stool*share,.972+.245*serve+lift,serve*-.4);
  const height=reduced?0:eat*.23;
  sticks.position.set(.015,.122+height,.031+.029*height);
  strands.visible=height>.018;
  strands.scale.y=(height+.016)/.232;
  shade.position.y=-(lift+.245*serve);
  shade.material.opacity=(1-serve)*Math.exp(-lift*12);
  steam.visible=!reduced && a.stage==='ready' && t<3.2;
  steam.position.set(.02*Math.sin(t*5),.185+(t%.8)*.104,0);
  steam.scale.set(.14,.32,1);
  steam.material.opacity=.39*Math.abs(Math.sin(t*PI/.8));
  dirty=true;
}
