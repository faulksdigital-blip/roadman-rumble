// Ragdolls are visual. Momentum transfer between live fighters runs in smashStep.
// Each fallen fighter gets a fresh disposable skeleton using the same cached
// costume as the player. The original mesh remains available to the simulation.
const impact = { bodies: [], bins: [], shops: [], particles: [], root: null };
const koTmp = new THREE.Vector3(), koX = new THREE.Vector3(), koY = new THREE.Vector3(), koZ = new THREE.Vector3();
const koDown = new THREE.Vector3(0,-1,0), koBasis = new THREE.Matrix4(), koRotation = new THREE.Quaternion();

function kingKO(victim, killer, streak) {
  if (!G.king || !victim?.mesh?.userData.P || victim.kind !== 'hero') return;
  accentKO(victim,killer,streak);
  launchRagdoll(victim,killer);
}
function launchRagdoll(victim,killer,finisher=false) {
  const src = victim.mesh.userData.P;
  // Borrow the live mesh geometry rather than caching the visitor's cosmetic
  // combination. The original owner keeps it alive until clearMatch().
  const mesh = makeHumanoid(HERO_LOOKS[victim.def.id]);
  mesh.userData.P.skin.geometry = src.skin.geometry;
  mesh.userData.P.skin.material = src.skin.userData.m0 || rrCloth;
  mesh.userData.P.skin.castShadow = false;
  const pts = [], links = [], arms = [];
  // Verlet nodes start at the current animated pose. Launch the shoulders
  // harder than the feet so the impact puts a spin on the whole body.
  let dx = victim.x - (killer?.x ?? victim.x), dz = victim.z - (killer?.z ?? victim.z);
  const len = Math.hypot(dx,dz);
  if (len < .01) { dx = G.busDir || 1; dz = .28; } else { dx /= len; dz /= len; }
  const power = finisher ? 11.8 : killer ? rnd(6.5,9.5) : 14;
  victim.mesh.updateMatrixWorld(true);
  function node(bone, r, mass, spin) {
    const pos = new THREE.Vector3().setFromMatrixPosition(bone.matrixWorld);
    const x = dx*(power+spin) + rnd(-1,1), z = dz*(power+spin)+rnd(-1,1);
    const elev = rnd(5.8,8.6) + (finisher?2.6:0) + spin*.25;
    const p = {pos, last: pos.clone().sub(new THREE.Vector3(x,elev,z).multiplyScalar(1/60)), r, mass};
    pts.push(p); return p;
  }
  function connect(a,b,stiff=1,min=0) {
    links.push({a,b,dist:min || a.pos.distanceTo(b.pos),stiff,min});
  }
  const hips = node(src.body,src.seated ? .4 : .22,.4,0);
  const head = node(src.head,.30,.68,4);
  const trunk = [hips,head];
  for (const a of src.limbs) {
    const shoulder = node(a.upper,.16,.65,3);
    const elbow = node(a.lower,.10,1.15,1);
    const wrist = node(a.k < 0 ? src.armR : src.armL,.09,1.4,0);
    const thigh = node(a.thigh,.12,.7,0);
    const knee = node(a.shin,.135,1.05,-2);
    const ankle = node(a.foot,.155,1.25,-3.5);
    connect(shoulder,elbow); connect(elbow,wrist);
    connect(thigh,knee); connect(knee,ankle);
    // Limit folds at elbows and knees without locking the bend angle.
    connect(shoulder,wrist,.72,.39); connect(thigh,ankle,.84,.58);
    connect(head,wrist,.81,.35); connect(hips,ankle,.72,.56);
    trunk.push(shoulder,thigh);
    arms.push({shoulder,elbow,wrist,thigh,knee,ankle});
  }
  connect(arms[0].knee,arms[1].knee,.82,.26);
  for(let i=1;i<trunk.length;i++) for(let j=0;j<i;j++) connect(trunk[i],trunk[j]);
  if (impact.bodies.length >= 8) impact.bodies.shift().mesh.removeFromParent();
  const b = {mesh,pts,links,hips,head,arms,t:0,acc:0};
  impact.bodies.push(b);
  G.scene.add(mesh);
  poseKO(b);
}

function simulateKO(b) {
  for (const p of b.pts) {
    const a = p.pos, last = p.last;
    koTmp.subVectors(a,last).multiplyScalar(.995);
    last.copy(a);
    a.add(koTmp); a.y -= 23 / 3600;
  }
  for (let it=0;it<4;it++) {
    for (const l of b.links) {
      const a = l.a, c = l.b;
      const d = koTmp.subVectors(c.pos,a.pos).length();
      if (d < .00001 || (l.min && d > l.min)) continue;
      koTmp.multiplyScalar((d-l.dist)*l.stiff/(d*(a.mass+c.mass)));
      a.pos.addScaledVector(koTmp,a.mass);
      c.pos.addScaledVector(koTmp,-c.mass);
    }
    for (const p of b.pts) {
      const a = p.pos, last = p.last;
      if (a.y < p.r+.04) {
        last.y = p.r+.04 - Math.max(0,last.y-a.y)*.28;
        a.y = p.r+.04;
        last.x = lerp(last.x,a.x,.15); last.z = lerp(last.z,a.z,.15);
      }
      const c = pointBlocked(a.x,a.y,a.z);
      if (!c) continue;
      const dx = Math.min(a.x-c.minX,c.maxX-a.x), dz=Math.min(a.z-c.minZ,c.maxZ-a.z);
      // Bounce off the nearest face, including the roof of a vehicle.
      if (c.h-a.y < Math.min(dx,dz)) { a.y=c.h+.01; last.y=a.y; }
      else if(dx<dz) { a.x = a.x-c.minX<dx+.001 ? c.minX-.02 : c.maxX+.02; last.x=a.x; }
      else { a.z=a.z-c.minZ<dz+.001 ? c.minZ-.02 : c.maxZ+.02; last.z=a.z; }
      if (!b.hitGlass && touchesShop(a.x,a.y,a.z) && NET.role!=='guest') {
        b.hitGlass=true; viewEv('streetHit','glass',r2(a.x),r2(a.y),r2(a.z));
      }
    }
  }
}

function poseKO(b) {
  const m = b.mesh, p = m.userData.P;
  koY.subVectors(b.head.pos,b.hips.pos).normalize();
  koX.subVectors(b.arms[1].shoulder.pos,b.arms[0].shoulder.pos);
  koZ.crossVectors(koX,koY).normalize();
  koX.crossVectors(koY,koZ);
  m.quaternion.setFromRotationMatrix(koBasis.makeBasis(koX,koY,koZ));
  p.body.quaternion.identity(); p.torso.quaternion.identity();
  p.head.rotation.set(.08,.12,-.19);
  const size = Math.min(1,Math.max(.001,(2.05-b.t)*4.2));
  m.scale.setScalar(size);
  m.position.copy(b.hips.pos).addScaledVector(koTmp.copy(p.body.position).applyQuaternion(m.quaternion),-size);
  // Convert the solved world-space bones to the rig's local rotations.
  function solve(a,c,e,upper,lower) {
    koRotation.copy(m.quaternion).invert();
    upper.quaternion.setFromUnitVectors(koDown,koTmp.subVectors(c.pos,a.pos).normalize().applyQuaternion(koRotation));
    koRotation.multiplyQuaternions(m.quaternion,upper.quaternion).invert();
    lower.quaternion.setFromUnitVectors(koDown,koTmp.subVectors(e.pos,c.pos).normalize().applyQuaternion(koRotation));
  }
  for (let i=0;i<2;i++) {
    const a=b.arms[i],r=p.limbs[i];
    solve(a.shoulder,a.elbow,a.wrist,r.upper,r.lower);
    solve(a.thigh,a.knee,a.ankle,r.thigh,r.shin);
    r.foot.rotation.set(.1,0,0);
  }
}


// Four glazed units open on the junction. The frame stays intact while each
// pane accrues its own cracks. Reuse the atlases and all geometry on replay.
const KING_STORE = {x:14.2, cornerX:20.1, front:16.46, width:7.4, height:4.05};
function touchesShop(x,y,z) {
  if (y<=.19 || y>=2.56) return false;
  return (Math.abs(Math.abs(z)-17)<.65 && Math.abs(Math.abs(x)-(G.mode==='ends'?KING_STORE.cornerX:KING_STORE.x))<3.52)
    || (Math.abs(x-9.28)<.89 && Math.abs(Math.abs(z+.69)-26)<1.12 && y>.56 && y<2.28);
}
function stockStreet() {
  const root = impact.root = new THREE.Group();
  G.scene.add(root);
  const binShape = mergeStatic(wheelieBin(0x37726b),false);
  for (const e of [-1,1]) for (const s of [-1,1]) {
    const x = e*KING_STORE.x, z = s*KING_STORE.front;
    const n = impact.shops.length, trim=new THREE.Group();
    const [title,tint,sub] = BANTER.shops[[0,2,7,10][n]];
    const canvas = mkCanvas(512,280), base = mkCanvas(512,280), emission = mkCanvas(512,280);
    const a = base.getContext('2d'), b = emission.getContext('2d');
    a.fillStyle='#222632'; a.fillRect(0,0,512,280);
    paintedSign(a,b,0,0,512,82,title,sub.toUpperCase(),tint);
    frontGlass(a,b,8,97,383,173,n);
    shopDoor(a,b,394,97,110,183);
    a.globalCompositeOperation='screen';a.drawImage(emission,0,0);
    const ctx=canvas.getContext('2d');
    ctx.drawImage(base,0,0);
    const map=texFrom(canvas);
    const panel=PL(KING_STORE.width,KING_STORE.height,new THREE.MeshBasicMaterial({map}),x,KING_STORE.height/2,z);
    panel.rotation.y = s===1 ? Math.PI : 0;

    trim.add(B(7.62,.16,.93,0x1c2835,x,4.08,z),
      B(7.42,.15,.88,0x38404a,x,2.75,z),
      B(7.05,.045,.11,MB(0xffd28d),x,2.65,z-.32*s));
    for (const side of [-1,1]) trim.add(B(.18,4,.72,0x253546,x+3.75*side,2,z+.18*s));
    const bay=grp(panel,mergeStatic(trim,false));
    root.add(bay);
    impact.shops.push({x,e,s,bay,ctx,map,base,hits:0});
    const bin = binShape.clone();
    bin.position.y=-.54;
    const m = grp(bin);
    root.add(m);
    impact.bins.push({mesh:m,homeX:e*8.9,homeZ:s*8.25,angle:Math.atan2(-e,-s)});
  }
  // Bins on the cross street can get punted by the N69. Others flank the
  // two deliveries without putting a collision barrier across the high street.
  for(const side of [-1,1]) for(const [x,z] of [[side*15,-side*2.15],[-6.85,side*28],[7,side*20]]) {
    const bin=binShape.clone();
    bin.position.y=-.54;
    const mesh=grp(bin);
    root.add(mesh);
    impact.bins.push({mesh,homeX:x,homeZ:z,angle:Math.atan2(-x,-z)});
  }
  // The two dynamic batches are bounded even when six players fire at once.
  for (const glass of [false,true]) {
    const geo = new THREE.BufferGeometry();
    const vertices = glass ? [-.32,-.5,0,.35,-.23,.1,.4,.5,0] :
      [0,-.55,0, .2,-.07,.08, .12,.32,0, 0,.55,-.04, -.1,.29,0, -.17,.01,.05, 0,0,.11];
    geo.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
    if (!glass) geo.setIndex([0,1,6,1,2,6,2,3,6,3,4,6,4,5,6,5,0,6]);
    const m = new THREE.InstancedMesh(geo,new THREE.MeshBasicMaterial({side:THREE.DoubleSide}),96);
    m.frustumCulled=false; m.count=0; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    root.add(m); impact.particles.push({m,items:[],glass});
  }
}

function resetImpacts() {
  resetStreetSmash();
  for (const b of impact.bodies) b.mesh.removeFromParent();
  impact.bodies.length = 0;
  if (!impact.root) return;
  impact.root.visible=false;
  for (const group of impact.particles) { group.items.length=0;group.m.count=0; }
  for (const shop of impact.shops) {
    if (shop.hits) {
      shop.ctx.drawImage(shop.base,0,0); shop.map.needsUpdate=true; shop.hits=0; shop.last=-2;
    }
  }
}
function setBin(b) {
  b.x=b.homeX;b.z=b.homeZ;
  if(G.mode==='ends' && Math.abs(b.x)===8.9) b.x=Math.sign(b.x)*6.95;
  b.y=.54;b.r=.36;b.vx=b.vy=b.vz=b.turn=b.t=b.phase=0;
  b.mesh.rotation.set(0,b.angle,0,'YXZ'); b.mesh.position.set(b.x,b.y,b.z); b.mesh.scale.setScalar(1);
}
function bringStreet() {
  if (!impact.root) {
    stockStreet();
    impact.root.visible=false;
  }
  if (!impact.root.visible) {
    impact.root.visible=true;
    // Keep the breakable windows and their hit positions on the solid
    // part of the block, leaving the two new entrances open.
    for(const shop of impact.shops){
      shop.x=shop.e*(G.mode==='ends'?KING_STORE.cornerX:KING_STORE.x);
      shop.bay.position.x=shop.x-shop.e*KING_STORE.x;
    }
    for (const b of impact.bins) setBin(b);
  }
}
function launchBin(b,dx,dz,force) {
  const speed=Math.min(14,Math.max(7,force)), s=speed/(hyp(dx,dz)||1);
  b.vx=dx*s;b.vz=dz*s; b.vy=3+speed*.22;
  b.turn=6+speed*.44; b.t=.01; b.mesh.rotation.y=Math.atan2(dx,dz);
}
function bounceBin(b,dt) {
  if (!b.t) return;
  b.t += dt;
  if (b.t>8.5) {setBin(b);return;}
  b.vy-=19*dt;
  b.y+=b.vy*dt; b.x+=b.vx*dt; b.z+=b.vz*dt;
  b.phase+=b.turn*dt;
  const floor=.06+.52*Math.abs(Math.cos(b.phase))+.36*Math.abs(Math.sin(b.phase));
  if (b.y<floor) {
    b.y=floor; b.vy=Math.max(0,-b.vy*.39);
    const f=Math.exp(-4*dt);
    b.vx*=f;b.vz*=f;b.turn*=f;
    if (b.turn<2) {
      b.turn=0;
      const axis=Math.PI*.5;
      b.phase=lerp(b.phase,Math.round(b.phase/axis)*axis,1-Math.exp(-10*dt));
    }
  }
  // These props never participate in a live unit's collision response.
  const prevX=b.x,prevZ=b.z;
  if (resolveCircle(b)) {
    if (b.x!==prevX)b.vx*=-.45;
    if (b.z!==prevZ)b.vz*=-.45;
    if(!b.hitGlass && NET.role!=='guest' && touchesShop(b.x,b.y,b.z)) {
      b.hitGlass=true; viewEv('streetHit','glass',r2(b.x),r2(b.y),r2(b.z));
    }
  }
  b.mesh.rotation.x=b.phase;
  b.mesh.position.set(b.x,b.y,b.z);
  if (b.t>7.9) b.mesh.scale.setScalar(Math.max(.01,(8.5-b.t)/.6));
}

// Draw fractured edges and a jagged hole, clipped to the window or door.
function smashPane(shop,x,y) {
  if (shop.hits>=9) return;
  const a=shop.ctx;
  const u=256-(x-shop.x)*shop.s*512/KING_STORE.width, v=280-y*280/KING_STORE.height;
  a.save(); a.beginPath(); a.rect(u>393?400:11,99,u>393?96:376,164);a.clip();
  a.translate(u,v);
  a.fillStyle='#030b18d9';a.strokeStyle='#b5f7ffdf';a.lineWidth=1.3;
  const count=14;
  const radial=(i,size)=> {
    const r=TAU*i/count;
    return [Math.cos(r)*size,Math.sin(r)*size];
  };
  a.beginPath();
  const edge=[];
  for(let i=0;i<count;i++) {
    const xy=radial(i, rnd(9,31));
    edge.push(xy);a.lineTo(...xy);
  }
  a.closePath();a.fill();a.stroke();
  a.lineWidth=.86;a.strokeStyle='#fffaf0ce';
  for(let i=0;i<count;i++) {
    a.beginPath();a.moveTo(...edge[i]);a.lineTo(...radial(i+rnd(-.35,.35),35));
    a.lineTo(...radial(i,rnd(45,100)));a.stroke();
  }
  a.restore();
  shop.map.needsUpdate=true;shop.hits++;
}

function streetHit(kind,x,y,z,force) {
  if (!G.king) return;
  bringStreet();
  if(kind==='bin'){
    const b=impact.bins[x]; if(!b)return;
    setBin(b); b.hitGlass=false;
    launchBin(b,y,z,force);
    spillBin(b);
    return;
  }
  const glass=kind==='glass';
  const shelter=glass && Math.abs(z)>22;
  if (shelter) {
    const pane=shelterPanes.find(p=>Math.abs(p.centre-z)<1.15);
    if(!pane || !pane.intact.visible) return;
    crackShelter(pane);
    x=9.18; y=1.42; z=pane.centre;
  } else if (glass) {
    const shop=impact.shops.find(b=>b.x*x>0 && b.s*z>0);
    if (!shop || G.time - (shop.last ?? -2) < .24) return;
    shop.last=G.time;
    smashPane(shop,x,y);
    z=shop.s*16.33;
  }
  if(glass) glassSound(x,z);
  const group=impact.particles[glass?1:0], n=shelter?54:glass?22:5;
  for(let i=0;i<n;i++) {
    if (group.items.length>=96) group.items.shift();
    group.items.push({x,y,z:shelter?z+rnd(-1,1):z,vx:shelter?rnd(-5,1):rnd(-3.2,3.2),vy:rnd(.7,4.8),vz:glass&&!shelter?-Math.sign(z)*rnd(.5,5):rnd(-2,2),
      t:0,side:rnd(-1,1),spin:rnd(3,11),size:rnd(.12,.3),max:glass?rnd(1,4.2):rnd(.73,1.2),
      color:glass?pick([0xffffff,0xcceeff,0x85bace]):pick([0xfff7de,0xffe9ba,0xffc96e])});
  }
}
const streetChip = new THREE.Object3D(), streetTone = new THREE.Color();
function impactTick(dt) {
  if (!G.king) return;
  bringStreet();
  if(G.over && impact.finish) {
    for(const u of impact.finish.launched) u.mesh.visible=false;
  } else streakTrails(dt);
  for (let i=impact.bodies.length-1;i>=0;i--) {
    const b=impact.bodies[i];b.t+=dt;
    if (b.t>=2.05) {
      b.mesh.removeFromParent();impact.bodies.splice(i,1);continue;
    }
    b.acc+=Math.min(.1,dt);
    while (b.acc>=1/60) {simulateKO(b); b.acc-=1/60;}
    poseKO(b);
  }
  for (const b of impact.bins) bounceBin(b,dt);
  for (const {m,items,glass} of impact.particles) {
    let n=0;
    for (let i=items.length-1;i>=0;i--) {
      const p=items[i]; p.t+=dt;
      if (p.t>=p.max) {items.splice(i,1); continue;}
      const a=p.spin*p.t;
      p.vy-=(glass?19:8.5)*dt;
      p.y+=p.vy*dt; p.z+=p.vz*dt; p.x+=(p.vx+(glass?0:Math.sin(a)*.8))*dt;
      if (p.y<.095) {p.y=.095;p.vy=-p.vy*.18;p.vx*=.75;p.vz*=.75;}
      streetChip.position.set(p.x,p.y,p.z);
      streetChip.scale.setScalar(p.size*Math.min(1,(p.max-p.t)*4));
      streetChip.rotation.set(p.y<=.095?Math.PI/2:a, p.side*a, p.side*4-a*.6);
      streetChip.updateMatrix();
      m.setMatrixAt(n,streetChip.matrix);m.setColorAt(n,streetTone.setHex(p.color));n++;
    }
    m.count=n;
    if (n) {m.instanceMatrix.needsUpdate=true;m.instanceColor.needsUpdate=true;}
  }
}
