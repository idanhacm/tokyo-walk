// Keep the walking guide anchored to the actual counter, even when a
// style was stamped elsewhere. Changing guides never resets shop work.
function marketGoal() {
  const missing=samples.marks.indexOf(0);
  let o,title,detail;
  if(missing>=0) {
    o=samples.counters[missing];
    title=samples.names[missing];
    detail='Look down · Turn and stamp';
  } else if(grill.recipes!==7) {
    o=grill.spot;
    title='Jun’s grill';
    detail=!(grill.recipes&1)?'Gold on both sides':!(grill.recipes&2)?'Dark on both sides':'One gold, one dark';
  } else if(!chimes.tune) {
    o=chimes.spot;
    title='Rin’s bells';
    detail=chimes.round===3?'Play three notes':'Look up · Repeat the tune';
  }
  if(!o) return null;
  return Object.assign([title,detail,o.x-o.s*1.14,o.z+o.c*1.14],{marketTrail:true});
}
function marketAdvance() {
  if(!guide?.marketTrail) return;
  guide=marketGoal();
  if(!guide) hint('Market walk complete · Your tune rings on Nakamise');
}
function marketMap() {
  const b=$('marketMap');
  b.hidden=false;
  const count=markedCount()+grillCount()+chimes.round+Number(!!chimes.tune);
  b.textContent=guide?.marketTrail?'Stop market walk':count===10?'Market walk ✓ · Visit bells':'Market walk · '+count+'/10';
  b.onclick=()=>{
    if(guide?.marketTrail) return setGuide(guide);
    const goal=marketGoal();
    if(goal) setGuide(goal);
    else visitChimes();
  };
}
