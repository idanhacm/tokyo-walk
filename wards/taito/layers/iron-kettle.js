// The cast-iron kettle on the west tea stall's tasting counter (bay 9, see
// tea-stall.js), modelled so it reads as a kettle before its note is opened:
// a rounded body, an inset lid with a knob, an arched bail handle on two lugs
// and a short open spout. Original, unbranded geometry in the stall's batch.
// (x, z) is the kettle centre in the stall frame and y the counter surface.
function ironKettle(...args) {
  return cityPart('Kettle', () => drawIronKettle(...args));
}
function drawIronKettle(x, y, z) {
  const iron = 0x494749,
    rim = 0x96836a, // lid rim and spout lip catch a little more light
    bail = 0x68605b;
  // Tube along a polyline with a round cross-section of `sides` faces.
  function tube(points, radius, tint, sides = 6) {
    for (let i = 0; i < points.length - 1; i++) {
      const [ax, ay, az] = points[i],
        [bx, by, bz] = points[i + 1];
      let dx = bx - ax,
        dy = by - ay,
        dz = bz - az;
      const len = Math.hypot(dx, dy, dz);
      (dx /= len), (dy /= len), (dz /= len);
      // Two axes perpendicular to the segment.
      let ux = -dz,
        uy = 0,
        uz = dx;
      if (Math.hypot(ux, uz) < 1e-6) (ux = 1), (uz = 0);
      const ul = Math.hypot(ux, uy, uz);
      (ux /= ul), (uy /= ul), (uz /= ul);
      const vx = dy * uz - dz * uy,
        vy = dz * ux - dx * uz,
        vz = dx * uy - dy * ux;
      const ring = (cx, cy, cz, k, r) => {
        const a = (k * 2 * PI) / sides,
          c = Math.cos(a) * r,
          s = Math.sin(a) * r;
        return pos(cx + ux * c + vx * s, cy + uy * c + vy * s, cz + uz * c + vz * s);
      };
      const r0 = Array.isArray(radius) ? radius[i] : radius,
        r1 = Array.isArray(radius) ? radius[i + 1] : radius;
      for (let k = 0; k < sides; k++)
        quad(ring(ax, ay, az, k, r0), ring(ax, ay, az, k + 1, r0), ring(bx, by, bz, k + 1, r1), ring(bx, by, bz, k, r1), tint);
    }
  }
  // Body: a squat, rounded iron pot built from stacked tapered rings.
  const profile = [
    [0, 0.085],
    [0.012, 0.112],
    [0.035, 0.13],
    [0.065, 0.134],
    [0.095, 0.126],
    [0.118, 0.105],
    [0.132, 0.078],
  ];
  for (let i = 0; i < profile.length - 1; i++) {
    const [h0, r0] = profile[i],
      [h1, r1] = profile[i + 1];
    pole(x, y + h0, z, r0, h1 - h0, iron, 16, r1);
  }
  // Inset lid: a lighter rim ring, a shallow dome and a small knob.
  pole(x, y + 0.132, z, 0.078, 0.008, rim, 16, 0.074);
  pole(x, y + 0.14, z, 0.066, 0.012, iron, 16, 0.04);
  pole(x, y + 0.152, z, 0.012, 0.004, rim, 8, 0.012);
  pole(x, y + 0.156, z, 0.012, 0.016, rim, 8, 0.016);
  pole(x, y + 0.172, z, 0.018, 0.008, rim, 8, 0.006);
  // Bail handle: an arch across the lid in the x = const plane, on two lugs.
  const arch = [];
  for (let i = 0; i <= 10; i++) {
    const a = (i / 10) * PI;
    arch.push([x, y + 0.12 + Math.sin(a) * 0.1, z - Math.cos(a) * 0.118]);
  }
  tube(arch, 0.007, bail);
  for (const s of [-1, 1]) box(x, y + 0.1, z + s * 0.117, 0.022, 0.03, 0.016, iron);
  // Short spout on the +x side, tilted up, with a lighter open lip.
  tube(
    [
      [x + 0.115, y + 0.05, z],
      [x + 0.15, y + 0.07, z],
      [x + 0.178, y + 0.098, z],
    ],
    [0.026, 0.019, 0.015],
    iron,
  );
  tube(
    [
      [x + 0.178, y + 0.098, z],
      [x + 0.183, y + 0.104, z],
    ],
    0.016,
    rim,
  );
  pole(x + 0.183, y + 0.1, z, 0.008, 0.004, 0x0d0c0b, 6); // dark opening
}

// Tasting counter. A braided trivet supports the iron body and a folded
// indigo cloth catches drips from the yunomi. Keep the parcel tray clear.
function tastingSet(...args) {
  return cityPart('Tea set', () => drawTastingSet(...args));
}
function drawTastingSet(x,z) {
  const ink=0x304863, whiteGlaze=0xe3e6ce;
  floor(x,.961,z,1.42,2.26,0xe4ccb0,'joinery',1.78);
  box(x,.963,z,.81,.006,.98,ink);
  for(const s of [-1,1]) for(const d of [.433,.454])
    box(x,.969,z+d*s,.81,.001,.006,0xc7c3a2);
  for(let i=-7;i<=7;i++) for(const s of [-1,1])
    at(x+i*.051,z+.403*s,.785,()=>box(0,.969,0,.018,.001,.018,0xd6cfaa));
  pole(x,.97,z,.183,.013,0x956840,32);
  for(let j=0;j<7;j++) pole(x,.983+j*.00065,z,.18-j*.012,.00065,j%2?0xc2996b:0xe6c188,32);
  // Offset the spout from the normal viewing axis so its profile is visible.
  at(x,z,-1.11,()=>ironKettle(0,.988,0));
  for(const side of [-1,1]){
    const u=x+(side===1?.18:.055),v=z+.322*side;
    pole(u,.97,v,.085,.006,0x7c4927,20,.093);
    pole(u,.976,v,.032,.016,whiteGlaze,16,.037);
    pole(u,.992,v,.037,.053,whiteGlaze,16,.049);
    pole(u,1.045,v,.049,.006,ink,16,.05);
    pole(u,1.051,v,.05,.009,whiteGlaze,16);
    pole(u,1.06,v,.043,.0006,0x9a9b36,16);
    pole(u-.015,1.0608,v-.019,.004,.0003,0xf1f2cd,8);
  }
  const [sx,sz]=world(x+.081,z-.163);
  kettleSteam(sx,sz);
}
// One translucent, depth-tested wisp. Life time freezes with the street.
// The base is anchored at the physical lip, outside the handle.
function kettleSteam(x,z) {
  const mat=new T.ShaderMaterial({
    uniforms:{t:lifeTime},
    vertexShader:`
      varying vec2 coord;
      void main(){
        coord=uv;
        vec4 p=modelViewMatrix*vec4(0.,0.,0.,1.);
        p.x+=position.x;
        p.xyz+=mat3(viewMatrix)*vec3(0.,position.y,0.);
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader:`
      uniform float t;
      varying vec2 coord;
      void main(){
        float y=coord.y, x=coord.x-.5;
        float a=0.;
        for(int n=0;n<3;n++){
          float i=float(n), phase=11.*y-1.8*t+i*1.7;
          float u=x-y*(.066*sin(phase)+.115*sin(3.*y+t*.47+i*.4));
          float w=.014+y*(.07+i*.02);
          a+=exp(-u*u/(w*w))*(.059+.028*sin(phase));
        }
        gl_FragColor=vec4(.98,.94,.86,a*smoothstep(0.,.085,y)*(1.-smoothstep(.1,.92,y)));
        #include <colorspace_fragment>
      }`,
    transparent:true,depthWrite:false,side:T.DoubleSide,
  });
  mat.forceSinglePass=true;
  const mist=new T.Mesh(new T.PlaneGeometry(.47,.49).translate(0,.245,0),mat);
  mist.position.set(x,1.093,z);
  mist.name='Kettle steam';
  mist.geometry.boundingSphere=new T.Sphere(new T.Vector3(0,.245,0),.36);
  scene.add(mist);
}
