function makeDog() {
  const tan=0xb17c52, socks=0xeddcc5;
  const g=pooledProp('staffy',()=>{
    const head=grp(
      bodyOval(.201,.183,.207,tan,0,.612,.423),
      bodyOval(.132,.091,.113,socks,0,.546,.585),
      bodyOval(.061,.041,.035,0x201912,0,.575,.687),
      bodyOval(.21,.191,.411,tan,0,.469,0),
      bodyOval(.186,.206,.163,socks,0,.478,.237),
      CY(.18,.059,0xd93428,0,.59,.265));
    metalRod(head,[0,.524,-.301],[0,.679,-.522],.035,tan);
    for(const s of [-1,1]) {
      head.add(CO(.068,.118,tan,s*.118,.77,.403),SP(.027,0x201c18,s*.108,.644,.581));
    }
    return head;
  });
  const legs=[];
  for(const [x,z] of [[-.12,.26],[.12,.26],[-.12,-.26],[.12,-.26]]) {
    const leg=pooledProp('paw',()=>grp(bodyOval(.072,.182,.079,tan,0,-.13,0),bodyOval(.071,.055,.098,socks,0,-.279,.029)));
    leg.position.set(x,.332,z); g.add(leg); legs.push(leg);
  }
  g.userData.P={legs}; return g;
}

// ---------------------------------------------------------------- defences
// The fixed frame shares a single geometry across instances, with independent
// animation pivots for the arm, speaker stack or bin insert. Fresh clones also
// keep the hologram preview's material override away from active towers.
function makeTowerModel(id,color) {
  const key='tower/'+id+'/'+color, joint={nan:'arm',sound:'pulse',bin:'tubes'}[id];
  if(!_streetPrototypes.has(key)) {
    const source=towerParts(id,color), {head}=source.userData.P;
    head.removeFromParent();
    const moving=joint && source.userData.P[joint];
    if(moving) moving.removeFromParent();
    const root=mergeStatic(source), fixed=mergeStatic(head);
    fixed.name='head'; root.add(fixed);
    if(moving) {
      const part=mergeStatic(grp(...moving.children));
      part.position.copy(moving.position); part.rotation.copy(moving.rotation);
      part.name=joint; fixed.add(part);
    }
    _streetPrototypes.set(key,root);
  }
  const tower=_streetPrototypes.get(key).clone(), P={head:tower.getObjectByName('head')};
  if(joint) P[joint]=tower.getObjectByName(joint);
  tower.userData.P=P;
  return tower;
}

function towerParts(id, color) {
  const g = new THREE.Group(), head = new THREE.Group(); g.add(head);
  g.add(CY(1.15,.085,0x212731,0,.06,0),CY(1.108,.025,color,0,.117,0),CY(1.039,.03,0x34333b,0,.139,0));
  const P = { head };
  if (id === 'nan') {
    head.add(B(0.06, 1.3, 0.06, 0xc9a36b, -0.42, 0.6, -0.2), B(0.06, 1.3, 0.06, 0xc9a36b, 0.42, 0.6, -0.2));
    const fab = B(0.8, 1.1, 0.05, 0xf4f4f4, 0, 0.62, -0.15); fab.rotation.x = -0.45; head.add(fab);
    for (let i = 0; i < 3; i++) { const s = B(0.14, 1.1, 0.06, color, -0.28 + i * 0.28, 0.62, -0.15); s.rotation.x = -0.45; head.add(s); }
    head.add(bodyOval(.31,.36,.206,0x8fb8a8,0,.78,0),bodyOval(.129,.125,.36,0x5b4a6b,-.14,.52,.3),bodyOval(.129,.125,.36,0x5b4a6b,.14,.52,.3),
      bodyOval(.109,.061,.17,0xff9ebb,-.14,.41,.66),bodyOval(.109,.061,.17,0xff9ebb,.14,.41,.66),
      bodyOval(.176,.202,.176,0xe0b090,0,1.232,.02),bodyOval(.195,.139,.197,0xdcdce2,0,1.372,.001),SP(.1,0xdcdce2,0,1.5,-.1),bodyOval(.066,.05,.019,0x232632,-.076,1.26,.183),bodyOval(.066,.05,.019,0x232632,.076,1.26,.183),SP(.029,0xc58060,0,1.221,.193),B(.06,.011,.02,0x763d35,0,1.175,.193),bodyOval(.087,.251,.094,0x8fb8a8,-.271,.782,.138));
    const arm = new THREE.Group(); arm.position.set(0.34, 1.0, 0); arm.add(bodyOval(.085,.263,.085,0x8fb8a8,0,-.25,0),bodyOval(.094,.205,.057,0xff9ebb,0,-.6,.04)); head.add(arm); P.arm = arm;
    g.add(B(0.4, 0.7, 0.3, 0x9a2a2a, 0.85, 0.5, -0.2), B(0.42, 0.05, 0.32, 0x1d5a3a, 0.85, 0.6, -0.2), B(0.42, 0.05, 0.32, 0x1d5a3a, 0.85, 0.4, -0.2));
  } else if (id === 'fryer') {
    head.add(B(1.2, 1.0, 0.9, 0xb9bec4, 0, 0.55, 0), B(1.0, 0.06, 0.7, 0xd9a11e, 0, 1.06, 0), B(0.5, 0.3, 0.05, 0x444950, -0.2, 1.2, 0.2),
      CY(0.07, 0.9, 0x7d848c, 0.25, 1.3, 0.25), B(1.2, 0.26, 0.05, color, 0, 0.8, 0.46));
    const noz = CY(0.09, 0.7, 0x55595f, 0.25, 1.7, 0.55); noz.rotation.x = Math.PI / 2; head.add(noz);
    g.add(CY(0.24, 0.8, 0xe2671a, -0.95, 0.4, -0.3), CY(0.1, 0.12, 0x333333, -0.95, 0.86, -0.3));
  } else if (id === 'sound') {
    const spk = new THREE.Group(); head.add(spk); P.pulse = spk;
    for (let i = 0; i < 3; i++) {
      const w = 1.3 - i * 0.2;
      spk.add(B(w, 0.72, 0.8, 0x15161a, 0, 0.4 + i * 0.74, 0));
      const c1 = CY(0.26 - i * 0.03, 0.06, 0x3a3d44, -w / 4, 0.4 + i * 0.74, 0.41); c1.rotation.x = Math.PI / 2;
      const c2 = CY(0.26 - i * 0.03, 0.06, 0x3a3d44, w / 4, 0.4 + i * 0.74, 0.41); c2.rotation.x = Math.PI / 2; spk.add(c1, c2);
    }
    spk.add(B(0.9, 0.08, 0.05, MB(color), 0, 2.3, 0.4));
  } else if (id === 'bin') {
    head.add(B(0.78, 1.05, 0.86, 0x2f5d3a, 0, 0.62, 0), wheelX(0.13, 0.08, -0.36, 0.13, -0.36), wheelX(0.13, 0.08, 0.36, 0.13, -0.36), B(0.8, 0.1, 0.05, color, 0, 0.9, 0.44));
    const lid = B(0.8, 0.07, 0.9, 0x274e31, 0, 1.45, -0.5); lid.rotation.x = 1.1; head.add(lid);
    const tubes = new THREE.Group(); tubes.position.set(0, 1.15, 0); tubes.rotation.x = 0.5; head.add(tubes); P.tubes = tubes;
    for (const [x, z] of [[-0.2, 0.15], [0.2, 0.15], [0, -0.12], [-0.22, -0.2], [0.22, -0.2]]) { tubes.add(CY(0.07, 0.8, 0xe53935, x, 0.3, z), CO(0.08, 0.2, 0xffd447, x, 0.8, z)); }
  }
  g.userData.P = P; return g;
}

// ---------------------------------------------------------------- street furniture + vehicles
// A ring describes the sill height, half-width, rear and nose of a panel.
// Bevelled plan, sloping bonnet and a raked glazed cabin give each silhouette
// a different profile. Section normals stay sharp at the panel boundaries.
function bodyShell(material, rings, bevel=.15) {
  const p=[], indices=[];
  for(const [y,w,r,f] of rings) {
    const b=Math.min(w*.48,bevel,(f-r)*.35), k=b*.293;
    p.push(w-b,y,f, w-k,y,f-k, w,y,f-b, w,y,r+b, w-k,y,r+k, w-b,y,r,
           b-w,y,r, k-w,y,r+k, -w,y,r+b, -w,y,f-b, k-w,y,f-k, b-w,y,f);
  }
  for(let i=1; i<rings.length; i++) for(let j=0;j<12;j++) {
    const a=12*(i-1)+j,b=12*(i-1)+(j+1)%12;
    indices.push(a,b,a+12,b,b+12,a+12);
  }
  const k=12*(rings.length-1);
  for(let i=1;i<11;i++) indices.push(0,i+1,i,k,k+i,k+i+1);
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
  geo.setIndex(indices);
  const flat=geo.toNonIndexed();
  flat.computeVertexNormals();
  return new THREE.Mesh(flat,typeof material==='object'?material:M(material));
}
// Slender tubes meet another surface at each end, so they need no end caps.
const _rodBody=new THREE.CylinderGeometry(.5,.5,1,7,1,true);
function metalRod(g,a,b,r,mat) {
  const dir=new THREE.Vector3(b[0]-a[0],b[1]-a[1],b[2]-a[2]);
  const part=CY(r,dir.length(),mat,(b[0]+a[0])/2,(b[1]+a[1])/2,(b[2]+a[2])/2);
  part.geometry=_rodBody;
  part.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),dir.normalize());
  g.add(part); return part;
}
function bodyOval(w,h,d,col,x,y,z) {
  const s=SP(1,col,x,y,z); s.scale.set(2*w,2*h,2*d); return s;
}
// One shared reflection strip, sampled with a view-dependent reflection vector
// instead of a cubemap render for every vehicle in the street.
let _autoEnv;
function autoFinish(col,gloss=.17) {
  const key='paint/'+col+'/'+gloss;
  if(_mats.has(key)) return _mats.get(key);
  if(!_autoEnv) {
    const c=mkCanvas(512,128), a=c.getContext('2d');
    artFade(a,0,0,512,72,'#446e92','#aedbf6');
    artFade(a,0,72,512,56,'#253956','#0a111e');
    for(let x=0;x<512;) {
      const w=rnd(9,42), y=rnd(20,65);
      artBox(a,'#1a283b',x,y,w,78-y);
      for(let xx=x+2;xx<x+w-3;xx+=5) for(let yy=y+3;yy<70;yy+=6)
        if(Math.random()<.34) artBox(a,pick(['#79a6c9','#d39260','#ffcb72']),xx,yy,3,4);
      if(Math.random()<.4) artPool(a,x,67,13,10,'#fdb664');
      x+=w;
    }
    _autoEnv=texFrom(c); _autoEnv.mapping=THREE.EquirectangularReflectionMapping;
  }
  const m=new THREE.MeshPhongMaterial({color:col,specular:0xa9deed,shininess:59,envMap:_autoEnv,
    combine:THREE.MixOperation,reflectivity:gloss});
  _mats.set(key,m); return m;
}
// Only the tyre and hub need a closed volume. Spokes and trim sit flush
// against the outward-facing sidewall, avoiding several nested cylinders.
const _tyreArc=new THREE.TorusGeometry(1,.096,3,12,Math.PI);
const _tyreBody=new THREE.CylinderGeometry(1,1,1,16);
const _alloyRing=new THREE.RingGeometry(.595,.71,16);
function roadWheel(g,x,r,z,archX=0) {
  const s=Math.sign(x)||1;
  const tyre=new THREE.Mesh(_tyreBody,M(0x111419));
  tyre.scale.set(r,r*.62,r);
  tyre.rotation.z=Math.PI/2; tyre.position.set(x,r,z);
  const rim=new THREE.Mesh(_alloyRing,M(0x92979c));
  rim.scale.setScalar(r); rim.rotation.y=s*Math.PI/2;
  rim.position.set(x+s*r*.327,r,z);
  g.add(tyre,rim,wheelX(r*.219,r*.09,x+s*r*.337,r,z,0xaca9ac));
  if(archX) {
    const arch=new THREE.Mesh(_tyreArc,M(0x161a21));
    arch.rotation.y=Math.PI/2; arch.scale.setScalar(r*1.12);
    arch.position.set(s*archX,r,z); g.add(arch);
  }
  for(let j=0;j<5;j++) {
    const t=j*TAU/5;
    const spoke=PL(r*.109,r*.49,M(0xaaa9ac),x+s*r*.331,r+Math.cos(t)*r*.38,z+Math.sin(t)*r*.38);
    spoke.rotation.set(t+.12,s*Math.PI/2,0); g.add(spoke);
  }
}
function carModel(color, kind='car') {
  const cab=kind==='cab', van=kind==='van';
  const body=autoFinish(cab?0x10121a:color,.12), glass=autoFinish(0x132331,.23);
  const dark=0x11151d, trim=0x888b8d;
  const l=van?2.48:cab?2.24:2.13,w=van?.994:.94, base=van?1.16:cab?1.07:.945;
  const top=van?2.02:cab?1.75:1.46;
  const f=van?1.99:cab?1.03:1.2,r=van?-2.42:cab?-1.96:-1.69;
  const ft=van?1.53:cab?.8:.49,rt=van?-2.4:cab?-1.68:-1.07;
  const wt=van?.94:cab?.84:.73;
  const g=grp(
    bodyShell(dark,[[.22,w-.12,-l+.08,l-.08],[.31,w,-l,l],[.42,w,-l,l]]),
    bodyShell(body,[[.365,w-.015,-l+.01,l-.01],[.52,w,-l,l],[.77,w,-l,l],[.82,w-.016,-l+.04,l-.075],[.85,w-.029,-l+.114,l-.146],[base,w-.055,r,f]],.21),
    bodyShell(glass,[[base,w-.055,r,f],[top,wt,rt,ft]],.11),
    bodyShell(body,[[top-.01,wt+.01,rt-.015,ft+.02],[top+.046,wt-.012,rt+.035,ft-.045],[top+.09,wt-.18,rt+.24,ft-.22]],.105),
    B(1.03,.21,.04,dark,0,.66,l),
    B(.51,.13,.035,0xfff3de,0,.484,l+.017),
    B(.53,.125,.035,0xe8bb29,0,.55,-l-.012),
    B(.78,.039,.06,trim,0,.754,-l),
    B(.72,.04,.04,MB(0xde2735),0,top-.015,rt-.02)
  );
  const plate=van?'DV12 VAN':cab?'TX69 CAB':'SE69 RML';
  const rear=PL(.496,.106,labelMat([plate],'#eabe55','#211613',192,48,FONT_D),0,.55,-l-.034);
  rear.rotation.y=Math.PI;
  g.add(rear,PL(.48,.106,labelMat([plate],'#eae6d4','#1a1821',192,48,FONT_D),0,.485,l+.04));
  for(const [zz,hh] of [[f,.0],[ft,-.026]]) {
    g.add(B(2*(hh?wt:w-.05)-.18,.041,.04,dark,0,(hh?top:base)+hh,zz+.008));
  }
  for(const x of [-.61,.07]) metalRod(g,[x,base+.013,f+.019],[x+.49,base+.038,f-.006],.011,dark);
  if(cab) {
    g.add(B(.45,.14,.18,dark,0,1.9,.36),PL(.4,.105,labelMat(['TAXI'],'#ffbe43','#231509',128,40,FONT_D,true),0,1.9,.46));
    for(let j=-5;j<=5;j++) g.add(B(.025,.2,.021,trim,j*.07,.66,l+.026));
  } else {
    for(let j=0;j<3;j++) g.add(B(.87,.013,.027,trim,0,.57+j*.07,l+.022));
  }
  if(van) {
    g.add(bodyShell(body,[[base-.018,.973,-2.455,.69],[top+.008,.958,-2.424,.67]],.1));
    g.add(B(.022,1.13,.021,dark,0,1.43,-2.452));
  }
  for(const s of [-1,1]) {
    const x=s*(w-.057);
    for(const zz of [-1,1]) roadWheel(g,s*(w-.058),van?.38:.345,zz*(van?1.59:1.37),w);
    metalRod(g,[x,base,f-.1],[wt*s,top,ft-.11],.051,body);
    metalRod(g,[x,base,r+.11],[wt*s,top,rt+.1],.075,body);
    const split=van?.68:cab?-.12:-.28;
    metalRod(g,[x,base,split],[wt*s,top,split],.05,dark);
    g.add(B(.025,.03,f-r-.2,trim,x,base,r+(f-r)*.5),
      B(.018,.035,l*.86,dark,s*w,.526,0),
      B(.025,.035,1.96,trim,s*w,.29,0),
      B(.02,.04,.168,trim,s*w,.756,split+.15),
      B(.012,.4,.015,dark,s*w,.57,split),
      B(.11,.064,.08,dark,x+s*.02,base+.13,f-.37),
      bodyOval(.132,.07,.095,body,x+s*.127,base+.17,f-.41),
      B(.36,.153,.055,dark,s*.663,.675,l-.003),
      B(.29,.068,.035,MB(0xffefc6),s*.659,.701,l+.023),
      B(.083,.05,.035,MB(0xfca338),s*.78,.619,l+.021),
      B(.383,.14,.06,0x690f18,s*.653,.692,-l),
      B(.346,.058,.05,MB(0xff3323),s*.653,.716,-l-.024));
    if(cab) metalRod(g,[x,base,-1.2],[wt*s,top,-1.16],.036,body);
    if(van) {
      const lab=PL(2.7,.78,labelMat(['DAVE’S REMOVALS','WE NICK IT, YOU KEEP IT'],'#f4f2e8','#132b56',384,112,FONT_D),s*.98,1.57,-.87);
      lab.rotation.y=s*Math.PI/2; g.add(lab);
    } else g.add(B(.028,.04,.142,trim,s*w,.75,split-.79));
  }
  return g;
}
const _streetPrototypes = new Map();
function pooledProp(key, make) {
  if(!_streetPrototypes.has(key)) _streetPrototypes.set(key,mergeStatic(make()));
  return _streetPrototypes.get(key).clone();
}
function busModel() {
  return pooledProp('n69',()=>{
    const red=autoFinish(0xe11d25,.08), glass=autoFinish(0x182635,.29), dark=0x161823;
    const g=grp(
      bodyShell(red,[[.28,1.19,-5.2,5.24],[.55,1.27,-5.29,5.32],[4.2,1.27,-5.29,5.28],[4.4,1.12,-5.21,5.15]],.24),
      B(2.38,.16,10.64,dark,0,.38,0),
      PL(2.05,.41,labelMat(['N69   NOWHERE VIA EVERYWHERE'],'#0e0e0e','#ffc048',512,96,FONT_D,true),0,2.77,5.35)
    );
    for(const s of [-1,1]) {
      const xx=1.28*s;
      for(const z of [-3.4,3.55]) roadWheel(g,s*1.155,.516,z,1.27);
      for(const y of [1.81,3.6]) {
        g.add(B(.042,1.18,9.92,glass,xx,y,0),B(2.23,1.15,.05,glass,0,y,5.324),
          B(.04,.039,9.9,MB(0xf3cd95),xx*1.019,y+.456,0),
          B(2.05,.048,.04,MB(0xffe09a),0,y+.478,5.361));
        for(let i=-4;i<=4;i++){
          g.add(B(.08,1.19,.085,dark,xx*1.01,y,i*1.14),
            B(.045,.37,.48,0x383241,xx*1.004,y-.369,i*1.14+.29));
          if((i+(y>2?1:0))%3===0) g.add(bodyOval(.044,.137,.11,0x1c202b,xx*1.009,y-.047,i*1.14+.29),bodyOval(.06,.17,.195,0x21222b,xx*1.007,y-.257,i*1.14+.29));
        }
      }
      const ad=PL(7.36,.537,labelMat(['THIS BUS IS ON DIVERSION. FOREVER.'],'#ffffff','#cc162d',512,64,FONT_D),s*1.294,2.71,0);
      ad.rotation.y=s*Math.PI/2; g.add(ad);
      g.add(B(.435,.116,.06,MB(0xfff0c4),s*.786,.744,5.341),
        B(.12,.23,.085,dark,s*1.4,2.14,5.04),
        B(.45,.19,.07,MB(0xd8211e),s*.78,.78,-5.29));
      for (const z of [-.51,3.97]) {
        g.add(B(.034,1.96,.944,dark,xx*1.046,1.32,z));
        for (const k of [-1,1]) g.add(B(.029,1.57,.37,glass,xx*1.062,1.4,z+k*.23));
      }
    }
    return g;
  });
}
function motorModel() { return pooledProp('threeWheeler',makeMotor); }
function makeMotor() { // the Firm's three-wheeler
  const g = new THREE.Group(), y = 0xf2c200;
  g.add(bodyShell(y,[[.29,.68,-1.53,1.32],[.86,.75,-1.56,1.35],[1.22,.72,-1.527,.67],[1.83,.67,-1.44,.005]]),bodyShell(autoFinish(0x132331,.23),[[1.28,.696,-1.35,.639],[1.793,.651,-1.35,.098]]),B(1.19,.05,1.24,y,0,1.827,-.7), wheelX(0.3, 0.2, 0, 0.3, 1.1), wheelX(0.3, 0.2, -0.75, 0.3, -1.1), wheelX(0.3, 0.2, 0.75, 0.3, -1.1),
    B(0.3, 0.14, 0.05, MB(0xfff3c0), -0.45, 0.9, 1.36), B(0.3, 0.14, 0.05, MB(0xfff3c0), 0.45, 0.9, 1.36));
  const m = labelMat(['DODGY & SONS', 'LONDON · PARIS · BASILDON'], '#f2c200', '#111111', 256, 96, FONT_D);
  const a = PL(2.4, 0.8, m, 0.76, 0.95, -0.2); a.rotation.y = Math.PI / 2; const b = PL(2.4, 0.8, m, -0.76, 0.95, -0.2); b.rotation.y = -Math.PI / 2; g.add(a, b);
  return g;
}
function bikeModel() { return pooledProp('bike',makeBike); }
function makeBike() {
  const g = new THREE.Group(), c = 0xc8f000;
  const w1 = TO(0.33, 0x15161a, 0, 0.33, 0.55), w2 = TO(0.33, 0x15161a, 0, 0.33, -0.55); w1.rotation.y = w2.rotation.y = Math.PI / 2;
  g.add(w1, w2, B(0.08, 0.1, 1.1, c, 0, 0.6, 0), B(0.08, 0.5, 0.08, c, 0, 0.8, -0.3), B(0.5, 0.06, 0.06, 0x222222, 0, 1.05, 0.5), B(0.07, 0.5, 0.07, c, 0, 0.8, 0.5), B(0.3, 0.2, 0.3, 0x3a3d44, 0, 0.95, 0.7));
  return g;
}
function pramModel() { return pooledProp('pram',makePram); }
function makePram() {
  const g = new THREE.Group();
  g.add(B(0.6, 0.4, 0.9, 0xff4d9d, 0, 0.7, 0.5), B(0.62, 0.3, 0.4, 0x222222, 0, 0.98, 0.3), B(0.5, 0.05, 0.05, 0x777c82, 0, 1.05, -0.05),
    wheelX(0.16, 0.06, -0.32, 0.16, 0.2), wheelX(0.16, 0.06, 0.32, 0.16, 0.2), wheelX(0.16, 0.06, -0.32, 0.16, 0.85), wheelX(0.16, 0.06, 0.32, 0.16, 0.85),
    CY(0.06, 0.16, 0xd8dde3, -0.12, 0.98, 0.6), CY(0.06, 0.16, 0xd8dde3, 0.1, 0.98, 0.7), CY(0.06, 0.16, 0xd8dde3, 0.0, 0.98, 0.5));
  return g;
}
function lampModel(side=1) {
  const g=grp(CY(.076,6.22,0x292f38,0,3.11,0),CY(.117,1.35,0x1f242a,0,.675,0),
    CY(.16,.14,0x121720,0,.07,0),CY(.093,.13,0x595a54,0,1.35,0),
    CY(.082,.11,0xe3be4e,0,2,0),B(.71,.124,.34,0x2f333c,-1.2*side,6.624,0),
    B(.6,.056,.284,MB(0xffdf9a),-1.2*side,6.52,0));
  metalRod(g,[0,6.14,0],[-.36*side,6.56,0],.068,0x252932);
  metalRod(g,[-.35*side,6.56,0],[-1*side,6.6,0],.058,0x252932);
  return g;
}
let _leafMat;
function leafMaterial() {
  if (_leafMat) return _leafMat;
  const c=mkCanvas(192,192), a=c.getContext('2d');
  // A single cutout spray is shared by every crown. Darker in the centre.
  for(let i=0;i<530;i++) {
    const t=rnd(TAU), r=Math.sqrt(rnd())*82, x=96+Math.cos(t)*r, y=96+Math.sin(t)*r;
    a.fillStyle=r<61?pick(['#202e27','#3a473a','#3a513a','#455033']):pick(['#4e6e49','#7b8249','#636731','#917334']);
    a.beginPath(); a.ellipse(x,y,rnd(4,11),rnd(2,5),t+rnd(-.8,.8),0,TAU); a.fill();
  }
  _leafMat=new THREE.MeshLambertMaterial({map:texFrom(c),side:THREE.DoubleSide,alphaTest:.42});
  return _leafMat;
}
function treeModel() {
  const g=grp(CY(.167,2.92,0x382a22,0,1.46,0),B(1.12,.064,1.12,0x171920,0,.032,0));
  for(let n=-4;n<=4;n++) g.add(B(.039,.018,1.08,0x424441,n*.12,.069,0));
  const seed=rnd(TAU);
  for(let i=0;i<7;i++) {
    const t=i*2.4+seed, len=1.39-i*.14, dx=Math.cos(t),dz=Math.sin(t), x=dx*len,z=dz*len,y=3.25+i*.37;
    metalRod(g,[0,1.8+i*.17,0],[x*.46,y-.8,z*.46],.083,0x3c342e);
    metalRod(g,[x*.46,y-.8,z*.46],[x,y+.18,z],.046,0x483e31);
    metalRod(g,[x*.46,y-.8,z*.46],[x+dz*.42,y,z-dx*.42],.028,0x3c342e);
    for(let k=0;k<5;k++) {
      const leaf=PL(rnd(1.54,2.6),rnd(1.4,2.38),leafMaterial(),x+rnd(-.4,.4),y+rnd(-.39,.43),z+rnd(-.4,.4));
      leaf.rotation.set(rnd(-1.2,1.2),t+k*1.28,rnd(-.8,.8)); g.add(leaf);
    }
  }
  return g;
}
function phoneBox() {
  const red=0xb51a25;
  const g=grp(B(.923,2.34,.923,red,0,1.17,0),B(1,.12,1,0x3a2126,0,.06,0),
    B(1,.1,1,red,0,2.292,0),bodyOval(.585,.226,.585,red,0,2.31,0));
  for(let k=0;k<4;k++) {
    const p=grp(B(.788,1.68,.055,autoFinish(0x181f21,.23),0,1.16,.461),
      PL(.812,.147,labelMat(['TELEPHONE'],'#fbe8ba','#261e17',256,48,FONT_D,true),0,2.128,.473),
      B(.72,.023,.041,MB(0xffdeaa),0,1.97,.491));
    for(const x of [-.43,-.225,.225,.43]) p.add(B(.035,1.69,.062,red,x,1.15,.487));
    for(let j=0;j<=8;j++) p.add(B(.857,.025,.064,red,0,.312+j*.21,.49));
    p.rotation.y=k*Math.PI*.5; g.add(p);
  }
  g.add(B(.029,.24,.036,0xb38d54,.398,.973,.537)); return g;
}
function wheelieBin(c=0x2f5d3a) {
  return grp(bodyShell(c,[[.097,.26,-.3,.3],[.98,.31,-.36,.36]],.066),
    B(.67,.082,.765,c,0,1.013,0),B(.648,.037,.75,0x1c2327,0,.96,0),
    B(.52,.041,.084,c,0,1.048,-.36),
    wheelX(.1,.06,-.28,.1,-.3),wheelX(.1,.06,.28,.1,-.3),
    PL(.24,.26,labelMat(['COUNCIL','NO ASH'],'#e0e4dc','#192a2c',96,96,FONT_D),0,.76,.363));
}
function skipModel() {
  const ochre=0xc28329;
  const g=grp(bodyShell(ochre,[[.047,.832,-1.32,1.32],[1.154,1,-1.72,1.72]],.056),
    B(2.08,.124,3.51,0xd1973c,0,1.143,0),B(1.85,.132,3.27,0x313033,0,1.17,0));
  for(const s of [-1,1]) {
    for(const z of [-1.04,0,1.04]){
      const rib=B(.082,1.03,.07,0x916029,s*.93,.59,z); rib.rotation.z=-s*.15; g.add(rib);
    }
    const plate=PL(.79,.35,labelMat(['NO FLY TIPPING'],'#f9d839','#171b22',160,64,FONT_D),s*.983,.722,.51);
    plate.rotation.y=s*Math.PI/2;g.add(plate);
    const warn=PL(1.19,.23,labelMat(['< < <   KEEP CLEAR   > > >'],'#b1162b','#fff4cf',256,54,FONT_D),0,.91,s*1.67);
    warn.rotation.y=s<0?Math.PI:0;g.add(warn);
  }
  for(let i=0;i<17;i++){
    const x=rnd(-.57,.57),z=rnd(-1.15,1.15);
    const item=i%2?bodyOval(.31,.254,.38,0x202125,x,1.27,z)
      :B(rnd(.23,.6),rnd(.17,.35),rnd(.32,.87),pick([0x826148,0xa09681,0x939999]),x,1.335,z);
    item.rotation.set(rnd(-.35,.35),rnd(TAU),rnd(-.42,.42));g.add(item);
  }
  return g;
}
function benchModel() {
  const g=grp();
  for(let i=0;i<4;i++) {
    g.add(B(1.81,.056,.115,0x905936,0,.506,-.16+i*.134));
    if(i<3) g.add(B(1.81,.117,.063,0x7e4d33,0,.68+i*.144,-.23-i*.026));
  }
  for(const s of [-1,1]) {
    g.add(B(.08,.452,.39,0x272c30,s*.72,.226,0));
    metalRod(g,[s*.72,.402,-.222],[s*.72,1.03,-.326],.04,0x2e3437);
    metalRod(g,[s*.72,.686,-.234],[s*.72,.686,.221],.032,0x2e3437);
    metalRod(g,[s*.72,.686,.212],[s*.72,.49,.212],.032,0x2e3437);
  }
  return g;
}
function coneModel() {
  return grp(B(.42,.06,.42,0x191a20,0,.032,0),CO(.172,.63,0xf66322,0,.37,0),CY(.102,.128,0xf2ebe1,0,.379,0));
}
function shelterModel() {
  const red=0xc8102e,grey=0x282d36;
  const g=grp(B(3.6,.123,1.53,red,0,2.49,0),B(3.52,.064,1.47,grey,0,2.41,0),
    B(3.12,.037,.09,MB(0xffecca),0,2.344,.31),B(2.6,.08,.4,red,0,.55,-.4),
    B(3.4,1.76,.05,M(0x9fc4d6,{transparent:true,opacity:.29,depthWrite:false}),0,1.4,-.68),
    B(.08,3.0,.08,grey,2.4,1.5,0),B(.444,.74,.076,grey,2.4,2.69,0),
    PL(.389,.66,labelMat(['DODGY LANE','N69','NIGHT BUS'],'#ede9d8','#141b26',128,192,FONT_D,true),2.4,2.69,.047),
    PL(1.23,1.79,labelMat(['LAST BUS','01.43','N69 / WESTBOUND'],'#ba3e26','#fff2dd',256,384,FONT_D,true),1,1.382,-.637));
  for(const x of [-1.7,.321,1.7]) g.add(B(.09,2.45,.1,grey,x,1.225,-.65));
  const ring=TO(.269,red,2.4,3.34,0); g.add(ring,B(.68,.12,.08,0x222c43,2.4,3.34,.03));
  return g;
}
function mattressModel() { const m = B(1.4, 2.0, 0.26, 0xd9d2c2, 0, 0.98, 0); m.rotation.x = -0.22; return grp(m, B(0.5, 0.4, 0.02, 0xa8946e, 0.2, 1.2, 0.17)); }
const _fruitGeo = new THREE.IcosahedronGeometry(.106,0);
function stallModel(c1,c2) {
  const g=grp(B(3,.9,1.4,0x604431,0,.45,0));
  for(const s of [-1,1]) {
    for(const d of [-1,1]) g.add(CY(.045,2.4,0x2c3036,1.45*s,1.2,.65*d));
    for(let i=0;i<6;i++) {
      const col=i%2?c1:c2, x=-1.3+i*.52;
      const roof=B(.52,.058,.884,col,x,2.515,.403*s);
      roof.rotation.x=s*.255;
      g.add(roof,B(.516,.198,.049,col,x,2.307,.826*s));
    }
    const sign=PL(1.6,.4,labelMat(['PAAAND A BOWL'],'#fdd835','#111111',256,64,FONT_D,true),0,2.143,.866*s);
    sign.rotation.y=s<0?Math.PI:0;
    g.add(sign,B(2.57,.043,.06,MB(0xffe29d),0,2.26,.34*s));
  }
  const fruit=[0xf28c28,0xd32f2f,0x7cb342,0xfdd835,0x8e24aa];
  for(let i=0;i<5;i++) {
    const x=-1.2+i*.6;
    g.add(B(.557,.137,1.091,0x947152,x,.97,0));
    for(let k=0;k<12;k++) {
      const f=new THREE.Mesh(_fruitGeo,M(fruit[i]));
      f.position.set(x+((k%3)-1)*.176,rnd(1.061,1.151),(Math.floor(k/3)-1.5)*.247);
      g.add(f);
    }
  }
  return g;
}
function pigeonStatue() {
  const br=0x638074;
  const g=grp(bodyShell(0x837b70,[[.1,.94,-.94,.94],[1.4,.755,-.755,.755]],.07),
    B(2.1,.2,2.1,0x7a756c,0,.1,0),B(1.84,.155,1.84,0x9d9183,0,1.467,0),
    bodyOval(.412,.481,.726,br,0,2.132,0),bodyOval(.318,.427,.344,br,0,2.432,.312),
    SP(.274,br,0,2.757,.447),bodyOval(.076,.059,.181,0xc79e55,0,2.726,.755),
    bodyOval(.269,.069,.542,0x39524c,0,2.014,-.653),
    PL(1.3,.5,labelMat(['THE UNKNOWN PIGEON','ATE A WHOLE KEBAB / 2009'],'#2a2623','#d9c9a0',256,96,FONT_D),0,.85,.91));
  for(const d of [-1,1]) {
    g.add(bodyOval(.155,.312,.674,0x445f55,.327*d,2.186,-.201),
      CY(.049,.29,br,d*.18,1.644,0),SP(.053,0xbe9d58,d*.21,2.8,.601),SP(.033,0x16181d,d*.232,2.803,.625));
  }
  return g;
}
function barrierModel() {
  const g = grp(B(0.1, 1.1, 0.5, 0x2c3036, -1.4, 0.55, 0), B(0.1, 1.1, 0.5, 0x2c3036, 1.4, 0.55, 0));
  g.add(PL(3.0, 0.7, labelMat(['ROAD CLOSED', 'SINCE 2011'], '#c8102e', '#ffffff', 256, 64, FONT_D), 0, 0.85, 0.06));
  const b = PL(3.0, 0.7, g.children[2].material, 0, 0.85, -0.06); b.rotation.y = Math.PI; g.add(b);
  return g;
}
function speakerModel(color) { return pooledProp('speaker/'+color,()=>makeSpeaker(color)); }
function makeSpeaker(color) {
  const g = new THREE.Group();
  g.add(B(1.6, 2.2, 1.2, 0x15161a, 0, 1.1, 0), B(1.4, 0.08, 0.05, MB(color), 0, 2.0, 0.61));
  const c1 = CY(0.5, 0.08, 0x3a3d44, 0, 0.7, 0.61), c2 = CY(0.3, 0.08, 0x3a3d44, 0, 1.55, 0.61); c1.rotation.x = c2.rotation.x = Math.PI / 2; g.add(c1, c2);
  return g;
}
function urnModel() { return pooledProp('urn',makeUrn); }
function makeUrn() { return grp(CY(0.32, 0.7, 0xc9ced4, 0, 0.6, 0), CY(0.34, 0.06, 0x8a8f96, 0, 0.97, 0), B(0.5, 0.25, 0.5, 0x6b4a2b, 0, 0.13, 0), B(0.08, 0.08, 0.16, 0x222222, 0, 0.4, 0.36), CY(0.1, 0.12, 0xf4f4f4, 0.5, 0.06, 0.2)); }
