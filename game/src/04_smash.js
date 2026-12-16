// Breakables and chain reactions. Only the host can transfer momentum,
// damage a unit, launch debris or open a line through a shelter.
const shelterPanes=[];
function installShelterGlass(scene,z) {
  const x=9.28, centre=z-.69;
  const mat=new THREE.MeshBasicMaterial({color:0x99dcfa,opacity:.27,
    transparent:true,depthWrite:false,side:THREE.DoubleSide,forceSinglePass:true});
  const intact=PL(1.96,1.73,mat,x,1.41,centre);
  intact.rotation.y=-Math.PI/2;
  // A fringe of broken glass clings to the four frame edges. Keeping the
  // fragments together avoids a separate draw call for every triangle.
  const p=[],col=[];
  for(let side=0;side<4;side++) {
    const dx=side<2?0:1, dy=1-dx, s=side%2?1:-1;
    const point=(t,inset)=>[inset*.17,dy*t*.86+dx*s*(.86-inset),dx*t*.98+dy*s*(.98-inset)];
    for(let i=0;i<17;i++) {
      const t=2*i/17-1;
      const size=.04+Math.pow(Math.cos(side*14+i*13.9),6)*.25;
      p.push(...point(t,0),...point(t+.12,0),...point(t+.04,size));
      col.push(.13,.22,.34,.33,.56,.68,.82,.96,1);
    }
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(col,3));
  const fringe=new THREE.Mesh(geo,new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide}));
  fringe.position.set(x,1.41,centre);
  fringe.visible=false;
  scene.add(intact,fringe);
  // A throw advances at most .55 m per physics step. Make the panel deep
  // enough that a fast throw cannot tunnel through an unbroken pane.
  const wall=addCol(x,centre,.56,1.98,2.34);
  shelterPanes.push({z,centre,intact,fringe,wall});
}
function crackShelter(p) {
  p.intact.visible=false; p.fringe.visible=true;
  p.wall.h=0; p.wall.ghost=true;
}
function resetStreetSmash() {
  for(const p of shelterPanes) {
    p.intact.visible=true; p.fringe.visible=false;
    p.wall.h=2.34;p.wall.ghost=false;
  }
  impact.finish=null;
  // The emitter pools outlive matches. A fast rematch should never
  // inherit the last burst of confetti, smoke or sparks at the junction.
  for(const pool of [FX.sparks,FX.smoke]) if(pool) {
    pool.i=pool.used=0;
    pool.pts.visible=false;
    pool.pts.geometry.setDrawRange(0,0);
  }
}

SFX.glazing=v=>{
  auNoise(.14,.26*v,'highpass',2300,5400);
  auNoise(.39,.07*v,'bandpass',4400,1300,.065,2);
  for(let i=0;i<6;i++) {
    const pitch=rnd(1270,4300);
    auTone('sine',pitch,pitch*.9,.14,.07*v,i*i*.014);
  }
};
function glassSound(x,z) {
  // streetHit already arrived via a mirrored event. Play this audio locally.
  RAW.sfxAt('glazing',x,z,.79);
}
function spillBin(b) {
  RAW.sfxAt('thwack',b.x,b.z,.51);
  const items=impact.particles[0].items;
  for(let i=0;i<11;i++) {
    if(items.length>=96) items.shift();
    items.push({x:b.x,y:1,z:b.z,vx:b.vx*rnd(.17,.6)+rnd(-2,2),vy:rnd(3,7.5),vz:b.vz*rnd(.17,.6)+rnd(-2,2),
      t:0,side:rnd(-1,1),spin:rnd(3,10),size:rnd(.13,.36),max:rnd(1.7,3.7),
      color:pick([0x7d876d,0xf0dfb0,0xebe2d3,0xaf412d,0xffbf48,0xadd7f2])});
  }
}

function puntBin(i,dx,dz,power) {
  viewEv('streetHit','bin',i,r2(dx)||.01,r2(dz),r1(power));
}
function smashBlast(x,y,z,r) {
  if (!G.king || G.over || NET.role==='guest' || y>r+1.8) return;
  bringStreet();
  for(let i=0;i<impact.bins.length;i++) {
    const b=impact.bins[i];
    if(b.t)continue;
    const dx=b.x-x,dz=b.z-z;
    if(dx*dx+dz*dz<(r+.55)**2) puntBin(i,dx,dz,15);
  }
  for(const p of shelterPanes) if(p.intact.visible && hyp(9.28-x,p.centre-z)<r+.75)
    viewEv('streetHit','glass',9.28,1.27,p.centre);
  for(const p of impact.shops) {
    const hitX=clamp(x,p.x-3.3,p.x+3.3), hitZ=KING_STORE.front*p.s;
    if (hyp(hitX-x,hitZ-z)<r+.58 && p.hits<9)
      viewEv('streetHit','glass',r2(hitX),r2(clamp(y,.4,2.42)),hitZ);
  }
}

function launchStreetProps(dt) {
  for(let i=0;i<impact.bins.length;i++) {
    const b=impact.bins[i];
    if (b.t) continue;
    for(const v of G.vehicles) {
      const dx=b.x-v.x,dz=b.z-v.z;
      const along=clamp(dx*v.dx+dz*v.dz,-v.len,v.len);
      if((dx-v.dx*along)**2+(dz-v.dz*along)**2 < (v.hitR+.52)**2) {
        puntBin(i,v.dx+rnd(-.26,.26),v.dz+rnd(-.26,.26),v.speed);break;
      }
    }
    if(b.t)continue;
    for(const h of G.heroes) {
      if(!h.alive || h.y>1.22)continue;
      const dx=b.x-h.x,dz=b.z-h.z;
      if(dx*dx+dz*dz<1.2){puntBin(i,dx,dz,h.anim.speed);break;}
    }
    if(b.t)continue;
    for(const shot of G.projs) {
      const dx=b.x-shot.x,dz=b.z-shot.z;
      if(Math.abs(dx)>9 || Math.abs(dz)>9 || shot.y>3)continue;
      const t=clamp((dx*shot.vx+dz*shot.vz)/(shot.vx**2+shot.vz**2||1),0,dt);
      if(shot.y+t*shot.vy>1.1+shot.r || (dx-shot.vx*t)**2+(dz-shot.vz*t)**2>(shot.r+.36)**2)continue;
      if(!losClear(shot.x,shot.y,shot.z,b.x,.7,b.z))continue;
      puntBin(i,shot.vx,shot.vz,8);break;
    }
    if(b.t)continue;
    for(const body of impact.bodies) {
      const p=body.hips.pos;
      if(p.y<1.72 && (b.x-p.x)**2+(b.z-p.z)**2<1.48){puntBin(i,b.x-p.x,b.z-p.z,11);break;}
    }
  }
  for(const v of G.vehicles) {
    if(v.vtype==='bus')continue;
    const x=v.x+v.dx*v.len,z=v.z+v.dz*v.len;
    for(const p of shelterPanes) if(p.intact.visible && Math.abs(x-9.28)<v.hitR+.45 && Math.abs(z-p.centre)<1+v.hitR)
      viewEv('streetHit','glass',9.28,1.44,p.centre);
    if(touchesShop(x,1,z) && Math.abs(z)<20 && !v.shattered) {
      viewEv('streetHit','glass',r2(x),1,r2(z));v.shattered=true;
    }
  }
}

// Reconstruct the segment of this frame's shove before drag. A point
// overlap alone misses collisions at low frame rates or during last orders.
function transferShove(a,dt,speed) {
  const nx=a.kbx/speed,nz=a.kbz/speed;
  const span=Math.min(4,speed*dt*Math.exp(dt*(G.chaos==='ice'?2.9:4.6)));
  let first, travel=Infinity, axisX,axisZ;
  for(const b of G.heroes) {
    if(!b.alive || b===a || Math.abs(a.y-b.y)>1.62 || b.impactSafe>G.time || b.dodgeT>0)continue;
    const dx=b.x-a.x,dz=b.z-a.z, along=nx*dx+nz*dz;
    if(along< -span || along>1.48) continue;
    const lateral=nz*dx-nx*dz, rr=a.r+b.r+.23;
    if(lateral*lateral>rr*rr)continue;
    const reach=Math.sqrt(rr*rr-lateral*lateral);
    if(along>reach || along-reach>=travel)continue;
    // Two fighters sent flying by the same blast cannot keep re-launching each other.
    if((b.kbx*nx+b.kbz*nz)>speed*.67)continue;
    const m=lateral/rr;
    axisX=nx+.63*m*nz;axisZ=nz-.63*m*nx;
    first=b;travel=along-reach;
  }
  if(!first)return;
  const b=first;
  const source=a.shoveUntil>G.time ? a.shoveCredit : creditOf(a.lastHitBy);
  const depth=(a.shoveUntil>G.time?a.shoveDepth:0)+1;
  // One contact spends most of the incoming momentum. Both parties are
  // briefly protected from the reverse collision, but b can still hit c.
  a.impactSafe=G.time+.42; b.impactSafe=G.time+.22;
  a.sentUntil=G.time+.26;
  a.kbx*=.33; a.kbz*=.33;
  b.shoveCredit=source;b.shoveDepth=depth;b.shoveUntil=G.time+.48;
  knock(b,axisX,axisZ,Math.min(35,speed*.83+2),Math.min(6,.16*speed+1.85));
  const label=depth>1?'PILE-UP!':'DOMINO!';
  fxBurst(b.x,b.y+.9,b.z,11,0xffcf54,6,.35,.21);
  floatText(b.x,b.y+2.4,b.z,label,'#ffdb62',21,.86);
  sfxAt('thwack',b.x,b.z,.85);
  shakeAt(b.x,b.z,.18);
  if(source?.kind==='hero' && source.team!==b.team && source!==b)
    damage(b,clamp(Math.round(speed*.76),8,29),source);
}

function smashStep(dt) {
  if(G.over || NET.role==='guest')return;
  bringStreet();
  launchStreetProps(dt);
  for(const u of G.heroes) {
    if(!u.alive)continue;
    const speed=Math.sqrt(u.kbx*u.kbx+u.kbz*u.kbz);
    if(speed<8.2 && !u.dash)continue;
    if (u.blocked && touchesShop(u.x,u.y+1,u.z) && !(u.glassAt>G.time)) {
      u.glassAt=G.time+.45;
      viewEv('streetHit','glass',r2(u.x),r2(u.y+1),r2(u.z));
    }
    if(speed<8.2 || u.sentUntil>G.time || (u.shoveUntil>G.time && u.shoveDepth>=3))continue;
    transferShove(u,dt,speed);
  }
}

// Kill events are ordered and already mirrored to each guest. Keep
// this display streak separate from the host's simulation counter.
function accentKO(victim,killer,streak) {
  victim.streetHeat=0;
  victim.payback=killer?.id||0;
  if(!killer || killer.team===victim.team)return;
  const revenge=killer.payback===victim.id;
  killer.streetHeat=streak||0;
  killer.streetEmit=0;
  if(revenge) {
    killer.payback=0;
    killer.paybacks=(killer.paybacks||0)+1;
    if(killer===G.player) {
      hudHint('Revenge! You got them back.',1.85);
      RAW.floatText(victim.x,victim.y+2.7,victim.z,'REVENGE!','#ffdc4c',27,1.12);
      sfx('capture',.47);
    }
    if(victim===G.player) hudFeed('<b>Revenge!</b> They got you back.');
  }
  if(streak>=2 && killer.alive) {
    const tier=streak>=5?3:streak>=3?2:1;
    const [r,g,b]=rgbOf(tier===1?0xf6852b:tier===2?0xffcc39:0x61edff);
    for(let i=0;i<16*tier;i++) {
      const a=TAU*i/(16*tier),x=Math.cos(a),z=Math.sin(a);
      FX.sparks.emit(killer.x+x*.64,killer.y+.2,killer.z+z*.64,
        x*1.25,rnd(3,6),z*1.25,.6,rnd(.16,.44),r,g,b,1,7);
    }
  }
}
function streakTrails(dt) {
  for(const h of G.heroes) {
    if(!h.alive || !(h.streetHeat>=2) || !h.mesh.visible)continue;
    const tier=h.streetHeat>=5?3:h.streetHeat>=3?2:1;
    // Warm red sneaker sparks, gold ribbons, then spiralling blue-white
    // plumes. The player's head and the centre of the reticle stay clear.
    const budget=(h.streetEmit||0)+dt*(tier===1?23:tier===2?54:92);
    const samples=Math.floor(budget);
    h.streetEmit=budget-samples;
    for(let n=0;n<samples;n++) {
      const phase=G.time-(n+.5)*dt/samples;
      const sign=h.trailSign=-(h.trailSign||1);
      const spin=phase*8+(sign<0?Math.PI:0);
      const orbit=tier===3?.51:.34;
      const dx=tier===3?orbit*Math.cos(spin):sign*Math.cos(h.yaw)*orbit;
      const dz=tier===3?orbit*Math.sin(spin):-sign*Math.sin(h.yaw)*orbit;
      const y=tier===3?.5+.35*Math.cos(phase*6):.15;
      const size=rnd(.14,.34), lift=rnd(.6,1.4)*tier;
      const r=tier===3?.17:1,g=tier===1?.34:.8,b=tier===3?1:.075;
      FX.sparks.emit(h.x+dx,h.y+y,h.z+dz,dx*.64,lift,dz*.64,
        rnd(.25,.48),size,r,g,b,.94,2.8,-.17);
    }
  }
}

function finishStreet(winner) {
  const goal=-sideOf(winner)*SHOP_Z;
  const z=G.mode==='trolley'?G.route.cart:
    G.mode==='ends' && !G.sudden ? goal:
    G.mode==='crown' && (G.route.deliveries[winner]>=CROWN_GOAL || G.sudden) ? goal:0;
  const focus={x:G.mode==='trolley'?streetX(z):0,z};
  // The final impact is a local victory animation. Never turn a result
  // into more deaths, grant extra XP or alter a late match snapshot.
  const launched=[];
  const tint=gangOf(winner).color;
  impact.finish={elapsed:0,launched};
  bringStreet();
  const [r,g,b]=rgbOf(tint);
  for(const h of G.heroes){
    if(!h.alive || h.team===winner || hyp(h.x-focus.x,h.z-z)>11.5)continue;
    launchRagdoll(h,focus,true);
    launched.push(h);
  }
  const confetti=impact.particles[0].items;
  confetti.length=0;
  for(let i=0;i<96;i++) {
    const a=TAU*i/96,dx=Math.sin(a),dz=Math.cos(a),v=rnd(4.8,12);
    const local=i%4===0;
    const x=(local?G.player.x:focus.x)+dx, pz=(local?G.player.z:z)+dz;
    confetti.push({x,y:1.14,z:pz,vx:dx*v,vy:rnd(4,11),vz:dz*v,t:0,side:rnd(-1,1),
      spin:rnd(3,11),size:rnd(.17,.32),max:rnd(1.25,2.45),
      color:i%3===0?tint:i%3===1?0xffc431:0xfffbea});
    FX.sparks.emit(x,.36,pz,dx*v,rnd(1,6),dz*v,.83,rnd(.28,.75),r,g,b,.92,6);
  }
  sfx('bass',.7);
  if(APP.set.shake) G.shake=Math.max(G.shake,.8);
}
function finishMotion(dt) {
  const f=impact.finish;
  if(!f || !APP.set.shake)return dt;
  f.elapsed+=dt;
  // Fast launch, a short hang on the impact, then resume in time for
  // the result. Only rendered frames are retimed, never simulation or scores.
  const u=clamp((f.elapsed-.67)/.48,0,1);
  return dt*(f.elapsed<.125?1:.18+.82*u*u*(3-2*u));
}
