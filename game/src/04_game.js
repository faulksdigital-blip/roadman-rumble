// ============================================================================
// 04 GAME CORE: state, units, damage, projectiles, explosions, hazards, FX
// ============================================================================
const G = {
  scene: null, camera: null, renderer: null,
  running: false, paused: false, over: false, time: 0, shake: 0, auto: false,
  units: [], projs: [], hazards: [], vehicles: [], timers: [], texts: [],
  heroes: [], hq: [null, null], money: [0, 0], gangs: [GANGS.mandem, GANGS.firm], diff: DIFFS.proper,
  botTeam: [false, true], zones: [], obj: [1, 1], income: [0, 0], bleed: [0, 0], bleedLead: 0, lastOrders: false, player: null, wave: 0, waveT: 0, busT: 0, busWarned: false, busDir: 1, cmdT: 0, hqWarnT: [-99, -99],
};
let MT = 0; // the team the person at this screen is on
const sideOf = (team) => (team === 0 ? 1 : -1);          // z sign of a team's own end
const gangOf = (team) => G.gangs[team];
const MAT_FLASH = new THREE.MeshBasicMaterial({ color: 0xffffff });
const MAT_GHOST = new THREE.MeshBasicMaterial({ color: 0x0b0c10, transparent: true, opacity: 0.4 });
let _uid = 1;

// ---------------------------------------------------------------- particles
class PPool {
  constructor(scene, n, additive) {
    this.n = n; this.i = 0; this.used = 0; this.colDirty = false;
    this.pos = new Float32Array(n * 3); this.col = new Float32Array(n * 4); this.size = new Float32Array(n);
    this.vel = new Float32Array(n * 3); this.life = new Float32Array(n); this.max = new Float32Array(n); this.grav = new Float32Array(n); this.s0 = new Float32Array(n); this.grow = new Float32Array(n);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('aColor', new THREE.BufferAttribute(this.col, 4));
    g.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1));
    for (const a of Object.values(g.attributes)) a.setUsage(THREE.DynamicDrawUsage);
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uScale: { value: 600 } }, transparent: true, depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      defines: additive ? { EMBER: 1 } : {},
      vertexShader: `attribute float aSize; attribute vec4 aColor; varying vec4 vC;
        uniform float uScale;
        void main(){
          vec4 mv = modelViewMatrix * vec4(position,1.0);
          vC = aColor;
          vC.a *= smoothstep(.3,1.45,-mv.z) * (1. - smoothstep(64.,118.,-mv.z));
          gl_PointSize = min(240., aSize*uScale / max(.3,-mv.z));
          gl_Position = aSize > .001 ? projectionMatrix*mv : vec4(2.,2.,2.,1.);
        }`,
      fragmentShader: `varying vec4 vC;
        void main(){
          vec2 c = gl_PointCoord*2.-1.;
          float d = dot(c,c);
          if(d>=1.) discard;
          #ifdef EMBER
            float core = exp(-13.*d);
            vec3 glow = mix(vC.rgb,vec3(1.),core*.78);
            gl_FragColor = vec4(glow,vC.a*(core + .38*(1.-d)*(1.-d)));
          #else
            float edge = .9 + .16*sin(c.x*10. + c.y*6.)*sin(c.y*10.-c.x*6.);
            gl_FragColor = vec4(vC.rgb*(1.-c.y*.22), vC.a*(1.-smoothstep(.02,edge,d)));
          #endif
        }`,
    });
    this.pts = new THREE.Points(g, this.mat); this.pts.frustumCulled = false; this.pts.visible = false; scene.add(this.pts);
  }
  emit(x, y, z, vx, vy, vz, life, size, r, g, b, a = 1, grav = 0, grow = 0) {
    const i = this.i; this.i = (i + 1) % this.n;
    this.used = Math.max(this.used, i + 1); this.colDirty = true;
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
    this.vel[i * 3] = vx; this.vel[i * 3 + 1] = vy; this.vel[i * 3 + 2] = vz;
    this.col[i * 4] = r; this.col[i * 4 + 1] = g; this.col[i * 4 + 2] = b; this.col[i * 4 + 3] = a;
    this.life[i] = this.max[i] = life; this.size[i] = this.s0[i] = size; this.grav[i] = grav; this.grow[i] = grow;
  }
  update(dt) {
    if (!this.used) return;
    const { pos, vel, life, max, size, s0, grav, grow } = this;
    let end = 0;
    for (let i = 0; i < this.used; i++) {
      if (life[i] <= 0) continue;
      life[i] -= dt;
      if (life[i] <= 0) { size[i] = 0; continue; }
      end = i+1;
      vel[i * 3 + 1] -= grav[i] * dt;
      pos[i * 3] += vel[i * 3] * dt; pos[i * 3 + 1] += vel[i * 3 + 1] * dt; pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
      if (pos[i * 3 + 1] < 0.03) { pos[i * 3 + 1] = 0.03; vel[i * 3 + 1] *= -0.3; vel[i * 3] *= 0.6; vel[i * 3 + 2] *= 0.6; }
      const k = life[i] / max[i];
      size[i] = (s0[i] + grow[i] * (1 - k)) * Math.min(1, k * 3);
    }
    this.used = end; this.pts.visible = end > 0;
    if (!end) { this.i = 0; return; }
    const g = this.pts.geometry, a = g.attributes;
    g.setDrawRange(0,end); a.position.needsUpdate = true; a.aSize.needsUpdate = true;
    if (this.colDirty) a.aColor.needsUpdate = true;
    this.colDirty = false;
  }
}
const FX = { sparks: null, smoke: null, rings: [], blobs: [] };
function rgbOf(hexn) { return [((hexn >> 16) & 255) / 255, ((hexn >> 8) & 255) / 255, (hexn & 255) / 255]; }
function fxBurst(x, y, z, n, hexn, speed = 6, life = 0.5, size = 0.25, grav = 12, up = 0.4) {
  const [r, g, b] = rgbOf(hexn);
  for (let i = 0; i < n; i++) {
    const a = Math.random() * TAU, e = Math.random() * 2 - 1 + up, s = speed * (0.4 + Math.random() * 0.8), c = Math.sqrt(Math.max(0, 1 - Math.min(1, e * e)));
    FX.sparks.emit(x, y, z, Math.cos(a) * c * s, e * s, Math.sin(a) * c * s, life * (0.6 + Math.random() * 0.7), size * (0.6 + Math.random() * 0.8), r, g, b, 1, grav);
  }
}
function fxSmoke(x, y, z, n, hexn = 0x555555, spread = 1, life = 1, size = 0.9, alpha = 0.4) {
  const [r, g, b] = rgbOf(hexn);
  for (let i = 0; i < n; i++) FX.smoke.emit(x + rnd(-spread, spread) * 0.5, y + rnd(0, spread) * 0.5, z + rnd(-spread, spread) * 0.5, rnd(-1, 1) * spread, rnd(0.4, 1.6), rnd(-1, 1) * spread, life * rnd(0.7, 1.3), size * rnd(0.7, 1.3), r, g, b, alpha, -0.5, size * 1.5);
}
function fxRing(x, z, r0, r1, hexn, life = 0.45, y = 0.12) {
  const m = new THREE.Mesh(GEO.ring, new THREE.MeshBasicMaterial({ color: hexn, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
  m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.scale.setScalar(r0); G.scene.add(m);
  FX.rings.push({ m, t: 0, life, r0, r1 });
}
function fxBlob(x, y, z, r, hexn, life = 0.25) {
  const m = new THREE.Mesh(GEO.sph, new THREE.MeshBasicMaterial({ color: hexn, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending }));
  m.position.set(x, y, z); m.scale.setScalar(0.2); G.scene.add(m);
  FX.blobs.push({ m, t: 0, life, r });
}
// One shadow batch and one trail batch for the entire match, including
// network replicas. No projected decals, render targets or per-shot lights.
function makeStreetVfx() {
  function makeBatch(count, vertexShader, fragmentShader, additive) {
    const geo = new THREE.InstancedBufferGeometry().copy(GEO.plane);
    const a = new THREE.InstancedBufferAttribute(new Float32Array(count*4),4).setUsage(THREE.DynamicDrawUsage);
    const b = new THREE.InstancedBufferAttribute(new Float32Array(count*4),4).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('dataA',a); geo.setAttribute('dataB',b);
    const mat = new THREE.ShaderMaterial({
      uniforms:{streetNoise:{value:W.water}},
      vertexShader: 'attribute vec4 dataA; attribute vec4 dataB; varying vec2 vUV; varying vec4 vCol;\n' + vertexShader,
      fragmentShader: 'varying vec2 vUV; varying vec4 vCol;\n' + fragmentShader,
      transparent:true, depthWrite:false, side:THREE.DoubleSide, forceSinglePass:true,
      blending:additive ? THREE.AdditiveBlending : THREE.NormalBlending
    });
    const mesh = new THREE.Mesh(geo,mat); mesh.frustumCulled = false;
    mesh.renderOrder = additive ? 3 : -1; G.scene.add(mesh);
    return { mesh, a, b, count, finish(n) {
      mesh.visible = n>0; geo.instanceCount = n;
      if (n) a.needsUpdate = b.needsUpdate = true;
    }};
  }
  const ground = makeBatch(176, `
    varying vec2 wetPos;
    void main() {
      vec2 q = position.xy*2.;
      vUV = q; vCol = vec4(.008,.012,.018,dataB.a);
      vec2 f = dataB.xy;
      vec2 pos = dataA.xz + q.x * dataA.w * vec2(f.y,-f.x) + q.y * dataB.z * f;
      wetPos = pos;
      gl_Position = projectionMatrix*viewMatrix*vec4(pos.x,dataA.y,pos.y,1.);
    }`,`
    uniform sampler2D streetNoise;
    varying vec2 wetPos;
    void main(){
      if (vCol.a < 0.) {
        // A broken dark reflection towards the eye, restricted to wet patches.
        vec3 puddle = texture2D(streetNoise,wetPos/11.5).rgb;
        vec2 ripple = texture2D(streetNoise,wetPos/2.1).gb-.5;
        float x = vUV.x+ripple.x*.45;
        float y = vUV.y+ripple.y*.18;
        float width = mix(.45,.88,smoothstep(-.1,.45,y));
        float opacity = (1.-smoothstep(width*.24,width,abs(x))) * (1.-smoothstep(.48,1.,abs(y)));
        gl_FragColor = vec4(vCol.rgb, -vCol.a * opacity * (.13 + smoothstep(.42,.68,puddle.r)));
      } else {
        float d = dot(vUV,vUV);
        gl_FragColor = vec4(vCol.rgb,vCol.a*(1.-smoothstep(0.,1.,d))*(.49+.51*exp(-5.*d)));
      }
    }`, false);
  const trails = makeBatch(140, `
    void main() {
      vUV = uv;
      vec4 head = viewMatrix*vec4(dataA.xyz,1.);
      float colour = dataB.w;
      vCol = vec4(floor(colour / 65536.),mod(floor(colour/256.),256.),mod(colour,256.),255.)/255.;
      vCol.a *= smoothstep(.9, 2., -head.z)*(1.-smoothstep(60.,108.,-head.z));
      vec3 dir = mat3(viewMatrix)*dataB.xyz;
      vec3 right = cross(dir,head.xyz);
      float mag = max(.001,length(right));
      vec3 point = head.xyz - dir*(1.-uv.x) + (right/mag)*dataA.w*(uv.y-.5);
      gl_Position = projectionMatrix*vec4(point,1.);
    }`,`
    void main(){
      float radius = abs(vUV.y*2.-1.);
      float core = 1.-smoothstep(.01,.31,radius);
      float glow = (1.-radius)*(1.-radius);
      gl_FragColor = vec4(mix(vCol.rgb,vec3(1.),core*.44), (.62*glow+.42*core)*vUV.x*vCol.a);
    }`, true);
  // The amber chevrons move along the lane before the bus reaches the player.
  const lane = new THREE.Mesh(GEO.plane,new THREE.ShaderMaterial({
    uniforms:{ time: {value:0}, dir: {value:1} },
    transparent:true, depthWrite:false, blending:THREE.AdditiveBlending,
    vertexShader:`varying vec2 p; void main(){p = uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 p; uniform float time,dir;
      void main(){
        float edge = abs(p.y*2.-1.);
        float mask = abs(fract(p.x*dir*24. + .27*edge - time * 1.6)-.5);
        float arrow = (1.-smoothstep(.04,.065,mask))*(1.-smoothstep(.65,.75,edge));
        float rail = smoothstep(.90,.95,edge);
        gl_FragColor = vec4(1.,.35,.055, (.09+.54*arrow+.5*rail)*(.76+.24*sin(11.*time)));
      }`
  }));
  lane.rotation.x = -Math.PI/2; lane.scale.set(96,3.4,1); lane.visible=false; G.scene.add(lane);
  return {ground,trails,lane};
}
const TRAIL_TINT = {wing:0xff9e53, cd:0x97ebff, eel:0xd7ff91, slipper:0xff69b2, rocket:0xff9933, mortar:0xffcf55, bingo:0xff7a7e, spud:0xf9c476, hoop:0xffc957, throw:0xffcc86, vape:0x8deaff};
function updateStreetVfx(dt) {
  if (!G.running && !FX.street) return;
  const { ground, trails, lane } = FX.street || (FX.street = makeStreetVfx());
  if (!G.running) { ground.finish(0); trails.finish(0); lane.visible=false; return; }
  const guest = NET.role === 'guest';
  let n=0, j=0;
  for (const u of G.units) {
    if (!u.alive || u.kind==='hq' || !u.mesh.visible || n>=ground.count) continue;
    if ((u.buffs?.stealthT>0 || u.flags & 4) && u.team!==MT) continue;
    const y = u.y>0.3 ? groundAt(u.x,u.z,u.y) : 0;
    const rise = Math.max(0,u.y-y), r = u.r*1.92 + rise*.12;
    ground.a.setXYZW(n,u.x,y+.075,u.z,r);
    ground.b.setXYZW(n++,Math.sin(u.yaw),Math.cos(u.yaw),r*(u.def?.scooter || u.kind==='pet'?1.5:1.07),.84/(1+rise*1.6));
    if (u.kind==='hero' && n<ground.count && rise<.5 && y===0) {
      const dx=CAM.pos.x-u.x, dz=CAM.pos.z-u.z, d=Math.hypot(dx,dz);
      if(d>1 && d<31) {
        const len = Math.min(3.5,d*.88/(Math.max(.5,CAM.pos.y)+1.8));
        ground.a.setXYZW(n,u.x+dx*len/d,.047,u.z+dz*len/d,.68);
        ground.b.setXYZW(n++,dx/d,dz/d,len,-.52*(1-rise*2));
      }
    }
  }
  let bus;
  for (const v of (guest ? NET.veh.values() : G.vehicles)) {
    if (n>=ground.count) break;
    const long = v.vtype === 'bus' || (guest && v.speed === 27);
    if (long) bus = v;
    ground.a.setXYZW(n,v.x,.075,v.z,1.98);
    ground.b.setXYZW(n++,v.dx,v.dz,long?7.6:3.3,.8);
  }
  ground.finish(n);
  for (const p of (guest ? NET.projs.values() : G.projs)) {
    const tint = TRAIL_TINT[p.kind]; if (!tint || j>=trails.count) continue;
    const len = p.kind==='slipper' ? .04 : .031;
    trails.a.setXYZW(j, p.x, p.y, p.z, p.kind === 'eel' ? 0.092 : 0.175);
    trails.b.setXYZW(j++,p.vx*len,p.vy*len,p.vz*len,tint);
  }
  trails.finish(j);
  lane.visible = G.busT < 4 || !!(bus && bus.x * bus.dx < 30);
  if (lane.visible) {
    const dir = bus ? bus.dx : -G.busDir;
    lane.position.set(0,.091,dir*1.2);
    lane.material.uniforms.dir.value=dir; lane.material.uniforms.time.value+=dt;
  }
  for (const h of (guest ? NET.haz.values() : G.hazards)) if (h.model?.userData.takeaway) {
    h.model.rotation.y += dt*1.8; h.model.position.y = .36+.13*Math.sin(h.t*4);
  }
}
function fxUpdate(dt) {
  updateStreetVfx(dt);
  FX.sparks.update(dt); FX.smoke.update(dt);
  for (let i = FX.rings.length - 1; i >= 0; i--) {
    const o = FX.rings[i]; o.t += dt; const k = o.t / o.life;
    if (k >= 1) { G.scene.remove(o.m); o.m.material.dispose(); FX.rings.splice(i, 1); continue; }
    o.m.scale.setScalar(lerp(o.r0, o.r1, 1 - (1 - k) * (1 - k))); o.m.material.opacity = 0.9 * (1 - k);
  }
  for (let i = FX.blobs.length - 1; i >= 0; i--) {
    const o = FX.blobs[i]; o.t += dt; const k = o.t / o.life;
    if (k >= 1) { G.scene.remove(o.m); o.m.material.dispose(); FX.blobs.splice(i, 1); continue; }
    o.m.scale.setScalar(o.r * 2 * (0.3 + 0.7 * k)); o.m.material.opacity = 0.85 * (1 - k);
  }
}
function floatText(x, y, z, text, color = '#fff', size = 18, life = 0.9) { G.texts.push({ x, y, z, text, color, size, t: 0, life }); if (G.texts.length > 60) G.texts.shift(); }
function bark(u, text) { if (!u || !u.alive) return; u.barkText = text; u.barkT = 2.6; }
function after(t, fn) { G.timers.push({ t, fn }); }
function shakeAt(x, z, amt) { if (!G.player) return; const d = hyp(x - G.player.x, z - G.player.z); G.shake = Math.min(1.2, G.shake + amt * clamp(1 - d / 40, 0, 1)); }

// ---------------------------------------------------------------- units
function baseUnit(kind, team, x, z, o) {
  return Object.assign({
    id: _uid++, kind, team, x, y: 0, z, vx: 0, vz: 0, vy: 0, kbx: 0, kbz: 0, yaw: team === 0 ? Math.PI : 0,
    r: 0.45, h: 1.8, hp: 100, maxHp: 100, alive: true, speed: 5, bounty: 0, name: '', onGround: true, blocked: false,
    slowT: 0, slowAmt: 0, stunT: 0, burnT: 0, burnDps: 0, burnSrc: null, burnAcc: 0, blindT: 0,
    lastHurtT: -99, flashT: 0, override: null, mesh: null, meshes: [], barkT: 0, barkText: '',
    anim: { phase: rnd(TAU), aimT: 0, speed: 0 }, isStatic: false, dmgBase: 1,
  }, o);
}
function registerUnit(u) {
  u.meshes = [];
  u.mesh.traverse((o) => { if (o.isMesh) { o.userData.m0 = o.material; o.castShadow = true; u.meshes.push(o); } });
  u.mesh.position.set(u.x, u.y, u.z); u.mesh.rotation.y = u.yaw;
  G.units.push(u); G.scene.add(u.mesh); return u;
}
function removeUnitMesh(u) { if (u.mesh && u.mesh.parent) u.mesh.parent.remove(u.mesh); }
function setOverride(u, mat) { if (u.override === mat) return; u.override = mat; for (const m of u.meshes) m.material = mat || m.userData.m0; }

function spawnHero(heroId, team, isPlayer, remote) {
  const def = HEROES[heroId], mesh = makeHumanoid(HERO_LOOKS[heroId]);
  mesh.userData.P.armR.add(heroWeaponProp(def.weapon.kind));
  const s = sideOf(team);
  const u = baseUnit('hero', team, isPlayer ? 0 : (team === 0 ? -3 : 3) * (G.heroes.filter((h) => h.team === team).length ? -1 : 1), s * spawnLine(), {
    def, name: (remote && remote.name) || def.name, hp: def.hp, maxHp: def.hp, speed: def.speed, mesh, isPlayer: !!isPlayer, remote: !!remote, pid: remote ? remote.pid : 0, human: !!(isPlayer || remote), forceT: 0, bounty: 150, r: def.scooter ? 0.55 : 0.45,
    ammo: def.weapon.mag, reloadT: 0, fireCd: 0, cdQ: 2, cdE: 4, ult: 0, respawnT: 0,
    buffs: { speedT: 0, speedMul: 1, dmgT: 0, dmgMul: 1, drT: 0, drMul: 1, stealthT: 0, rateT: 0, rateMul: 1, healT: 0, healRate: 0 },
    hist: [], histT: 0, dash: null, streak: 0, aimPitch: 0,
    stats: { kills: 0, deaths: 0, dmg: 0, youts: 0, built: 0, caps: 0 },
    ai: { thinkT: rnd(0.3), target: null, los: false, mode: 'push', strafe: 1, strafeT: 0, detourT: 0, detourX: 0, detourZ: 0, stuckT: 0, errX: 0, errY: 0, abT: rnd(1, 3), off: rnd(-5, 5) },
  });
  u.dmgBase = u.human ? 1 : (G.botTeam[team] ? G.diff.botDmg : 0.75);
  G.heroes.push(u);
  return registerUnit(u);
}
function spawnMinion(team, big, x, z, wave) {
  const g = gangOf(team), mesh = makeHumanoid(minionLook(g.id, big));
  mesh.userData.P.armR.add(heroWeaponProp(big ? 'conebat' : 'egg'));
  const hpS = 1 + 0.05 * wave;
  const u = baseUnit('minion', team, x, z, {
    name: big ? g.big : 'a ' + g.minion, big, mesh, r: big ? 0.6 : 0.38, h: big ? 2.3 : 1.55,
    hp: (big ? 430 : 105) * hpS, maxHp: (big ? 430 : 105) * hpS, speed: big ? 4.0 : 4.6, bounty: big ? 32 : 12,
    range: big ? 2.3 : 11, dmg: big ? 30 : 9, atkRate: big ? 0.9 : 1.0, atkCd: rnd(1), laneX: rnd(-3.2, 3.2),
    ai: { thinkT: rnd(0.3), target: null, detourT: 0, detourX: 0, detourZ: 0, stuckT: 0 },
  });
  return registerUnit(u);
}
function spawnPet(owner, x, z) {
  const u = baseUnit('pet', owner.team, x, z, { name: 'Tyson the Staffy', owner, mesh: makeDog(), r: 0.4, h: 0.9, hp: 220, maxHp: 220, speed: 9.5, dmg: 24, atkCd: 0, lifeT: 11, ai: { thinkT: 0, target: null, detourT: 0, detourX: 0, detourZ: 0, stuckT: 0 } });
  u.dmgBase = owner.dmgBase;
  return registerUnit(u);
}
function spawnTower(team, id, x, z, byPlayer) {
  const td = TOWER_BY_ID[id], mesh = makeTowerModel(id, gangOf(team).color);
  const u = baseUnit('tower', team, x, z, { name: td.name, td, mesh, r: 1.05, h: 2.2, hp: td.hp, maxHp: td.hp, bounty: 60, isStatic: true, cd: 0.6, thinkT: 0, target: null, byPlayer: byPlayer || 0, popT: 0.35, pulseT: 0 });
  u.dmgBase = G.botTeam[team] ? Math.min(1, G.diff.botDmg + 0.25) : 1;
  registerUnit(u);
  fxSmoke(x, 0.5, z, 10, 0x8a8a8a, 1.6, 0.7, 1.0);
  return u;
}
function spawnHQ(team) {
  const s = sideOf(team), g = gangOf(team);
  const u = baseUnit('hq', team, 0, s * 113, { name: g.hq, mesh: new THREE.Group(), r: 0, h: 10, hp: 6000, maxHp: 6000, isStatic: true, cd: 0, thinkT: 0, target: null });
  G.units.push(u); G.hq[team] = u; W.hqCol[team].unit = u;
  return u;
}
// where to shoot at / walk to when the target is a building
function targetPoint(t, from) {
  if (t.kind === 'hq') return [clamp(from ? from.x : 0, -11, 11), 2.2, sideOf(t.team) * (W.hqFrontZ - 0.2)];
  return [t.x, t.y + t.h * 0.6, t.z];
}
function distTo(a, t) { const p = targetPoint(t, a); return hyp(p[0] - a.x, p[2] - a.z); }

// ---------------------------------------------------------------- status + damage
function isImmune(u) { return u.isStatic; }
function applySlow(u, amt, t) { if (isImmune(u)) return; if (amt >= u.slowAmt || u.slowT <= 0) u.slowAmt = amt; u.slowT = Math.max(u.slowT, t); }
function applyStun(u, t) { if (isImmune(u)) return; u.stunT = Math.max(u.stunT, t); }
function applyBurn(u, dps, t, src) { u.burnDps = Math.max(u.burnDps, dps); u.burnT = Math.max(u.burnT, t); u.burnSrc = src; }
function knock(u, dx, dz, force, up = 0) {
  if (isImmune(u)) return; const d = hyp(dx, dz) || 1;
  if (G.king && u.dodgeT>0) return;
  if (lateStreet() && force>6) force*=1.28;
  if (G.casual && u === G.player && force>6) force *= G.intro ? .64 : .83;
  if (u.remote) {
    // Small taps must not keep a guest in forced motion between shots.
    if (G.king && force < 6) {
      if (G.time > (u.nextTap || 0)) {
        u.forceT = Math.max(u.forceT || 0, .135);
        u.nextTap = G.time + .42;
        u.vx = u.vz = 0;
      }
    } else {
      if (G.king) u.vx = u.vz = 0;
      u.forceT = Math.max(u.forceT || 0, 0.45);
    }
  }
  u.kbx += (dx / d) * force; u.kbz += (dz / d) * force; if (up) u.vy = Math.max(u.vy, up);
}
function hqVulnerable(team) { return !G.king && G.time < GOLDEN_START && (team === 0 ? G.zones[0].owner === 1 : G.zones[2].owner === 0); }
function speedMul(u) { let m = G.mode==='crown' && G.route.carrier===u.id ? (G.sudden?1.25:lateStreet()?1:.85) : 1; if (u.slowT > 0) m *= 1 - u.slowAmt; if (u.buffs && u.buffs.speedT > 0) m *= u.buffs.speedMul; return m; }
function dmgMul(u) { if (!u) return 1; let m = u.dmgBase || 1; if (u.buffs && u.buffs.dmgT > 0) m *= u.buffs.dmgMul; return m; }
function creditOf(src) { return src && src.owner ? src.owner : src; }

function damage(t, amt, src, o) {
  if (!t.alive || G.over || (G.king && t.kind === 'hq')) return 0;
  if (G.king && t.dodgeT>0) {
    if(!t.evaded) {
      t.evaded=true;
      floatText(t.x,t.y+2.3,t.z,'PERFECT DODGE','#dfff58',18,.66);
      if(t.human) viewEv('snd',t.id,'bell');
      t.cdQ=Math.max(0,t.cdQ-1);
    }
    return 0;
  }
  if (G.king && G.intro && t === G.player) amt *= .69;
  if (t.kind === 'hq' && !hqVulnerable(t.team)) {
    if (G.time - (t.lastTing || 0) > 0.5) { t.lastTing = G.time; const p = targetPoint(t, src); floatText(p[0], 4, p[2], 'SHUTTERS DOWN', '#cfd8e6', 16, 0.8); sfxAt('shutter', p[0], p[2], 0.8); const cc = creditOf(src); if (cc && cc.human) viewEv('hint', cc.id, 'Their shutters stay down until you hold the block on their doorstep'); }
    return 0;
  }
  amt *= dmgMul(src);
  if (t.buffs && t.buffs.drT > 0) amt *= t.buffs.drMul;
  if (t.kind === 'hq' || t.kind === 'tower') { if (src && src.kind === 'minion') amt *= 0.7; }
  amt = Math.max(1, Math.round(amt));
  t.hp -= amt; t.lastHurtT = G.time; t.flashT = 0.07; t.lastHitBy = src;
  const c = creditOf(src);
  if (c && c.kind === 'hero' && c.team !== t.team) { c.ult = Math.min(100, c.ult + amt * (t.kind === 'hero' ? 0.07 : 0.04)); c.stats.dmg += amt; }
  if (t.ai && src && src.alive && !t.ai.target && src.kind !== 'hq') t.ai.target = src;
  if (c && c.human && t !== c) {
    if (o && o.quiet) { if (c === G.player) hudHitmarker(false); }
    else viewEv('dmg', c.id, r2(t.x + rnd(-0.3, 0.3)), r2(t.y + t.h + 0.3), r2(t.z), amt, t.kind === 'hero' ? 1 : 0);
  }
  if (t.human) viewEv('hurt', t.id, amt, src && Number.isFinite(src.x) ? r2(Math.atan2(src.x - t.x, src.z - t.z)) : null);
  if (t.kind === 'hq' && G.time - G.hqWarnT[t.team] > 12) { G.hqWarnT[t.team] = G.time; viewEv('hqwarn', t.team); }
  if (t.hp <= 0) killUnit(t, src);
  return amt;
}
function heal(u, amt) { if (!u.alive) return; u.hp = Math.min(u.maxHp, u.hp + amt); }

function killUnit(u, src) {
  if (!u.alive) return;
  u.alive = false; u.hp = 0;
  const c = creditOf(src), enemyKill = c && c.team !== u.team;
  if (u.dash && u.dash.prop) u.mesh.remove(u.dash.prop);
  if (!G.king && enemyKill && c.team >= 0) {
    G.money[c.team] += u.bounty;
    const owner = c.human ? c.id : (c.kind === 'tower' && c.byPlayer ? c.byPlayer : 0);
    if (owner && u.bounty) viewEv('bounty', owner, r2(u.x), r2(u.y + u.h + 0.9), r2(u.z), u.bounty);
  }
  if (u.kind === 'minion' || u.kind === 'pet') {
    fxSmoke(u.x, 0.8, u.z, 5, 0x9a9a9a, 0.8, 0.5, 0.7); fxBurst(u.x, 1, u.z, 6, gangOf(u.team).color, 4, 0.4, 0.2);
    if (u.kind === 'minion' && Math.random() < 0.3) floatText(u.x, u.y + u.h + 0.4, u.z, pick(BANTER.minionDeath), '#e8e8e8', 14, 1.1);
    if (c && c.kind === 'hero' && enemyKill) { c.stats.youts++; if (Math.random() < 0.07) bark(c, pick(c.def.lines.kill)); }
    removeUnitMesh(u);
  } else if (u.kind === 'tower') {
    explodeFx(u.x, 1, u.z, 3.5, 0xffa040); removeUnitMesh(u);
    viewEv('towerdead', c && c.id || 0, nameOf(c), c ? c.team : -1, u.name, u.team);
  } else if (u.kind === 'hero') {
    u.stats.deaths++; u.streak = 0; u.respawnT = G.king ? (lateStreet()?1.8:3) : !u.human && G.botTeam[u.team] ? G.diff.respawn : 7; u.dash = null;
    fxBurst(u.x, 1.2, u.z, 24, gangOf(u.team).color, 7, 0.7, 0.3); fxSmoke(u.x, 1, u.z, 10, 0x777777, 1.4, 0.8, 1.0);
    if (!G.king) floatText(u.x, u.y + 2.6, u.z, pick(u.def.lines.death), '#ffffff', 17, 2);
    u.mesh.visible = false; sfxAt('dead', u.x, u.z, 0.8);
    if (c && c.kind === 'hero' && enemyKill) {
      c.stats.kills++; c.streak++; bark(c, pick(c.def.lines.kill));
      if (!G.king && c.alive) rallyBlock(c);
    }
    viewEv('kill', c && c.id || 0, nameOf(c), c ? c.team : -1, c && c.kind === 'hero' ? 1 : 0, u.id, u.name, u.team, pick(BANTER.killfeed), c && c.streak || 0);
  } else if (u.kind === 'hq') {
    for (let i = 0; i < 8; i++) after(i * 0.18, () => explodeFx(rnd(-12, 12), rnd(1, 8), sideOf(u.team) * (W.hqFrontZ - rnd(0, 3)), 5, 0xffa040));
    viewEv('end', 1 - u.team);
  }
}
function nameOf(c) { if (!c) return ''; if (c.kind === 'hq') return gangOf(c.team).hq; return c.name || ''; }
function nameTag(u) {
  if (!u) return '<i>The street</i>';
  const g = u.team >= 0 ? gangOf(u.team) : null, col = g ? g.css : '#fff';
  const nm = u === G.player ? 'You' : u.kind === 'hq' ? g.hq : u.kind === 'tower' ? u.name : u.name;
  return '<b style="color:' + col + '">' + nm + '</b>';
}

// ---------------------------------------------------------------- explosions + areas
function explodeFx(x, y, z, r, hexn = 0xffb040) {
  fxBlob(x, y, z, r * 0.8, hexn, 0.28); fxRing(x, z, 0.5, r, hexn, 0.4, Math.max(0.12, y - 0.5 > 2 ? y : 0.12));
  fxBurst(x, y, z, Math.round(10 + r * 5), hexn, 5 + r * 1.6, 0.7, 0.3); fxSmoke(x, y, z, Math.round(4 + r * 2), 0x444444, r * 0.7, 1.1, 1.2);
  sfxAt(r > 4.5 ? 'boom' : 'pop', x, z, clamp(r / 5, 0.5, 1)); shakeAt(x, z, r * 0.09);
}
// damage every enemy of `team` within r. team -1 hits everyone.
function blast(x, y, z, r, dmg, team, src, o = {}) {
  if(G.king) smashBlast(x,y,z,r);
  if (!o.noFx) explodeFx(x, y, z, r, o.color);
  for (const u of G.units) {
    if (!u.alive || (team >= 0 && u.team === team)) continue;
    if (u.kind === 'hq') continue;
    const d = hyp(u.x - x, u.z - z) - u.r;
    if (d > r || Math.abs(u.y + u.h * 0.5 - y) > r + 1.5) continue;
    if (backstreets() && !losClear(x,y,z,u.x,u.y+u.h*.55,u.z)) continue;
    const k = o.flat ? 1 : 1 - 0.5 * clamp(d / r, 0, 1);
    damage(u, dmg * k, src);
    if (o.knock) knock(u, u.x - x, u.z - z, o.knock * k, o.up || 0);
    if (o.slow) applySlow(u, o.slow, o.slowT || 1.5);
    if (o.stun) applyStun(u, o.stun);
    if (o.burn) applyBurn(u, o.burn, o.burnT || 2, src);
  }
  // buildings: the enemy shopfront takes splash too
  const hq = team >= 0 ? G.hq[1 - team] : null;
  if (!G.king && !o.noHq && hq && hq.alive && Math.abs(x) < 14 + r && Math.abs(z - sideOf(hq.team) * W.hqFrontZ) < r) damage(hq, dmg * 0.6, src);
}
function enemiesIn(x, z, r, team) {
  const out = [];
  for (const u of G.units) if (u.alive && u.team !== team && u.kind !== 'hq' && hyp(u.x - x, u.z - z) <= r + u.r) out.push(u);
  return out;
}
function alliesIn(x, z, r, team) {
  const out = [];
  for (const u of G.units) if (u.alive && u.team === team && !u.isStatic && hyp(u.x - x, u.z - z) <= r + u.r) out.push(u);
  return out;
}
// a lingering area on the floor: o.tick(u) runs on every unit inside each interval
function addHazard(o) {
  const h = Object.assign({ id: _uid++, x: 0, z: 0, r: 5, life: 5, every: 0.5, acc: 0, team: 0, src: null, color: 0xffffff, alpha: 0.18, t: 0 }, o);
  const m = new THREE.Mesh(GEO.disc, new THREE.MeshBasicMaterial({ color: h.color, transparent: true, opacity: h.alpha, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.scale.setScalar(h.r); m.position.set(h.x, 0.1, h.z); G.scene.add(m); h.disc = m;
  if (h.model) { h.model.position.set(h.x, 0, h.z); G.scene.add(h.model); }
  G.hazards.push(h); return h;
}
function updateHazards(dt) {
  for (let i = G.hazards.length - 1; i >= 0; i--) {
    const h = G.hazards[i]; h.t += dt; h.life -= dt; h.acc += dt;
    if (h.frame) h.frame(h, dt);
    if (h.acc >= h.every) {
      h.acc -= h.every;
      if (h.pulse) h.pulse(h);
      if (h.tick) for (const u of G.units) { if (!u.alive || u.kind === 'hq') continue; if (hyp(u.x - h.x, u.z - h.z) <= h.r + u.r) h.tick(u, h); }
    }
    h.disc.material.opacity = h.alpha * Math.min(1, h.life * 2) * (0.8 + 0.2 * Math.sin(h.t * 6));
    if (h.life <= 0) { G.scene.remove(h.disc); h.disc.material.dispose(); if (h.model) G.scene.remove(h.model); if (h.end) h.end(h); G.hazards.splice(i, 1); }
  }
}

// ---------------------------------------------------------------- projectiles
function projMesh(kind, color) {
  switch (kind) {
    case 'wing': return grp(B(0.13, 0.13, 0.44, 0xb5651d), SP(0.09, 0xf3ead8, 0, 0, 0.26));
    case 'egg': return SP(0.14, 0xfdf6e3);
    case 'cd': case 'cdpile': return grp(CY(0.25, 0.03, 0xdfe6ee), CY(0.06, 0.04, 0x333333));
    case 'eel': return B(0.1, 0.1, 0.55, 0x66735c);
    case 'slipper': return grp(B(0.17, 0.1, 0.46, 0xff9ebb), SP(0.07, 0xffffff, 0, 0.07, 0.14));
    case 'rocket': case 'mortar': { const c = CY(0.09, 0.6, 0xe53935), t = CO(0.1, 0.24, 0xffd447, 0, 0.42, 0); const g = grp(c, t); g.rotation.x = Math.PI / 2; return grp(g); }
    case 'hoop': { const t = TO(0.42, 0xffd447); t.rotation.x = Math.PI / 2; return grp(t); }
    case 'bingo': return grp(SP(0.24, 0xf4f4f4), B(0.5, 0.1, 0.1, 0xd32f2f));
    case 'spud': return SP(0.42, 0xc9902e);
    case 'oil': return SP(0.13, MB(0xffc94a));
    case 'vape': return SP(0.2, MB(0x7ad7ff));
    default: return B(0.22, 0.22, 0.22, color || 0xffffff);
  }
}
function spawnProj(o) {
  const p = Object.assign({ x: 0, y: 1, z: 0, vx: 0, vy: 0, vz: 0, g: 0, r: 0.2, dmg: 10, aoe: 0, aoeDmg: 0, team: 0, src: null, life: 2, kind: 'egg', pierce: false, bounce: 0, spin: 0 }, o);
  p.id = _uid++; p.mesh = projMesh(p.kind, p.color); p.mesh.position.set(p.x, p.y, p.z); G.scene.add(p.mesh);
  if (p.pierce) p.hitSet = new Set();
  G.projs.push(p); return p;
}
// straight shot from (x,y,z) along a unit direction
function shoot(src, kind, x, y, z, dx, dy, dz, speed, o) {
  return spawnProj(Object.assign({ kind, x, y, z, vx: dx * speed, vy: dy * speed, vz: dz * speed, team: src.team, src }, o));
}
// lobbed shot that lands on (tx,ty,tz) after T seconds
function lob(src, kind, x, y, z, tx, ty, tz, T, o) {
  const g = 22;
  return spawnProj(Object.assign({ kind, x, y, z, vx: (tx - x) / T, vz: (tz - z) / T, vy: (ty - y + 0.5 * g * T * T) / T, g, team: src.team, src, life: T + 2 }, o));
}
function primaryShove(p, u) {
  if (!G.king || !u.alive || u.kind !== 'hero' || p.knock) return;
  // Each throw moves a defender a short distance. Specials have their own larger impulse.
  const force = clamp(p.dmg * .039, .68, 3.1);
  knock(u, p.vx, p.vz, force * (G.intro && u === G.player ? .48 : 1));
}
function projImpact(p, u, wall) {
  if (G.king) {
    if (p.kind === 'wing') viewEv('streetHit', 'wing', r2(p.x), r2(p.y), r2(p.z));
    if (wall && touchesShop(p.x, p.y, p.z)) viewEv('streetHit','glass',r2(p.x),r2(p.y),r2(p.z));
  }
  const fxCol = { wing: 0xff7a1a, egg: 0xffe27a, cd: 0xdfe6ee, eel: 0x8fa07a, slipper: 0xff9ebb, hoop: 0xffd447, oil: 0xffc94a }[p.kind] || 0xffffff;
  if (p.onLand) { p.onLand(p, u); return; }
  if (p.aoe > 0) {
    if (u) damage(u, p.dmg, p.src);
    blast(p.x, Math.max(0.3, p.y), p.z, p.aoe, p.aoeDmg || p.dmg, p.team, p.src, { color: p.fxColor || 0xffb040, knock: p.knock || 0, burn: p.burn || 0, slow: p.slow || 0, stun: p.stun || 0, noHq: !!(u && u.kind === 'hq') });
    return;
  }
  if (u) {
    damage(u, p.dmg, p.src); primaryShove(p, u);
    if (p.slow) applySlow(u, p.slow, 1.5);
    if (p.burn) applyBurn(u, p.burn, 2.5, p.src);
    if (p.knock && u.kind !== 'hq') knock(u, p.vx, p.vz, p.knock);
    sfxAt(p.kind === 'slipper' ? 'thwack' : 'hit', p.x, p.z, p.src === G.player ? 0.9 : 0.35);
  }
  fxBurst(p.x, p.y, p.z, u ? 5 : 3, fxCol, 3.5, 0.3, 0.16);
}
function killProj(p, i) { G.scene.remove(p.mesh); G.projs.splice(i, 1); }
function updateProjs(dt) {
  for (let i = G.projs.length - 1; i >= 0; i--) {
    const p = G.projs[i];
    p.life -= dt;
    if (p.life <= 0) { if (p.aoe > 0 || p.onLand) projImpact(p, null, false); killProj(p, i); continue; }
    if (p.homing && p.homing.alive) { // nan's slipper finds you
      const t = p.homing, tx = t.x - p.x, ty = t.y + t.h * 0.6 - p.y, tz = t.z - p.z, d = Math.sqrt(tx * tx + ty * ty + tz * tz) || 1, s = Math.sqrt(p.vx * p.vx + p.vy * p.vy + p.vz * p.vz);
      p.vx = lerp(p.vx, tx / d * s, Math.min(1, dt * 10)); p.vy = lerp(p.vy, ty / d * s, Math.min(1, dt * 10)); p.vz = lerp(p.vz, tz / d * s, Math.min(1, dt * 10));
    }
    if (p.boom) { // hoop earring: out, then home to its owner
      p.boom.t += dt;
      const o = p.src;
      if (!p.boom.back && p.boom.t > p.boom.out) { p.boom.back = true; p.hitSet.clear(); }
      if (p.boom.back) {
        const tx = o.x - p.x, ty = o.y + 1.3 - p.y, tz = o.z - p.z, d = Math.sqrt(tx * tx + ty * ty + tz * tz) || 1, s = p.boom.speed * 1.15;
        p.vx = tx / d * s; p.vy = ty / d * s; p.vz = tz / d * s;
        if (d < 1.2 || !o.alive) { killProj(p, i); continue; }
      }
    }
    if (p.wobble) { p.vx += rnd(-1, 1) * p.wobble * dt; p.vy += rnd(-1, 1) * p.wobble * dt * 0.5; p.vz += rnd(-1, 1) * p.wobble * dt; }
    const sp = Math.sqrt(p.vx * p.vx + p.vy * p.vy + p.vz * p.vz), steps = Math.max(1, Math.ceil(sp * dt / 0.55)), sdt = dt / steps;
    let dead = false;
    for (let s = 0; s < steps && !dead; s++) {
      if (p.g) p.vy -= p.g * sdt;
      p.x += p.vx * sdt; p.y += p.vy * sdt; p.z += p.vz * sdt;
      if (p.y <= 0.06) {
        if (p.bounce > 0) { p.bounce--; p.y = 0.07; p.vy = Math.abs(p.vy) * 0.6; p.vx *= 0.8; p.vz *= 0.8; sfxAt('click', p.x, p.z, 0.4); }
        else { p.y = 0.06; projImpact(p, null, true); dead = true; break; }
      }
      const c = pointBlocked(p.x, p.y, p.z);
      if (c) {
        // Keep the impact on the near face, so splash and returning hoops
        // cannot reach anyone hiding on the other side of a stall.
        if (backstreets()) {
          if (p.boom?.back) { dead=true; break; }
          p.x-=p.vx*sdt; p.y-=p.vy*sdt; p.z-=p.vz*sdt;
          if (p.boom) { p.boom.back=true; p.hitSet.clear(); break; }
        }
        if (p.boom && !p.boom.back) { p.boom.back = true; p.hitSet.clear(); p.x -= p.vx * sdt; p.z -= p.vz * sdt; continue; }
        if (p.boom) continue;
        if (c.unit && c.unit.team !== p.team && c.unit.alive) projImpact(p, c.unit, true); else projImpact(p, null, true);
        dead = true; break;
      }
      for (const u of G.units) {
        if (!u.alive || u.team === p.team || u.kind === 'hq') continue;
        if (p.hitSet && p.hitSet.has(u.id)) continue;
        const dx = u.x - p.x, dz = u.z - p.z, rr = u.r + p.r;
        if (dx * dx + dz * dz < rr * rr && p.y > u.y - 0.15 && p.y < u.y + u.h + 0.25) {
          if (p.pierce) { p.hitSet.add(u.id); damage(u, p.dmg, p.src); primaryShove(p,u); sfxAt('hit', p.x, p.z, p.src === G.player ? 0.9 : 0.3); fxBurst(p.x, p.y, p.z, 4, 0xffd447, 3, 0.3, 0.16); }
          else { projImpact(p, u, false); dead = true; break; }
        }
      }
    }
    if (dead) { killProj(p, i); continue; }
    const m = p.mesh; m.position.set(p.x, p.y, p.z);
    if (p.spin) { m.rotation.y += p.spin * dt; if (p.tumble) m.rotation.x += p.spin * 0.7 * dt; }
    else m.lookAt(p.x + p.vx, p.y + p.vy, p.z + p.vz);
    if (p.trail) { const [r, g, b] = rgbOf(p.trail); FX.sparks.emit(p.x, p.y, p.z, rnd(-1, 1), rnd(-1, 1), rnd(-1, 1), 0.3, 0.22, r, g, b, 1, 2); if (p.smoke) fxSmoke(p.x, p.y, p.z, 1, 0x888888, 0.2, 0.5, 0.4, 0.25); }
  }
}

// ---------------------------------------------------------------- vehicles (things that plough through people)
function addVehicle(o) {
  const v = Object.assign({ id: _uid++, x: 0, z: 0, dx: 0, dz: 1, speed: 20, dist: 0, maxDist: 30, team: -1, src: null, dmg: 100, knockF: 14, hitR: 2.2, hit: new Set(), wallStop: false }, o);
  v.y=v.vy=0;
  if (backstreets() && v.wallStop && v.src) {
    v.y=v.src.y;
    if (!losClear(v.src.x,v.y+.72,v.src.z,v.x,v.y+.72,v.z) ||
        pointBlocked(v.x,v.y+.72,v.z)) return null;
  }
  v.model.position.set(v.x, v.y, v.z); v.model.rotation.y = Math.atan2(v.dx, v.dz); G.scene.add(v.model);
  G.vehicles.push(v); return v;
}
function updateVehicles(dt) {
  for (let i = G.vehicles.length - 1; i >= 0; i--) {
    const v = G.vehicles[i], step = v.speed * dt;
    const rolling=backstreets() && v.wallStop;
    // Sweep the front edge before applying hits. A pram launched from High Walk
    // rolls down onto the road instead of appearing inside the platform.
    const room=rolling ? rayWorld(v.x,v.y+.72,v.z,v.dx,0,v.dz,step+v.len) : Infinity;
    const stopped=room<step+v.len;
    const move=stopped?Math.max(0,room-v.len):step;
    v.x += v.dx * move; v.z += v.dz * move; v.dist += move;
    if(rolling && v.y>0){
      const floor=groundAt(v.x,v.z,v.y);
      v.vy-=22*dt;v.y=Math.max(floor,v.y+v.vy*dt);
      if(v.y===floor)v.vy=0;
    }
    v.model.position.set(v.x, v.y, v.z);
    if (v.frame) v.frame(v, dt);
    for (const u of G.units) {
      if (!u.alive || u.kind === 'hq' || v.hit.has(u.id) || (v.team >= 0 && u.team === v.team)) continue;
      // capsule along the vehicle's length
      const rx = u.x - v.x, rz = u.z - v.z, along = clamp(rx * v.dx + rz * v.dz, -v.len, v.len), px = rx - v.dx * along, pz = rz - v.dz * along;
      if (px * px + pz * pz < (v.hitR + u.r) * (v.hitR + u.r) && (rolling ? Math.abs(u.y-v.y)<1.68 : u.y<3)) {
        if(rolling && !losClear(v.x,v.y+.72,v.z,u.x,u.y+.72,u.z))continue;
        v.hit.add(u.id); damage(u, u.isStatic ? v.dmg * 0.5 : v.dmg, v.src);
        const side = (px * -v.dz + pz * v.dx) >= 0 ? 1 : -1;
        knock(u, v.dx * 0.6 - v.dz * side * 0.8, v.dz * 0.6 + v.dx * side * 0.8, v.knockF, 6);
        sfxAt('thwack', u.x, u.z, 1); fxBurst(u.x, 1, u.z, 8, 0xffffff, 6, 0.4, 0.2);
      }
    }
    const blocked = rolling ? stopped : v.wallStop && pointBlocked(v.x + v.dx * v.len, 0.8, v.z + v.dz * v.len);
    if (v.dist >= v.maxDist || blocked) { G.scene.remove(v.model); if (v.end) v.end(v); G.vehicles.splice(i, 1); }
  }
}

// ---------------------------------------------------------------- per-frame unit upkeep
function moveUnit(u, dt) {
  const ox = u.x, oz = u.z;
  if(u.dodgeT>0){
    const push=18*Math.min(dt,u.dodgeT);
    u.x+=u.evadeX*push; u.z+=u.evadeZ*push;
    u.dodgeT=Math.max(0,u.dodgeT-dt);
  }
  u.x += (u.vx + u.kbx) * dt; u.z += (u.vz + u.kbz) * dt;
  const k = G.king ? Math.exp(-dt * (G.chaos === 'ice' ? 2.9 : 4.6)) : Math.max(0, 1 - dt * 5);
  u.kbx *= k; u.kbz *= k;
  u.vy -= 22 * dt; u.y += u.vy * dt;
  // Fast dodges, dashes and knockback should all stop on the near face.
  let clipped=false;
  if(backstreets()){
    const dx=u.x-ox,dz=u.z-oz,steps=Math.ceil(Math.max(Math.abs(dx),Math.abs(dz))/.4);
    if(steps>1){
      u.x=ox;u.z=oz;
      for(let i=1;i<steps;i++){
        u.x+=dx/steps;u.z+=dz/steps;
        clipped=resolveCircle(u)||clipped;
      }
      u.x+=dx/steps;u.z+=dz/steps;
    }
  }
  u.blocked = resolveCircle(u)||clipped;
  const gy = groundAt(u.x, u.z, u.y);
  if (u.y <= gy) {
    if (!u.onGround && u === G.player && u.vy < -4) CAM.landing = clamp(-u.vy * 0.013, 0, 0.16);
    u.y = gy; u.vy = 0; u.onGround = true;
  } else u.onGround = false;
  u.anim.speed = hyp(u.x - ox, u.z - oz) / Math.max(dt, 1e-4);
}
function tickStatus(u, dt) {
  if (u.slowT > 0) { u.slowT -= dt; if (u.slowT <= 0) u.slowAmt = 0; }
  if (u.stunT > 0) u.stunT -= dt;
  if (u.blindT > 0) u.blindT -= dt;
  if (u.barkT > 0) u.barkT -= dt;
  if (u.burnT > 0) {
    u.burnT -= dt; u.burnAcc += dt;
    if (u.burnAcc >= 0.4) { u.burnAcc = 0; damage(u, u.burnDps * 0.4 / dmgMul(u.burnSrc), u.burnSrc, { quiet: true }); if (u.alive) fxBurst(u.x, u.y + 1, u.z, 2, 0xff8a2a, 1.5, 0.4, 0.2, -2); }
    if (u.burnT <= 0) u.burnDps = 0;
  }
  if (u.flashT > 0) u.flashT -= dt;
  setOverride(u, u.flashT > 0 ? MAT_FLASH : (u.buffs && u.buffs.stealthT > 0 ? MAT_GHOST : null));
}
function separateUnits() {
  const us = G.units;
  for (let i = 0; i < us.length; i++) {
    const a = us[i]; if (!a.alive || a.kind === 'hq') continue;
    for (let j = i + 1; j < us.length; j++) {
      const b = us[j]; if (!b.alive || b.kind === 'hq') continue;
      if (a.isStatic && b.isStatic) continue;
      const dx = b.x - a.x, dz = b.z - a.z, rr = a.r + b.r, d2 = dx * dx + dz * dz;
      if (d2 >= rr * rr || Math.abs(a.y - b.y) > 1.6) continue;
      const d = Math.sqrt(d2), push = rr - d, nx = d ? dx / d : 1, nz = d ? dz / d : 0;
      if (a.isStatic) { b.x += nx * push; b.z += nz * push; }
      else if (b.isStatic) { a.x -= nx * push; a.z -= nz * push; }
      else { const wa = a.kind === b.kind ? 0.5 : a.kind === 'hero' ? 0.3 : b.kind === 'hero' ? 0.7 : 0.5; a.x -= nx * push * wa; a.z -= nz * push * wa; b.x += nx * push * (1 - wa); b.z += nz * push * (1 - wa); }
    }
    if (!a.isStatic) resolveCircle(a);
  }
}
function tickHero(u, dt) {
  const b = u.buffs;
  for (const k of ['speedT', 'dmgT', 'drT', 'stealthT', 'rateT', 'healT']) if (b[k] > 0) b[k] -= dt;
  if (b.healT > 0) heal(u, b.healRate * dt);
  u.fireCd = u.fireCd > 0 ? u.fireCd - dt : 0;
  if (u.dodgeCd>0) u.dodgeCd=Math.max(0,u.dodgeCd-dt);
  const recharge=G.king && G.time>=60 ? (lateStreet()?1.7:1.33) : 1;
  if (u.cdQ > 0) u.cdQ -= dt*recharge; if (u.cdE > 0) u.cdE -= dt;
  u.ult = Math.min(100, u.ult + dt * 0.55);
  if (u.reloadT > 0) { u.reloadT -= dt; if (u.reloadT <= 0) { u.ammo = u.def.weapon.mag; } }
  // home turf: stood by your own shop you patch up and reload
  const s = sideOf(u.team), nearBase = Math.abs(u.z - s * (G.king && G.mode!=='king'?46:spawnLine())) < (G.king ? 6 : 14) && Math.abs(u.x) < 30;
  if (nearBase && u.hp < u.maxHp && G.time - u.lastHurtT > 3) { heal(u, u.maxHp * 0.22 * dt); if (Math.random() < dt * 6) fxBurst(u.x, u.y + 1, u.z, 1, 0x7dff8a, 1.2, 0.5, 0.18, -3); }
  else if (G.time - u.lastHurtT > 6 && u.hp < u.maxHp) heal(u, 14 * dt);
  // rewind history for MC Pull-Up
  if (u.def.id === 'pullup') {
    u.histT -= dt;
    if (u.histT <= 0) { u.histT += 0.25; u.hist.push({ x: u.x, y: u.y, z: u.z, hp: u.hp }); if (u.hist.length > 13) u.hist.shift(); }
  }
  if (u.dash) {
    const d = u.dash; d.t += dt;
    u.vx = d.dx * d.speed; u.vz = d.dz * d.speed; u.yaw = Math.atan2(d.dx, d.dz);
    for (const e of G.units) {
      if (!e.alive || e.team === u.team || e.kind === 'hq' || d.hit.has(e.id)) continue;
      if (hyp(e.x - u.x, e.z - u.z) < 1.5 + e.r) {
        if (backstreets() && (Math.abs(e.y-u.y)>1.6 || !losClear(u.x,u.y+.8,u.z,e.x,e.y+.8,e.z))) continue;
        d.hit.add(e.id); damage(e, d.dmg, u); knock(e, d.dx, d.dz, d.knock, d.up || 3); sfxAt('thwack', e.x, e.z, 0.9); fxBurst(e.x, 1, e.z, 8, 0xffffff, 5, 0.35, 0.2); }
    }
    if (Math.random() < dt * 40) fxSmoke(u.x, 0.3, u.z, 1, 0x999999, 0.4, 0.4, 0.5, 0.3);
    if (d.t >= d.time) { if (d.prop) u.mesh.remove(d.prop); u.dash = null; u.vx *= 0.3; u.vz *= 0.3; }
  }
}
function respawnHero(u) {
  const s = sideOf(u.team);
  u.alive = true; u.hp = u.maxHp; u.x = G.king ? rnd(-3.2, 3.2) : u.isPlayer ? 0 : rnd(-5, 5); u.z = G.king ? streetSpawn(u.team) : s * (spawnLine() + rnd(-1,3)); u.y = 0; u.vx = u.vz = u.vy = u.kbx = u.kbz = 0;
  if(backstreets())u.x=streetX(u.z)+rnd(-1.93,1.93);
  if (G.king) { resolveCircle(u); u.dodgeT=u.dodgeCd=u.nextTap=u.forceT=0; u.onGround = true; u.cdQ = Math.min(u.cdQ, 1.5); }
  u.slowT = u.stunT = u.burnT = 0; u.ammo = u.def.weapon.mag; u.reloadT = 0; u.yaw = streetHeading(u); u.mesh.visible = true; u.ai.target = null; u.ai.mode = 'push';
  u.hist.length = 0; u.histT = 0;
  u.blindT = u.burnAcc = u.burnDps = u.fireCd = u.barkT = u.flashT = 0;
  u.lastHitBy = u.burnSrc = null; u.ai.detourT = u.ai.stuckT = u.ai.thinkT = 0;
  u.lastHurtT = G.time - 7; u.sprinting = false; u.anim.speed = 0;
  for (const k of ['speedT', 'dmgT', 'drT', 'stealthT', 'rateT', 'healT']) u.buffs[k] = 0;
  setOverride(u, null);
  fxRing(u.x, u.z, 0.5, 3, gangOf(u.team).color, 0.5);
  if (u.isPlayer) { hudDead(false); CAM.yaw = u.yaw; CAM.pitch = -0.045; }
  if (u.remote) u.forceT = 0.6;
  if (Math.random() < 0.6) bark(u, pick(u.def.lines.spawn));
}
