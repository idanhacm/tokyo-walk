// node tests/kinako/visit.cjs index.html [screenshot prefix]
// Use the real map, bike and on-foot input. Walk the lane with collisions
// enabled. A separate kitchen test covers navigating from till to counter.
const {chromium}=require('playwright');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {pathToFileURL}=require('node:url');
const assert=require('node:assert/strict');
async function visit(){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'kinako-'));
  const file=path.join(dir,'lane.html'),end='</script></body></html>';
  const source=fs.readFileSync(process.argv[2]||'index.html','utf8');
  assert.ok(source.endsWith(end));
  fs.writeFileSync(file,source.slice(0,-end.length)+`
    window.catDay=()=>{look.life=false;setLight(0)};
    window.catTest=()=>{
      const f=kinako;
      return {at:f.o?.key,near:f.near,cat:f.u,act:streetTarget()?.act,shy:f.shy,held:f.carrying,
        bike:sprint.active,called:f.called,friend:f.friend,playing:!!f.play,
        outside:ramen.outside.length,inside:ramen.active?.o.key,
        light:mode,shown:!!f.kit?.root.visible,sign:ramen.sign?.[0]};
    };
    window.catWait=(t=2.6)=>{
      for(let i=0;i<Math.ceil(t*20);i++){kinakoStep(.05);ramenStep(.05)}
      dirty=true;
      return catTest();
    };
    window.catWalk=(u,v,aim)=>{
      const f=kinako,q=kinakoPoint(u,v);
      keys.add('KeyW');
      for(let i=0;i<38;i++){
        const d=Math.hypot(q.x-player.x,q.z-player.z);
        if(d<.015)break;
        player.yaw=Math.atan2(q.x-player.x,player.z-q.z);
        step(Math.min(d,.17)/2.64);
        kinakoStep(.05);ramenStep(.05);
      }
      keys.clear();
      if(Math.hypot(q.x-player.x,q.z-player.z)>.08)throw Error('blocked on the way to '+u+','+v);
      catWait(.4);
      const a=aim==='door'?kinakoPoint(.81,-.63):aim==='ball'?f.ball:f.cat;
      player.yaw=Math.atan2(a.x-player.x,player.z-a.z);
      player.pitch=aim==='door'?-.19:Math.atan2((aim==='ball'?.07:.27)-1.664,Math.hypot(a.x-player.x,a.z-player.z));
      placeCamera();
      return {...catTest(),behind:Math.hypot(camera.position.x-player.x,camera.position.z-player.z),
        wall:followOverhang(camera.position.x,camera.position.z)};
    };
    window.padUse=()=>{
      const buttons=Array.from({length:17},()=>({pressed:false}));
      Object.defineProperty(navigator,'getGamepads',{value:()=>[{buttons,axes:[0,0,0,0],mapping:'standard'}],configurable:true});
      buttons[0].pressed=true;gamepad(.02);buttons[0].pressed=false;gamepad(.02);
      return catTest();
    };
    window.catFrames=async()=>{
      const a=[],scales=[];
      for(let j=0;j<7;j++){
        dirty=true;
        await new Promise(requestAnimationFrame);
        a.push(performance.now());scales.push(dynamicRes.drawn);
      }
      return {scales,calls:renderer.info.render.calls,triangles:renderer.info.render.triangles,
        ms:a.slice(1).map((v,i)=>Math.round(v-a[i]))};
    };
    window.special=()=>{
      const a=ramen.active;
      if(!a)throw Error('no staff');
      ramenUse({act:'chat'});
      ramenUse({act:'ticket',dish:1});ramenUse({act:'order'});
      catWait(1.85);
      return a.kit.fishcake.visible && a.kit.root.visible;
    };
  `+end);
  let b;
  try{
    b=await chromium.launch();
    const p=await b.newPage({viewport:{width:720,height:460},hasTouch:true});
    p.setDefaultTimeout(240000);
    const errors=[];
    p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
    p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,180))});
    const snap=async name=>{
      if(!process.argv[3])return;
      await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
      await p.screenshot({path:process.argv[3]+'-'+name+'.png'});
    };
    const read=()=>p.evaluate(()=>catTest());
    const wait=()=>p.evaluate(()=>catWait());
    const walk=(u,v,aim)=>p.evaluate(args=>catWalk(...args),[u,v,aim]);
    const press=k=>p.keyboard.press(k);
    const enter=async()=>{
      await p.waitForSelector('#loading',{state:'hidden'});
      await p.evaluate(()=>catDay());
      await press('m');await p.locator('#ramenMap').tap();
      const s=await wait();console.log('At the curtain',s);
      assert.equal(s.sign,'Ramen');assert.equal(s.at,'-710,-1865');
      assert.ok(s.near && s.shown && s.outside>=2);
    };
    await p.goto(pathToFileURL(file).href);
    await enter();
    const wide=await walk(.11,3.45,'door');
    // In a tight gap the follow camera falls back to the walker's eyes.
    assert.ok(!wide.wall && (wide.behind===0 || wide.behind>=1.65),JSON.stringify(wide));
    await snap('awning');
    await press('v');assert.ok((await read()).bike);
    await press('e');assert.ok((await wait()).shy);
    await press('v');assert.ok(!(await read()).bike);
    const scared=await walk(.32,2.47);
    console.log('After bell',scared);
    assert.equal(scared.act,'calm');
    await press('e');assert.ok(!(await wait()).shy);
    const calm=await walk(.37,2.5);assert.equal(calm.act,'pet');
    await snap('calm');
    assert.ok((await p.evaluate(()=>padUse())).called);
    await wait();
    await walk(-2.32,1.29);
    const toy=await walk(-2.32,.23,'ball');
    assert.equal(toy.act,'find',JSON.stringify(toy));
    await p.locator('#useObject').tap();assert.ok((await wait()).held);
    await walk(-2.32,1.37);
    const ready=await walk(.12,2.78);
    assert.equal(ready.act,'play',JSON.stringify(ready));
    await press('e');
    const caught=await wait();console.log('Caught',caught);
    assert.ok(caught.friend && !caught.held && !caught.playing);
    await walk(1.03,2.21);
    await snap('caught');
    console.log('Street frames',await p.evaluate(()=>catFrames()));
    await p.locator('#useObject').tap();
    console.log('Return throw',await p.evaluate(()=>catFrames()));
    const again=await wait();
    await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
    assert.ok(again.friend && again.cat*caught.cat<0);
    await press('r');assert.ok(!(await wait()).shown);
    await p.reload();await enter();
    assert.ok((await read()).friend);
    const inside=await walk(0,-.72,'door');
    assert.equal(inside.inside,'-710,-1865');assert.equal(inside.outside,0);
    assert.ok(await p.evaluate(()=>special()));
    assert.deepEqual(errors,[]);
    console.log('Kinako map, camera, bell, keyboard, pad, touch, two catches, reload and fish cake passed');
  }finally{await b?.close();fs.rmSync(dir,{recursive:true,force:true})}
}
visit().catch(e=>{console.error(e);process.exitCode=1});
