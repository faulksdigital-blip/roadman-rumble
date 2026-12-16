// Street objectives share the same short stretch of road. All models are
// built once per session. Geometry and textures survive a rematch.
function raveTrolley() {
  const chrome=autoFinish(0xbdd2db,.33), rubber=0x12141b, orange=0xff5321;
  const frame=grp(), cargo=grp(), root=grp(), wheels=[];
  const cable=(a,b,r=.014,m=chrome)=>metalRod(frame,a,b,r,m);
  const led=new THREE.MeshBasicMaterial({color:0xfedf70});
  led.userData.keepSeparate=true;
  // Flared basket, interlocking lower runners, orange hand grip, coin lock.
  for(const sign of [-1,1]) {
    const x=sign*.62;
    cable([x,.32,-.91],[x,.32,.91],.036);
    cable([x,.32,-.86],[x,.67,-.58],.036);
    cable([x,.32,.74],[x,1.57,1.12],.036);
    cable([x,.32,.56],[x,.65,.28],.032);
    for(let j=0;j<6;j++){
      const k=j/5, y=.65+.68*k, w=.606+.056*k, d=.72+.175*k;
      const r=j===5?.027:j===0?.019:.009;
      cable([w*sign,y,-d],[w*sign,y,d],r);
      cable([-w,y,sign*d],[w,y,sign*d],r);
    }
    for(let i=-6;i<=6;i++) cable([.606*sign,.65,i*.11],[.662*sign,1.33,i*.137],.009);
    for(let i=-5;i<=5;i++) cable([i*.107,.65,.72*sign],[i*.117,1.33,.895*sign],.009);
    for(const s of [-1,1]) {
      const z=.845*s;
      frame.add(CY(.068,.1,chrome,x,.292,z),B(.173,.059,.17,orange,x,.346,z));
      const wheel=grp(wheelX(.147,.085,0,0,0,rubber),wheelX(.088,.09,0,0,0,0x919caa),wheelX(.034,.102,0,0,0,orange));
      wheel.add(B(.096,.024,.158,0xe2e8f0));
      const tyre=mergeStatic(wheel,false); tyre.position.set(x,.152,z);
      wheels.push(tyre);root.add(tyre);
    }
    cable([-.62,.32,.91*sign],[.62,.32,.91*sign],.035);
    cable([-.62,.675,.68*sign],[.62,.675,.68*sign],.035);
  }
  cable([-.69,1.57,1.12],[.69,1.57,1.12],.055,orange);
  frame.add(B(.126,.12,.17,rubber,.5,1.56,1.12),B(.08,.008,.018,chrome,.5,1.58,1.208));
  for(let i=0;i<5;i++) {
    const link=TO(.024,0xbdbbb8,.61,1.51-i*.037,1.18);
    link.rotation.y=(i%2)*Math.PI*.5;frame.add(link);
  }
  // Front and rear cabinets, with independent concentric lights and rubber surrounds.
  for(const side of [-1,1]) {
    const rack=grp();
    rack.rotation.y=side===1?0:Math.PI; cargo.add(rack);
    const speaker=(x,y,z,r,d,c)=>{
      const part=CY(r,d,c,x,y,z); part.rotation.x=Math.PI/2;rack.add(part);
    };
    rack.add(B(1.05,1.42,.528,0x191925,0,1.4,.399),
      B(.98,1.34,.041,0x30313e,0,1.4,.667));
    for(const x of [-.48,.48]) for(const y of [.74,2.06]){
      rack.add(B(.094,.087,.59,chrome,x,y,.42),B(.046,.028,.011,rubber,x,y,.721));
    }
    for(const [x,y,r] of [[0,1.189,.421],[-.252,1.82,.177],[.252,1.82,.177]]) {
      speaker(x,y,.7,r,.035,0x111019);
      const rim=new THREE.Mesh(GEO.torus,led);
      rim.position.set(x,y,.727);rim.scale.setScalar(1.72*r); rack.add(rim);
      speaker(x,y,.722,.77*r,.047,0x08090d);
      speaker(x,y,.748,.639*r,.008,0x343a4f);
      speaker(x,y,.756,.55*r,.008,0x161828);
      rack.add(bodyOval(r*.32,r*.32,.047,chrome,x,y,.748));
    }
    for(const x of [-.53,.53]) rack.add(B(.026,1.43,.061,orange,x,1.4,.48));
  }
  // Two-tone high tops hanging from the frame and a crate of energy drinks.
  for (let i=0;i<2;i++) {
    const shoe=grp(
      bodyShell(0xf7f8eb,[[0,.122,-.263,.29],[.062,.142,-.28,.32],[.1,.136,-.268,.33]],.1),
      bodyShell(0xff491b,[[.082,.137,-.267,.322],[.13,.131,-.252,.295],[.177,.127,-.254,.17],[.284,.106,-.26,-.063]],.098),
      bodyShell(0x161824,[[.245,.12,-.26,-.068],[.29,.118,-.262,-.066]],.064));
    for(let l=0;l<4;l++) metalRod(shoe,[-.09,.245-.022*l,.016+.047*l],[.09,.232-.022*l,.046+.047*l],.008,0xfefbe8);
    shoe.position.set(.783,.54+i*.164,(i-.5)*.57); shoe.rotation.x=.62;shoe.rotation.z=-.23;
    frame.add(shoe);
    cable([.665,1.33,.21],[.841,shoe.position.y+.28,shoe.position.z-.026],.009,0xf6efcf);
  }
  for(let i=0;i<4;i++) {
    const can=grp(CY(.084,.297,i%2?0x7c2ad4:0xb4f919),CY(.077,.018,chrome,0,.153),CY(.081,.021,chrome,0,-.144),CY(.085,.097,0x12131d),CY(.086,.027,led));
    can.position.set(-.65,1.39,i*.267-.43);can.rotation.z=.234+i*.07;
    cargo.add(can);
  }
  const plate=labelMat(['NO CHANGE'],'#18111b','#fff5a4',256,60,FONT_D,true);
  for(const s of [-1,1]){
    const plateMesh=PL(.82,.183,plate,0,1.02,s*.841); plateMesh.rotation.y=s>0?0:Math.PI;
    frame.add(plateMesh);
  }
  const shell=mergeStatic(frame), stack=mergeStatic(cargo);
  // Personal material copies let the trolley fade if it blocks the camera.
  const materials=new Set(), own=new Map();
  root.add(shell,stack);
  root.traverse(o=>{
    if(!o.isMesh)return;
    const mat=o.material;
    if(!own.has(mat))own.set(mat,mat===led ? mat : mat.clone());
    o.material=own.get(mat);materials.add(o.material);
  });
  const light=paradeSpill(4.8,5.5);
  const contact=paradeSpill(2.56,3.56);
  contact.material.blending=THREE.NormalBlending;
  contact.material.color.setHex(0x0a0912);
  contact.material.opacity=.8;
  contact.position.y=.073;
  contact.renderOrder=1;
  root.add(light,contact);
  return {root,stack,wheels,led,light,materials,finish:0};
}
function paradeSpill(w,h) {
  const c=mkCanvas(128,128), ctx=c.getContext('2d');
  const g=ctx.createRadialGradient(64,64,0,64,64,64);
  g.addColorStop(0,'#fff');g.addColorStop(.54,'#ffffff6c');g.addColorStop(1,'#ffffff00');
  ctx.fillStyle=g;ctx.fillRect(0,0,128,128);
  const m=new THREE.MeshBasicMaterial({map:texFrom(c),transparent:true,depthWrite:false,
    blending:THREE.AdditiveBlending,opacity:.45});
  const plane=PL(w,h,m,0,.071,0);plane.rotation.x=-Math.PI/2;return plane;
}

// The two walk-through shop fronts. The centre is a delivery bay, with
// shutters on the serving windows and a breakaway grille above the road.
function gateMaterials() {
  const albedo=mkCanvas(384,240), light=mkCanvas(384,240);
  frontGlass(albedo.getContext('2d'),light.getContext('2d'),0,0,384,240,0);
  const glass=new THREE.MeshLambertMaterial({map:texFrom(albedo),emissiveMap:texFrom(light),emissive:0xffefef});
  const skin=mkCanvas(512,512), q=skin.getContext('2d');
  for(let i=0;i<512;i+=16){
    artFade(q,0,i,512,16,'#88909f','#353e4a');
    artBox(q,'#212126',0,i,512,3);
    artBox(q,'#c2cbdf',0,i+3,512,1);
    for(const x of [8,54,456,503])artBox(q,'#222431',x,i+8,2,2);
  }
  speckle(q,0,0,512,512,7000,['#e6dcdb','#212936','#0c121a'],.28,2.3);
  for(const [size,word,y] of [[94,'SORRY',205],[108,'CLOSED',316]]) {
    q.save();q.translate(256,y);q.rotate(-.11);q.font=size+'px '+FONT_D;
    q.textAlign='center';q.fillStyle='#142338c0';q.fillText(word,2,5);
    q.fillStyle='#fff5c8c0';q.fillText(word,0,0);q.restore();
  }
  return {glass,slat:texFrom(skin)};
}
function shopArch(team,materials) {
  const root=grp(),building=grp(),header=grp(),signs=[],shades=[],spills=[],roller=grp();
  const panel=()=>new THREE.MeshLambertMaterial({map:materials.slat.clone(),side:THREE.DoubleSide});
  const blindsMat=panel(), grilleMat=panel();
  const trim=new THREE.MeshBasicMaterial({color:0xffffff});
  trim.userData.keepSeparate=true;
  const dark=0x131825, steel=0x5d6570;
  root.position.z=sideOf(team)*(SHOP_Z+1.5);
  root.rotation.y=team===0?Math.PI:0;
  for(const side of [-1,1]) {
    const x=side*7.75;
    building.add(B(3.2,4.48,1.7,dark,x,2.24,-.85),B(3.36,.15,2.04,steel,x,4.42,-.85),
      B(3.19,.16,1.87,steel,x,.1,-.8),B(3.18,.112,.145,trim,x,.72,.048),
      PL(2.85,2.44,materials.glass,x,1.995,.029),
      B(3.22,.138,.41,steel,x,.88,.13),
      B(3.28,.238,.37,steel,x,3.36,.15));
    const blinds=grp(PL(2.9,2.36,blindsMat,0,-1.18,0),
      B(2.94,.09,.084,dark,0,-2.348,0),B(2.94,.035,.089,trim,0,-2.36,.005));
    blinds.position.set(x,3.31,.079);shades.push(blinds);root.add(blinds);
    for(const dir of [-1,1]) {
      building.add(B(.135,4.42,1.88,steel,x+dir*1.53,2.21,-.85),
        B(.072,3.98,.115,trim,x+dir*1.53,2.11,.069));
      for(let k=0;k<4;k++) building.add(B(.024,.084,1.53,k%2?steel:0x3f4c64,x+dir*1.605,1+k*.27,-.85));
    }
    const back=PL(2.85,2.44,materials.glass,x,1.995,-1.73);back.rotation.y=Math.PI;
    building.add(back);
    // Striped extension awning and its rolled hem.
    for(let i=-5;i<=5;i++) {
      const ink=i%2?0xfdf1d0:trim;
      const roof=B(.29,.076,.87,ink,x+i*.29,3.38,.37);roof.rotation.x=.29;
      building.add(roof,B(.29,.17,.068,ink,x+i*.29,3.21,.765));
    }
    const light=paradeSpill(5.8,6.5);
    light.position.set(x,.064,.59);root.add(light);spills.push(light);
    building.add(B(.35,1.57,.55,dark,x-side*1.33,5.1,-.36),
      B(.38,.33,.62,steel,x-side*1.33,5.94,-.36),
      B(.38,.12,.62,trim,x-side*1.33,5.74,-.36));
    // Small illuminated OPEN sign and soffit downlights.
    building.add(PL(2.48,.51,labelMat(['OPEN 24 HRS'],'#161526','#ff9674',288,64,FONT_D,true),x,3.917,.056));
    for(let j=-1;j<=1;j++)building.add(CY(.078,.065,MB(0xffecad),x+j,3.189,.37));
  }
  header.add(B(12.74,1.42,.79,dark,0,5.24,-.38),B(12.95,.124,1.05,steel,0,6,-.38),
    B(12.84,.22,1.15,dark,0,4.397,-.38));
  for(const side of [-1,1]) {
    const face=PL(12.18,1.2,MB(0x000000),0,5.235,side*.41-.38);face.rotation.y=side>0?0:Math.PI;
    signs.push(face);
    for(const y of [4.585,5.878])header.add(B(12.39,.063,.072,trim,0,y,side*.413-.38));
    for(let i=-14;i<=14;i++)header.add(SP(.047,MB(0xffe5c2),i*.412,4.403,side*.575-.38));
  }
  // Separate panels peel away at impact. At all other times the central
  // arch has at least 3.45 metres of clear headroom.
  const leaves=[];
  for(let i=0;i<4;i++) {
    const leaf=grp(PL(3.07,4.26,grilleMat,0,-2.13,0),
        B(3.076,.064,.072,steel,0,-4.244,0),B(3.076,.042,.086,trim,0,-4.194,0));
    leaf.position.x=3.07*(i-1.5);leaves.push(leaf);roller.add(leaf);
  }
  roller.position.set(0,4.32,-.13);
  const top=grp(mergeStatic(header),roller,...signs);
  const light=paradeSpill(13,8);light.position.z=.8;spills.push(light);
  root.add(mergeStatic(building),top,light);
  return {root,top,trim,signs,shades,spills,roller,leaves,blindsMat,grilleMat,team,fraction:0,force:0};
}
function gateBanner(team) {
  const g=gangOf(team), key='front/'+g.id+'/'+g.color;
  if(_labels.has(key))return _labels.get(key);
  const c=mkCanvas(1152,112),q=c.getContext('2d');
  artFade(q,0,0,1152,112,'#282834','#101524');
  artBox(q,g.css,0,0,139,112);artBox(q,g.css,1013,0,139,112);
  for(const x of [70,1082]){
    q.strokeStyle='#141729';q.lineWidth=4;
    q.beginPath();q.arc(x,56,48,0,TAU);q.stroke();
    q.fillStyle='#141729';q.textAlign='center';q.textBaseline='middle';
    fitFont(q,g.code,80,43,FONT_D);q.fillText(g.code,x,56);
  }
  const name=g.hq.toUpperCase();
  fitFont(q,name,833,83,FONT_S);
  q.fillStyle='#080712';q.fillText(name,578,63);
  q.fillStyle='#fff2d0';q.fillText(name,576,58);
  speckle(q,0,0,1152,112,4000,['#d2c9a3','#1e2541'],.16,1.5);
  const panel=new THREE.MeshBasicMaterial({map:texFrom(c)});
  _labels.set(key,panel);return panel;
}

// A fixed strip follows the same centre line as the trolley. Store actual
// distance along the road so the chevrons don't stretch or race up a bend.
function paradeTrack(winding) {
  const pos=[], uv=[], index=[], station=[];
  const step=winding ? .125 : 1;
  let px=0, pz=-46, travel=0;
  for(let z=-46;z<=46;z+=step){
    const x=winding?streetX(z):0;
    const slope=winding?streetSlope(z):0;
    const inv=1/hyp(slope,1);
    // Pinch only tight turns where full-width inner edges would cross.
    const curve=winding ? Math.max(Math.abs(streetSlope(z+step)-slope),
      Math.abs(slope-streetSlope(z-step)))*inv**3/step : 0;
    const dx=Math.min(winding?1.17:1.375,.78/Math.max(.01,curve))*inv;
    const i=station.length;
    travel+=hyp(x-px,z-pz);px=x;pz=z;
    pos.push(x-dx,.075,z+dx*slope,x+dx,.075,z-dx*slope);
    uv.push(0,travel,1,travel);station.push(z,z);
    if(i)index.push(i-2,i,i-1,i-1,i,i+1);
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  g.setAttribute('station',new THREE.Float32BufferAttribute(station,1));
  g.setIndex(index);
  return g;
}
function routeArrows(track) {
  const shader=new THREE.ShaderMaterial({
    uniforms:{clockTime:W.laneClock,tint:{value:new THREE.Color()},fromZ:{value:0},toZ:{value:1},strength:{value:1},noiseMap:{value:W.water}},
    transparent:true,depthWrite:false,
    vertexShader:`
      attribute float station;
      uniform float fromZ,toZ;
      varying float span;
      varying vec2 st,street;
      void main(){
        vec4 v=modelMatrix*vec4(position,1.);
        span=(station-fromZ)/(toZ-fromZ);
        st=vec2(uv.x,uv.y*sign(toZ-fromZ));street=v.xz;
        gl_Position=projectionMatrix*viewMatrix*v;
      }`,
    fragmentShader:`
      uniform float clockTime,strength;
      varying float span;
      uniform vec3 tint;
      uniform sampler2D noiseMap;
      varying vec2 st,street;
      void main(){
        if(span<=0. || span>=1.)discard;
        float x=abs(st.x-.5)*2.;
        float dist=fract((st.y+.66*x-clockTime*2.65)/4.);
        float band=abs(dist-.5);
        float edge=smoothstep(.0,.055,span)*(1.-smoothstep(.91,1.,span));
        float marks=(1.-smoothstep(.038,.059,abs(band-.073)))*.76;
        float a=marks+exp(-12.*band)*.3;
        float wet=texture2D(noiseMap,street*.4).r;
        gl_FragColor=vec4(mix(tint,vec3(1.),marks*.28),
          a*strength*edge*(1.-smoothstep(.8,1.,x))*(.54+.73*wet));
        #include <colorspace_fragment>
      }`
  });
  return new THREE.Mesh(track,shader);
}
function plotArrows(mesh,fromZ,toZ,c,alpha){
  mesh.visible=Math.abs(fromZ-toZ)>1.5 && alpha>.01;
  if(!mesh.visible)return;
  const u=mesh.material.uniforms;
  u.fromZ.value=fromZ;u.toZ.value=toZ;
  u.tint.value.setHex(c);u.strength.value=alpha;
}

function gateMarker() {
  const c=mkCanvas(256,176), q=c.getContext('2d');
  q.lineJoin='round';
  for(const [width,ink] of [[32,'#171324'],[19,'#fff6a2']]){
    q.strokeStyle=ink;q.lineWidth=width;
    q.beginPath();
    q.moveTo(38,26);q.lineTo(128,78);q.lineTo(218,26);
    q.moveTo(38,89);q.lineTo(128,141);q.lineTo(218,89);q.stroke();
  }
  return new THREE.Sprite(new THREE.SpriteMaterial({map:texFrom(c),transparent:true,depthWrite:false}));
}
function buildParade() {
  const materials=gateMaterials();
  const gates=[shopArch(0,materials),shopArch(1,materials)];
  const bends=paradeTrack(true), straight=paradeTrack(false);
  const arrows=routeArrows(bends), approach=routeArrows(bends), mark=gateMarker(),target=makeKingRing();
  const root=grp(gates[0].root,gates[1].root,arrows,approach,mark,target);
  G.scene.add(root);
  return {root,gates,arrows,approach,bends,straight,mark,target,cols:[],cart:null,carrier:null,oldScale:new THREE.Vector3()};
}
function dressCarrier(a,p,h) {
  if(h===p.carrier)return;
  const old=p.carrier;
  if(old){
    old.mesh.scale.copy(p.oldScale);
    a.root.add(a.crown);
  }
  p.carrier=h;
  if(h) {
    p.oldScale.copy(h.mesh.scale);
    h.mesh.scale.multiplyScalar(1.105);
    // The crown rides the animated head rather than floating above the hitbox.
    h.mesh.userData.P.head.add(a.crown);
    const size=h===G.player ? .282 : .36;
    a.crown.scale.setScalar(size);
    a.crown.position.set(0,.339+size*.73,0);
    a.crown.rotation.set(.01,0,-.13);
  }
}
function resetParade(a){
  const p=a.parade;
  a.ring.visible=true;
  if(!p)return;
  dressCarrier(a,p,null);
  p.root.visible=false;
  if(!p.cols.length)return;
  for(const gate of p.gates){
    const team=gate.team;
    W.hqMesh[team].material[team===0?5:4]=gate.hqFace;
    W.hqTrim[team].material.color.setHex(gate.hqTrim);
  }
  // Remove only our own kiosk solids from the broadphase.
  const remove=arr=>{
    for(let i=arr.length-1;i>=0;i--) if(p.cols.includes(arr[i]))arr.splice(i,1);
  };
  remove(W.colliders);
  for(const cell of W.grid.values())remove(cell);
  p.cols.length=0;
}
function setupParade(a){
  resetParade(a);
  if(G.mode==='king')return;
  const p=a.parade||(a.parade=buildParade());
  p.root.visible=true;
  p.arrows.geometry=backstreets()?p.bends:p.straight;
  for(const gate of p.gates){
    const t=gate.team;
    // A second matching storefront at the far end of the legacy map
    // suggests a second scoring area. Keep the building and its lights.
    const face=t===0?5:4;
    gate.hqFace=W.hqMesh[t].material[face];
    gate.hqTrim=W.hqTrim[t].material.color.getHex();
    W.hqMesh[t].material[face]=facadeMat('slab',28,10.5,t);
    W.hqTrim[t].material.color.setHex(0x464950);
    for(const side of [-1,1]){
      p.cols.push(addCol(side*7.75,sideOf(t)*(SHOP_Z+2.35),3.2,1.7,4.5));
    }
    for(const sign of gate.signs)sign.material=gateBanner(t);
    gate.trim.color.setHex(gangOf(t).color);
    gate.fraction=0;
    gate.force=0;
  }
  if(G.mode==='trolley'){
    if(!p.cart) {
      p.cart=raveTrolley();
      p.root.add(p.cart.root);
    }
    p.cart.finish=0;
    p.cart.root.position.set(0,0,0);
    p.cart.root.rotation.set(0,Math.atan(streetSlope(0)),0);
    for(const wheel of p.cart.wheels)wheel.rotation.x=0;
    p.cart.root.visible=true;
  }else if(p.cart)p.cart.root.visible=false;
  p.death=false;
}
function archTick(gate,dt,attack,slam,clock) {
  const r=G.route,t=gate.team,active=t===1-attack;
  const shop=r.phase==='shop' && active, cart=G.mode==='trolley';
  const fraction=shop?r.progress[attack]/SHOP_SECONDS:cart?clamp((sideOf(t)*r.cart-14)/20,0,1):0;
  const k=dt?1-Math.exp(-dt*12):1;
  gate.fraction=lerp(gate.fraction,fraction,k);
  const f=gate.fraction;
  for(const shade of gate.shades)shade.scale.y=.085+f*.915;
  gate.blindsMat.map.repeat.y=gate.shades[0].scale.y;
  const opening=.025+.14*f;
  const end=shop&&G.over, hit=cart&&G.over&&slam>0&&G.winner!==t;
  const dropping=hit?clamp(slam*4.4,0,1):end?1:0;
  gate.force=lerp(gate.force,dropping,1-Math.exp(-dt*22));
  gate.roller.scale.y=lerp(opening,1,gate.force);
  gate.grilleMat.map.repeat.y=gate.roller.scale.y;
  for(let i=0;i<4;i++){
    const l=gate.leaves[i],middle=i===1||i===2;
    const jerk=hit?clamp((slam-.37)*5,0,1):0;
    const lift=middle?1.5*jerk:.12*Math.sin(8*jerk);
    l.rotation.x=lift;
    l.rotation.z=middle?(i===1?-.1:.1)*jerk:0;
    l.position.y=middle?jerk*.21:0;
  }
  const cam=G.camera.position;
  gate.top.visible=!(cam.y>3.12 && Math.abs(cam.z-gate.root.position.z)<1.85);
  const pulse=.5+.5*Math.sin(clock*6);
  const ink=G.sudden?0xffbd36:gangOf(t).color;
  gate.trim.color.setHex(ink).multiplyScalar(active?1.1+.55*pulse:.6);
  for(const pool of gate.spills){
    pool.material.color.setHex(ink);
    pool.material.opacity=active ? .34+.14*pulse : .16;
  }
}
function trolleyTick(a,p,dt,clock) {
  const cart=p.cart, r=G.route, z=G.zones[1];
  const pos=cart.root.position, turn=cart.root.rotation;
  const prevX=pos.x,prevZ=pos.z,prevYaw=turn.y;
  const naturalEnd=G.over&&Math.abs(r.cart)>=SHOP_Z-.01;
  if(naturalEnd){
    const prev=cart.finish;
    cart.finish+=dt;
    const impact=clamp((cart.finish-.20)/.31,0,1);
    pos.set(0,0,Math.sign(r.cart)*(SHOP_Z+2.12*impact*impact));
    turn.set(-.18*Math.sin(impact*Math.PI)*Math.sign(r.cart),0,0);
    if(prev<.37 && cart.finish>=.37){
      const pos=Math.sign(r.cart)*(SHOP_Z+1.37);
      fxBurst(0,1.4,pos,74,0xffb834,13,.78,.23,19);
      fxSmoke(0,.7,pos,15,0x85828b,3,.82,1.4,.52);
      sfxAt('shutter',0,pos);
    }
  } else {
    pos.copy(a.root.position);
    turn.set(0,Math.atan(streetSlope(pos.z)),0);
  }
  // Reversing rolls the wheels backwards. On a corner the outer pair
  // travel farther than the inner pair by the angle swept times track width.
  const moved=Math.sign(pos.z-prevZ)*hyp(pos.x-prevX,pos.z-prevZ);
  for(const wheel of cart.wheels)wheel.rotation.x+=(moved-wheel.position.x*(turn.y-prevYaw))/.147;
  const beat=typeof musicBeat==='function'?musicBeat():0;
  const thump=Math.max(beat,.065+.065*Math.sin(clock*14.66));
  cart.stack.scale.x=cart.stack.scale.z=1+.043*thump;
  cart.stack.position.y=thump*.039;
  cart.stack.rotation.z=.014*Math.sin(clock*7)*thump;
  cart.led.color.setHex(z.owner===-1?0xffc331:gangOf(z.owner).color).multiplyScalar(.88+thump);
  cart.light.material.color.copy(cart.led.color);
  cart.light.material.opacity=.32+thump*.32;
  // Fade only when the trolley is between the player and the chase camera.
  const hero=G.player,cam=G.camera.position;
  const x=cam.x-hero.x,d=cam.z-hero.z;
  const t=clamp(((pos.z-hero.z)*d+(pos.x-hero.x)*x)/(x*x+d*d+.0001),0,1);
  const dx=hero.x+x*t-pos.x,dz=hero.z+t*d-pos.z;
  const sin=Math.sin(turn.y),cos=Math.cos(turn.y);
  const near=hyp(dx*cos-dz*sin,.76*(dz*cos+dx*sin));
  const above=lerp(hero.y+1.1,cam.y,t)-2.03;
  const clear=clamp(Math.max((near-.46)/.78,above/.56),.16,1);
  for(const mat of cart.materials){
    const blend=clear<1;
    if(mat.transparent!==blend) {
      mat.transparent=blend;mat.depthWrite=!blend;mat.needsUpdate=true;
    }
    mat.opacity=clear;
  }
}
function paradeTick(a,dt,clock,dist) {
  const p=a.parade,r=G.route,z=G.zones[1];
  if(!p?.root.visible)return;
  const isCrown=G.mode==='crown',isCart=G.mode==='trolley',isShop=r.phase==='shop';
  const holder=isCrown&&r.carrier>=0?G.heroes.find(h=>h.id===r.carrier&&h.alive):null;
  const attack=holder?holder.team:isCart?z.owner:r.attack;
  const color=attack>=0?gangOf(attack).color:0xffce3c;
  p.mark.visible=false;p.target.visible=false;p.arrows.visible=false;p.approach.visible=false;
  if(isCart)trolleyTick(a,p,dt,clock);
  // Show the way round the blind corners from spawn. Fade before entering
  // the fight so the ring and the next push stay readable.
  if(backstreets() && !G.over && G.player.alive){
    const h=G.player, goal=a.root.position.z;
    const side=sideOf(MT), behind=(h.z-goal)*side;
    const fade=clamp((hyp(h.x-z.x,h.z-z.z)-z.r)/6,0,1);
    if(behind>z.r*.58 && (!isShop || attack!==MT)){
      plotArrows(p.approach,clamp(h.z+side*3,-46,46),goal+side*z.r*.57,0xffcf4a,.72*fade);
    }
  }
  const finish=p.cart?.finish||0;
  for(const gate of p.gates)archTick(gate,dt,attack,finish,clock);
  if(G.sudden&&!p.death){
    p.death=true;fxRing(0,0,1,16,0xffcd32,.62);
    for(const x of [-6,6])fxBurst(x,.15,0,34,0xffdc46,8,.8,.2,12,.94);
  }
  if(isCrown){
    dressCarrier(a,p,holder||null);
    a.crown.visible=true;
    if(holder){
      const goal=-sideOf(attack)*SHOP_Z;
      a.ring.visible=false;
      p.target.visible=true;
      p.target.scale.set(5,1,5);
      p.target.position.set(0,.085,goal);
      p.target.material.uniforms.tint.value.setHex(0xffc52c);
      p.target.material.uniforms.outside.value=1;
      const lead=clamp(holder.z,-SHOP_Z,SHOP_Z);
      plotArrows(p.arrows,lead,goal+sideOf(attack)*5,color,.85);
      p.mark.visible=true;
      p.mark.position.set(0,3.69+.14*Math.sin(4*clock),goal);
    }else{
      const ready=r.ready-G.time;
      a.crown.position.set(0,1.46+clamp((dist-4)/9,0,1)*1.57+.12*Math.sin(clock*3)+Math.max(0,ready-.14)*1.92,0);
      a.crown.scale.setScalar(clamp(.49+dist*.019,.49,1.12));
      a.crown.visible=ready<1.05;
      a.ring.visible=true;
      a.ring.material.uniforms.tint.value.setHex(0xffcc37);
    }
  }else if(isCart||isShop) {
    a.crown.visible=false;
    p.mark.visible=!G.over;
    const goal=isCart?a.root.position.z:z.z;
    p.mark.position.set(isCart?a.root.position.x:z.x,(isCart?3.37:3.62)+.136*Math.sin(clock*4),goal);
    if(isCart){
      const direction=-sideOf(MT);
      plotArrows(p.arrows,goal+direction*1.5,direction*SHOP_Z,0xffcc37,.68);
    }else{
      // The previous junction becomes a permanent crew-coloured line
      // while the active capture circle moves to the rival's doorway.
      p.target.visible=true;
      p.target.scale.set(10,1,10);p.target.position.set(0,.085,0);
      p.target.material.uniforms.tint.value.setHex(color).multiplyScalar(.32);
      p.target.material.uniforms.outside.value=0;
      plotArrows(p.arrows,0,goal+sideOf(attack)*z.r,color,.91);
    }
  }
  if(p.mark.visible){
    const size=clamp(hyp(p.mark.position.x-G.camera.position.x,p.mark.position.z-G.camera.position.z)*.081,.88,3.65);
    p.mark.scale.set(size,size*.6875,1);
  }
}
