// Three ceramic shop charms share the street's existing geometry batches.
// The narrow shelf bears on a timber post, away from the aisle and lamps.
const luckyCats=[];
function luckyShelf(side,bay) {
  const index=side===1&&bay===18?0:side===-1&&bay===30?1:side===1&&bay===44?2:-1;
  if(index<0) return;
  const name=['Rice','Sesame','Honey'][index], coat=['white','black','gold'][index];
  at(index===2?2.32:-2.32,.41,0,()=>{
    const cat=luckyCats[index]={...streetObject(0,0),name,coat,index,y:2.157};
    const ink=0x281f23, milk=0xfff2d1, copper=0xe48429, vermilion=0xd33326;
    const fur=[milk,0x4d495a,0xe99628][index], pen=index===1?milk:ink;
    const bib=[vermilion,0x329b8b,0x344a77][index];
    box(0,1.806,0,.58,.055,.62,0x62251b);
    box(0,1.844,0,.55,.021,.59,0xfead34);
    strut([0,1.586,-.29],[0,1.808,.17],.051,0x603622);
    // Revolved ovals form the porcelain head, curled paws and bell.
    function oval(x,y,z,w,h,d,tint,n=8) {
      const p=(j,k)=>{
        const a=j*PI*2/n,b=(k/6-.5)*PI;
        return pos(x+w*Math.sin(a)*Math.cos(b),1.86+y+h*Math.sin(b),z+d*Math.cos(a)*Math.cos(b));
      };
      for(let k=0;k<6;k++) for(let j=0;j<n;j++)
        quad(p(j,k),p(j+1,k),p(j+1,k+1),p(j,k+1),tint);
    }
    oval(0,.035,0,.26,.041,.212,vermilion,12);
    oval(0,.218,0,.18,.19,.152,fur,14);
    oval(0,.204,.065,.14,.151,.12,milk,12);
    for(const s of [-1,1]) oval(s*.089,.091,.1,.074,.055,.085,fur);
    pole(0,2.17,0,.154,.048,bib,16,.15);
    oval(0,.305,.161,.049,.049,.041,0xffba2c);
    box(0,2.154,.204,.011,.022,.006,ink);
    oval(0,.445,0,.203,.156,.16,fur,16);
    for(const s of [-1,1]) {
      const x=s*.139;
      pole(x,2.35,0,.071,.153,index===0?(s>0?ink:copper):fur,6,.011);
      pole(x,2.388,.037,.039,.082,0xe35f52,6,.005);
      // Upturned eyes, rouged cheeks and two whiskers on each side.
      for(const k of [-1,1])
        strut([s*.076,2.336,.15],[s*.076+k*.023,2.317,.15],.011,pen);
      oval(s*.107,.416,.131,.026,.013,.008,0xf96c52);
      for(const k of [-1,1]) strut([s*.122,2.283+k*.013,.128],[s*.18,2.282+k*.021,.098],.006,pen);
      strut([0,2.29,.163],[s*.024,2.277,.158],.008,pen);
    }
    oval(0,.441,.162,.019,.012,.01,0xc43f35);
    const paw=index===1?-1:1;
    oval(-paw*.138,.198,.113,.053,.09,.056,fur);
    oval(paw*.19,.299,.059,.053,.13,.053,fur);
    oval(paw*.194,.389,.113,.054,.065,.067,fur);
    for(let i=-1;i<=1;i++) oval(paw*.194+i*.023,.385,.177,.006,.016,.005,pen,5);
    cat.found=false;
  });
}
function catCount() { return luckyCats.filter(c=>c.found).length; }
function catClue() {
  const next=luckyCats.find(c=>!c.found);
  return next?'Look above the stalls for a '+next.coat+' cat. Listen for a bell.':'All three lucky cats stamped the sheet.';
}
function findCats() {
  const cat=luckyCats.find(c=>!c.found);
  if(!cat) return;
  // Approach from about ten metres away. Leave the search to the player.
  const z=cat.z+10;
  travel(['Nakamise','Nakamise',axis(z),z,.076,0]);
  photoTrack(3);
  postcards.hunting=true;
  hint(catClue(),3800);
}
function nearbyCat() {
  for(const cat of luckyCats) {
    if(cat.found) continue;
    const [x,z]=relativeTo(cat,player.x,player.z),d=Math.hypot(x,z);
    if(d>8 || z<.35) continue;
    const dx=photoBearing(cat.x,cat.z),dy=Math.atan2(cat.y-1.664-bob,d)-player.pitch;
    const ready=Math.hypot(dx*Math.cos(player.pitch),dy)<.09 && z>.5*d && d<5 && d>.66;
    const close=Math.abs(dx)<.38 && Math.abs(dy)<.4;
    const tip=ready?'Lucky cat · Take a photo':d<=.66?'Step back from the shelf':
      !close?'A bell rings · Look up for a '+cat.coat+' cat':d>=5?'Move closer to the cat':
      z<=.5*d?'Face the stall from the lane':'Centre the cat in the ring';
    return close?{cat,tip,ready,dx,dy}:{cat,tip,ready};
  }
  return null;
}
// One carved, red-ink mark per cat. Their ears and coats differ.
function catPrint(c,cat) {
  const i=cat.index;
  c.save();
  c.translate(926+i*114,72); c.rotate([-.11,.065,-.065][i]);
  const ink='#b63824', paper='#f9efd8';
  c.strokeStyle=ink;c.lineWidth=4;
  c.beginPath();c.arc(0,0,46,0,2*PI);c.stroke();
  c.lineJoin='round';c.lineCap='round';
  c.beginPath();c.moveTo(-28,-8);c.lineTo(-27,-29);c.lineTo(-11,-18);
  c.quadraticCurveTo(0,-22,11,-18);c.lineTo(27,-29);c.lineTo(28,-8);
  c.bezierCurveTo(45,36,-45,36,-28,-8);c.closePath();
  if(i===1){c.fillStyle=ink;c.fill();}
  c.stroke();
  c.strokeStyle=i===1?paper:ink;c.lineWidth=3.3;
  c.beginPath();
  for(const s of [-1,1]){
    c.moveTo(s*6,1);c.quadraticCurveTo(s*11,-7,s*16,1);
    c.moveTo(s*17,7);c.lineTo(s*35,10);
    c.moveTo(0,7);c.lineTo(5*s,10);
  }
  if(i===2) for(const x of [-7,0,7]){c.moveTo(x,-17);c.lineTo(x,-11);}
  c.stroke();
  c.restore();
}
