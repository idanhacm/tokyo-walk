// node tests/bench-break/walk.cjs index.html [capture-directory]
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {pathToFileURL}=require('node:url'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
async function main(){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'bench-'));
  const file=path.join(dir,'walk.html'), end='</script></body></html>';
  const raw=fs.readFileSync(process.argv[2]||'index.html','utf8');
  assert(raw.endsWith(end));
  fs.writeFileSync(file,raw.slice(0,-end.length)+`
    let guest;
    window.benchStart=()=>{
      setLight(0);
      travel(stops.find(s=>s[0]==='Ueno Park'));
      guest=crowd.members.filter(m=>m.on && m.pose===3).sort((a,b)=>
        Math.hypot(a.x-player.x,a.z-player.z)-Math.hypot(b.x-player.x,b.z-player.z))[0];
      return faceGuest();
    };
    function walkTo(x,z){
      keys.add('KeyW');
      try {
        for(let i=0;i<110;i++){
          const dist=Math.hypot(x-player.x,z-player.z);
          if(dist<.02) return;
          player.yaw=Math.atan2(x-player.x,player.z-z);
          step(Math.min(.1,dist/2.64));
        }
        throw Error('Blocked on foot at '+player.x+', '+player.z);
      } finally {keys.clear()}
    }
    window.faceGuest=()=>{
      const m=guest;
      const x=m.x+Math.sin(m.h)*2,z=m.z-Math.cos(m.h)*2;
      if(benchBreak.guest) walkTo(x,z);
      else Object.assign(player,{x,z});
      Object.assign(player,{yaw:m.h+Math.PI,pitch:-.31});
      dirty=true;
      return benchState();
    };
    window.benchState=()=>({action:streetTarget()?.action,guide:benchGuide()?.[0],want:benchFavourite(guest),
      shared:guest.shared,drink:streetObjects.drink?.state,mask:localStorage.getItem(benchBreak.key),
      clear:clear(player.x,player.z,.23)});
    window.faceMachine=()=>{
      const g=benchGuide(), o=Array.from(streetObjects.machines.values()).flat().find(m=>m.x===g[2] && m.z===g[3]);
      const u=(benchFavourite(guest)-3.5)*o.width/8;
      walkTo(o.x-o.s*1.26+u*o.c,o.z+o.c*1.26+u*o.s);
      Object.assign(player,{yaw:Math.atan2(o.s,o.c),pitch:-.27});
      dirty=true;
      return benchState();
    };
    window.pressA=()=>{
      const pad={mapping:'standard',buttons:Array.from({length:17},()=>({pressed:false})),axes:[0,0,0,0]};
      Object.defineProperty(navigator,'getGamepads',{value:()=>[pad],configurable:true});
      pad.buttons[0].pressed=true;gamepad(.02);pad.buttons[0].pressed=false;gamepad(.02);
      return benchState();
    };
  `+end);
  const b=await chromium.launch();
  try {
    const p=await b.newPage({viewport:{width:760,height:480},hasTouch:true});
    p.setDefaultTimeout(240000);
    const errors=[];
    p.on('pageerror',e=>{console.error(e);errors.push(e.message)});
    p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
    const capture=async name=>{if(process.argv[3]) await p.screenshot({path:path.join(process.argv[3],name+'.png')})};
    const read=()=>p.evaluate(()=>benchState());
    await p.goto(pathToFileURL(file).href);
    await p.waitForSelector('#loading',{state:'hidden'});
    const start=await p.evaluate(()=>benchStart());
    console.log(start);
    assert.ok(start.clear && /^Chat/.test(start.action));
    await capture('chat');
    await p.keyboard.press('e');
    const order=await read();
    console.log(order);
    assert.match(order.guide,/^Find/);
    const machine=await p.evaluate(()=>faceMachine());
    console.log(machine);
    assert.ok(machine.clear);
    assert.equal(machine.action,order.guide.replace('Find','Dispense'));
    await p.waitForFunction(()=>document.querySelector('#useObject span').textContent.startsWith('Dispense'));
    await capture('machine');
    await p.locator('#useObject').tap();
    await p.waitForFunction(()=>benchState().drink==='tray');
    await p.keyboard.press('e');
    await p.waitForFunction(()=>benchState().drink==='held');
    const back=await p.evaluate(()=>faceGuest());
    console.log(back);
    assert.equal(back.action,back.guide);
    assert.match(back.action,/^Offer/);
    const result=await p.evaluate(()=>pressA());
    console.log(result);
    assert.equal(result.guide,undefined);
    assert.equal(result.drink,undefined);
    assert.equal(result.shared,start.want);
    assert.equal(+result.mask,1<<start.want);
    assert.equal(result.action,'Chat again');
    await capture('thanks');
    assert.deepEqual(errors,[]);
    console.log('Ueno visitor, vending, compass, favourite and repeat chat passed');
  }finally{await b.close();fs.rmSync(dir,{recursive:true,force:true})}
}
main().catch(e=>{console.error(e);process.exitCode=1});
