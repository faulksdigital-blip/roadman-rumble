// King of the Ends. Keep tuning isolated from Turf War mechanics.
// Larger contact areas reward aiming at the fighter rather than individual limbs.
const KING_THROWS = {
  mealdeal: { ...HEROES.mealdeal.weapon, radius:.41, spread:.014 },
  pullup:   { ...HEROES.pullup.weapon,   radius:.46, speed:78 },
  arry:     { ...HEROES.arry.weapon,     radius:.32, spread:.073, range:28 },
  doris:    { ...HEROES.doris.weapon,    radius:.55, rate:1.53 },
  dazza:    { ...HEROES.dazza.weapon,    radius:.39, speed:52, spread:.012 },
  shazza:   { ...HEROES.shazza.weapon,   radius:.78, speed:48, dmg:46, rate:1.9 },
};

const KING_SPECIAL = {
  mealdeal: {
    name:'Wheelie', desc:'Ride straight through the other crew.', cd:10,
    cast(u, aim) {
      const bike = bikeModel();
      bike.rotation.x = -.31;
      bike.position.y = .15;
      startDash(u, aim, { dist:14, time:.52, dmg:95, knock:39, up:7, prop:bike });
      fxBurst(u.x,.3,u.z,12,0xedff39,5,.35,.21);
      sfxAt('bell',u.x,u.z,.85);
      bark(u,'Ting ting!');
    },
  },
  pullup: {
    name:'Bass Drop', desc:'Blast everyone nearby out of the circle.', cd:14,
    cast(u) {
      const {x,z} = u;
      smashBlast(x,1,z,11.5);
      for (const e of enemiesIn(x,z,10.5,u.team)) {
        if (!losClear(x,u.y+1,z,e.x,e.y+1,e.z)) continue;
        knock(e,e.x-x,e.z-z,45,8);
        damage(e,83,u);
      }
      fxRing(x,z,.2,10.5,0xbcff38,.39);
      fxRing(x,z,.2,10.5,0x91edff,.48,1);
      fxBurst(x,1,z,28,0x91edff,12,.56,.28,13,.1);
      sfxAt('bass',x,z,1);
      shakeAt(x,z,.46);
      after(.16, () => {
        fxRing(x,z,.1,9.7,0xffffff,.4,.4);
        sfxAt('bass',x,z,.7);
      });
      bark(u,'DROP IT!');
    },
  },
  arry: {
    name:"Football's Coming Home", desc:'Boot a giant football down the street.', cd:12,
    cast(u,aim) {
      const [dx,dz] = flatDir(u,aim);
      const x=u.x+dx*.9, z=u.z+dz*.9;
      addVehicle({ vtype:'football', model:kingVehicleModel('football'), x,z,dx,dz,
        speed:24, maxDist:35, len:.5, hitR:1.63, dmg:117, knockF:42, wallStop:true,
        team:u.team, src:u, frame:animateKingVehicle,
        end(v) {
          fxBurst(v.x,v.y+1.45,v.z,16,0xffedbd,6,.65,.34);
          fxRing(v.x,v.z,.75,3.5,0xffffff,.24);
          sfxAt('thwack',v.x,v.z,.72);
        },
      });
      sfxAt('thwack',u.x,u.z,1);
      sfxAt('horn',u.x,u.z,.56);
      fxBurst(x,.24,z,10,0xffcf40,5,.29,.25);
      bark(u,'Top bins!');
    },
  },
  doris: {
    name:'Mobility Mayhem', desc:'Charge in on a turbo scooter with damage protection.', cd:12,
    cast(u,aim) {
      u.buffs.drT=1.7;
      u.buffs.drMul=.35;
      startDash(u,aim,{ dist:18, time:.85, dmg:120, knock:42, up:8.6 });
      sfxAt('horn',u.x,u.z,.9);
      for (let i=0;i<5;i++) after(.145*i,()=>{
        if (!u.alive || !u.dash) return;
        const x=u.x-u.dash.dx*.55, z=u.z-u.dash.dz*.55;
        fxBurst(x,.35,z,9,0xffab36,3,.44,.32);
        fxRing(x,z,.25,1.4,0xff8bb2,.31);
      });
      bark(u,'Got my bus pass!');
    },
  },
  dazza: {
    name:'Vape Nation', desc:'Vanish in a cloud and pop up behind a rival.', cd:11,
    cast:kingBlink,
  },
  shazza: {
    name:'Pramageddon', desc:'Send three runaway prams through the crowd.', cd:13,
    cast(u,aim) {
      const [fx,fz]=flatDir(u,aim);
      // The convoy spreads out as it rolls. A fighter hit by two still only
      // takes damage once, even at point blank range.
      const hit=new Set();
      for (const side of [-1,0,1]) {
        const angle = Math.atan2(fx,fz)+side*.13;
        addVehicle({
          vtype:'pram', model:kingVehicleModel('pram'),
          x:u.x+fx*.7+fz*side*1.13, z:u.z+fz*.7-fx*side*1.13,
          dx:Math.sin(angle), dz:Math.cos(angle), speed:side ? 18 : 20, maxDist:28,
          len:.75, hitR:1.21, dmg:88, knockF:37, wallStop:true, hit, team:u.team, src:u,
          frame:animateKingVehicle,
          end(v) {
            fxBurst(v.x,v.y+.75,v.z,13,0xff3f99,5,.63,.3);
            sfxAt('pop',v.x,v.z,.58);
          },
        });
      }
      sfxAt('screech',u.x,u.z,.55);
      bark(u,'School run!');
    },
  },
};

function kingBlink(u,aim) {
  const [dx,dz]=flatDir(u,aim);
  let best=Infinity, target=null;
  for (const e of enemiesIn(u.x,u.z,16,u.team)) {
    const x=e.x-u.x, z=e.z-u.z, d=hyp(x,z);
    const cos=(dx*x+dz*z)/(d||1);
    const score=d+26*(1-cos);
    if (cos<.78 || score>=best || !losClear(u.x,u.y+1,u.z,e.x,e.y+1,e.z)) continue;
    best=score; target=e;
  }

  function landing(x,z,yaw) {
    // A blink can leave a ledge or stay on it, but cannot climb a higher
    // step or pass through a market stall. Check the exit at foot height.
    const y=G.mode==='ends'?groundAt(x,z,u.y):0;
    const clearY=(G.mode==='ends'?Math.max(u.y,y):0)+.65;
    if(resolveCircle({x,z,y,r:u.r}) || !losClear(u.x,clearY,u.z,x,clearY,z))return null;
    if(G.heroes.some(h=>h!==u && h.alive && hyp(x-h.x,z-h.z)<h.r+u.r))return null;
    return {x,y,z,yaw};
  }
  // Look for space behind the target. If they're backed against a wall,
  // try one flank, then the other. Never teleport through scenery.
  let dest=null;
  if (target) {
    const facing=Math.atan2(target.x-u.x,target.z-u.z);
    for (const offset of [0,.7,-.7,1.32,-1.32]) {
      const x=target.x+Math.sin(facing+offset)*2.9, z=target.z+Math.cos(facing+offset)*2.9;
      dest=landing(x,z,Math.atan2(target.x-x,target.z-z));
      if(dest)break;
    }
  }
  if (!dest) {
    for (let d=8;d>=2;d--) {
      const x=u.x+dx*d, z=u.z+dz*d;
      dest=landing(x,z,u.yaw);
      if(dest)break;
    }
  }
  if (!dest) {
    if (u.human) viewEv('hint',u.id,'Aim towards some open space.');
    return false;
  }
  fxSmoke(u.x,u.y+.55,u.z,16,0x8ddeff,1.75,1.05,1.95,.39);
  sfxAt('sizzle',u.x,u.z,.9);
  Object.assign(u,dest,{ vy:0,vx:0,vz:0,kbx:0,kbz:0,aimPitch:-.04,onGround:true });
  if (u.remote) u.forceT=.34;
  if (u.human) viewEv('blink',u.id,u.yaw);
  u.buffs.stealthT=.62;
  fxRing(u.x,u.z,.16,3.6,0xabeaff,.29);
  fxSmoke(u.x,u.y+.3,u.z,8,0xbde5ff,1.3,.65,1.05,.32);
  sfxAt('pop',u.x,u.z,.85);
  bark(u,'Behind you!');
}

// Map a classic football's 12 dark pentagons and 20 light hexagons onto a
// sphere. Each texel picks the nearest panel centre on a unit icosahedron
// or its dual. The gap to the second neighbour defines the stitched seam.
let footballPrefab;
function makeKingFootball() {
  const ico=new THREE.IcosahedronGeometry(1,0);
  const pos=ico.attributes.position, centres=[];
  for (let i=0;i<pos.count;i++) {
    const p=new THREE.Vector3().fromBufferAttribute(pos,i);
    if (!centres.some(c=>p.distanceToSquared(c)<1e-6)) centres.push(p);
  }
  for (let i=0;i<pos.count;i+=3) {
    const c=new THREE.Vector3();
    for (let j=0;j<3;j++) c.add(new THREE.Vector3().fromBufferAttribute(pos,i+j));
    centres.push(c.normalize());
  }
  ico.dispose();
  const w=384,h=192, ctx=mkCanvas(w,h).getContext('2d'), pixels=ctx.createImageData(w,h);
  for (let row=0;row<h;row++) {
    const latitude=Math.PI*(row+.5)/h, y=Math.cos(latitude), r=Math.sin(latitude);
    for (let col=0;col<w;col++) {
      const longitude=TAU*(col+.5)/w, x=r*Math.cos(longitude), z=r*Math.sin(longitude);
      let first=-2, second=-2, id=0;
      for (let i=0;i<centres.length;i++) {
        const c=centres[i], q=x*c.x+y*c.y+z*c.z;
        if (q>first) { second=first; first=q; id=i; }
        else if (q>second) second=q;
      }
      const t=(row*w+col)*4;
      const shade=.18+.82*clamp((first-second)*94,0,1);
      pixels.data[t]=(id<12?22:255)*shade;
      pixels.data[t+1]=(id<12?28:248)*shade;
      pixels.data[t+2]=(id<12?45:221)*shade;
      pixels.data[t+3]=255;
    }
  }
  ctx.putImageData(pixels,0,0);
  const sphere=new THREE.Mesh(new THREE.SphereGeometry(1.43,32,20),
    new THREE.MeshPhongMaterial({map:texFrom(ctx.canvas),shininess:24}));
  sphere.castShadow=true;
  sphere.position.y=1.43;
  return sphere;
}

// A full-sized racing pram with crossed struts, whitewalls and a folding hood.
// The handle grip, axles and struts all meet at the same four wheel hubs.
function makeKingPram() {
  const coal=0x212037, cream=0xffe7cc, pink=0xfb2889, steel=0xb8c5d1;
  const g=grp(
    bodyShell(0xaa175c,[[.62,.32,-.42,.41],[.76,.43,-.57,.57]]),
    bodyShell(pink,[[.76,.43,-.57,.57],[1.16,.49,-.72,.73],[1.21,.48,-.72,.72]]),
    bodyShell(cream,[[1.16,.496,-.73,.74],[1.22,.49,-.73,.74]]),
    bodyShell(coal,[[1.21,.45,-.69,.7],[1.26,.43,-.68,.68]]),
    bodyOval(.393,.166,.39,0xf69dc3,0,1.24,.28),
    bodyShell(pink,[[1.21,.48,-.71,-.36],[1.55,.47,-.67,-.28],[1.76,.41,-.5,-.14],[1.83,.35,-.31,-.06]]),
    bodyShell(coal,[[1.23,.423,-.39,-.32],[1.54,.418,-.37,-.234],[1.733,.37,-.22,-.097],[1.781,.33,-.115,-.044]]),
    wheelX(.057,.92,0,1.54,-1.04,coal)
  );
  for (const side of [-1,1]) {
    const x=side*.399;
    const brace=(y1,z1,y2,z2,r,col)=>{
      const strut=CY(r,hyp(y2-y1,z2-z1),col,x,(y1+y2)/2,(z1+z2)/2);
      strut.rotation.x=Math.atan2(z2-z1,y2-y1);
      g.add(strut);
    };
    brace(.3,-.485,.84,.455,.037,steel);
    brace(.3,.485,.84,-.455,.037,steel);
    brace(.82,-.436,1.54,-1.04,.034,steel);
    for (const s of [-1,1]) {
      const z=s*.485;
      g.add(wheelX(.287,.125,x,.29,z,coal),
        wheelX(.217,.132,x,.29,z,cream),
        wheelX(.143,.14,x,.29,z,coal),
        wheelX(.072,.165,x,.29,z,pink));
    }
    g.add(wheelX(.038,.86,0,.29,side*.485,steel),
      wheelX(.086,.123,x,.568,0,coal));
  }
  return g;
}

function kingVehicleModel(type) {
  const root=new THREE.Group();
  root.userData.kingProp=type;
  if (type==='football') {
    footballPrefab ||= makeKingFootball();
    root.add(footballPrefab.clone());
  } else {
    root.add(pooledProp('racingPram',makeKingPram));
  }
  return root;
}
function animateKingVehicle(v,dt) {
  const type=v.model.userData.kingProp;
  if (!type) return;
  const m=v.model.children[0];
  v.rolling=(v.rolling||0)+v.speed*dt;
  if (type==='football') {
    m.rotation.x=v.rolling/1.43;
    const k=v.rolling/10%1;
    m.position.y=1.43+.65*4*k*(1-k);
  } else {
    m.rotation.z=.084*Math.sin(v.rolling*1.85);
    m.position.y=.018+.055*Math.abs(Math.sin(v.rolling*2.4));
  }
}
