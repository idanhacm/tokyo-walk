// A continuous miniature landscape over 30 alternating mountain/valley
// pleats. The lacquer ribs and paper sectors share a brass pivot.
function fanLandscape(c,paper) {
  const rnd=random(913), ink='#102839', gold='#ffe1a0';
  const tones=[
    ['#0c2046','#176470','#87b6a3','#ffc485','#19475c','#0c3144'],
    ['#37213e','#913c55','#ed7459','#ffcb80','#672c41','#311e37'],
    ['#0a1036','#253778','#657ec6','#c5cfe1','#344c87','#0e2354'],
  ][paper];
  const rect=(x,y,w,h,fill)=>{c.fillStyle=fill;c.fillRect(x,y,w,h)};
  function shape(points,fill){
    c.beginPath();
    for(const [x,y] of points)c.lineTo(x,y);
    c.closePath(); c.fillStyle=fill; c.fill();
  }
  function stroke(points,col,width=1) {
    c.beginPath();
    for(const [x,y] of points)c.lineTo(x,y);
    c.strokeStyle=col; c.lineWidth=width; c.stroke();
  }
  const sky=c.createLinearGradient(0,0,0,325);
  for(let i=0;i<6;i++)sky.addColorStop([0,.22,.43,.59,.598,1][i],tones[i]);
  rect(0,0,840,392,sky);
  for(let i=0;i<130;i++)rect(75+rnd()*690,25+rnd()*106,1.6,1.6,'#fff5bd99');
  // A full disc, or a crescent on the indigo wrapper.
  c.fillStyle=paper===2?'#fffbdc':'#ffeaaa';
  c.beginPath();c.arc(500,111,37,0,2*PI);c.fill();
  if(paper===2) {c.fillStyle=sky;c.beginPath();c.arc(487,100,33,0,2*PI);c.fill()}
  for(let i=0;i<14;i++){
    const x=175+rnd()*455,y=104+rnd()*68;
    for(let j=0;j<3;j++) rect(x+rnd()*35,y+j*3,12+rnd()*77,1.4,'#fff1bf95');
  }
  shape([[196,182],[302,143],[348,163],[417,115],[465,152],[521,122],[620,175],[648,198],[182,198]],tones[4]+'aa');
  shape([[373,146],[417,115],[451,141],[421,131],[426,139],[405,130]],'#fff2d9ce');
  // Two distant chrysanthemums, printed in metallic ink.
  for(const [x,y,r] of [[234,134,51],[593,112,48],[636,153,24]]){
    for(let j=0;j<36;j++){
      const a=j*PI/18,d=r*(j%2?.7:1);
      const point=k=>[x+Math.cos(a)*k,y+Math.sin(a)*k];
      stroke([point(d*.48),point(d*.88)],gold,1.6);
      stroke([point(d*.93),point(d)],'#fff0cc',2.1);
    }
  }
  for(let i=0;i<90;i++){
    const x=98+7.2*i,y=162+rnd()*27;
    rect(x,y,6+rnd()*13,196-y,tones[5]);
    for(let j=0;j<4;j++)rect(x+2,y+3+j*5,3,1.3,j===1?gold:'#e6ce7e66');
  }
  for(const y of [157,136,115]) {
    const w=(y-50)*.18;
    shape([[330-w,y+4],[330,y-15],[330+w,y+4],[330,y+9]],ink);
    rect(330-w,y+4,w*2,2,gold);
    rect(330-w*.56,y+6,w*1.12,17,ink);
  }
  rect(329,88,2,33,ink);
  for(let i=0;i<500;i++)rect(40+rnd()*760,195+rnd()*108,3+rnd()*20,.6+rnd()*1.35,i%3?'#97d0d388':'#ffdb8895');
  for(let i=0;i<30;i++)rect(499+rnd()*25-18,196+i*1.7,rnd()*28+2,1.3,gold);
  // The arches follow the water all the way into the outermost folds.
  for(let x=55;x<790;x+=115){
    c.beginPath();c.arc(x,231,57.5,PI,2*PI);
    c.strokeStyle='#973a2b';c.lineWidth=6;c.stroke();
    for(let dx=-45;dx<=45;dx+=15) rect(x+dx,174,2,57-Math.sqrt(57**2-dx**2),'#963732');
    rect(x+52,194,11,42,ink);
  }
  rect(0,170,840,5,'#952830');rect(0,169,840,1.8,'#ffdc89');
  for(let i=0;i<3;i++)for(let j=0;j<20;j++){
    for(let k=1;k<5;k++){
      c.beginPath();c.arc(j*44+i%2*22,256+i*17,23-k*4,PI,2*PI);
      c.strokeStyle='#ffdfa777';c.lineWidth=1.3;c.stroke();
    }
  }
  if(typeof flight==='object' && flight.book?.full) {
    for(const [x,y,s] of [[361,91,.66],[465,64,.45],[544,137,.4]]) {
      c.save();c.translate(x,y);c.scale(s,s);
      shape([[-39,-13],[-7,0],[-21,-29],[10,2],[25,-18],[38,-13],[26,-12],[16,9],[-20,20],[-12,9]],'#fff4cf');
      shape([[-39,-13],[16,9],[-12,9]],'#f1aa6f');
      shape([[-21,-29],[-6,0],[12,9]],'#fa6040');
      c.restore();
    }
  }
  for(let i=0;i<3500;i++)rect(65+rnd()*720,10+rnd()*290,1+rnd()*2,.9,i%2?'#fff7dc36':'#160f252b');
}
function fanSection(c,start,end,r=339,inner=143) {
  c.beginPath();
  c.arc(420,357,r,start-PI/2,end-PI/2);
  c.arc(420,357,inner,end-PI/2,start-PI/2,true);
  c.closePath();
}
function fanImage(paper) {
  const sheet=document.createElement('canvas');
  sheet.width=1680; sheet.height=784;
  const c=sheet.getContext('2d');
  c.scale(2,2);
  const radial=(a,r)=>[420+Math.sin(a)*r,357-Math.cos(a)*r];
  for(let i=0;i<=30;i+=2) {
    const a=(i/30-.5)*2.48;
    for(const [t,w] of [['#562d24',i%30?7:14],['#e5ad66',i%30?4:8],['#ffc680',1]]) {
      c.beginPath(); c.moveTo(420,357); c.lineTo(...radial(a,153));
      c.lineWidth=w;c.strokeStyle=t;c.stroke();
    }
  }
  c.save();
  fanSection(c,-1.24,1.24);
  c.clip();
  fanLandscape(c,paper);
  for(let i=0;i<30;i++){
    const a=(i/30-.5)*2.48,b=((i+1)/30-.5)*2.48;
    const grad=c.createLinearGradient(...radial(a,240),...radial(b,240));
    grad.addColorStop(0,i%2?'#1d0b295c':'#fff6c322');
    grad.addColorStop(1,i%2?'#2a19232b':'#fff5d201');
    fanSection(c,a,b);
    c.fillStyle=grad;c.fill();
  }
  for(let i=0;i<5;i++){
    const a=(i/5-.5)*2.48;
    const mark=riverFan.colours[i];
    fanSection(c,a,a+.496,339,331);
    c.fillStyle=mark;c.fill();
    fanSection(c,a,a+.496,149,143);c.fill();
    fanSection(c,a,a+.496);
    c.strokeStyle='#fee0a4bc'; c.lineWidth=2;c.stroke();
  }
  c.restore();
  for(const [r,h] of [[20,'#6d3428'],[15,'#ffdc88'],[10,'#b36a3a'],[6,'#fff0bc']]) {
    c.beginPath();c.arc(420,357,r,0,2*PI);c.fillStyle=h;c.fill();
  }
  return sheet;
}
function fanPaint() {
  const f=riverFan;
  if(f.cachePaper!==f.paper) {
    f.art=fanImage(f.paper);
    f.cachePaper=f.paper;
  }
  const c=$('fanArt').getContext('2d');
  c.save(); c.clearRect(0,0,1680,784);
  c.drawImage(f.art,0,0);
  c.scale(2,2);
  for(let i=0;i<5;i++) {
    const a=(i-2)*.496, active=i===f.lit;
    const x=420+Math.sin(a)*234,y=357-Math.cos(a)*234;
    const mark=active && f.phase==='miss'?'#f06e65':f.colours[i];
    $('fanKey'+i).classList.toggle('sounding',active);
    if(active){
      fanSection(c,a-.248,a+.248);
      c.fillStyle=mark+'88';c.fill();
      c.strokeStyle='#fff5d1';c.lineWidth=6;c.stroke();
    }
    c.beginPath();c.arc(x,y,active?37:29,0,PI*2);
    c.fillStyle=active?mark:'#101f32f5';c.fill();
    c.strokeStyle=active?'#fff7cd':mark;c.lineWidth=active?5:3;c.stroke();
    c.fillStyle=active?'#111d2c':'#fffdf0';c.textAlign='center';c.textBaseline='middle';
    c.font='bold '+(active?45:34)+'px sans-serif';c.fillText(i+1,x,y+2);
  }
  c.restore();
}

// The entire camera frame goes on the stock. The footer prints the score
// that started the show, so another player can play it back by number.
function riverCard(frame,s) {
  const out=document.createElement('canvas'), ratio=frame.width/frame.height;
  const width=Math.round(Math.min(1800,ratio*2080)), height=Math.round(width/ratio);
  const unit=width/1200, margin=Math.round(31*unit);
  out.width=width+2*margin;
  out.height=height+margin+Math.round(184*unit);
  const c=out.getContext('2d'),ink='#172e3d';
  c.fillStyle='#faf0d7';c.fillRect(0,0,out.width,out.height);
  c.drawImage(frame,margin,margin,width,height);
  c.translate(margin,margin+height);c.scale(unit,unit);
  const date=new Date(riverFan.book.day*86400000);
  const when=date.toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
  c.fillStyle='#993f2d';c.font='bold 20px sans-serif';
  c.fillText('TOKYO    /    TAITO      ·      '+when.toUpperCase(),2,47);
  c.fillStyle=ink;c.font='55px Georgia, serif';
  c.fillText('Sumida River',0,112,415);
  c.font='20px sans-serif';
  c.fillText(['River lights','Rising sun','Crescent moon'][s.paper]+'    /    Asakusa',2,148,415);
  c.fillStyle='#b1a184';c.fillRect(425,28,1.8,124);
  // Five ruled pitch lines. The highest note sits on the upper line.
  const x=461,dx=39;
  for(let n=0;n<5;n++) c.fillRect(x,41+24*n,12*dx,.95);
  s.notes.forEach((k,i)=>{
    const a=x+(i+.5)*dx,y=137-k*24;
    c.beginPath();c.arc(a,y,16.5,0,2*PI);
    c.fillStyle=riverFan.colours[k];c.fill();
    c.lineWidth=1.6;c.strokeStyle=ink;c.stroke();
    c.fillStyle=ink;c.font='bold 20px sans-serif';c.textAlign='center';c.fillText(k+1,a,y+7);
  });
  const paper=riverFan.cachePaper===s.paper?riverFan.art:fanImage(s.paper);
  c.drawImage(paper,942,26,284,132);
  return out;
}
