// node tests/bird-album/walk.cjs index.html [capture-directory]
const fs=require('node:fs'), os=require('node:os'), path=require('node:path');
const {pathToFileURL}=require('node:url'), assert=require('node:assert/strict');
const {chromium}=require('playwright');
async function main(){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'birds-'));
  const file=path.join(dir,'walk.html'), end='</script></body></html>';
  const raw=fs.readFileSync(process.argv[2]||'index.html','utf8');
  assert(raw.endsWith(end));
  fs.writeFileSync(file,raw.slice(0,-end.length)+`
    window.flockStop=name=>{
      look.life=false;
      setLight(0);
      travel(stops.find(s=>s[0]===name));
    };
    window.bookState=()=>({zoom:camera.zoom,action:streetTarget()?.action,
      count:birdPhotos().filter(Boolean).length,pick:fieldBook.pick,player:{...player}});
    window.padPress=i=>{
      const pad={mapping:'standard',buttons:Array.from({length:17},()=>({pressed:false})),axes:[0,0,0,0]};
      Object.defineProperty(navigator,'getGamepads',{value:()=>[pad],configurable:true});
      pad.buttons[i].pressed=true;gamepad(.02);pad.buttons[i].pressed=false;gamepad(.02);
    };
    window.reloadPrint=()=>{
      fieldBook.pick=-1;fieldBook.shots=null;
      // Restore the saved album in isolation from the 3D frame.
      return [birdPhotos().filter(Boolean).length,localStorage.getItem(fieldBook.key+':print')];
    };
  `+end);
  const browser=await chromium.launch();
  try{
    const p=await browser.newPage({viewport:{width:800,height:500},hasTouch:true});
    p.setDefaultTimeout(240000);
    const errors=[];
    p.on('pageerror',e=>{console.error(e);errors.push(e.message)});
    p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
    const capture=async name=>{if(process.argv[3]) await p.screenshot({path:path.join(process.argv[3],name+'.png')})};
    const state=()=>p.evaluate(()=>bookState());
    await p.goto(pathToFileURL(file).href);
    await p.waitForSelector('#loading',{state:'hidden'});
    for(const [i,name] of ['Ueno Park','Shinobazu Pond'].entries()){
      await p.evaluate(name=>flockStop(name),name);
      await p.waitForFunction(name=>document.querySelector('#location h1').textContent===name,name);
      assert.equal((await state()).action,'Watch birds');
      console.log(name,await state());
      if(i) await p.evaluate(()=>padPress(0));
      else await p.keyboard.press('e');
      await p.waitForFunction(()=>document.querySelector('#useObject span').textContent.startsWith('Snap'));
      assert.equal((await state()).zoom,5);
      await capture('lens'+i);
      console.log('focus',await state());
      await p.locator('#useObject').tap();
      await p.waitForFunction(n=>bookState().count===n,i+1);
      assert.match((await state()).action,/Retake/);
      if(i) await p.evaluate(()=>padPress(1));
      else {
        await p.keyboard.down('w');
        await p.waitForFunction(()=>bookState().zoom===1);
        await p.keyboard.up('w');
      }
      assert.equal((await state()).zoom,1);
    }
    await p.keyboard.press('/');
    await p.locator('#birdNotes summary').focus();
    await p.evaluate(()=>padPress(0));
    assert.equal(await p.locator('#birdAlbum img').count(),2);
    await capture('notes');
    await p.locator('#birdVisit').click();
    console.log('visit',await state());
    assert.match((await state()).action,/Hang/);
    await p.keyboard.press('e');
    const first=(await state()).pick;
    assert(first>=0 && first<3);
    await p.evaluate(()=>padPress(0));
    const second=(await state()).pick;
    assert(second>=3);
    await p.waitForFunction(()=>document.querySelector('#useObject span').textContent===bookState().action);
    await capture('exhibit');
    assert.deepEqual(await p.evaluate(()=>reloadPrint()),[2,String(second)]);
    assert.deepEqual(errors,[]);
    console.log('Lens, keyboard, touch shutter, gamepad, album and changing prints passed');
  } finally {await browser.close();fs.rmSync(dir,{recursive:true,force:true})}
}
main().catch(e=>{console.error(e);process.exitCode=1});
