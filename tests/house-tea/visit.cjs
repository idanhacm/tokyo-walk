// node tests/house-tea/visit.cjs index.html [capture-directory]
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {pathToFileURL}=require('node:url'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
async function main(){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'tea-visit-')),file=path.join(dir,'walk.html');
  const raw=fs.readFileSync(process.argv[2]||'index.html','utf8'),end='</script></body></html>';
  assert.ok(raw.endsWith(end));
  fs.writeFileSync(file,raw.slice(0,-end.length)+`
    let host;
    function faceAt(x,z,y){
      player.yaw=Math.atan2(x-player.x,player.z-z);
      player.pitch=Math.atan2(y-1.664,Math.hypot(x-player.x,z-player.z));
      dirty=true;
    }
    function forward(distance) {
      keys.add('KeyW');
      try { while(distance>.001){step(Math.min(.1,distance/2.64));distance-=.264} }
      finally { keys.clear() }
    }
    window.visitState=()=>({
      action:streetTarget()?.action,route:houseTeaGuide()?.[0],key:host?.key,tea:host?.tea,
      seen:houseTea.shown.get(host)?.userData.color,bunch:flowers.bunch,hint:$('hint').textContent,
      driving:!!(sprint.active && sprint.run.car), distance:sprint.run?.m,
      movingByVehicle:streetRiding(), borrowed:!!sprint.loan?.borrowed,
    });
    window.enterHost=()=>{
      setLight(0);look.life=false;
      const target=houseTea.route?.o;
      visitHome();
      host=target || homes.near[0];
      if(houseTeaTarget(host))throw Error('Table reached from outside');
      forward(host.d-1.25);
      if(!insideHome(player.x,player.z))throw Error('Doorway blocked');
      faceAt(host.m.x,host.m.z,1.13);
      homeBlooms();
      return visitState();
    };
    window.aimCup=i=>{
      faceAt(...homePoint(host,i===2?-1.1:-1.3+i*.4,-host.d+(i===2?1.69:2)),i===2 ? .61 : .49);
      return visitState();
    };
    window.pickFlowers=()=>{
      travel(stops.find(s=>s[0]==='Asakusa Florist'));
      forward(3.15);
      const shop=storeRooms.get('-429,351');
      for(const o of shop.blooms) {
        if(!hostLikes(host.tea.cup,o.color))continue;
        faceAt(o.x,o.z,o.y);
        const target=streetTarget();
        if(target?.kind!=='flowers' || target.color!==o.color) continue;
        inspect();
        return visitState();
      }
      throw Error('No reachable bouquet');
    };
    window.padTea=()=>{
      const pad={mapping:'standard',buttons:Array.from({length:17},()=>({pressed:false})),axes:[0,0,0,0]};
      Object.defineProperty(navigator,'getGamepads',{value:()=>[pad],configurable:true});
      pad.buttons[0].pressed=true;gamepad(.02);pad.buttons[0].pressed=false;gamepad(.02);
      return visitState();
    };
    window.streetCheck=kind=>{
      kerbVisit(kind);
      const target=streetTarget();
      const fleet=kind==='car'?vehicleFleet:bicycles;
      return [target?.kind,fleet.reachable.length,fleet.placed.size];
    };
    window.moveCar=()=>{
      const r=sprint.run;
      for(const sign of [1,-1]) {
        for(let i=0;i<5;i++)bikeStep(.2,sign,.05);
        if(r.m>.05)break;
      }
      return visitState();
    };
  `+end);
  let browser;
  try {
    browser=await chromium.launch();
    const page=await browser.newPage({viewport:{width:800,height:480},hasTouch:true});
    page.setDefaultTimeout(300000);
    const errors=[];
    page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
    const capture=async name=>{
      if(!process.argv[3])return;
      await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
      await page.screenshot({path:path.join(process.argv[3],name+'.png')});
    };
    const load=()=>page.waitForSelector('#loading',{state:'hidden'});
    await page.goto(pathToFileURL(file).href);
    await load();
    const read=()=>page.evaluate(()=>visitState());
    const aim=i=>page.evaluate(i=>aimCup(i),i);
    const initial=await page.evaluate(()=>enterHost());
    console.log(initial);
    assert.equal(initial.action,'Say hello');
    await page.keyboard.press('e');
    assert.match((await aim(1)).action,/hōjicha/);
    await page.locator('#useObject').tap();
    assert.equal((await read()).tea.cup,1);
    assert.match((await aim(0)).action,/sencha/);
    assert.equal((await page.evaluate(()=>padTea())).tea.cup,0);
    assert.equal((await aim(2)).action,'Find flowers');
    await page.keyboard.press('e');
    assert.match((await read()).route,/violet/);
    await page.keyboard.press('e');
    assert.ok(!(await read()).route);
    await page.keyboard.press('e');
    const picked=await page.evaluate(()=>pickFlowers());
    console.log(picked);
    assert.equal(picked.route,'Bring flowers home');
    await page.keyboard.press('m');
    assert.equal(await page.locator('#homeMap').textContent(),'Return to host');
    await page.keyboard.press('Escape');
    assert.equal((await page.evaluate(()=>enterHost())).key,initial.key);
    assert.match((await aim(2)).action,/Give /);
    await page.keyboard.press('e');
    await page.waitForFunction(()=>visitState().seen!=null);
    const gift=await read();
    console.log(gift);
    assert.equal(gift.seen,picked.bunch);
    assert.equal(gift.bunch,-1);
    assert.ok(!gift.route);
    await capture('vase');
    await page.reload();
    await load();
    const saved=await page.evaluate(()=>enterHost());
    console.log(saved);
    assert.equal(saved.key,initial.key);
    assert.equal(saved.seen,picked.bunch);
    await page.keyboard.press('e');
    assert.match((await read()).hint,/Welcome back/);
    await capture('return');
    for(const kind of ['car','borrow']) {
      const result=await page.evaluate(k=>streetCheck(k),kind);
      console.log(kind,result);
      assert.equal(result[0],kind);
      assert.ok(result[1]>0 && result[1]<=result[2]);
      await page.keyboard.press('e');
      if(kind==='car'){
        assert.ok((await read()).driving);
        const moved=await page.evaluate(()=>moveCar());
        assert.ok(moved.distance>.05);
        await capture('drive');
      }else{
        const ride=await read();
        assert.ok(ride.movingByVehicle && ride.borrowed && !ride.driving);
      }
      await page.keyboard.press('v');
      assert.ok(!(await read()).movingByVehicle);
    }
    assert.deepEqual(errors,[]);
    console.log('Tea choices, walk, gift, return visit, driving and borrowing passed');
  } finally {
    await browser?.close();
    fs.rmSync(dir,{recursive:true,force:true});
  }
}
main().catch(e=>{console.error(e);process.exitCode=1});
