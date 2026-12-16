// Cast. Each outfit is tailored once, then shared across the street and repeat matches.
// Model space in metres, Y up, forward +Z. Downstage right is the wearer's left.
const HERO_LOOKS = {
  mealdeal: { skin: 0xf2c9a7, top: 0x242839, bottom: 0x394055, shoes: 0xf3f3f3, hat: 'hood', hatColor: 0x242839, hair: 0x753b23, bag: 0xb9f227, stripe: 0xb9f227 },
  pullup: { skin: 0x8d5a3b, top: 0xf16525, bottom: 0x1b1c20, shoes: 0xffffff, hat: 'capback', hatColor: 0x1b1c20, bulk: true, chain: true, phones: true, stripe: 0xb9f227 },
  arry: { skin: 0xe8b796, top: 0x91522c, bottom: 0x2b2b33, shoes: 0x4a2f1c, hat: 'flat', hatColor: 0x6b5a48, bulk: true, coat: 0x91522c, collar: 0xf2e6c9, tache: 0x4a3a2a, chain: true },
  doris: { skin: 0x9a6a48, top: 0x996bc9, bottom: 0x3f7f72, shoes: 0xff9ebb, hair: 0xd9d9de, hat: 'bun', glasses: true, scooter: true, collar: 0xb78436 },
  dazza: { skin: 0xf0a88a, top: 0xf4f4f4, bottom: 0x1d3f8f, shoes: 0xffffff, socks: 0xffffff, hat: 'cap', hatColor: 0xe0b887, check: 0x443739, chain: true, sleeveStripe: 0xff4d9d, tail: 0x6b4a2b, stripe: 0xff4d9d },
  shazza: { skin: 0xe8914f, top: 0xda2767, bottom: 0x3a3042, shoes: 0xc79b62, boots: true, hair: 0xf7e08a, hat: 'topknot', hoops: true, vest: 0xffffff },
};
function minionLook(gangId, big) {
  const g = GANGS[gangId], skin = pick([0xf2c9a7, 0xc68e6a, 0x8d5a3b, 0xe8b796, 0x6e4530]);
  if (gangId === 'mandem') return big ? { skin, top: 0x101114, bottom: 0x222328, hat: 'hood', hatColor: 0x101114, bulk: true, band: g.color, scale: 1.28, bally: true }
    : { skin, top: 0x1c1d21, bottom: 0x60646c, hat: 'hood', hatColor: 0x1c1d21, band: g.color, scale: 0.84 };
  if (gangId === 'firm') return big ? { skin, top: 0x14151a, bottom: 0x14151a, shoes: 0x111111, bulk: true, band: g.color, scale: 1.3, collar: 0x14151a }
    : { skin, top: 0xe9e4d6, bottom: 0x3a3a44, shoes: 0x3a2618, hat: 'flat', hatColor: 0x55504a, vest: 0x2f2f38, band: g.color, scale: 0.84 };
  return big ? { skin: 0xf0a08a, top: 0xf0a08a, bottom: 0xff4d9d, belly: 0xf0a08a, bulk: true, band: g.color, scale: 1.28, hair: 0x4a3a2a }
    : { skin, top: 0xf2f2f2, bottom: 0x8a8d96, hat: 'cap', hatColor: 0xff4d9d, band: g.color, scale: 0.84, socks: 0xffffff };
}

const rrCostumes = new Map(), rrProps = new Map();
const rrCloth = new THREE.MeshPhongMaterial({
  vertexColors: true, specular: 0x272432, shininess: 23, side: THREE.FrontSide,
});
// Soft cool grazing light picks out the curves of the quilted silhouettes at night.
rrCloth.onBeforeCompile = (shader) => {
  // Sample the same shop and lamp radiance map as the road. The weave stays
  // attached to the rest pose so the highlights move with the cloth.
  shader.uniforms.rrSpill = { value: W.spill };
  shader.uniforms.rrWeave = { value: W.water };
  const shared = 'varying vec3 rrRest; varying vec3 rrLight;\n';
  shader.vertexShader = shared + 'uniform sampler2D rrSpill;\n' +
    shader.vertexShader.replace('#include <project_vertex>', `
      #include <project_vertex>
      rrRest = position;
      vec3 street = (modelMatrix * vec4(transformed,1.)).xyz;
      rrLight = texture2D(rrSpill,.5 + street.xz / vec2(128.,256.)).rgb;
    `);
  shader.fragmentShader = shared + 'uniform sampler2D rrWeave;\n' +
    shader.fragmentShader.replace('#include <opaque_fragment>', `
    float edge = 1.0 - max(0.0, dot(normal, normalize(vViewPosition)));
    float sky = .59 + .41 * normal.y;
    vec2 st = vec2(rrRest.x + rrRest.z*.64, rrRest.y);
    vec3 grain = texture2D(rrWeave,st * vec2(3.7,2.2)).rgb;
    float sheen = .78 + .32 * grain.g + .18 * grain.r;
    float heel = smoothstep(.02,.45,rrRest.y);
    outgoingLight *= (.67 + .33*heel) * (.83 + .31*grain.g);
    outgoingLight += rrLight * rrLight * (.09 + diffuseColor.rgb * 1.4) * max(.05,sky);
    vec3 trimLight = mix(vec3(.084,.19,.32),vec3(.38,.16,.048),smoothstep(.1,.8,normal.x));
    outgoingLight += (trimLight + rrLight*.66 + diffuseColor.rgb * .15) * pow(edge,2.55) * sky * sheen;
    #include <opaque_fragment>
  `);
};

function rrDress(s, distant = false) {
  const simple = !!s.band, bulk = s.bulk, isDoris = !!s.scooter;
  const ax = bulk ? .306 : s.hoops || s.scooter ? .217 : .247, hip = bulk ? .13 : .112;
  const pos = [], colors = [], bones = [], weights = [], indices = [];
  const black = 0x161725, gold = 0xefbd54, chalk = 0xf9f2dc, steel = 0x888d9c;
  const accent = s.band || s.stripe || s.collar || 0xff6294;
  const tan = s.skin, jacket = simple && s.vest ? s.vest : s.top;
  const n = simple ? 8 : 18, dye = new THREE.Color();
  let bone = 0, joint = -1, seam = 0;
  function attach(b, hinge = -1, y = 0) { bone = b; joint = hinge; seam = y; }
  function vertex(x, y, z, light) {
    pos.push(x, y, z);
    colors.push(dye.r * light, dye.g * light, dye.b * light);
    const f = joint < 0 ? 0 : clamp((seam - y) * 7 + .5, 0, 1);
    bones.push(bone, joint < 0 ? 0 : joint, 0, 0);
    weights.push(1 - f, f, 0, 0);
  }
  // Rows run hem to crown. Each section allows for depth offset, occlusion at
  // seams, asymmetry and a tilted cut. Weld the rings to keep smooth normals.
  function cut(c, x, rows, sides = n, crease = 0) {
    if (distant) {
      // Preserve the outline and joint rings at distance, omit the intermediate
      // folds. Keep the same joint IDs so swapping never resets a stride.
      sides = Math.min(sides, simple ? 5 : 8);
      if (rows.length >= 7) rows = rows.filter((row,i) =>
        i === 0 || i === rows.length-1 || i%2 === 1 || (joint >= 0 && Math.abs(row[0]-seam) < .034));
    }
    dye.setHex(c);
    for (let k = 0; k < rows.length; k++) {
      const [y, w, d, z = 0, light = 1, off = 0, tilt = 0] = rows[k];
      const base = pos.length / 3;
      for (let i = 0; i < sides; i++) {
        const a = i * TAU / sides, u = Math.sin(a), v = Math.cos(a);
        const fold = 1 + crease * Math.sin(5 * a + y * 8) * Math.sin(11 * y + a);
        vertex(x + off + u * w * fold, y + v * tilt, z + v * d * fold, light * fold);
        if (k) {
          const l = base + i, r = base + (i + 1) % sides;
          indices.push(l - sides, r - sides, l, r - sides, r, l);
        }
      }
      for (let i = 1; i < sides - 1; i++) {
        if (k === 0) indices.push(base, base + i + 1, base + i);
        if (k === rows.length - 1) indices.push(base, base + i, base + i + 1);
      }
    }
  }
  function oval(c, x, y, z, w, h, d, res = simple ? 6 : 10, tilt = 0) {
    if (distant) {
      if (Math.max(w,h,d) < .038) return;
      res = simple ? 5 : Math.max(w,h,d) > .12 ? 8 : 6;
    }
    const rows = [], m = Math.ceil(res / 2);
    for (let i = 0; i <= m; i++) {
      const a = (i / m - .5) * Math.PI, v = Math.sin(a), r = Math.max(.06, Math.cos(a));
      rows.push([y + h * v, w * r, d * r, z + v * tilt, .91 + v * .13]);
    }
    cut(c, x, rows, res);
  }
  function cord(c, r, points, closed = false, detail = 5) {
    if (distant && r < .012) return;
    const path = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)), closed);
    const g = new THREE.TubeGeometry(path, points.length * (distant ? 1 : 2), r, distant ? 3 : detail, closed);
    const v = g.attributes.position, start = pos.length / 3;
    dye.setHex(c);
    for (let i = 0; i < v.count; i++) vertex(v.getX(i), v.getY(i), v.getZ(i), 1);
    for (const i of g.index.array) indices.push(start + i);
    g.dispose();
  }
  const puffy = s.bag || s.phones;
  const depth = bulk ? .21 : .163, w = bulk ? .302 : s.hoops || s.scooter ? .213 : .248;
  attach(1);
  cut(s.bottom, 0, [[.857,.183,.122,0,.5],[.945,.213,.149],[1.011,.166,.118]], n);
  attach(2);
  cut(tan, 0, [[1.475,.105,.108,0,.48],[1.595,.086,.086,.011,.62],[1.697,.081,.071,.012,.84]]);
  const ribs = [
    [.887,1,1.04,.001,.62],[.914,1.018,1.032,.002,.82],[1.016,.938,.991,.001,.77],
    [1.06,.93,.98],[1.134,.85,.95,.013],[1.28,.88,.96,.01],[1.406,1,1,.009],
    [1.48,1.09,.89,0,.95],[1.528,1,.81,0,.86],[1.59,.43,.61,0,.56],
  ];
  if (s.hoops) { ribs[4][1] = .775; ribs[5][1] = .796; }
  if (puffy) {
    ribs.splice(3, 4);
    for (let i = 0; i < 4; i++) {
      const h = 1.025 + i * .113, f = .95 + .035 * i;
      ribs.splice(3 + 3*i, 0, [h, f-.06,.97,0,.58,0,.012], [h+.025,f+.04,1.095,0,.8], [h+.075,f+.06,1.11,0,1.15]);
    }
  }
  attach(2, 1, .988);
  cut(jacket, 0, ribs.map(([y,r,d,...tail])=>[y, r*w,d*depth,...tail]), n, .042);
  if (s.coat) {
    attach(2, 1, .974);
    cut(s.coat,0,[[.739,.35,.267,.013,.63,0,.038],[.778,.355,.27,.011,1,0,.034],[.881,.33,.251],[1.074,.286,.207]],18,.014);
    for(const side of [-1,1]) cord(0xd99c69,.006,[[side*.141,.721,-.234],[side*.128,.931,-.226],[side*.096,1.16,-.188],[side*.148,1.45,-.18],[side*.173,1.523,-.115]]);
    cord(0x643518,.014,[[-.296,.955,-.063],[-.2,.955,-.184],[0,.955,-.236],[.2,.955,-.184],[.296,.955,-.063]]);
    for (let i=0;i<5;i++) oval(black,.039,.832+i*.116,[.259,.235,.211,.215,.222][i],.018,.018,.013);
    attach(2);
  }
  if (!simple) {
    cord(black,.011,[[0,.972,depth*.91],[0,1.04,depth*1.09],[0,1.4,depth*1.13],[0,1.535,depth*.82]]);
    cord(steel,.004,[[.002,1,depth*.96],[.002,1.08,depth*1.13],[.002,1.4,depth*1.19],[.002,1.53,depth*.89]]);
    for(const side of [-1,1]) {
      const a = side * w;
      cord(black,.009,[[a*.755,1.063,depth*.64],[a*.722,1.124,depth*.732],[a*.605,1.19,depth*.876]]);
      if(s.stripe || s.hoops) {
        const c = s.phones ? black : s.hoops ? chalk : s.stripe;
        cord(c,.012,[[a*1.021,1.485,-.042],[a*.78,1.448,-depth*.645],[a*.31,1.407,-depth*(puffy?1.069:.861)],[0,1.398,-depth*(puffy?1.109:.983)]]);
      }
    }
  }
  attach(2);
  if (s.belly) oval(s.belly,0,1.148,.034,.322,.25,.245,12);
  if (simple) {
    // An unbroken armband across the back keeps the wave readable at distance.
    cut(accent,0,[[1.373,w*1.039,depth*1.067,.009],[1.439,w*1.091,depth*1.062,.009]],8);
  }
  if (s.collar || puffy || s.check) {
    const trim = s.collar || jacket;
    cut(trim,0,[[1.474,.201,.16,-.02,.58,0,-.073],[1.552,.22,.179,-.023,1,0,-.061],[1.611,.161,.143,-.013,.93,0,-.049],[1.631,.118,.107,-.004,.68,0,-.044]],n,.046);
    if (s.coat) for (const t of [-1,1]) {
      cord(trim,.045,[[t*.179,1.59,.014],[t*.159,1.528,.138],[t*.065,1.338,.214]]);
      for(let i=0;i<10;i++){
        const a=i*.256;
        oval(i%2?0xe6d2ac:trim,.198*t*Math.sin(a),1.573+.049*Math.cos(a),-.021-.155*Math.cos(a),.044,.047,.052,7);
      }
    }
  }
  if (s.chain) {
    cord(gold,.01,[[-.112,1.57,.067],[-.133,1.485,.185],[-.101,1.429,depth*1.139],[0,1.339,depth*1.21],[.101,1.429,depth*1.139],[.133,1.485,.185],[.112,1.57,.067]]);
    oval(gold,0,1.313,depth*1.216,.028,.037,.01,12);
  }
  if (s.bag) {
    // Reflective nylon with contrast binding, zip, puller and woven trim.
    for(let j=distant?0:-3;j<=(distant?0:3);j++) {
      const d=j*.009;
      cord(Math.abs(j)===3 ? 0x0a0a0e : accent,distant ? .021 : .006,[
        [.151+d,1.562,.013],[.108+d,1.456,-.176],[d,1.308,-.193],[-.131+d,1.152,-.163],[-.25,1.103,d],
        [-.153+d,1.149,.152],[d,1.286,.202],[.112+d,1.45,.169],[.15+d,1.531,.098]], true);
    }
    cut(black,-.058,[[1.115,.114,.042,.189],[1.138,.152,.059,.213],[1.269,.155,.063,.216,1,.021],[1.291,.123,.051,.207,1,.02]],16);
    cord(steel,.005,[[-.18,1.237,.248],[-.054,1.231,.284],[.091,1.247,.256]]);
    cord(accent,.007,[[-.125,1.23,.283],[-.147,1.18,.286]]);
    for (const t of [-1,1]) cord(steel,.004,[[t*.162,1.637,.1],[t*.104,1.495,.176],[t*.103,1.368,.197]]);
  }
  // Reflective three-slash insignia, stitched on the back.
  if (!simple && !s.coat) {
    const off = s.bag ? .091 : .004, z = (s.phones || s.bag) ? -depth*1.113 : -depth*.924;
    for(let i=0;i<3;i++) {
      const x=off+i*.024;
      cord(accent,.009,[[x,1.268,z+(s.bag?.012:0)],[x-.023,1.323,z+(s.bag?.007:0)]]);
    }
  }
  // Continuous sleeves & joggers. Skin weights feather around elbows & knees.
  for (let i=0;i<2;i++) {
    const side=i===0?-1:1, arm=side*ax, leg=side*hip, b=4+i*5;
    const sleeve = s.sleeve || (s.phones ? 0xe9571f : s.top), a = bulk ? .112 : s.hoops ? .082 : .089;
    attach(b, b+1, 1.163);
    const armRows=[[.862,.54,.56,0,.56],[.92,.7,.71],[.94,.955,.94],[1.044,1.004,.966],[1.137,.92,.9],[1.157,.801,.812,0,.66],[1.194,.965,.998],[1.315,1.071,1.01],[1.417,1.116,1.18],[1.48,1.04,1.06],[1.536,.833,.893],[1.559,.461,.646],[1.572,.218,.37]];
    if (puffy) for (const j of [7,3]) armRows.splice(j,0,[armRows[j][0]-.048,.872,.89,0,.65,0,.012]);
    cut(sleeve,arm,armRows.map(([y,r,d,...t])=>[y,r*a,d*a,...t]),simple?7:12,.055);
    if (s.band || s.stripe || s.hoops) cut(s.phones?0x262330:accent,arm,[[1.274,a*1.122,a*1.127],[1.324,a*1.159,a*1.16]],simple?8:12);
    if (s.sleeveStripe || s.bag || s.hoops) for (const z of [-.013,.013]) cord(s.hoops ? chalk : accent,.006,[[arm+side*a*.77,.926,z],[arm+side*a*1.031,1.04,z],[arm+side*a*.898,1.158,z],[arm+side*a*1.12,1.285,z],[arm+side*a*1.15,1.45,z],[arm+side*a*.863,1.53,z]]);
    if (!simple && (puffy || s.check)) {
      cut(black,arm,[[1.32,a*1.173,a*1.179],[1.392,a*1.184,a*1.21]],14);
      for(let m=0;m<3;m++) cord(accent,.006,[[arm+side*1.105*a,1.332,(m-1)*.018-.033],[arm+side*1.093*a,1.377,(m-1)*.018-.047]]);
    }
    attach(b+1);
    if (!simple) cut(black,arm,[[.852,.056,.059],[.902,.064,.065]]);
    if (!simple && i===1) {
      cut(gold,arm,[[.855,.063,.067],[.891,.063,.067]]);
      oval(black,arm+.059,.871,0,.016,.031,.031);
    }
    const hand = s.coat ? 0x36242a : tan;
    oval(hand,arm,.804,0,.054,.089,.061);
    if(!simple) {
      oval(hand,arm-side*.04,.811,.021,.033,.05,.032);
      for(let j=-1;j<=2;j++) oval(hand,arm-side*.023,.753,j*.022-.01,.034,.032,.017,6);
    }
    attach(b+2,b+3,.535);
    const r=bulk ? .126 : .106;
    cut(s.bottom,leg,[
      [.119,.628,.65,0,.59],[.181,.77,.82],[.215,.94,.898,.015,.8,0,.016],[.243,.774,.76,0,.77],
      [.322,.933,.908,-.008],[.407,.943,.883,-.009],[.489,.85,.842,0,.72,0,.013],[.554,.837,.94,.009],[.578,.922,.996,-.003,.94,0,-.012],
      [.723,1.046,1.168,.005],[.856,1.11,1.228,-.01],[.94,.771,.94,-.008],[.968,.606,.871],
    ].map(([y,u,d,...t])=>[y,r*u,r*d,...t]),simple?7:14,.056);
    if(!simple) {
      const x=leg+side*r;
      cord(s.coat ? 0x584d48 : accent,.005,[[x, .866, .022],[x,.69,.001],[x-side*.008,.53,.007],[x-side*.008,.347,0],[x-side*.026,.19,.002]]);
      if(!s.coat && !s.hoops && !s.scooter) cut(s.bottom,x,[[.63,.024,.073,0,.5],[.66,.041,.083],[.79,.044,.084],[.81,.038,.082,0,.66],[.862,.041,.086]],9);
    }
    attach(b+4);
    const shoe=s.shoes||chalk;
    cut(black,leg,[[.006,.081,.166,.059,.51],[.024,.094,.187,.068],[.04,.095,.18,.073]],simple?8:14);
    cut(shoe,leg,[[.037,.095,.184,.071],[.079,.092,.179,.068],[.104,.09,.174,.065],[.143,.081,.115,.001],[.173,.086,.099,-.014],[s.boots?.276:.195,.082,.084,-.011]],simple?8:14);
    if (!simple) {
      cut(s.boots ? chalk : accent,leg,[[.068,.097,.182,.07],[.083,.095,.18,.071]],14);
      for(let j=0;j<4;j++) cord(s.coat?black:steel,.005,[[-.049+leg,.154-j*.011,.059+j*.025],[leg,.16-j*.009,.065+j*.025],[.049+leg,.154-j*.011,.056+j*.025]]);
      cord(accent,.012,[[leg,.111,-.109],[leg,.185,-.108],[leg,.2,-.079]]);
      for(const side of [-1,1]) {
        cord(s.coat?0x613826:0x535766,.007,[[leg+.084*side,.088,-.014],[leg+.091*side,.094,.059],[leg+.076*side,.113,.117]]);
      }
    }
  }

  attach(3);
  // Recessed temples, cheekbones and jawline.
  const face = s.bally ? black : tan;
  cut(face,0,[[1.574,.055,.051,.097,.66],[1.601,.093,.081,.078,.8],[1.645,.121,.122,.052],[1.697,.134,.142,.041],[1.729,.131,.14,.036,.83],[1.771,.134,.148,.034],[1.838,.131,.139,.023],[1.887,.096,.109,.03],[1.905,.04,.044,.032]]);
  if (s.bally) oval(tan,0,1.732,.172,.108,.048,.026,12);
  else if (simple) {
    oval(tan,0,1.69,.172,.023,.024,.026,8);
    cord(0x804a40,.005,[[-.034,1.642,.169],[.039,1.649,.164]]);
  }
  for(const t of [-1,1]) {
    oval(face,t*.127,1.689,.032,.029,.046,.029);
    if (distant) {
      if (s.glasses) oval(black,.065*t,1.725,.192,.061,.043,.018,14);
      const z = s.bally ? .199 : .178;
      cord(black,.013,[[t*.029,1.723,z],[t*.075,1.734,z-.009]]);
    } else if (simple) {
      const z = s.bally ? .192 : .171;
      oval(black,t*.054,1.726,z,.017,.016,.012,8);
      cord(black,.008,[[t*.024,1.741,z+.006],[t*.085,1.76,z-.013]]);
    }
    if (!simple && !distant) {
      const line = s.hoops ? .01 : s.phones ? .006 : 0;
      const raise = s.phones || s.check && t<0 ? .009 : 0;
      oval(0x7b4833,t*.053,1.725,.167,.036,.018,.015,10);
      oval(chalk,t*.053,1.724,.171,.031,.013,.014,10);
      oval(black,t*.05,1.725,.182,.013,.014,.008,10);
      oval(chalk,t*.048,1.73,.189,.004,.003,.003,6);
      cord(black,.004,[[t*.028,1.725,.181],[t*.054,1.736,.182],[t*.085,1.73+line,.166]]);
      cord(s.tache||black,.008,[[t*.023,1.741+raise,.179],[t*.068,1.76+raise,.169],[t*.102,1.756,.136]]);
      if(s.hoops) cord(0xe0ae62,.011,[[t*.053,1.906,.138],[t*.105,1.851,.156],[t*.112,1.748,.11],[t*.145,1.666,.104]]);
      if(s.check || s.tache || s.phones) {
        const hair=s.tache||s.tail||black;
        oval(hair,t*.104,1.786,.041,.042,.052,.108,10);
        oval(hair,0,1.763,-.068,.137,.087,.059,14);
      }
      if (s.glasses) {
        oval(black,.065*t,1.725,.192,.061,.043,.018,14);
        cord(gold,.006,[[0,1.737,.2],[t*.078,1.762,.208],[t*.13,1.739,.165],[t*.135,1.715,.032]]);
      }
      if(s.hoops) {
        const loop=[];
        for (let j=0;j<12;j++) loop.push([t*.152,1.606+.071*Math.cos(j*TAU/12),.036+.062*Math.sin(j*TAU/12)]);
        cord(gold,.009,loop,true);
      }
    }
  }
  if (!simple) {
    oval(tan,0,1.704,.178,.023,.045,.025,10,-.019);
    oval(tan,0,1.681,.19,.03,.016,.022,10);
    for (const t of [-1,1]) oval(0x754335,t*.016,1.674,.201,.006,.004,.004,6);
    const pout=s.hoops||s.scooter;
    if(s.phones){
      cut(0x241b22,0,[[1.544,.061,.06,.092],[1.584,.096,.088,.077],[1.619,.12,.116,.058],[1.65,.126,.132,.048],[1.662,.121,.111,.05]]);
      for (const t of [-1,1]) cord(0x231922,.013,[[t*.119,1.714,.086],[t*.095,1.653,.138],[t*.043,1.612,.163]]);
      oval(black,0,1.644,.174,.066,.031,.012,12);
      cord(chalk,.008,[[-.06,1.653,.173],[0,1.644,.187],[.051,1.658,.18]]);
    } else {
      const lip=pout?0xac3e52:0x834332;
      const sneer=s.check||s.bag?.012:0;
      cord(lip,pout?.009:.006,[[-.043,1.64+sneer,.165],[0,1.636,.175],[.044,1.641,.16]]);
      cord(black,.003,[[-.043,1.644+sneer,.168],[0,1.639,.182],[.044,1.645,.169]]);
      if(s.check) oval(gold,-.014,1.645,.185,.009,.008,.003,6);
      if(s.bag || s.check) {
        for(let j=0;j<7;j++) {
          const x=(j-3)*.023;
          oval(0x382326,x,(s.check ? 1.782 : 1.819)+.009*Math.sin(4*j),.153,.027,s.check ? .023 : .041,.026,9,.016);
        }
      }
    }
    if (s.tache) for (const t of [-1,1]) cord(s.tache,.019,[[0,1.672,.183],[t*.038,1.671,.172],[t*.065,1.655,.16]]);
  }
  const hc=s.hatColor||black;
  if(s.hair!==undefined && s.hat!=='hood') {
    oval(s.hair,0,1.823,.016,.156,.122,.161,14);
    oval(s.hair,0,1.763,-.056,.133,.154,.093,14);
    if (s.hat==='topknot'||s.hat==='bun') {
      for(let j=0;j<8;j++) oval(s.hair, .111*Math.sin(j*.81),1.839+.016*Math.cos(j*2),.021+.112*Math.cos(j*.81),.061,.079,.068,9);
      const z=s.hoops?-.055:-.131, y=s.hoops?1.977:1.883;
      oval(s.hair,0,y,z,.099,.091,.098,12);
      cut(accent,0,[[y-.059,.085,.084,z],[y-.043,.09,.091,z]],12);
    }
  }
  switch (s.hat) {
    case 'hood': {
      // The face protrudes from the opening. Shape the hood at the crown and
      // gather it at the lower nape, with a bound lip and two panel seams.
      cut(hc,0,[[1.477,.142,.119,-.093,.49],[1.515,.187,.159,-.088,.67],[1.569,.188,.173,-.061],[1.628,.165,.169,-.052,.91],[1.76,.178,.18,-.048],[1.866,.176,.182,-.018],[1.929,.143,.155,.009],[1.967,.099,.106,.003],[1.982,.043,.056]],n,.025);
      for (const t of [-1,1]) {
        oval(hc,t*.144,1.738,.076,.047,.171,.103,n,.022);
        if (!simple) {
          cord(hc,.031,[[t*.071,1.55,.127],[t*.139,1.636,.146],[t*.155,1.785,.164],[t*.111,1.881,.171],[0,1.914,.173]]);
          cord(0x566077,.005,[[t*.081,1.524,-.232],[t*.053,1.706,-.218],[t*.052,1.84,-.197],[t*.035,1.963,-.087],[t*.035,1.961,.074],[t*.048,1.919,.162]]);
          cord(accent,.005,[[t*.125,1.588,.166],[t*.144,1.716,.19],[t*.136,1.827,.193],[t*.077,1.891,.196],[0,1.904,.201]]);
        }
      }
      oval(hc,0,1.892,.1,.139,.068,.092,n);
      break;
    }
    case 'flat':
      oval(hc,0,1.849,.042,.163,.077,.2,n);
      for(let j=-1;j<=1;j++) cord(0x403227,.003,[[j*.066,1.805,-.074],[j*.057,1.904,-.036],[j*.054,1.926,.058],[j*.059,1.877,.184],[j*.06,1.824,.217]]);
      cut(0x453628,0,[[1.782,.15,.17,.04],[1.801,.153,.178,.04]],16);
      oval(hc,0,1.8,.167,.14,.021,.106,n);
      break;
    case 'cap':
    case 'capback': {
      const f=s.hat==='cap'?1:-1;
      cut(hc,0,[[1.785,.144,.161,.029,.68],[1.823,.151,.16,.026],[1.886,.136,.146,.023],[1.926,.085,.095,.023],[1.935,.04,.044,.023]]);
      oval(hc,0,1.794,.032+f*.176,.142,.018,.119,n);
      if(s.check) {
        for(let j=0;j<3;j++) cut(s.check,0,[[1.79+j*.021,.152,.163,.025],[1.797+j*.021,.152,.163,.025]]);
        for(let j=0;j<12;j++) {
          const u=Math.cos(TAU*j/12),v=Math.sin(TAU*j/12);
          cord(s.check,.004,[[u*.15,1.786,.027+v*.162],[u*.155,1.819,.024+v*.166],[u*.139,1.886,.022+v*.15],[u*.085,1.926,.023+v*.097]]);
        }
      }
      break;
    }
  }
  if(s.tail) cord(s.tail,.03,[[0,1.778,-.092],[.006,1.683,-.121],[-.011,1.581,-.117]]);
  if(s.phones) {
    attach(2); // headphones rest on his shoulders, independently of his head
    cord(black,.033,[[-.172,1.517,.158],[-.162,1.578,-.127],[0,1.583,-.177],[.162,1.578,-.127],[.172,1.517,.158]]);
    for(const side of [-1,1]){
      oval(black,side*.154,1.502,.151,.078,.095,.069,16,-.017);
      oval(steel,side*.154,1.499,.184,.066,.079,.047,16,-.017);
      oval(black,side*.154,1.499,.214,.047,.054,.026,14,-.017);
      oval(steel,side*.154,1.499,.222,.031,.034,.022,12,-.017);
    }
  }

  if (s.extra) {
    // Build the chosen piece into the same skinned draw at both detail levels.
    attach(3);
    if (s.extra === 1) {
      // Chunky wraparounds, over the top of Doris's readers.
      const z = s.glasses ? .222 : .198;
      for (const k of [-1, 1]) {
        oval(0x111021,.064*k,1.722,z,.076,.044,.021,14);
        oval(0x145670,.064*k,1.725,z+.009,.071,.032,.017,14);
        cord(0x4df9fb,.006,[[.022*k,1.744,z+.025],[.081*k,1.749,z+.022],[.137*k,1.744,z+.004]]);
        cord(0x181329,.013,[[.125*k,1.733,z],[.15*k,1.747,.132],[.145*k,1.741,.026]]);
      }
    } else if (s.extra === 2) {
      // Mini sound system on a harness. Offset the cabinet for the scooter.
      attach(2);
      const rear = s.scooter ? -.29 : -.26;
      cut(0x1b2631,0,[[1.052,.167,.087,rear],[1.08,.218,.108,rear],[1.444,.218,.108,rear],[1.489,.152,.062,rear]],10);
      for(const y of [1.18,1.356]){
        oval(0x070912,0,y,rear-.102,.091,.091,.024,12);
        oval(0xff471c,0,y,rear-.11,.07,.071,.026,12);
        oval(0xf3cc3b,0,y,rear-.12,.046,.046,.019,10);
      }
      for(const k of [-1,1]) cord(0xfb5024,.019,[[.121*k,1.29,rear],[.153*k,1.56,0],[.177*k,1.429,depth*.988],[.192*k,1.117,depth*.73],[.238*k,1.12,0],[.151*k,1.1,rear]]);
    } else if (s.extra === 3) {
      const y = s.hoops ? 1.991 : s.bag ? 1.924 : s.scooter ? 1.911 : 1.881;
      cut(gold,0,[[y,.161,.158],[y+.027,.174,.174],[y+.069,.173,.173]],16);
      for (let i=0;i<8;i++) {
        const a=i*TAU/8, x=.138*Math.sin(a), z=.138*Math.cos(a);
        cut(gold,x,[[y+.059,.062,.062,z],[y+.158,.007,.007,z]],7);
        oval(0xe63646,x,y+.161,z,.018,.018,.018,7);
      }
    }
  }
  if (isDoris) {
    // Scooter goes on the fixed chassis so her shoulders can rock independently.
    attach(0);
    const red = 0xb02038;
    cut(red,0,[[.153,.233,.524,.082,.5],[.21,.341,.665,.102],[.258,.34,.69,.107],[.309,.316,.63,.1]],26);
    oval(black,0,.302,.253,.229,.033,.374);
    cut(black,0,[[.23,.152,.157,-.14],[.616,.104,.1,-.14]]);
    oval(black,0,.626,-.119,.298,.118,.266,18);
    oval(black,0,.79,-.343,.265,.348,.09,18,-.066);
    oval(0x3d323b,0,.841,-.391,.213,.236,.053,18,-.046);
    // Reflective L plate on the backrest, read from the negative-Z side.
    for (let j=0;j<9;j++) cord(chalk,.013,[[-.091,.775+j*.02,-.452-j*.003],[.091,.775+j*.02,-.452-j*.003]]);
    for (let j=0;j<3;j++) cord(0xdf1f22,.009,[[.048-j*.014,.928,-.489],[.048-j*.014,.806+j*.014,-.477],[.031-j*.014,.806+j*.014,-.477],[-.056,.806+j*.014,-.477]]);
    for(const t of [-1,1]) {
      for(const z of [-.349,.531]) {
        oval(black,t*.292,.17,z,.085,.169,.17,18);
        oval(steel,t*.367,.17,z,.019,.099,.104,14);
        oval(black,t*.383,.17,z,.012,.053,.061,10);
      }
      oval(0xff4027,t*.173,.255,-.457,.058,.026,.034);
      cord(steel,.024,[[0,1.06,.623],[t*.139,1.078,.556],[t*.258,1.095,.545]]);
      cord(black,.033,[[t*.218,1.09,.533],[t*.323,1.096,.533]]);
    }
    cord(steel,.052,[[0,.242,.686],[0,.872,.687],[0,1.045,.578]]);
    oval(red,0,.984,.659,.137,.116,.108);
    oval(chalk,0,.984,.732,.092,.081,.067);
    cut(0x906a3f,0,[[.533,.147,.108,.828],[.815,.235,.145,.823]]);
    for(let i=0;i<6;i++) {
      const y=.562+i*.049;
      cut(0xc59654,0,[[y,.169+i*.014,.119+i*.007,.826],[y+.018,.17+i*.014,.12+i*.007,.826]],14);
    }
    cord(steel,.009,[[.242,.583,-.312],[.25,1.275,-.364],[.242,1.643,-.474]]);
    oval(0xff8220,.242,1.634,-.498,.021,.082,.137,8);
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geo.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(bones,4));
  geo.setAttribute('skinWeight',new THREE.Float32BufferAttribute(weights,4));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return { geo, ax, hip };
}

// One skinned draw for all clothing and the body. Bone transforms are relative
// to anatomical pivots. The articulated hand sockets can accept prop meshes.
function makeHumanoid(s) {
  const key = JSON.stringify(s);
  let model = rrCostumes.get(key);
  if (!model) { model = rrDress(s); rrCostumes.set(key,model); }
  const { geo, ax, hip } = model;
  const g = new THREE.Group(), P = { limbs: [], seated: !!s.scooter, model, look:s, distant:false };
  const sk = new THREE.SkinnedMesh(geo,rrCloth);
  P.skin = sk;
  sk.castShadow = sk.receiveShadow = true;
  sk.boundingSphere = new THREE.Sphere(new THREE.Vector3(0,1,0),1.58);
  g.add(sk);
  const bones=[];
  function rig(parent,x,y,z=0) {
    const b=new THREE.Bone();
    parent.add(b); b.position.set(x,y,z); bones.push(b); return b;
  }
  P.base=rig(sk,0,0);
  P.body=rig(P.base,0,.948);
  P.torso=rig(P.body,0,.114);
  P.head=rig(P.torso,0,.514);
  for(const k of [-1,1]){
    const upper=rig(P.torso,ax*k,.421), lower=rig(upper,0,-.32);
    const thigh=rig(P.body,hip*k,0), shin=rig(thigh,0,-.413), foot=rig(shin,0,-.4);
    const socket=new THREE.Group(); socket.position.y=-.367; lower.add(socket);
    const R=k===-1;
    P[R?'armR':'armL']=socket;
    P[R?'legR':'legL']=thigh;
    P.limbs.push({ k, upper, lower, thigh, shin, foot });
  }
  const rigged = new THREE.Skeleton(bones);
  sk.bind(rigged);
  g.addEventListener('removed', ()=>rigged.dispose());
  if (s.scale) g.scale.setScalar(s.scale);
  g.userData.P=P;
  rrPose(P,0,0,0,0,0,0,0,0,0,0,0,0);
  return g;
}

function rrPose(p,t,ph,motion,sprint,forward,strafe,air,aim,pitch,kick,cheer,stun,reload=0) {
  const seat=p.seated, run=seat?0:motion;
  const pulse=Math.sin(t*2.8);
  const swing=Math.sin(ph)*run;
  const jump=seat?0:air;
  const bow=.04+.109*run+.124*sprint+.27*stun+.103*jump;
  const sway=Math.sin(ph)*.034*run;
  const bounce=(-.031*Math.cos(2*ph)-.027)*run;
  const twist=.143*swing*forward + aim*.058-.166*(1-run)*(1-aim)*(seat?0:1);
  p.body.position.set(sway,.94+(seat?-.124:bounce)-.059*jump,seat?-.103:-.028*run);
  p.body.rotation.set(0,-.093*swing*forward,0);
  p.torso.rotation.set(bow-.012*pulse-.248*aim*pitch-.22*kick,twist,-.053*swing-.128*strafe*run+.042*cheer);
  p.head.rotation.set(-bow*.69-.423*aim*pitch+.015*pulse,-.7*twist+.053*(1-aim)*Math.sin(1.8*t),stun*.29*Math.sin(t*14)+.038*swing);
  for (const a of p.limbs) {
    const k=a.k, right=k<0;
    if (seat) {
      a.thigh.rotation.set(-1.641,k*.084,0);
      a.shin.rotation.set(1.641,0,0);
      a.foot.rotation.set(0,0,0);
    } else {
      // A two-link leg follows a looping foot target. The planted foot
      // travels opposite the character's motion, including when backing up.
      const stretch = -.445*k*swing*(1+.12*sprint);
      const lift = Math.max(0,-k*Math.cos(ph))*run;
      const lateral = .062*k-stretch*strafe*.677;
      const ahead = stretch*forward+.071*k*(1-run)-.084*lift;
      const down = p.body.position.y - .135 - (.243+.07*sprint)*lift;
      const distance2 = down*down + lateral*lateral + ahead*ahead;
      const bend = Math.acos(clamp((distance2-.413*.413-.4*.4)/(2*.413*.4),-.82,.993));
      const reach = Math.atan2(ahead,down)+bend*.49;
      const stance = Math.atan2(lateral,down);
      a.thigh.rotation.set(-lerp(reach,right?.203:1.17,jump),k*.047,stance,'ZXY');
      a.shin.rotation.set(lerp(bend,right?.92:1.235,jump),0,0);
      a.foot.rotation.set(lerp(reach-bend+lift*.636,.266,jump),0,-stance*.85);
    }
    const pumping = -k*swing * (.51+.2*sprint);
    let shoulder=(seat?-.718:.101+pumping+.074*run-.21*jump + (right?-.147:.232)*(1-run));
    let elbow=(seat?-.902:-.48-.615*run);
    let flare=.23+.054*run+.049*Math.sin(t*1.9+k)+.318*jump;
    if(right){
      const held=aim*(1-.83*reload);
      shoulder=lerp(shoulder,-1.24-.74*pitch-bow-.61*kick,held)-.49*reload;
      elbow=lerp(elbow,-.319-.26*kick,held)-.935*reload;
      flare=lerp(flare,.192,held)+.256*reload;
    } else {
      if (!seat) {
        shoulder=lerp(shoulder,-.265+.5*pumping,aim)-.588*reload;
        elbow=lerp(elbow,-1.16-.39*reload,aim);
      }
      shoulder=lerp(shoulder,-2.458+.174*Math.sin(t*11),cheer);
      elbow=lerp(elbow,-.551+.146*Math.cos(t*13),cheer);
      flare+=.37*cheer;
    }
    a.upper.rotation.set(shoulder,k*(right?.146*aim:.087),k*flare,'ZXY');
    a.lower.rotation.set(elbow,0,-k*(.119+.215*aim+.23*reload),'ZXY');
  }
}

function animHumanoid(u, dt) {
  const p=u.mesh.userData.P;
  if (!p) return;
  // Switch geometry in place when the projected fighter shrinks to about
  // 6% of frame height. Hysteresis avoids flicker, and zoom restores detail.
  if (u !== G.player && G.camera) {
    const dist2 = G.camera.position.distanceToSquared(u.mesh.position);
    const reach = (p.distant ? 14 : 17) * G.camera.projectionMatrix.elements[5] * u.mesh.scale.y;
    const distant = dist2 > reach * reach;
    if (distant !== p.distant) {
      p.distant = distant;
      if (distant && !p.model.far) p.model.far = rrDress(p.look,true).geo;
      p.skin.geometry = distant ? p.model.far : p.model.geo;
      if (u.kind === 'minion' && !u.big) p.armR.visible = !distant;
    }
  }
  const an=u.anim, speed=Math.min(12,an.speed||0);
  an.clock=(an.clock??an.phase)+dt;
  an.phase+=dt*(3.3+speed*1.433);
  an.aimT=Math.max(0,an.aimT-dt);
  const damp=1-Math.exp(-dt*15);
  an.aimK=lerp(an.aimK||0,an.aimT>0||u.alwaysAim?1:0,damp);
  an.cheer=Math.max(0,(an.cheer||0)-dt);
  an.cheerK=lerp(an.cheerK||0,an.cheer>0?1:0,damp);
  an.air=lerp(an.air||0,u.onGround===false?1:0,damp);
  an.reload=lerp(an.reload||0,u.reloadT>0?1:0,damp);
  an.run=lerp(an.run||0,clamp(speed/5,0,1),damp);
  const len=hyp(u.vx||0,u.vz||0);
  const sy=Math.sin(u.yaw||0), cy=Math.cos(u.yaw||0);
  const fwd=len>.05?(u.vx*sy+u.vz*cy)/len:1;
  const side=len>.05?(-u.vx*cy+u.vz*sy)/len:0;
  an.side=lerp(an.side||0,side,damp);
  an.fwd=lerp(an.fwd??1,fwd,damp);
  const sprint=u.sprinting?an.run:0, kick=an.kick||0;
  rrPose(p,an.clock,an.phase,an.run,sprint,an.fwd,an.side,an.air,an.aimK,clamp(u.aimPitch||0,-1.15,1.1),kick,an.cheerK,u.stunT>0?1:0,an.reload);
  if (p.move && an.cheerK > .01) lockerDance(p,an.clock,an.cheerK);
  an.kick=kick*Math.exp(-dt*13);
}

// Props are theatrical gag items, parented at the clenched fist. Bake their
// small coloured parts into one vertex-coloured mesh per kind, shared by units.
function heroWeaponProp(kind) {
  if (!rrProps.has(kind)) {
    const art = new THREE.Group();
    const ink=0x272636, brass=0xe4b358, white=0xfdf1d6;
    const band = (r,h,c,y) => CY(r,h,c,0,y,.061);
    switch (kind) {
      case 'wing': {
        art.add(new THREE.Mesh(new THREE.CylinderGeometry(.085,.136,.218,18),M(0xc92925)));
        art.children[0].position.set(0,-.055,.094);
        for(let i=0;i<5;i++){
          const a=TAU*i/5;
          const wing=SP(.051,0xe48b32,.072*Math.sin(a),-.167,.094+.075*Math.cos(a));
          wing.scale.y*=1.7;
          art.add(wing);
        }
        art.add(CY(.143,.025,white,0,-.162,.094),CY(.118,.051,white,0,-.055,.094),
          SP(.041,white,0,-.26,.103),SP(.031,white,.027,-.256,.07));
        break;
      }
      case 'cd':
        for(let i=0;i<3;i++) {
          const disc=CY(.143,.01,[0x95aec9,0xff91fb,0x98f5fa][i],0,-.111-i*.012,.033);
          disc.rotation.x=Math.PI/2; art.add(disc);
        }
        {const label=CY(.056,.022,ink,0,-.123,.035); label.rotation.x=Math.PI/2; art.add(label);}
        break;
      case 'eel':
        art.add(band(.055,.56,0x724230,-.156),band(.061,.288,brass,-.324),
          band(.116,.221,0x7dbcaf,-.199),band(.122,.03,brass,-.084),band(.122,.03,brass,-.313));
        break;
      case 'slipper': {
        const sole=SP(.07,0xf76398,0,-.072,.056); sole.scale.set(.171,.357,.069);
        const toe=SP(.075,0xff9bb6,0,-.153,.085); toe.scale.set(.171,.18,.126);
        art.add(sole,toe,SP(.043,white,0,-.136,.164));
        break;
      }
      case 'rocket':
        art.add(band(.08,.725,0xde2d35,-.163),band(.081,.214,0x233f83,-.288));
        for(let i=0;i<6;i++) art.add(band(.083,.024,white,.164-i*.118));
        art.add(band(.089,.044,ink,-.521),band(.087,.032,ink,.184));
        break;
      case 'hoop': art.add(TO(.169,brass,0,-.168,.046),SP(.026,white,0,-.338,.046)); break;
      case 'egg': {
        const egg=SP(.061,white,0,-.04,.051); egg.scale.y=.161; art.add(egg); break;
      }
      case 'conebat': art.add(CO(.16,.602,0xe9631e,0,-.317,0),CY(.121,.123,white,0,-.404,0),B(.373,.04,.373,0xe9631e,0,-.619,0)); break;
    }
    art.updateMatrixWorld(true);
    const xyz=[],rgb=[],idx=[],v=new THREE.Vector3();
    for (const m of art.children) {
      const start=xyz.length/3, pos=m.geometry.attributes.position, c=m.material.color;
      for(let j=0;j<pos.count;j++){
        v.fromBufferAttribute(pos,j).applyMatrix4(m.matrixWorld);
        xyz.push(v.x,v.y,v.z); rgb.push(c.r,c.g,c.b);
      }
      if(m.geometry.index) for(const t of m.geometry.index.array) idx.push(start+t);
      else for(let i=0;i<pos.count;i++) idx.push(start+i);
    }
    const geom=new THREE.BufferGeometry();
    geom.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
    geom.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
    geom.setIndex(idx); geom.computeVertexNormals();
    rrProps.set(kind,geom);
  }
  return new THREE.Mesh(rrProps.get(kind),rrCloth);
}

// Rim lighting is view-relative. Share one material per side and a softer variant for the local player.
// The saved material is also used when a hit flash or stealth effect expires.
const rrTeamMaterials = [];
function rrTeamMaterial(ally,local) {
  const key = local ? 2 : ally ? 1 : 0;
  if (!rrTeamMaterials[key]) {
    const mat = rrCloth.clone();
    mat.customProgramCacheKey = () => 'king-edge-' + key;
    mat.onBeforeCompile = s => {
      rrCloth.onBeforeCompile(s);
      const colour = ally ? 'vec3(.68,1.,.018)' : 'vec3(1.,.066,.037)';
      const mixAmount = local ? '.002+.37*smoothstep(.60,.97,edge)' : '.008+.66*smoothstep(.47,.92,edge)';
      s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>',
        'outgoingLight = mix(outgoingLight,' + colour + ',' + mixAmount + ');\n#include <opaque_fragment>');
    };
    rrTeamMaterials[key] = mat;
  }
  return rrTeamMaterials[key];
}

function rrApplyKit(p,id,look) {
  if (p.custom) { p.custom.geo.dispose(); p.custom.far?.dispose(); }
  const [outfit,shoes,extra,move] = look;
  p.move = move;
  const s = {...HERO_LOOKS[id]};
  if (outfit) {
    const [top,bottom,stripe] = LOCKER_SLOTS[0].items[outfit].colours;
    Object.assign(s,{top,bottom,sleeve:top,stripe});
    if (s.hatColor) s.hatColor = top;
    if (s.coat) s.coat = top;
    if (s.collar) s.collar = stripe;
  }
  if (shoes) s.shoes = LOCKER_SLOTS[1].items[shoes].colours[0];
  if (extra) s.extra=extra;
  // Only the original outfits are in the permanent mesh cache. A changing
  // selection, or many visiting players, must not grow the cache indefinitely.
  p.look = s;
  p.custom = (outfit || shoes || extra) ? rrDress(s) : null;
  p.model = p.custom || rrCostumes.get(JSON.stringify(HERO_LOOKS[id]));
  p.distant = false;
  p.skin.geometry = p.model.geo;
}
function dressFighter(u,look) {
  const p = u?.mesh?.userData.P;
  if (!p || !Object.hasOwn(HERO_LOOKS,u.def?.id)) return;
  u.look = lockerClean(look);
  rrApplyKit(p,u.def.id,u.look);
  p.skin.userData.m0 = G.king ? rrTeamMaterial(u.team === MT,u===G.player) : rrCloth;
  if (!u.override) p.skin.material = p.skin.userData.m0;
  if (!p.handlesRemoval) {
    p.handlesRemoval = true;
    u.mesh.addEventListener('removed',() => {
      if (p.custom) { p.custom.geo.dispose(); p.custom.far?.dispose(); }
    });
  }
}

function lockerDance(p,t,k) {
  const beat = Math.sin(t*6.7), bob = Math.sin(t*13.4);
  if (p.move===1) {
    // Lean into the dab. Keep the right hand free of the face.
    p.torso.rotation.z += .32*k;
    p.torso.rotation.x += .19*k;
    p.head.rotation.x += .41*k;
    p.head.rotation.y -= .45*k;
  } else {
    const bounce = p.move===2 ? .15 : .27;
    p.torso.rotation.z += bounce*beat*k;
    p.body.rotation.y += k*.25*beat;
    if (!p.seated) p.body.position.y += k*.025*bob;
  }
  for (const arm of p.limbs) {
    const side=arm.k;
    let lift,reach,bend;
    if (p.move===1) {
      lift=side===1 ? -.78 : -.22;
      reach=side===1 ? 1.31 : 1.83;
      bend=side===1 ? -2.1 : -.13;
    } else if(p.move===2) {
      lift=-1.66+side*.88*beat; reach=.55; bend=-1.13-.36*bob;
    } else {
      lift=-1.18+.22*bob; reach=1.05+side*.39*beat; bend=-.35-.27*beat;
    }
    arm.upper.rotation.set(lerp(arm.upper.rotation.x,lift,k),side*.23,lerp(arm.upper.rotation.z,side*reach,k),'ZXY');
    arm.lower.rotation.set(lerp(arm.lower.rotation.x,bend,k),0,p.move===1 && side===1 ? -k*.48 : 0,'ZXY');
  }
}
