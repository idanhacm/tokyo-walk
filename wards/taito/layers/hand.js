// A right-handed grip on the 66 mm can. The four fingers curl away from
// the eye. A separate wrist joint keeps the cuff on the forearm while
// the can tilts. Coordinates in the grip are millimetres.
function drinkGrip() {
  const hand = new T.Group(), sleeve = new T.Group();
  const leather = new T.MeshStandardMaterial({ color: 0x332b29, roughness: .53 });
  const welt = new T.MeshStandardMaterial({ color: 0x564941, roughness: .69 });
  const coat = new T.MeshStandardMaterial({ color: 0x273443, roughness: .8 });
  const knit = new T.MeshStandardMaterial({ color: 0x22232a, roughness: .94 });
  // Fine leather grain and textile ribs stay fixed in object space.
  for (const m of [leather, coat, knit]) {
    const textile = m !== leather;
    m.customProgramCacheKey = () => 'palm-' + textile;
    m.onBeforeCompile = (s) => {
      s.vertexShader = 'varying vec3 gripP;\n' + s.vertexShader.replace(
        '#include <begin_vertex>', '#include <begin_vertex>\n gripP=position*1000.;');
      s.fragmentShader = 'varying vec3 gripP;\n' + s.fragmentShader.replace(
        '#include <color_fragment>', `#include <color_fragment>
        vec3 grain=fract(floor(gripP*2.8)*vec3(.1031,.11369,.13787));
        grain+=dot(grain,grain.yzx+19.19);
        float fibre=fract((grain.x+grain.y)*grain.z);
        diffuseColor.rgb*=.84+fibre*.32;
        ${textile ? 'diffuseColor.rgb*=.91+.09*cos(gripP.x*4.6+gripP.z*4.1);' : ''}`);
    };
  }
  function mesh(parent, geo, mat) {
    const obj = new T.Mesh(geo, mat);
    obj.receiveShadow = true;
    parent.add(obj);
    return obj;
  }
  // Sweep each joint with its own radius, narrowing slightly at flexures.
  function arc(points, mat, sides = 14) {
    const path = new T.CatmullRomCurve3(points.map(([x,y,z]) => new T.Vector3(x,y,z)), false, 'catmullrom', .41);
    const n = 5 * (points.length - 1), g = new T.TubeGeometry(path, n, 1, sides);
    const pos = g.attributes.position;
    for (let i=0; i<=n; i++) {
      const t = path.getUtoTmapping(i/n), u=t*(points.length-1), j=Math.min(points.length-2, Math.floor(u));
      const r=T.MathUtils.lerp(points[j][3],points[j+1][3],u-j), center=path.getPoint(t);
      for (let k=0; k<=sides; k++) {
        const idx=i*(sides+1)+k;
        const p=new T.Vector3().fromBufferAttribute(pos,idx).sub(center).multiplyScalar(r).add(center);
        pos.setXYZ(idx,p.x*.001,p.y*.001,p.z*.001);
      }
    }
    g.computeVertexNormals();
    mesh(hand,g,mat);
  }
  // Palm, thenar pad and the back of the glove.
  function pad(p, r, tilt) {
    const geo = new T.SphereGeometry(1,32,20);
    geo.scale(...r.map(n=>n*.001));
    geo.rotateX(tilt);
    geo.translate(...p.map(n=>n*.001));
    mesh(hand,geo,leather);
  }
  pad([49,-10,1],[18,47,32],-.29);
  pad([53,-28,24],[22,34,28],-.75);
  for (let i=0; i<4; i++) {
    const y=22-19*i, r=[10.3,10.8,10,8.7][i], tip=[3,10,6,-5][i];
    const points=[[50,y-4,0,11],[39,y,-21,r+1],[23,y+1,-37,r],[4,y,-44,r-.5],
      [-16,y-1,-39,r],[-33,y-2,-27,r-.6],[-41,y-2,-13,r-1],[-40,y-1,tip,r-.5],
      [-39,y,tip+5,r*.74],[-37,y,tip+9,.1]];
    arc(points,leather);
    arc(points.slice(4,9).map(([x,b,z])=>[x-2,b+r*.84,z,.48]),welt,6);
  }
  arc([[54,-31,21,19],[47,-16,34,16],[38,1,34,13.6],[32,15,33,12.6],
    [25,25,36,11.5],[21,30,38,10.3],[16,33,39,7.8],[12,35,39,.2]],leather,20);
  arc([[54,-27,39,.65],[47,-14,47,.62],[37,3,47,.62],[32,15,45,.62],
    [25,25,47,.55],[21,30,48,.48],[16,33,46,.1]],welt,8);
  // Ribbed cuff and a gathered coat sleeve. Local +Y runs toward the elbow.
  function turn(profile,mat) {
    mesh(sleeve,new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r*.001,y*.001)),48),mat);
  }
  turn([[2,-29],[23,-25],[33,-14],[34,0],[35,23],[36,33]],leather);
  turn([[32,0],[37,2],[38,6],[36,9],[37,12],[38,29],[34,36]],knit);
  turn([[35,21],[45,22],[49,29],[48,36],[52,48],[50,58],[57,64],[61,88],
    [58,93],[64,111],[66,160],[75,310],[80,520]],coat);
  turn([[48,31],[49,32],[49,33],[48,34]],welt);
  hand.visible = sleeve.visible = false;
  scene.add(hand,sleeve);
  return { hand,sleeve,materials:[leather,welt,coat,knit] };
}
function holdDrink(d, lift) {
  const { can, grip } = d, { hand, sleeve } = grip;
  hand.visible = sleeve.visible = true;
  // Enter from the right of the tray and close around the can.
  const reach = 1 - T.MathUtils.smoothstep(lift, 0, .22);
  hand.position.set(.10*reach, -.04*reach, .07*reach).applyQuaternion(can.quaternion).add(can.position);
  hand.quaternion.copy(can.quaternion);
  sleeve.position.set(.061,-.041,.035).applyQuaternion(hand.quaternion).add(hand.position);
  const axis = new T.Vector3(.28,-.29,-.085).applyQuaternion(camera.quaternion)
    .add(camera.position).sub(sleeve.position).normalize();
  sleeve.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),axis);
}
function releaseDrink(grip) {
  for (const obj of [grip.hand, grip.sleeve]) {
    scene.remove(obj);
    for (const m of obj.children) m.geometry.dispose();
  }
  for (const m of grip.materials) m.dispose();
}
