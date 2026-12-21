// Impact is a local, reversible overlay on the live walk. Static scenery
// remains batched until an object actually moves.
const impact = {
  active:false, tool:1, held:null, removed:new Set(), freed:new Set(), originals:new Map(),
  bodies:[], rockets:[], falls:[], effects:[], stains:[], people:new Map(), props:[],
  swing:0, cooldown:0, combo:0, chain:0, feedback:0, kick:0, time:0, hits:0, wrecks:0,
};
const iv = (x=0,y=0,z=0) => new T.Vector3(x,y,z);
const impactStructure = item => item && (item.structure || /^(Gate|Hall|Museum|Shop|Arch|Pagoda)$/.test(item.name));
function impactMissing(item) {
  if (!impact.removed.size) return false;
  for (let p=item; p; p=p.parent) if (impact.removed.has(p.id)) return true;
  return false;
}
function impactPass(path) {
  return impact.active && (impact.freed.has(path) || impactMissing(path.part));
}
function impactErase(g,start,end) {
  const index=g.index;
  (g.impactBackup ||= []).push([start,index.array.slice(start,end)]);
  index.array.fill(0,start,end);
  index.addUpdateRange(start,end-start);
  index.needsUpdate=true;
}
// New detail batches and reloaded sectors must agree with destroyed walls.
function impactStream(m) {
  const g=m.geometry;
  if (!impact.removed.size || !g.cityParts) return;
  for(const p of g.cityParts) if(impact.removed.has(p.item.id)) impactErase(g,p.start,p.end);
}
function impactChanged(){
  glazing.view=null;
  glazing.revision++;
  shadowX=Infinity;
  samples.x=NaN;
  dirty=true;
}
function impactForget(o, node) {
  if (!impact.originals.has(o)) impact.originals.set(o,node);
  o.taken=true;
  if(node) node.visible=false;
}
function impactRestore(){
  const s=impact;
  scene.traverse(m=>{
    const g=m.geometry;
    if(!g?.impactBackup)return;
    for(const [i,old] of g.impactBackup.reverse()) g.index.array.set(old,i);
    g.index.clearUpdateRanges();
    g.index.needsUpdate=true;
    delete g.impactBackup;
  });
  for(const [o,node] of s.originals) {
    delete o.taken;
    if(node)node.visible=true;
  }
  s.originals.clear(); s.removed.clear(); s.freed.clear();
  for(const a of s.people.keys()) delete a.impactPose;
  s.people.clear();
  if(crowd.ready) crowdLists();
  vehicleStream();
  if(traffic.ready)trafficDraw();
  impactChanged();
}
// A returned body owns its detached geometry. Materials stay with the city.
function impactPiece(m,start,end) {
  const g=m.geometry, index=g.index.array, out=new T.BufferGeometry();
  const verts=[], map=new Map(), indices=[];
  for(let i=start;i<end;i+=3){
    if(index[i]===index[i+1] && index[i+1]===index[i+2])continue;
    for(let j=i;j<i+3;j++){
      const old=index[j];
      if(!map.has(old)){map.set(old,verts.length);verts.push(old)}
      indices.push(map.get(old));
    }
  }
  if(!verts.length)return null;
  for(const [name,a] of Object.entries(g.attributes)){
    if(a.isInstancedBufferAttribute) continue;
    const n=a.itemSize, array=new a.array.constructor(verts.length*n);
    for(let i=0;i<verts.length;i++)for(let j=0;j<n;j++)array[n*i+j]=a.array[verts[i]*n+j];
    out.setAttribute(name,new T.BufferAttribute(array,n,a.normalized));
  }
  out.setIndex(indices);
  if(out.attributes.normal)out.normalizeNormals();
  out.applyMatrix4(m.matrixWorld);
  const piece=new T.Mesh(out,m.material);
  piece.receiveShadow=true;
  piece.userData.impactOwned=true;
  return piece;
}
function impactFree(center,size) {
  // Some kerb plans register a footprint separately from their detailed mesh.
  for(const path of solids.get(hash(center.x,center.z))||[]){
    if(path.part?.structure || path.length!==8) continue;
    const x=(path[0]+path[4])/2,z=(path[1]+path[5])/2;
    if(Math.abs(x-center.x)<Math.min(.48,size.x*.33+.08) &&
       Math.abs(z-center.z)<Math.min(.48,size.z*.33+.08) &&
       Math.hypot(path[4]-path[0],path[5]-path[1])<=Math.hypot(size.x,size.z)+.65)impact.freed.add(path);
  }
}
function impactDetach(hit,whole=false){
  let {item,mesh,index}=hit;
  if(whole) for(let p=item;p;p=p.parent) if(impactStructure(p))item=p;
  if(impactMissing(item))return null;
  const root=new T.Group();
  function separate(m,start,end){
    m.updateWorldMatrix(true,false);
    const piece=impactPiece(m,start,end);
    if(!piece)return;
    root.add(piece);
    impactErase(m.geometry,start,end);
  }
  if(item) {
    scene.traverse(m=>{
      if(!m.geometry?.cityParts || m.userData.setAside || m.parent?.userData.impact || m.parent?.taken)return;
      for(const p of m.geometry.cityParts)if(p.item.id===item.id)separate(m,p.start,p.end);
    });
    impact.removed.add(item.id);
    if(item.name==='Door' && mesh?.parent?.cityDoor)impactForget(mesh.parent,mesh.parent);
  } else {
    // Older, unlabelled geometry still yields material. A closed box
    // detaches all six faces, a plain panel takes its two triangles.
    const g=mesh.geometry, a=g.index.array, p=g.attributes.position;
    const same=(i,j)=>p.getX(a[i])===p.getX(a[j]) && p.getY(a[i])===p.getY(a[j]) && p.getZ(a[i])===p.getZ(a[j]);
    const quad=i=>i>=0 && i+5<a.length && a[i]===a[i+3] && a[i+2]===a[i+4];
    let start=quad(index-3)?index-3:index, end=start+(quad(start)?6:3);
    for(let i=start;i>=start-30 && i>=0;i-=6){
      if(!quad(i)||!quad(i+30)||!same(i,i+19)||!same(i+1,i+6)||!same(i+7,i+12)||
         !same(i+13,i+18)||!same(i+5,i+24)||!same(i,i+35)) continue;
      start=i; end=i+36; break;
    }
    separate(mesh,start,end);
  }
  if(!root.children.length)return null;
  return impactBody(root,item?.name||'Panel',!!impactStructure(item));
}
function impactBody(root,name,structure=false){
  const bounds=new T.Box3().setFromObject(root), size=bounds.getSize(iv()), c=bounds.getCenter(iv());
  const body=new T.Group();
  body.position.copy(c);
  root.position.sub(c);
  body.add(root);
  scene.add(body);
  const span=Math.max(.08,size.x,size.z,size.y);
  if(c.y-size.y*.5<.45)impactFree(c,size);
  impactChanged();
  return {body,name,size,structure,span,r:clamp(span*.36,.075,1.22),v:iv(),spin:iv(),rest:false,age:0};
}
function impactDispose(o){
  const root=o.body||o;
  root.removeFromParent();
  root.traverse(m=>{if(m.userData.impactOwned)m.geometry.dispose();if(m.userData.impactMaterial)m.material.dispose()});
}
// Cache small bounds for long batches. Test actual triangles inside each
// surviving interval, independent of the last shadow/reflection draw range.
const impactA=iv(),impactB=iv(),impactC=iv(),impactPt=iv(),impactLocal=new T.Ray(),impactInv=new T.Matrix4();
function impactStatic(ray,limit){
  let distance=limit, result=null;
  const end=iv(), broad=new T.Box3();
  for(const group of scene.children){
    if(group.cityDoor && group.taken)continue;
    if(!group.isGroup || !group.visible || group===freight.body || group.userData.impact) continue;
    for(const mesh of group.children){
      const g=mesh.geometry;
      if(!g?.cityKey || !g.index || mesh.userData.setAside || groundKeys.includes(g.cityKey) || g.cityKey==='water') continue;
      const sphere=g.boundingSphere;
      if(!sphere)continue;
      mesh.updateWorldMatrix(true,false);
      const local=impactLocal.copy(ray).applyMatrix4(impactInv.copy(mesh.matrixWorld).invert());
      if(sphere.distanceToPoint(local.origin)>distance || !local.intersectsSphere(sphere))continue;
      const p=g.attributes.position,a=g.index.array;
      const parts=g.userData.streetParts || (g.impactParts ||= streetBounds(g));
      broad.makeEmpty().expandByPoint(local.origin).expandByPoint(local.at(distance,end));
      for(const {start,end:stop,bounds} of parts){
        if(!broad.intersectsBox(bounds)||!local.intersectsBox(bounds))continue;
        for(let i=start;i<stop;i+=3){
          if(a[i]===a[i+1])continue;
          impactA.fromBufferAttribute(p,a[i]);
          impactB.fromBufferAttribute(p,a[i+1]);
          impactC.fromBufferAttribute(p,a[i+2]);
          if(!local.intersectTriangle(impactA,impactB,impactC,false,impactPt)) continue;
          const d=local.origin.distanceTo(impactPt);
          if(d>=distance || d<.015)continue;
          distance=d;
          result={distance:d,point:ray.at(d,iv()),mesh,index:i};
        }
      }
    }
  }
  if(result){
    const {mesh,index}=result;
    result.item=mesh.geometry.cityParts?.find(p=>p.start<=index && p.end>index)?.item;
    result.name=result.item?.name||'Panel';
  }
  return result;
}
function impactFleet(fn){
  for(const o of vehicleFleet.placed.values()){
    if(o.taken)continue;
    const model=vehicleFleet.models[o.model];
    fn(o,o.u,o.v,model.len,model.wid,vehicleHeights[model.name]||1.5,model.nearMesh,'Vehicle');
  }
  for(const o of bicycles.placed.values()) if(!o.taken && !o.borrowed)
    fn(o,o.u,o.v,1.84,.52,1.22,bicycles.models[o.variant].near,'Bicycle');
  for(const o of traffic.cars) if(!o.taken) {
    const model=traffic.models[o.m];
    fn(o,o.x,o.z,model.len,model.wid,model.high,model.near,'Vehicle');
  }
}
function impactVehicle(hit){
  const {car:o,source,name}=hit;
  const mat=new T.MeshStandardMaterial({map:source.material.map,vertexColors:true,roughness:.56,metalness:.25});
  const geo=source.geometry.clone();
  const paint=o.tint||[.55,.12,.07];
  const colors=geo.attributes.color;
  if(colors)for(let i=0;i<colors.count;i++) if(colors.getX(i)>.94 && colors.getY(i)>.94)colors.setXYZ(i,...paint);
  const model=new T.Mesh(geo,mat);
  model.userData.impactOwned=model.userData.impactMaterial=true;
  if(o.matrix)model.applyMatrix4(new T.Matrix4().fromArray(o.matrix));
  else {model.position.set(o.x,-.012,o.z);model.rotation.y=-Math.atan2(o.hz,o.hx)}
  impactForget(o,null);
  if(o.matrix)vehicleStream();else trafficDraw();
  return impactBody(model,name);
}
function impactTargets(){
  const list=[];
  for(const o of looseItems) if(!o.taken)list.push({o,node:o.can,name:o.box?'Carton':'Can'});
  for(const o of samples.nearby) if(!o.taken && o.mesh)list.push({o,node:o.mesh,name:samples.names[o.style]});
  if(freight.visible && !freight.taken)list.push({o:freight,node:freight.body,name:'Cart'});
  for(const t of windTunes)if(!impactMissing(t.part))for(const bell of t.bells) if(!bell.taken)list.push({o:bell,node:bell,name:'Wind chime'});
  const tin=teaTrip.item;
  if(tin?.can.visible && !tin.taken)list.push({o:tin,node:tin.can,name:'Tea tin'});
  return list;
}
function impactDynamic(ray,limit,pad=0,skip=null){
  let hit=null, distance=limit;
  const p=iv(), bounds=new T.Box3(), local=new T.Ray(), inverse=new T.Matrix4();
  function test(r,entry){
    if(!r.intersectBox(bounds,p))return;
    const d=r.origin.distanceTo(p);
    if(d>=distance)return;
    distance=d;hit={...entry,distance:d,point:ray.at(d,iv())};
  }
  for(const m of crowd.drawMembers||[]){
    if(!m.on||m.kind==='child'||m.data[0]<1.45)continue;
    const pose=m.impactPose, x=pose?.x??m.x,z=pose?.z??m.z,y=pose?.y??m.y??0;
    const r=.27+pad, height=m.data[0]*(m.pose===3?.75:1);
    if(Math.abs(x-ray.origin.x)>distance+r+2 || Math.abs(z-ray.origin.z)>distance+r+2)continue;
    bounds.min.set(x-r,y,z-r);bounds.max.set(x+r,y+height+.07+pad,z+r);
    if(pose?.angle>.6){
      bounds.max.y=y+.52+pad;
      bounds.expandByPoint(iv(x-height*Math.sin(pose.h),y,z+height*Math.cos(pose.h))).expandByScalar(.12);
    }
    test(ray,{person:m,name:'Pedestrian'});
  }
  for(const b of impact.bodies){
    if(b===skip || b===impact.held || !b.body.visible)continue;
    bounds.setFromObject(b.body).expandByScalar(pad+.04);
    test(ray,{body:b,name:b.name});
  }
  for(const entry of impactTargets()){
    if(!entry.node.visible)continue;
    bounds.setFromObject(entry.node).expandByScalar(pad+.055);
    test(ray,entry);
  }
  impactFleet((o,x,z,l,w,h,source,name)=>{
    if(Math.abs(x-ray.origin.x)>distance+l || Math.abs(z-ray.origin.z)>distance+l)return;
    if(o.matrix)inverse.fromArray(o.matrix);
    else inverse.makeRotationY(-Math.atan2(o.hz,o.hx)).setPosition(x,0,z);
    local.copy(ray).applyMatrix4(inverse.invert());
    bounds.min.set(-l*.5,0,-w*.5);bounds.max.set(l*.5,h,w*.5);
    bounds.expandByScalar(pad);
    test(local,{car:o,source,name});
  });
  return hit;
}
function impactRay(origin,direction,distance,pad=0,skip=null) {
  const ray=new T.Ray(origin,direction);
  const moving=impactDynamic(ray,distance,pad,skip);
  const wall=impactStatic(ray,moving?.distance??distance);
  return wall||moving;
}
function impactLift(hit,whole=false){
  if(!hit||hit.person)return null;
  let b;
  if(hit.body) return hit.body;
  if(hit.mesh||hit.item)b=impactDetach(hit,whole);
  else if(hit.car)b=impactVehicle(hit);
  else {
    const copy=hit.node.clone();
    copy.traverse(m=>{
      if(typeof contactInk!=='undefined' && m.material===contactInk)m.visible=false;
      if(m.geometry?.cityKey){
        m.geometry=m.geometry.clone();
        m.geometry.normalizeNormals();
        m.userData.impactOwned=true;
      }
    });
    impactForget(hit.o,hit.o.mesh?null:hit.node);
    hit.node.visible=false;
    b=impactBody(copy,hit.name);
  }
  if(b) {
    b.body.userData.impact=true;
    impact.bodies.push(b);
  }
  return b;
}
