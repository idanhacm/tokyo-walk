// node tests/drive/lift.cjs index.html [capture prefix]
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
async function main(){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'lantern-'));
  const file=path.join(dir,'walk.html');
  const raw=fs.readFileSync(process.argv[2]||'index.html','utf8');
  const end='</script></body></html>';
  assert.ok(raw.endsWith(end));
  fs.writeFileSync(file,raw.slice(0,-end.length)+`
    window.snapshotDrive=()=>{
      const r=sprint.run,f=lanternLift;
      return {x:player.x,z:player.z,kind:streetTarget()?.kind,drive:!!traffic.pilot,
        m:r?.m,speed:r?.speed,roll:r?.pilot?.roll,brake:r?.pilot?.brake,
        passenger:!!traffic.pilot?.passenger,mask:f.mask,near:f.near,
        lights:f.stops.map(b=>b.string.visible),prompt:$('cycleTrip').textContent,
        stored:localStorage.getItem(f.key),race:sprint.active && !r.free};
    };
    window.visitCar=()=>{
      look.life=false;setLight(2);
      kerbVisit('car');
      liftStep(.01);
      return snapshotDrive();
    };
    window.stopAt=goal=>{
      const r=sprint.run;
      for(let i=0;i<160 && r.m+r.speed*r.speed/18<goal;i++){
        bikeStep(.06,1,0);
        if(r.blocked)break;
      }
      for(let i=0;i<30 && r.speed>0;i++)bikeStep(.055,-1,0);
      return snapshotDrive();
    };
    window.backAway=()=>{
      const r=sprint.run;
      look.life=true;
      for(let i=0;i<10;i++)bikeStep(.1,1,0);
      for(let i=0;i<14;i++)bikeStep(.1,-1,0);
      placeCamera();
      const ahead=(camera.position.x-player.x)*Math.sin(r.heading)-(camera.position.z-player.z)*Math.cos(r.heading);
      return [r.speed<0,!!r.backing,ahead>4,traffic.pilot.reverse,!vehicleFleet.reachable.includes(r.car)];
    };
    window.padAction=i=>{
      const pad={mapping:'standard',buttons:Array.from({length:17},()=>({pressed:false})),axes:[0,0,0,0]};
      Object.defineProperty(navigator,'getGamepads',{value:()=>[pad],configurable:true});
      pad.buttons[i].pressed=true;gamepad(.02);pad.buttons[i].pressed=false;gamepad(.02);
    };
    window.seeNao=()=>{
      const b=lanternLift.away.foot;
      travel(['Lantern','Asakusa',b.x+1.8,b.z+.31,-1.4,-.14]);
      liftStep(.05);
      return snapshotDrive();
    };
  `+end);
  let browser;
  try{
    browser=await chromium.launch();
    const page=await browser.newPage({viewport:{width:850,height:510},hasTouch:true});
    page.setDefaultTimeout(220000);
    const errors=[];
    page.on('pageerror',e=>{console.error(e);errors.push(e.message)});
    page.on('console',m=>{if(m.type()==='error'){console.error(m.text().slice(-600));errors.push(m.text())}});
    const read=()=>page.evaluate(()=>snapshotDrive());
    const capture=async label=>{
      if(!process.argv[3])return;
      await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
      await page.screenshot({path:process.argv[3]+'-'+label+'.png'});
    };
    for(const [i,distance] of [31,62,0].entries()){
      if(i)await page.reload();
      else await page.goto(pathToFileURL(file).href);
      await page.waitForSelector('#loading',{state:'hidden'});
      const start=await page.evaluate(()=>visitCar());
      console.log('Kerb',start);
      assert.deepEqual(start.lights,[i>0,i===2]);
      assert.equal(start.kind,'car');
      assert.ok(start.near);
      if(i===1)await page.evaluate(()=>padAction(0));
      else await page.keyboard.press('e');
      assert.equal((await read()).prompt,'Offer lift');
      if(i===0)await page.locator('#cycleBell').tap();
      else await page.keyboard.press('e');
      assert.ok((await read()).passenger);
      if(!distance){
        const reverse=await page.evaluate(()=>backAway());
        assert.ok(reverse.every(Boolean),JSON.stringify(reverse));
        await capture('reverse');
        await page.keyboard.press('b');
        const race=await read();
        assert.ok(race.race && !race.drive && !race.passenger);
        break;
      }
      if(!i && process.argv[3]){
        await page.keyboard.down('w');
        const gaps=await page.evaluate(async()=>{
          const times=[];
          for(let t=0;t<7;t++){
            await new Promise(requestAnimationFrame);
            times.push(performance.now());
          }
          return times.slice(1).map((n,j)=>Math.round(n-times[j]));
        });
        await page.keyboard.up('w');
        console.log('Moving car frame gaps in ms',gaps);
        const forward=await read();
        assert.ok(forward.m>0 && forward.m<distance-7);
      }
      const parked=await page.evaluate(d=>stopAt(d),distance);
      console.log('Arrival',parked);
      assert.ok(Math.abs(parked.m-distance)<1 && parked.roll && parked.speed===0 && parked.brake);
      assert.equal(parked.prompt,'Honk here');
      if(!i)await capture('night');
      await page.evaluate(()=>padAction(0));
      const done=await read();
      assert.equal(done.stored,i?'3':'1');
      assert.ok(!done.passenger && done.near);
      await page.locator('#cycleExit').tap();
      assert.ok(!(await read()).drive);
      const talk=await page.evaluate(()=>seeNao());
      console.log('On foot',talk);
      assert.equal(talk.kind,'lift');
      await page.keyboard.press('e');
      if(i)await capture('blue');
    }
    assert.deepEqual(errors,[]);
    console.log('Both lantern choices, brakes, passengers, return visits and race handover passed.');
  }finally{
    await browser?.close();
    fs.rmSync(dir,{recursive:true,force:true});
  }
}
main().catch(e=>{console.error(e);process.exitCode=1});
