// Five-metre shop bays in the same frame as stall() and teaStall().
// Use the existing wood, tile and metal batches. The drain and hardware
// occupy the posts, never the accessible opening between them.
function nakamiseHardware(side, bay) {
  const tea=side<0 && bay===9;
  const rnd=random((side+3)*1231+bay*17);
  const aged=[0x625044,0x425557,0x625a51,0x52655b][Math.floor(rnd()*4)];
  const iron=0x393938, lip=0xb9a785, post=tea?.15:0;
  // A folded copper channel with a dark mouth and a turned drip edge.
  box(0,3.273,1.486,5,.118,.125,aged);
  box(0,3.384,1.546,5,.027,.026,lip);
  box(0,3.283,1.558,5,.016,.014,iron);
  for(const x of [-2.28,-.78,.78,2.28]) {
    box(x,3.241,1.393,.04,.038,.35,iron);
    box(x,3.246,1.556,.04,.132,.025,iron);
  }
  for(const s of [-1,1]) {
    const x=s*2.35;
    // Shoe, bottom band and top bracket of the timber uprights.
    box(x,.013,post,.195,.205,.222,iron);
    box(x,.209,post,.2,.028,.228,aged);
    box(x,2.787,post,.2,.133,.24,aged);
    strut([x,2.84,post+.08],[x,3.144,.83],.075,aged);
    box(s*2.246,3.522,1.287,.086,.154,.156,iron);
    // Each board bears on a bracket, with brass fixings at the corners.
    for(const y of [3.728,4.685]) box(s*2.214,y,1.277,.038,.035,.019,lip);
  }
  if(!tea) {
    // Roller shutter housing and guides above each existing display.
    box(0,2.712,-.16,4.62,.324,.33,aged);
    box(0,2.679,-.053,4.57,.042,.182,iron);
    for(const s of [-1,1]) {
      box(2.226*s,.938,-.05,.066,1.77,.086,iron);
      box(2.22*s,.941,-.001,.016,1.74,.015,lip);
    }
  }
  // Every other bay collects the water from a pair of roofs. Offset
  // the shoe over a short slotted grate set flush in the stone paving.
  if((bay+(side>0?1:0))%2===0 || tea) {
    const x=2.35,z=post+.163;
    strut([x,3.267,1.476],[x,3.012,z],.082,aged);
    pole(x,.128,z,.045,2.9,aged,9);
    for(const y of [.23,.92,2.28,2.91]) {
      pole(x,y,z,.055,.044,iron,9);
      box(x,y,post+.117,.066,.034,.061,iron);
    }
    pole(x,.116,z,.055,.10,aged,9,.051);
    box(x,.023,z+.073,.255,.016,.285,iron);
    for(let i=-3;i<=3;i++) box(x+i*.034,.039,z+.073,.016,.005,.256,aged);
  }
  // The service box sits against the blind back of the left upright.
  if(rnd()<.55 || tea) {
    const x=-2.35,z=post+.148;
    box(x,1.22,z,.168,.31,.105,iron);
    box(x,1.23,z+.055,.151,.289,.021,0x999388);
    for(let j=0;j<4;j++) box(x,1.265+j*.018,z+.068,.09,.007,.008,iron);
    box(x,1.413,z+.068,.104,.049,.008,0xeee4c2);
    pole(x,1.525,post+.113,.014,1.264,aged,6);
  }
  if(tea) {
    // Edge caps, toe recess, slatted cabinet and packet seals.
    box(-.877,.082,-1.6,.033,.798,2.184,0x37201a);
    for(let i=0;i<24;i++) box(-.846,.099,-2.635+i*.09,.033,.77,.046,i%3?0x75452c:0x845237);
    for(const y of [.073,.837]) box(-.847,y,-1.6,.04,.054,2.18,0x573321);
    for(let j=0;j<3;j++) for(let n=0;n<7;n++) {
      const x=-1.4+n*.4,y=.8+j*.62,h=.28+((n+j)%3)*.04;
      box(x,y+h-.026,-3.554,.244,.019,.024,aged);
      wall(x,y+.058,-3.556,.099,.148,0xfff2ce,'signvお茶');
    }
    for(const s of [-1,1]) {
      box(1.1*s,.044,-.26,.16,.22,.16,aged);
      box(1.1*s,2.254,-.26,.191,.145,.2,0x583425);
    }
  }
}

// World metres to the same bay frame as the built stalls. Shade also
// controls the acoustic transition from street to room.
function marketSite(x,z) {
  const dx=x+24.3,dz=z+52;
  const along=dx*.0759269-dz*.9971134;
  const bay=Math.floor((along-13.5)/5);
  const across=dx*.9971134+dz*.0759269;
  if(bay<0 || bay>=50 || [12,13,25,26,34,35,39,40].includes(bay) || Math.abs(across)>7.88) return null;
  return {bay,side:Math.sign(across),u:(along-16-5*bay)*-Math.sign(across),depth:Math.abs(across)-3.86};
}
function marketShade(x,z) {
  const p=marketSite(x,z);
  return p ? T.MathUtils.smoothstep(p.depth,-.96,1.29) : 0;
}
