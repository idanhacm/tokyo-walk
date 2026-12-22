// node tests/ramen/dinner.cjs index.html [capture prefix]
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
async function main(){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'ramen-')),file=path.join(dir,'walk.html');
 const raw=fs.readFileSync(process.argv[2]||'index.html','utf8'),end='</script></body></html>';
 assert.ok(raw.endsWith(end));
 fs.writeFileSync(file,raw.slice(0,-end.length)+`
 window.bowlState=()=>{
   const a=ramen.active,t=streetTarget();
   return {room:a?.o.key,near:ramen.shops.size,order:a?.order,wants:a?.wants,stage:a?.stage,
     act:t?.act,dish:t?.dish,action:t?.action,visible:a?.kit?.root.visible,egg:a?.kit?.egg.visible,
     mask:ramen.mask,known:a?.remembered,ticket:!!ramen.ticket?.visible,pos:[player.x,player.z],name:document.querySelector('h1').textContent};
 };
 window.shopEnter=()=>{
   look.life=false;setLight(0);$('ramenMap').click();
   keys.add('KeyW');for(let k=0;k<8;k++)step(.115);keys.clear();
   ramenStep(.06);
   return bowlState();
 };
 window.bowlTest=(act,dish=0)=>{
   const a=ramen.active,{o}=a;
   const p=act==='ticket'?o.panel:act==='order'?o.cook:act==='eat'?o.bar:o.guest;
   const h=act==='ticket'?(dish?1.01:1.34):act==='eat'?1.046:act==='order'?1.42:1.35;
   // Find a clear approach on a 16 cm grid, then walk every edge
   // through the same collision code as normal forward input.
   const route=[{x:player.x,z:player.z,i:0,j:0}],seen=new Set(['0,0']);
   let best=Infinity,goal;
   for(const n of route){
     const d=Math.hypot(p.x-n.x,p.z-n.z),[u,v]=relativeTo(p,n.x,n.z);
     const [bx,bz]=relativeTo(o.bar,n.x,n.z);
     const cost=Math.abs(d-(act==='ticket'?.94:act==='order'?1.83:1.14))+Math.abs(u)*.55;
     if(v>.5 && cost<best && (act==='ticket'||bz>.48)){best=cost;goal=n}
     for(const [di,dj] of [[1,0],[-1,0],[0,1],[0,-1]]){
       const i=n.i+di,j=n.j+dj,k=i+','+j;
       if(seen.has(k))continue;
       seen.add(k);
       const x=player.x+i*.16,z=player.z+j*.16;
       if(ramenAt(x,z)===o && clear(x,z,.235))route.push({i,j,x,z,from:n});
     }
   }
   if(!goal)throw Error('No route to '+act);
   const path=[];
   for(let n=goal;n.from;n=n.from)path.push(n);
   keys.add('KeyW');
   for(const n of path.reverse()){
     player.yaw=Math.atan2(n.x-player.x,player.z-n.z);
     step(Math.hypot(n.x-player.x,n.z-player.z)/2.64);
   }
   keys.clear();
   player.yaw=Math.atan2(p.x-player.x,player.z-p.z);
   player.pitch=Math.atan2(h-1.664,Math.hypot(p.x-player.x,p.z-player.z));
   ramenStep(.075);dirty=true;
   return bowlState();
 };
 window.shopFrames=async()=>{
   const saved=shopViewLimit,a=ramen.active,o=a.o,result=[];
   player.yaw=Math.atan2(o.at.s,o.at.c);
   player.pitch=-.16;
   placeCamera();
   const f=camera.far,limit=saved(camera);
   if(!limit)throw Error('Rear wall does not occlude city');
   try{
     for(const inside of [false,true]){
       shopViewLimit=inside?saved:()=>0;
       const times=[];
       for(let i=0;i<6;i++){
         dirty=true;
         await new Promise(requestAnimationFrame);
         times.push(performance.now());
       }
       if(camera.far!==f)throw Error('Leaked clip distance');
       result.push({inside,calls:renderer.info.render.calls,triangles:renderer.info.render.triangles,
         ms:times.slice(1).map((t,i)=>Math.round(t-times[i]))});
     }
     player.yaw+=PI;
     placeCamera();
     if(saved(camera))throw Error('Street clipped through front window');
     return result;
   }finally{shopViewLimit=saved}
 };
 window.bowlWait=()=>{for(let k=0;k<13;k++)ramenStep(.18);return bowlState()};
 window.bowlPad=()=>{
   const pad={mapping:'standard',buttons:Array.from({length:17},()=>({pressed:false})),axes:[0,0,0,0]};
   Object.defineProperty(navigator,'getGamepads',{value:()=>[pad],configurable:true});
   pad.buttons[0].pressed=true;gamepad(.02);pad.buttons[0].pressed=false;gamepad(.02);
 };
 `+end);
 let browser;
 try{
   browser=await chromium.launch();
   const page=await browser.newPage({viewport:{width:830,height:500},hasTouch:true});
   page.setDefaultTimeout(240000);
   const errors=[];
   page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
   page.on('console',m=>{if(m.type()==='error'){errors.push(m.text());console.error(m.text().slice(-450))}});
   const read=()=>page.evaluate(()=>bowlState());
   const capture=async name=>{
     if(!process.argv[3])return;
     await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
     await page.screenshot({path:process.argv[3]+'-'+name+'.png'});
   };
   const aim=async (act,dish=0)=>{
     const s=await page.evaluate(([action,d])=>bowlTest(action,d),[act,dish]);
     console.log(act,s.action,s.room,s.mask,s.stage);
     assert.equal(s.act,act,JSON.stringify(s));
     if(act==='ticket')assert.equal(s.dish,dish);
   };
   const enter=async()=>{
     await page.waitForSelector('#loading',{state:'hidden'});
     const start=await page.evaluate(()=>shopEnter());
     console.log(start);
     assert.ok(start.room && start.near>1);
     return start;
   };
   await page.goto(pathToFileURL(file).href);
   const start=await enter();
   const key=()=>page.keyboard.press('e');
   const wait=()=>page.evaluate(()=>bowlWait());
   if(process.argv[3])console.log('Interior render',await page.evaluate(()=>shopFrames()));
   await aim('ask');await key();
   await aim('ticket');await capture('ticket');
   await key();assert.equal((await read()).order,0);assert.ok((await read()).ticket);
   await key();assert.equal((await read()).order,-1);assert.ok(!(await read()).ticket);
   for(const [i,dish] of [0,1,start.wants].entries()){
     await aim('ticket',dish);await key();
     await aim('order');await page.evaluate(()=>bowlPad());
     const ready=await wait();
     assert.ok(ready.visible && !ready.ticket && ready.stage==='ready');
     await aim(i<2?'eat':'share');
     if(i===0)await capture('bowl');
     if(i===2)await capture('guest');
     await page.locator('#useObject').tap();
     const result=await wait();
     assert.equal(result.mask,[1,3,7][i]);
     assert.equal(result.stage,'choose');
   }
   await page.reload();
   const back=await enter();
   assert.equal(back.mask,7);assert.equal(back.known,true);
   await aim('ticket',1);await key();await aim('order');await key();
   assert.ok((await wait()).egg);
   await aim('eat');await capture('regular');
   await page.keyboard.press('r');
   await wait();
   assert.ok(!(await read()).room);
   assert.deepEqual(errors,[]);
   console.log('Walk-in ramen, two tickets, cancellation, counter, diner, loyalty egg and travel passed');
 }finally{
   await browser?.close();
   fs.rmSync(dir,{recursive:true,force:true});
 }
}
main().catch(e=>{console.error(e);process.exitCode=1});
