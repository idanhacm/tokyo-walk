// One shop cat, on the pavement beside the Nakamise ramen counter. All
// distances use the entrance as origin. +u runs along the shop windows,
// +v points into the street. The play strip is clear of bikes and doors.
const kinako={
  shop:'-710,-1865',key:'tokyo-walk:taito:kinako',friend:false,
  u:1.54,v:1.05,yaw:-1.43,goal:1.54,awake:0,steps:0,called:false,
  lost:{u:-2.22,v:-1.57},rest:{u:1.32,v:1.29},carrying:false,shy:false,near:false
};
try{kinako.friend=localStorage.getItem(kinako.key)==='friend'}catch{}
function kinakoPoint(u,v){
  const {at,door}=kinako.o;
  const [x,z]=homePoint(at,door+u,v);
  return {x,z};
}
function kinakoAim(p,h,r,reach){
  const dx=p.x-player.x,dz=p.z-player.z;
  const fx=Math.sin(player.yaw),fz=-Math.cos(player.yaw);
  const along=dx*fx+dz*fz,d=Math.hypot(dx,dz);
  if(along<.12 || d>reach || Math.abs(fx*dz-fz*dx)>r)return false;
  const y=1.664+Math.tan(player.pitch)*along;
  return Math.abs(h-y)<r*1.38 && streetReach(dx/d,dz/d,d-.11);
}
function kinakoTarget(){
  const f=kinako;
  if(!f.near || f.play || impact.active || sprint.active || ramen.active)return;
  if(!f.friend && !f.carrying && kinakoAim(f.ball,.08,.32,2.85))
    return {kind:'kinako',act:'find',action:'Pick up blue ball'};
  if(!kinakoAim(f.cat,.27,.48,4.25))return;
  const act=f.shy?'calm':f.friend||f.carrying?'play':f.called?'pet':'call';
  if(act==='play'){
    const [u,v]=relativeTo(f.o.at,player.x,player.z);
    // Throw only from the open strip. A player on the alley side must
    // come out past the corner first, never throw through the shop.
    if(v<.82 || Math.abs(u-f.o.door)>3.45 || v>4.8)
      return {kind:'kinako',act:'move',action:'Play by the curtain'};
  }
  return {kind:'kinako',act,action:{call:'Call the cat',calm:'Reassure Kinako',
    pet:'Follow her gaze',play:'Toss the ball'}[act]};
}
function kinakoBell(){
  const f=kinako;
  if(!f.near || f.play || !f.cat || impact.active)return;
  const dx=f.cat.x-player.x,dz=f.cat.z-player.z,d=Math.hypot(dx,dz);
  if(d>5 || d<.05 || !streetReach(dx/d,dz/d,d-.2))return;
  f.shy=true;f.goal=2.26;f.awake=1.6;
  soundAt('kinako',f.cat,.72,1.32);
  hint('Kinako flinched at the bell · Call her on foot',4100);
  dirty=true;
}
function kinakoUse({act}){
  const f=kinako;
  if(act==='move')return hint('Stand in the lane in front of the red curtain to throw');
  f.awake=2;dirty=true;
  if(act==='find'){
    f.carrying=true;
    soundAt('pluck',f.ball,.65,1.32);
    hint('A blue yarn ball · Take it to the ginger cat by the red curtain',5300);
    return;
  }
  if(act==='play'){
    // An underarm toss from the player's right, two diminishing bounces,
    // then a little roll. Alternate ends so she has room to run.
    const [u,v]=relativeTo(f.o.at,player.x,player.z);
    // On a repeat she bats the ball back along the lane before the
    // next throw. Start at its actual resting place, not at her feet.
    const back=f.friend && !reduced?.72:0;
    const a=player.yaw-Math.atan2(f.o.at.s,f.o.at.c);
    const right=.175*Math.cos(a)+.23*Math.sin(a);
    const forward=.175*Math.sin(a)-.23*Math.cos(a);
    f.play={u:u-f.o.door+right,v:Math.max(.83,v+forward),back,t:-back,end:f.u>0?-1.67:1.83};
    f.carrying=false;
    soundAt('pluck',f.cat,.31,1.26);
    return;
  }
  const calm=f.shy;
  f.shy=false;f.called=true;
  f.goal=calm || f.friend || f.carrying ? .68 : -1.22;
  soundAt('kinako',f.cat,.82,calm?.89:1);
  if(calm)return hint('Kinako relaxes and comes back to the curtain',3800);
  hint('Kinako is looking down the alley · Find her blue ball behind the parked bicycle',6200);
}
function kinakoFlight(p){
  // Floor-relative height of the centre, radius 7 cm. Each impact
  // restarts the ballistic arc with a lower take-off speed.
  const t=p.t;
  if(t<0){
    const lift=clamp((t+.26)/.26,0,1);
    return .07+1.05*lift*lift*(3-2*lift);
  }
  if(t<.56)return .07+(.56-t)*(1.05/.56+4.905*t);
  if(t<.91)return .07+4.905*(t-.56)*(.91-t);
  if(t<1.09)return .07+4.905*(t-.91)*(1.09-t);
  return .07;
}
function kinakoGame(dt){
  const f=kinako,p=f.play;
  const prev=p.t;
  p.t+=dt;
  if(p.t>.28)f.goal=p.end-Math.sign(p.end)*.314;
  for(const t of [.56,.91,1.09])if(prev<t && p.t>=t)
    soundAt('yarn',f.cat,.8-t*.57,1+t*.2);
  if(p.t<1.52 || Math.abs(f.u-f.goal)>.025)return;
  const first=!f.friend;
  f.rest={u:p.end,v:f.v};
  f.friend=true;
  f.play=null;f.awake=1.8;
  soundAt('kinako',f.cat,.78,.9);
  if(first){
    try{localStorage.setItem(f.key,'friend')}catch{}
    hint('Kinako caught it! She’ll remember you · Talk to the cook inside',5400);
  }else hint('Caught! · Face Kinako to play again',3000);
}
function kinakoStep(dt){
  const f=kinako;
  f.o??=ramen.shops.get(f.shop);
  if(!f.o)return;
  const dx=player.x-f.o.entry.x,dz=player.z-f.o.entry.z;
  const near=dx*dx+dz*dz<18*18 && !impact.active && !impactMissing(f.o.part);
  if(!near){
    if(!f.near)return;
    f.near=f.kit.root.visible=f.shy=f.called=f.carrying=f.greeted=false;
    f.play=null;f.u=f.goal=1.54;f.yaw=-1.43;
    dirty=true;
    return;
  }
  if(!f.near){
    f.near=true;f.ball=kinakoPoint(f.lost.u,f.lost.v);
    f.kit??=kinakoKit();
    f.kit.root.visible=true;f.awake=1;
  }
  const v=dz*f.o.at.c-dx*f.o.at.s;
  const u=dx*f.o.at.c+dz*f.o.at.s-f.o.door;
  if(!f.greeted && !f.play && !f.shy && v>.24 && v<4.4 && Math.abs(u)<2.7 && !sprint.active){
    f.greeted=true;f.awake=1.8;
    if(f.friend)f.goal=.72;
    soundAt('kinako',kinakoPoint(f.u,f.v),.81);
    if(!guide && !streetObjects.drink && !samples.held && teaTrip.item?.owner!=='held')
      hint(f.friend?'Kinako remembers you · Look down to play':'A ginger cat calls from beside the ramen sign · Look down',4200);
  }
  if(f.play)kinakoGame(dt);
  const delta=f.goal-f.u;
  const distance=clamp(delta,-dt*(f.play?3.15:1.5),dt*(f.play?3.15:1.5));
  f.u+=distance;
  f.steps+=Math.abs(distance)/.59;
  const walking=Math.abs(delta)>.012;
  const toPlayer=Math.atan2(u-f.u,v-f.v);
  const watch=f.called && !f.friend && !f.carrying;
  const target=walking || f.play?.t>=0 ? Math.sign(f.play?.end??delta)*PI/2 :
    watch?Math.atan2(f.lost.u-f.u,f.lost.v-f.v):f.shy?-1.95:toPlayer;
  const turn=peopleRemoteWrap(target-f.yaw);
  if(!walking && !f.play && f.awake<=0 && (Math.abs(turn)<.02 || Math.abs(u)>6 || v<0 || v>7))return;
  f.awake=Math.max(0,f.awake-dt);
  f.yaw+=turn*(1-Math.exp(-(walking?15:6)*dt));
  f.cat=kinakoPoint(f.u,f.v);
  kinakoPose(f,walking);
  dirty=true;
}

// Smooth normals on the fur, one material for the rig. A rigid batch per
// moving piece keeps the eyes, markings and whiskers out of the draw list.
function kinakoKit(){
  const f=kinako,root=new T.Group(),body=new T.Group(),rig=new T.Group();
  scene.add(root);root.add(body);body.add(rig);
  placeAt(f.o.at,root,f.o.door,0,0);
  const fur=new T.MeshStandardMaterial({vertexColors:true,roughness:.9});
  const ginger=0xbc7134,cream=0xeed6b5,toast=0x703719,ink=0x271b12;
  const sphere=new T.SphereGeometry(1,14,10),tip=new T.ConeGeometry(1,2,5);
  function batch(make){
    const v=[],n=[],c=[],idx=[];
    function oval(x,y,z,a,b,d,tint,roll=0,pitch=0,shape=sphere){
      const rot=new T.Quaternion().setFromEuler(new T.Euler(pitch,0,roll));
      const colour=new T.Color(tint),start=v.length/3;
      const p=new T.Vector3(),scale=new T.Vector3(a,b,d);
      const {position,normal}=shape.attributes;
      for(let i=0;i<position.count;i++){
        p.fromBufferAttribute(position,i).multiply(scale).applyQuaternion(rot);
        v.push(p.x+x,p.y+y,p.z+z);
        p.fromBufferAttribute(normal,i).divide(scale).normalize().applyQuaternion(rot);
        n.push(p.x,p.y,p.z);
        // Downward-facing tufts pick up less sky, especially on
        // the belly, inside the legs and between the paw pads.
        const ao=.64+.28*p.y;
        c.push(colour.r*ao,colour.g*ao,colour.b*ao);
      }
      for(const i of shape.index.array)idx.push(start+i);
    }
    make(oval);
    const g=new T.BufferGeometry();
    for(const [key,data] of [['position',v],['normal',n],['color',c]])
      g.setAttribute(key,new T.Float32BufferAttribute(data,3));
    g.setIndex(idx);
    const m=new T.Mesh(g,fur);
    m.receiveShadow=m.castShadow=true;
    return m;
  }
  rig.add(batch(add=>{
    add(0,.214,0,.098,.104,.226,ginger);
    add(0,.183,.095,.087,.096,.117,cream);
    add(0,.25,.149,.079,.104,.076,cream);
    for(let i=-2;i<=2;i++){
      const z=i*.062,r=Math.sqrt(1-(z/.23)**2);
      add(0,.255,z,.094*r,.068*r,.014,toast,0,-.13);
    }
    add(0,.285,.152,.082,.016,.081,0xb33025);
    add(0,.263,.231,.018,.021,.014,0xffc74e);
  }));
  const head=batch(add=>{
    add(0,0,0,.103,.092,.092,ginger);
    add(0,-.031,.022,.093,.065,.079,cream);
    for(const s of [-1,1]){
      add(.069*s,.071,-.007,.046,.063,.036,ginger,-.3*s,.16,tip);
      add(.069*s,.076,.005,.033,.047,.032,0xcd7661,-.3*s,.16,tip);
      add(.036*s,.009,.081,.022,.021,.012,ink);
      add(.036*s,.008,.084,.019,.017,.012,0xa0b76b);
      add(.036*s,.008,.094,.008,.017,.004,0x1a1814);
      add(.036*s-.005,.016,.099,.0045,.004,.002,0xffffff);
      add(.022*s,-.029,.09,.032,.026,.023,cream);
      add(.026*s,.063,.061,.006,.025,.011,toast,-.33*s,-.68);
      for(let i=-1;i<=1;i++)
        add(.081*s,-.028+.013*i,.099,.049,.0011,.001,cream,i*.18*s);
    }
    add(0,-.018,.112,.013,.008,.006,0xb65e51);
    add(0,.067,.056,.007,.026,.012,toast,0,-.72);
  });
  rig.add(head);
  const tail=batch(add=>{
    for(let i=0;i<=14;i++){
      const t=i/14;
      add(.043*t*t,.314*t,-.12*Math.sin(t*2.48),.024,.037,.029,
        i>12?cream:i%4===2?toast:ginger,0,-.7+t*1.25);
    }
  });
  tail.position.set(0,.23,-.175);rig.add(tail);
  const legs=[];
  for(const s of [-1,1])for(const z of [-1,1]){
    const leg=batch(add=>{
      add(0,-.057,z<0?-.014:0,.042,.085,.052,ginger,0,z<0?.36:0);
      add(0,-.14,-.007,.024,.078,.026,ginger,0,-.135);
      add(0,-.191,.007,.028,.035,.03,cream);
      add(0,-.214,.022,.032,.019,.045,cream);
    });
    leg.position.set(s*.055,.233,z*.137);body.add(leg);
    legs.push({leg,s,z});
  }
  const ball=batch(add=>{
    add(0,0,0,.07,.07,.07,0x2688ef);
    for(const a of [0,1.06,2.11])add(0,0,0,.0715,.012,.0715,cream,a,.52);
    add(0,0,0,.073,.009,.073,0xffb02d,.51,-.43);
  });
  function shade(w,d){
    const m=new T.Mesh(contactPlane,contactInk);
    m.rotation.x=-PI/2;m.scale.set(w,d,1);
    return m;
  }
  const floor=dropFloor(...homePoint(f.o.at,f.o.door+1.45,f.v)).y;
  const alley=dropFloor(f.ball.x,f.ball.z).y;
  const shadow=shade(.42,.77),under=shade(.245,.245);
  const pawMap=paint(96,160,(c,w,h)=>{
    function patch(x,y,rx,ry,a){
      c.save();c.translate(w*x,h*y);c.scale(w*rx,h*ry);
      const g=c.createRadialGradient(0,0,0,0,0,1);
      g.addColorStop(0,'rgba(7,4,2,'+a+')');g.addColorStop(1,'rgba(7,4,2,0)');
      c.fillStyle=g;c.fillRect(-1,-1,2,2);c.restore();
    }
    patch(.5,.5,.5,.5,.67);
    for(const x of [.37,.63])for(const y of [.34,.7])patch(x,y,.16,.112,.92);
  });
  shadow.material=new T.MeshBasicMaterial({map:pawMap,transparent:true,depthWrite:false});

  shadow.position.y=.007;
  body.add(shadow);root.add(ball,under);
  sphere.dispose();tip.dispose();
  return {root,body,head,rig,legs,tail,shadow,under,ball,floor,alley};
}
function kinakoPose(f,walking){
  const {body,rig,head,legs,tail,ball,under,floor,alley,shadow}=f.kit;
  const p=f.play,t=p?.t??0,phase=f.steps*2*PI;
  const jump=p && !reduced?Math.max(0,Math.sin(clamp((t-1.02)*PI/.46,0,PI))):0;
  const motion=reduced?0:Math.min(1,f.awake*2);
  body.position.set(f.u,floor,f.v);body.rotation.y=f.yaw;
  rig.position.y=jump*.118-(f.shy?.054:0)+(walking?.009*Math.sin(2*phase):0);
  rig.rotation.x=jump*(t-1.27)*1.5;
  head.position.set(0,.349,.189);
  head.rotation.set(f.shy?.09:p?.47:f.called && !f.friend?.05:-.38,
    0,.08*Math.sin(f.awake*6)*motion);
  tail.rotation.set(f.shy?-1.26:-.25-jump*.8,0,.44*Math.sin(4*f.awake)*motion);
  for(const {leg,s,z} of legs){
    const a=phase+(s<0?PI:0)+(z<0?PI*.64:0);
    leg.rotation.x=walking?.45*Math.sin(a):0;
    leg.rotation.x-=z*jump*.57;
    leg.position.y=.233+.114*jump+(walking?.043*Math.max(0,Math.cos(a)):0);
  }
  shadow.scale.x=.42+.14*jump;
  shadow.material.opacity=1-.63*jump;
  ball.visible=under.visible=!f.carrying;
  if(!ball.visible)return;
  if(t<0){
    const q=clamp(1+t/p.back,0,1);
    ball.position.set(f.rest.u+(p.u-f.rest.u)*q,floor+kinakoFlight(p),f.rest.v+(p.v-f.rest.v)*q);
    ball.rotation.z=(f.rest.u-p.u)*q/.07;
  }else if(p){
    const fraction=clamp(t/1.26,0,1);
    const q=1-(1-fraction)**1.74;
    ball.position.set(p.u+(p.end-p.u)*q,floor+kinakoFlight(p),p.v+(f.v-p.v)*q);
    ball.rotation.z=(p.u-p.end)*q/.07;
  }else if(f.friend){
    ball.position.set(f.rest.u,floor+.07,f.rest.v);
  }else ball.position.set(f.lost.u,alley+.07,f.lost.v);
  under.position.copy(ball.position);
  under.position.y=(f.friend||p?floor:alley)+.006;
}
