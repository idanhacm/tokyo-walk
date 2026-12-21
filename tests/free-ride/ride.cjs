// node tests/free-ride/ride.cjs index.html
// Test a temporary copy only. Keep the city, bike model and map intact.
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
async function main(){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'free-ride-'));
  const file=path.join(dir,'walk.html');
  const raw=fs.readFileSync(process.argv[2]||'index.html','utf8');
  const end='</script></body></html>';
  assert.ok(raw.endsWith(end));
  fs.writeFileSync(file,raw.slice(0,-end.length)+`
    window.rideState=()=>({
      active:streetRiding(), sprint:sprint.active, m:sprint.run?.m,
      x:player.x,z:player.z,heading:sprint.run?.heading,
      gates:sprint.kit?.gates.some(g=>g.visible), parked:!!sprint.parked?.visible,
      visible:sprint.kit?.root.visible, metres:bikeOdometer()
    });
    window.parkStart=()=>{
      travel(stops.find(s=>s[0]==='Ueno Park'));
      look.life=false;
      // Isolate steering from the random arrival of a tour group.
      for(const m of crowd.drawMembers || crowd.members) m.on=false;
      return rideState();
    };
    window.cycleTest=()=>{
      for(let i=0;i<6;i++)bikeStep(.25,1,i<2?.33:0);
      for(let i=0;i<4;i++)bikeStep(.25,-1,0);
      return rideState();
    };
  `+end);
  let browser;
  try {
    browser=await chromium.launch();
    const page=await browser.newPage({viewport:{width:760,height:480},hasTouch:true});
    page.setDefaultTimeout(240000);
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
    await page.goto(pathToFileURL(file).href);
    await page.waitForSelector('#loading',{state:'hidden'});
    const start=await page.evaluate(()=>parkStart());
    const read=()=>page.evaluate(()=>rideState());
    await page.keyboard.press('v');
    const mounted=await read();
    assert.ok(mounted.active && mounted.visible && !mounted.gates);
    assert.equal(mounted.x,start.x);
    assert.equal(mounted.z,start.z);
    const moved=await page.evaluate(()=>cycleTest());
    assert.ok(moved.m>2 && moved.heading!==mounted.heading,JSON.stringify(moved));
    await page.locator('#cycleBell').tap();
    await page.locator('#cycleExit').tap();
    const endRide=await read();
    assert.ok(!endRide.active && endRide.parked && endRide.metres>=2);
    await page.locator('#bikeTouch').tap();
    assert.ok((await read()).active);
    await page.keyboard.press('b');
    const race=await read();
    assert.ok(!race.active && race.sprint && race.gates);
    await page.keyboard.press('Escape');
    assert.ok(!(await read()).sprint);
    assert.deepEqual(errors,[]);
    console.log('Ueno ride, parking, remount, touch bell and race transition passed',endRide);
  } finally {
    await browser?.close();
    fs.rmSync(dir,{recursive:true,force:true});
  }
}
main().catch(e=>{console.error(e);process.exitCode=1});
