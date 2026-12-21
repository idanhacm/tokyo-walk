// node tests/park-prints/walk.cjs index.html [capture directory]
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {pathToFileURL}=require('node:url'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
async function main(){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'yuri-')),file=path.join(dir,'park.html');
  const raw=fs.readFileSync(process.argv[2]||'index.html','utf8'),end='</script></body></html>';
  assert.ok(raw.endsWith(end));
  fs.writeFileSync(file,raw.slice(0,-end.length)+`
    window.artState=()=>({
      action:streetTarget()?.action,guide:folioGuide()?.[0],found:folio.found,show:folio.show,
      count:folio.sheets.filter(a=>a.sheet.visible).length,reply:folio.reply,
      onWall:!!folio.picture?.visible,ink:folio.picture?.material===folio.ink?.[folio.show]
    });
    window.enterSquare=()=>{
      setLight(0);
      travel(stops.find(s=>s[0]==='Ueno Park'));
      look.life=false;
      folioStep(.1);
      return artState();
    };
    function walkToArt(x,z) {
      keys.add('KeyW');
      try{
        for(let i=0;i<150;i++){
          const d=Math.hypot(x-player.x,z-player.z);
          if(d<.02)return;
          player.yaw=Math.atan2(x-player.x,player.z-z);
          const dt=Math.min(.1,d/2.64);
          step(dt);
          folioStep(dt);
        }
        throw Error('Blocked '+[player.x,player.z,x,z]);
      } finally{ keys.clear() }
    }
    window.visitArt=id=>{
      const page=Number.isInteger(id);
      const p=page?folio.pages[id]:folio[id],d=page?1.48:1.85;
      walkToArt(p.x-p.s*d,p.z+p.c*d);
      player.yaw=parkFrame.a;
      player.pitch=page?-.84:id==='artist'?-.15:-.26;
      dirty=true;
      placeCamera();
      promptStreet();
      return artState();
    };
    window.wallEdition=()=>folio.walls.get(homes.near[0])?.userData.edition;
    window.frameAtHome=()=>{
      visitHome();
      const o=homes.near[0];
      walkToArt(...homePoint(o,0,-o.d+2.5));
      if(!insideHome(player.x,player.z))throw Error('Did not enter home');
      player.yaw=Math.atan2(o.s,o.c);
      player.pitch=.035;
      frameEditions();
      placeCamera();promptStreet();
      return [o.key,streetTarget()?.action,folio.walls.get(o)?.userData.edition];
    };
    window.artistReaction=()=>{
      const f=folio,m=f.person;
      bikeMount();
      if(!streetRiding())throw Error('No room to cycle');
      bikeBell();
      bikeNeighbours(sprint.run);
      const greeted=f.greeted && sprint.run.near.includes(m);
      sprintEnd();
      const voices=[];
      alarmArtist(m.x-1,m.z,4,voices);
      folioStep(.2);folioStep(.2);
      const moved=Math.hypot(m.x-f.artist.x,m.z-f.artist.z);
      for(let i=0;i<180 && f.escape;i++)folioStep(.1);
      return {greeted,voices:voices.length,moved,back:!f.escape &&
        Math.hypot(m.x-f.artist.x,m.z-f.artist.z)<.01};
    };
    window.artPad=()=>{
      const pad={mapping:'standard',buttons:Array.from({length:17},()=>({pressed:false})),axes:[0,0,0,0]};
      Object.defineProperty(navigator,'getGamepads',{value:()=>[pad],configurable:true});
      pad.buttons[0].pressed=true;gamepad(.02);pad.buttons[0].pressed=false;gamepad(.02);
      return artState();
    };
  `+end);
  const browser=await chromium.launch();
  try{
    const page=await browser.newPage({viewport:{width:820,height:500},hasTouch:true});
    page.setDefaultTimeout(300000);
    const errors=[];
    page.on('pageerror',e=>{console.error(e);errors.push(e.message)});
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
    const read=()=>page.evaluate(()=>artState());
    const walk=i=>page.evaluate(i=>visitArt(i),i);
    const capture=async name=>{
      if(!process.argv[3])return;
      await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
      await page.screenshot({path:path.join(process.argv[3],name+'.png')});
    };
    const start=async()=>{
      await page.waitForSelector('#loading',{state:'hidden'});
      return page.evaluate(()=>enterSquare());
    };
    await page.goto(pathToFileURL(file).href);
    console.log(await start());
    const first=await walk(0);
    console.log(first);
    assert.equal(first.count,3);
    await page.waitForFunction(()=>artState().action==='Pick up · Fountain');
    await capture('paper');
    assert.ok(await page.evaluate(()=>document.querySelector('#bikeTouch').getBoundingClientRect().top >
      document.querySelector('#location h1').getBoundingClientRect().bottom));
    await page.keyboard.press('e');
    assert.equal((await read()).found,1);
    assert.equal((await walk(1)).action,'Pick up · Lotus');
    await page.locator('#useObject').tap();
    assert.equal((await read()).found,3);
    assert.equal((await walk(2)).action,'Pick up · Last train');
    assert.equal((await page.evaluate(()=>artPad())).found,7);
    assert.equal((await read()).guide,'Return prints');
    await walk(0);
    assert.equal((await walk('artist')).action,'Return prints');
    await page.keyboard.press('e');
    const delivered=await read();
    console.log(delivered);
    assert.ok(delivered.reply>0 && delivered.onWall && delivered.show===0 && delivered.ink);
    const reaction=await page.evaluate(()=>artistReaction());
    console.log(reaction);
    assert.ok(reaction.greeted && reaction.voices===1 && reaction.moved>.2 && reaction.back);
    assert.equal((await walk('board')).action,'Show Lotus');
    await capture('easel');
    await page.locator('#useObject').tap();
    assert.equal((await read()).show,1);
    await capture('lotus');
    assert.equal((await page.evaluate(()=>artPad())).show,2);
    const home=await page.evaluate(()=>frameAtHome());
    console.log(home);
    assert.equal(home[1],'Hang Last train');
    await page.keyboard.press('e');
    assert.equal(await page.evaluate(()=>wallEdition()),2);
    await capture('home');
    await page.reload();
    const saved=await start();
    console.log(saved);
    assert.ok(saved.show===2 && saved.ink && saved.count===0 && saved.onWall);
    await walk('board');
    await capture('train');
    const back=await page.evaluate(()=>frameAtHome());
    console.log(back);
    assert.deepEqual(back,[home[0],'Restore landscape',2]);
    await page.locator('#useObject').tap();
    assert.ok(await page.evaluate(()=>wallEdition()==null));
    assert.deepEqual(errors,[]);
    console.log('Collected all three on foot, spoke to Yuri, changed the print and restored it after reload');
  }finally{
    await browser.close();
    fs.rmSync(dir,{recursive:true,force:true});
  }
}
main().catch(e=>{console.error(e);process.exitCode=1});
