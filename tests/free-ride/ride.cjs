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
      bell:sprint.run?.bell, active:streetRiding(), sprint:sprint.active, m:sprint.run?.m,
      x:player.x,z:player.z,heading:sprint.run?.heading,
      gates:sprint.kit?.gates.some(g=>g.visible), parked:!!sprint.parked?.visible,
      visible:sprint.kit?.root.visible, metres:bikeOdometer()
    });
    window.parkStart=()=>{
      travel(stops.find(s=>s[0]==='Ueno Park'));
      look.life=false;setLight(0);
      // Isolate steering from the random arrival of a tour group.
      for(const m of crowd.drawMembers || crowd.members) m.on=false;
      return rideState();
    };
    // The approach to the fountain once turned black across half the
    // frame. Check both sides after the full and scaled bloom passes.
    window.fountainCheck=()=>{
      const start={...player}, values=[];
      try {
        player.x+=15*Math.sin(player.yaw);
        player.z-=15*Math.cos(player.yaw);
        bikePose(sprint.run);
        placeCamera();
        const gl=renderer.getContext(),pixel=new Uint8Array(4);
        for(const scale of [1,.7]) {
          postScale=scale;
          renderView();
          for(const u of [.25,.75]) {
            gl.readPixels(Math.floor(gl.drawingBufferWidth*u),Math.floor(gl.drawingBufferHeight*.76),
              1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
            values.push(pixel[0]+pixel[1]+pixel[2]);
          }
        }
      } finally {
        postScale=1;
        Object.assign(player,start);
        bikePose(sprint.run);
        placeCamera();
        dirty=true;
      }
      return values;
    };
    window.padRide=()=>{
      const pad={mapping:'standard',buttons:Array.from({length:17},()=>({pressed:false})),axes:[0,0,0,0]};
      Object.defineProperty(navigator,'getGamepads',{value:()=>[pad],configurable:true});
      for(const i of [15,0]) {
        pad.buttons[i].pressed=true;gamepad(.02);
        pad.buttons[i].pressed=false;gamepad(.02);
      }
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
    const lights=await page.evaluate(()=>fountainCheck());
    assert.ok(lights.every(v=>v>15),'black fountain frame: '+lights);
    await page.keyboard.press('e');
    assert.ok((await read()).bell>0);
    const moved=await page.evaluate(()=>cycleTest());
    assert.ok(moved.m>2 && moved.heading!==mounted.heading,JSON.stringify(moved));
    await page.locator('#cycleBell').tap();
    assert.ok((await read()).bell>0);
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
    const pad=await page.evaluate(()=>{parkStart();return padRide()});
    assert.ok(pad.active && pad.bell>0,'D-pad right and A');
    if(process.argv[3]) {
      await page.keyboard.down('w');
      const gaps=await page.evaluate(async()=>{
        const times=[];
        for(let i=0;i<10;i++) {
          await new Promise(requestAnimationFrame);
          times.push(performance.now());
        }
        return times.slice(1).map((t,i)=>Math.round(t-times[i]));
      });
      await page.screenshot({path:process.argv[3]});
      await page.keyboard.up('w');
      console.log('Moving frame gaps in ms',gaps);
    }
    assert.deepEqual(errors,[]);
    console.log('Ueno ride, parking, remount, touch bell and race transition passed',endRide);
  } finally {
    await browser?.close();
    fs.rmSync(dir,{recursive:true,force:true});
  }
}
main().catch(e=>{console.error(e);process.exitCode=1});
