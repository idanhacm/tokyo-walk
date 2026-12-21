// The first-person model is lit by the same sun and street lights as the city.
function impactArsenal(){
  const group=new T.Group(), tube=new T.Group(), fists=[new T.Group(),new T.Group()];
  group.userData.impact=true;
  scene.add(group);
  group.add(tube,...fists);
  const mat=(color,roughness=.65,metalness=.1)=>new T.MeshStandardMaterial({color,roughness,metalness});
  const iron=mat(0x353b40,.41,.56), rubber=mat(0x161b21,.79), edge=mat(0x999f99,.34,.72),
    brass=mat(0xe5a953,.39,.43), green=mat(0x536549,.62,.32), darkGreen=mat(0x374435),
    orange=mat(0xdd5325), hide=mat(0x382e2c,.73), cuff=mat(0x202a38), seam=mat(0x776355);
  const gloss=new T.MeshBasicMaterial({color:0xffb843});
  function add(parent,g,m,x,y,z) {
    const o=new T.Mesh(g,m);
    o.position.set(x,y,z);
    parent.add(o);
    return o;
  }
  const block=(p,x,y,z,w,h,d,m)=>add(p,new T.BoxGeometry(w,h,d),m,x,y,z);
  function round(p,x,y,z,w,h,d,m){
    const o=add(p,new T.SphereGeometry(1,18,14),m,x,y,z);
    o.scale.set(w,h,d);
    return o;
  }
  function band(p,z,l,r,m,x=0,y=0,r2=r) {
    return add(p,new T.CylinderGeometry(r,r2,l,36).rotateX(PI/2),m,x,y,z);
  }
  band(tube,-.23,.88,.08,green);
  for(const [z,d,r,m] of [
    [-.68,.056,.092,iron],[-.706,.012,.094,edge],[-.616,.016,.082,brass],
    [-.49,.036,.084,darkGreen],[-.403,.01,.082,brass],[-.375,.021,.082,brass],
    [-.306,.048,.086,iron],[-.278,.006,.087,edge],[-.175,.12,.081,darkGreen],
    [-.096,.038,.09,iron],[-.074,.005,.09,edge],[.066,.11,.087,rubber],[.144,.042,.096,iron],
  ])band(tube,z,d,r,m);
  for(let i=0;i<7;i++)band(tube,.02+i*.015,.006,.089,iron);
  for(let j=0;j<10;j++) {
    const a=PI*.2*j;
    band(tube,-.271,.009,.0038,edge,.083*Math.sin(a),.083*Math.cos(a));
    band(tube,-.074,.012,.0047,edge,.084*Math.sin(a),.084*Math.cos(a));
  }
  // Clamp bolts, folding ladder sight, safety latch, rear aiming glass.
  for(let i=0;i<2;i++){
    const z=i?-.59:-.18;
    block(tube,-.02,.081,z,.074,.024,.078,iron);
    block(tube,-.031,.107,z,.025,.054,.028,rubber);
    if(i) {
      add(tube,new T.TorusGeometry(.023,.003,8,36),iron,-.031,.149,z);
      block(tube,-.031,.138,z,.003,.023,.005,brass);
      round(tube,-.031,.149,z,.003,.003,.003,gloss);
    } else {
      band(tube,z,.147,.032,iron,-.031,.136);
      for(const offset of [-.069,.048,.06,.073])band(tube,z+offset,.009,.036,rubber,-.031,.136);
      band(tube,z+.081,.014,.034,edge,-.031,.136);
      band(tube,z+.089,.005,.029,rubber,-.031,.136);
      band(tube,z+.092,.004,.024,mat(0x217782,.19,.5),-.031,.136);
      block(tube,-.031,.136,z+.095,.022,.0015,.0008,gloss);
      block(tube,-.031,.136,z+.095,.0015,.022,.0008,gloss);
      band(tube,z,.032,.016,rubber,-.069,.136).rotation.y=PI/2;
    }
  }
  block(tube,-.084,.015,-.16,.021,.055,.171,iron);
  block(tube,-.098,.019,-.17,.012,.022,.049,orange);
  for(let i=0;i<6;i++) block(tube,-.08,.018,-.49+.011*i,.006,.016,.004,edge);
  const label=paint(512,128,(c,w,h)=>{
    c.fillStyle='#303c2a';c.fillRect(0,0,w,h);
    c.strokeStyle='#dac490';c.lineWidth=3;c.strokeRect(6,6,w-12,h-12);
    c.fillStyle='#f9e2af';c.font='bold 55px monospace';c.fillText('T-06   //   01',23,60);
    c.font='bold 27px monospace';c.fillText('TAITO   •   IMPACT SERIES',24,104);
  });
  label.colorSpace=T.SRGBColorSpace;
  const decal=add(tube,new T.PlaneGeometry(.135,.034),new T.MeshBasicMaterial({map:label}),-.059,.056,-.186);
  decal.rotation.set(0,-PI/2,-.747,'YXZ');
  for(let i=0;i<fists.length;i++) {
    const p=fists[i];
    p.scale.x=i?1:-1;
    round(p,0,0,0,.066,.062,.06,hide);
    round(p,.012,.021,.008,.058,.048,.054,hide);
    for(let k=0;k<4;k++) {
      const u=(k-1.5)*.028,v=.02-Math.abs(k-1.42)*.006;
      round(p,u,v,-.041,.018,.036,.027,hide);
      round(p,u,v+.018,-.034,.016,.023,.024,rubber);
      round(p,u,-.019,-.034,.015,.021,.026,hide);
    }
    round(p,-.05,-.014,.001,.025,.047,.033,hide).rotation.z=-.59;
    // Contrasting leather panels and twin rows of piping across the knuckles.
    round(p,.004,.035,.018,.053,.036,.044,rubber);
    for(let j=0;j<4;j++){
      const x=(j-1.5)*.023;
      const y=.036-.003*Math.abs(j-1.5);
      const pad=round(p,x,y,.027,.012,.028,.021,hide);
      pad.rotation.x=-.58;
    }
    for(const y of [-.004,.001]){
      const edge=add(p,new T.TorusGeometry(.057,.0011,5,36),y<0?seam:orange,0,y,.008);
      edge.rotation.x=PI/2-.16;edge.scale.set(1.12,.97,1);
    }
    const wrist=new T.Group();
    wrist.rotation.set(.47,.27,0);
    p.add(wrist);p.wrist=wrist;
    band(wrist,.082,.089,.05,rubber,0,0,.045);
    band(wrist,.093,.029,.053,hide);
    band(wrist,.108,.004,.054,seam);
    band(wrist,.09,.017,.054,orange);
    band(wrist,.351,.47,.092,cuff,0,0,.054);
    for(let j=0;j<5;j++)band(wrist,.123+j*.005,.003,.057,rubber);
    block(wrist,0,.052,.089,.04,.008,.023,iron);
    for(let j=-1;j<=1;j++)block(wrist,j*.008,.057,.089,.004,.002,.013,brass);
  }
  const rocket=new T.Group();
  band(rocket,0,.43,.05,green);
  band(rocket,-.28,.17,.051,brass,0,0,.002);
  band(rocket,.21,.052,.056,iron);
  band(rocket,.285,.13,.043,gloss,0,0,.014);
  for(let i=0;i<4;i++)block(rocket,Math.cos(i*PI/2)*.053,Math.sin(i*PI/2)*.053,.146,.065,.009,.105,iron).rotation.z=i*PI/2;
  return {group,tube,fists,rocket};
}
function impactCamera(){
  const s=impact;
  if(!s.active)return;
  const {group,tube,fists}=s.art, tan=Math.tan(camera.fov*PI/360);
  const bobble=reduced?0:Math.sin(s.time*2.6)*.003+bob*.32;
  if(!reduced&&s.kick>0){
    camera.rotateX(.017*s.kick);
    camera.rotateZ(.006*Math.sin(s.time*70)*s.kick);
  }
  group.position.copy(camera.position);
  group.quaternion.copy(camera.quaternion);
  const wide=clamp(camera.aspect/1.3,.53,1.16), high=clamp(tan/.49,.76,2);
  const reload=s.tool===2?Math.sin(PI*clamp(s.cooldown/1.08,0,1)):0;
  tube.visible=!s.held && s.tool===2;
  tube.position.set(.205*wide,(-.18-.084*reload)*high+bobble,-.274+.06*s.kick);
  tube.rotation.set(-.16*reload+.045*s.kick,.115*wide,-.07-.4*reload,'YXZ');
  for(const [i,f] of fists.entries()) {
    const side=i?1:-1, strike=i===s.hand?Math.sin(PI*s.swing/.31):0;
    f.visible=!tube.visible;
    f.position.set(side*((s.held ? .123:.188)*wide-.144*strike*wide),
      (-.16+.118*strike)*high+bobble,-.411-.303*strike);
    f.rotation.set(.09-.31*strike,-side*(.29-.32*strike),side*(.25+.48*strike),'YXZ');
    // Track the elbow below the frame as the glove rotates into the punch.
    const arm=iv(.34*wide,-.53*high,1).normalize();
    if(i===0)arm.x*=-1;
    arm.applyQuaternion(f.quaternion.clone().invert());
    if(i===0)arm.x*=-1;
    f.wrist.quaternion.setFromUnitVectors(iv(0,0,1),arm);
  }
  if(s.held) {
    const b=s.held;
    b.body.position.set(0,-.142*high+bobble,-.55).applyQuaternion(camera.quaternion).add(camera.position);
    b.body.quaternion.copy(camera.quaternion);
    b.body.rotateY(b.facing+Math.sin(s.time*1.6)*.12);
    b.body.rotateZ(-.09);
    b.body.scale.setScalar(clamp(.243/b.span,.0002,2.6));
  }
}
// Reed crates, road cones and flammable drums beside each starting route.
function impactProps(){
  if(impact.props.length)return;
  for(const [j,[,,x,z,yaw]] of stops.entries()){
    const c=Math.cos(yaw),s=Math.sin(yaw);
    for(const [i,[side,ahead,type]] of [
      [-1.09,2.05,'Cone'],[1.55,3.03,'Crate'],[1.72,4.06,'Drum'],
      [-2.67,5.24,'Drum'],[-2.94,6.24,'Drum'],[2.46,3.75,'Cone']
    ].entries()){
      const u=x+c*side+s*ahead,v=z+s*side-c*ahead;
      if(!clear(u,v,.29))continue;
      const part={name:type,id:'prop:'+j+'-'+i};
      const group=combine(()=>at(u,v,yaw+i*.18,()=>cityPart(type,()=>{
        const coal=0x2a3032, pale=0xffefc3;
        if(type==='Cone'){
          box(0,.04,0,.44,.065,.44,coal);
          for(let k=0;k<6;k++)pole(0,.105+.1*k,0,.17-.023*k,.101,k===2||k===4?pale:0xf4551b,20,.147-.023*k);
          pole(0,.708,0,.038,.01,coal,18);
        }else if(type==='Crate'){
          for(let k=0;k<5;k++)box(0,.065+.127*k,0,.79,.122,.674,k%2?0xac6a35:0xbf844d);
          for(const a of [-1,1])for(const b of [-1,1]) {
            box(a*.315,.05,b*.342,.085,.66,.035,0xe7b166);
            for(const y of [.09,.65])pole(a*.315,y,b*.363,.013,.02,coal,7);
          }
          for(const a of [-1,1])box(a*.226,.039,0,.037,.678,.716,coal);
          box(0,.249,.341,.298,.192,.013,pale);
          for(let k=-5;k<=5;k++)box(k*.021,.28,.352,k%3?.008:.015,.117,.012,coal);
        }else{
          pole(0,.04,0,.343,1.02,0xa1291c,24);
          for(const y of [.05,.34,.75,1.045])pole(0,y,0,.354,.036,coal,24);
          for(const y of [.16,.881])pole(0,y,0,.344,.075,0xffbd39,24);
          for(let k=0;k<4;k++)at(0,0,k*PI/2,()=>{
            box(0,.421,.346,.263,.246,.01,0xffbc42);
            for(let n=-1;n<=1;n++)
              box(n*.046,.472,.353,.035,.126-.034*Math.abs(n),.012,coal);
          });
          pole(.158,1.062,0,.052,.034,coal,14);
        }
      },part)));
      impact.props.push({group,part,point:iv(u,.56,v)});
    }
  }
}
