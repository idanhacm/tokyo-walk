// node tests/flowers/shop.cjs index.html [capture-directory]
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {pathToFileURL}=require('node:url'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
async function main(){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'bouquet-')),file=path.join(dir,'walk.html');
  const raw=fs.readFileSync(process.argv[2]||'index.html','utf8'),end='</script></body></html>';
  assert.ok(raw.endsWith(end));
  fs.writeFileSync(file,raw.slice(0,-end.length)+`
    window.shopState=()=>({
      action:streetTarget()?.action,bunch:flowers.bunch,dye:flowers.dye,artist:flowers.artist,
      riding:streetRiding(),parked:sprint.parked?.visible,
      basket:!!sprint.kit?.bike.getObjectByName('bouquet'),
      stand:!!sprint.parked?.getObjectByName('bouquet'),line:$('speech').textContent
    });
    window.shopWalk=()=>{
      setLight(0);
      const room=storeRooms.get('-429,351'),[x,z,c,s]=room.at,m=(room.door[0]+room.door[1])/2;
      const place=(u,v)=>Object.assign(player,{x:x+c*u-s*v,z:z+s*u+c*v,yaw:Math.atan2(s,c),pitch:0});
      const aim=o=>{
        player.yaw=Math.atan2(o.x-player.x,player.z-o.z);
        player.pitch=Math.atan2(o.y-1.664,Math.hypot(o.x-player.x,o.z-player.z));
        dirty=true;
      };
      place(0,.7);
      for(const o of room.blooms) {aim(o);if(flowerTarget()) throw Error('Reached through window');}
      travel(stops.find(s=>s[0]==='Asakusa Florist'));
      if(Math.abs((player.x-x)*c+(player.z-z)*s-m)>.1) throw Error('Wrong doorway');
      keys.add('KeyW');
      try { for(let i=0;i<12;i++) step(.1); } finally { keys.clear(); }
      if((player.z-z)*c-(player.x-x)*s> -1.65) throw Error('Door blocked');
      const choices=new Map();
      for(const o of room.blooms) {
        aim(o);
        const t=streetTarget();
        if(t?.kind==='flowers' && t.color===o.color) choices.set(o.color,o);
      }
      window.chooseFlower=i=>{aim([...choices.values()][i]);return shopState()};
      return [...choices.keys()];
    };
    window.basketRide=()=>{
      travel(stops.find(s=>s[0]==='Ueno Park'));
      bikeMount();
      player.pitch=-.43;
      return shopState();
    };
    window.parkWithFlowers=()=>{
      sprintEnd();
      const p=sprint.parked.position;
      player.yaw=Math.atan2(p.x-player.x,player.z-p.z);player.pitch=-.67;
      dirty=true;
      return shopState();
    };
    window.giftVisit=id=>{
      const m=market.people.find(m=>m.who.id===id);
      travel(['Shop','Nakamise',m.path[3].x,m.path[3].z,m.face+PI,0]);
      residentUpdate(0);
      for(let i=0;i<24;i++){
        const a=m.face+PI*i/12;
        const x=m.x+1.46*Math.sin(a),z=m.z-1.46*Math.cos(a);
        if(!clear(x,z,.23)) continue;
        Object.assign(player,{x,z,yaw:a+PI,pitch:-.08});
        if(streetTarget()?.person===m) {dirty=true;return shopState();}
      }
      throw Error('No approach for '+id);
    };
    window.checkPaint=()=>{
      basketRide();
      const {color,pBike}=sprint.kit.bike.getObjectByName('cycleFrame').geometry.attributes;
      for(let i=0;i<color.count;i++) if(!pBike.getY(i))
        return new T.Color().fromBufferAttribute(color,i).getHex()===flowers.colors[flowers.dye];
      return false;
    };
    window.padUse=()=>{
      const pad={mapping:'standard',buttons:Array.from({length:17},()=>({pressed:false})),axes:[0,0,0,0]};
      Object.defineProperty(navigator,'getGamepads',{value:()=>[pad],configurable:true});
      pad.buttons[0].pressed=true;gamepad(.02);pad.buttons[0].pressed=false;gamepad(.02);
      return shopState();
    };
  `+end);
  let browser;
  try {
    browser=await chromium.launch();
    const page=await browser.newPage({viewport:{width:800,height:480},hasTouch:true});
    page.setDefaultTimeout(240000);
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
    const capture=async name=>{
      if(!process.argv[3]) return;
      await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
      await page.screenshot({path:path.join(process.argv[3],name+'.png')});
    };
    await page.goto(pathToFileURL(file).href);
    await page.waitForSelector('#loading',{state:'hidden'});
    const colors=await page.evaluate(()=>shopWalk());
    console.log('Available colours',colors);
    assert.ok(colors.length>=2);
    const state=()=>page.evaluate(()=>shopState());
    console.log(await page.evaluate(()=>chooseFlower(0)));
    await capture('inside');
    await page.keyboard.press('e');
    assert.equal((await state()).bunch,colors[0]);
    await page.evaluate(()=>chooseFlower(1));
    assert.equal((await page.evaluate(()=>padUse())).bunch,colors[1]);
    await page.locator('#useObject').tap();
    assert.equal((await state()).bunch,-1);
    await page.locator('#useObject').tap();
    assert.equal((await state()).bunch,colors[1]);
    const ride=await page.evaluate(()=>basketRide());
    assert.ok(ride.riding && ride.basket);
    await capture('ride');
    const parked=await page.evaluate(()=>parkWithFlowers());
    assert.ok(parked.parked && parked.stand);
    await capture('park');
    for(const id of ['toki','rin']) {
      console.log(await page.evaluate(id=>giftVisit(id),id));
      await page.keyboard.press('e');
      assert.match((await state()).action,/Give flowers/);
      if(id==='toki') await page.keyboard.press('Escape');
      else await page.keyboard.press('e');
    }
    const gift=await state();
    console.log(gift);
    assert.ok(gift.artist==='rin' && gift.dye===colors[1] && gift.bunch===-1 && !gift.basket && !gift.stand);
    await capture('thanks');
    await page.reload();
    await page.waitForSelector('#loading',{state:'hidden'});
    assert.equal((await state()).dye,colors[1]);
    const restored=await page.evaluate(()=>checkPaint());
    assert.ok(restored,'restored frame paint');
    await page.evaluate(()=>parkWithFlowers());
    await capture('paint');
    assert.deepEqual(errors,[]);
    console.log('Florist entry, window, swap, return, basket, park, decline, gift and reload passed');
  } finally {
    await browser?.close();
    fs.rmSync(dir,{recursive:true,force:true});
  }
}
main().catch(e=>{console.error(e);process.exitCode=1});
