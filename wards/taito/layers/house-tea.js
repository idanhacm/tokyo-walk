// The cups and vase are in the same frame as the furniture. The host
// remembers their own flowers, not the route taken to get them.
const houseTea={route:null,shown:new Map(),cache:[]};
function teaAtHome(o) {
  if(o.tea) return o.tea;
  const state=o.tea={cup:-1,color:-1};
  try {
    const v=JSON.parse(localStorage.getItem('tokyo-walk:taito:vase:'+o.key));
    if(Number.isInteger(v?.print) && v.print>=0 && v.print<3) state.print=v.print;
    if(v?.cup===0 || v?.cup===1) state.cup=v.cup;
    if(Number.isInteger(v?.color) && v.color>=0 && v.color<8) state.color=v.color;
  } catch {}
  return state;
}
function saveHomeTea(o) {
  try { localStorage.setItem('tokyo-walk:taito:vase:'+o.key,JSON.stringify(o.tea)); } catch {}
  dirty=true;
}
function houseTeaGuide() {
  const r=houseTea.route;
  if(!r) return null;
  if(flowers.bunch>=0)return r.back;
  const cup=r.o.tea.cup;
  r.out[0]=cup===0?'Pink, white or violet':cup===1?'Red, orange or yellow':'Any bouquet';
  return r.out;
}
function hostLikes(cup,color) {
  return color===7 || (cup===0?[1,4,5]:[0,2,3,6]).includes(color);
}
function houseTeaTarget(o) {
  if(player.pitch>-.26 || o.alarm>0 || o.returning || impactMissing(o.path.part)) return;
  const [u,v]=relativeTo(o,player.x,player.z);
  if(v>-.15 || v<-o.d || Math.abs(u)>o.width/2) return;
  const fx=Math.sin(player.yaw),fz=-Math.cos(player.yaw);
  let best=Infinity,target;
  for(const i of [0,1,2]) {
    const vase=i===2;
    const [x,z]=homePoint(o,vase?-1.1:-1.3+i*.4,-o.d+(vase?1.69:2.0));
    const dx=x-player.x,dz=z-player.z,d=dx*fx+dz*fz;
    if(d<=.04 || d>2.15)continue;
    // Intersect the gaze with the height of each item. Vertical tolerance
    // in screen space alone makes adjacent cups indistinguishable up close.
    const t=(1.664-(vase ? .61:.49))/-Math.tan(player.pitch);
    const error=Math.hypot(dx-fx*t,dz-fz*t);
    if(error>=best || error>(vase ? .21:.19))continue;
    best=error;
    const action=!vase?(i?'Share hōjicha':'Share sencha'):
      flowers.bunch>=0?'Give '+flowers.names[flowers.bunch]:
      houseTea.route?.o===o?'End flower walk':'Find flowers';
    target={kind:'houseTea',o,i,action};
  }
  return target;
}
function shareHomeTea(o,i) {
  const tea=teaAtHome(o);
  if(i===2 && flowers.bunch<0) {
    if(houseTea.route?.o===o) {
      houseTea.route=null;
      hint('Flower walk ended');
    } else {
      const stop=stops.find(s=>s[0]==='Asakusa Florist');
      if(!stop)return;
      houseTea.route={o,out:['Florist','Florist',stop[2],stop[3]],back:['Bring flowers home',o.name,...homePoint(o,0,.6)]};
      hint(guide?'Asakusa Florist · Your current guide has priority':'Follow the orange mark · Choose a bunch inside');
    }
    dirty=true;
    return;
  }
  o.gift=i===2;
  o.hello=4;
  if(i<2) {
    tea.cup=i;
    streetSound('teacup',-.14,.76,i ? .92:1.12);
    streetSound('teacup',.16,.55,i?1.12:.92,.31);
    hint(i?'Roasted tea! I’d put sunset colours in the vase.':'Sencha! I love pink, white or violet blooms.');
  } else {
    tea.color=flowers.bunch;
    flowers.bunch=-1;
    flowerSave();
    if(houseTea.route?.o===o)houseTea.route=null;
    streetSound('cloth',0,1.2);
    streetSound('teacup',0,.54,.76,.22);
    hint(tea.cup<0?'Lovely! Choose a cup and stay for tea.':hostLikes(tea.cup,tea.color)?
      (tea.cup?'Just like the sunset over the river!':'My spring colours! You remembered.') :
      'A surprise! They brighten up the whole room.');
  }
  saveHomeTea(o);
  soundAt('voice',o.m,.78,1,.42);
}
// Only occupied vases near the player add a draw. Reuse one mesh per
// colour as a template. Sector travel detaches instances, not resources.
function homeBlooms() {
  const {shown,cache}=houseTea;
  for(const [o,mesh] of shown) {
    if(!homes.near.includes(o) || o.tea.color!==mesh.userData.color || impactMissing(o.path.part)) {
      scene.remove(mesh);
      shown.delete(o);
    }
  }
  for(const o of homes.near) {
    if(shown.has(o) || !o.tea || o.tea.color<0 || impactMissing(o.path.part))continue;
    const color=o.tea.color;
    const model=cache[color]??=flowerMesh(color,true);
    const mesh=model.clone();
    mesh.userData.color=color;
    placeAt(o,mesh,-1.1,.54-.81,-o.d+1.69);
    shown.set(o,mesh);
    scene.add(mesh);
  }
}
