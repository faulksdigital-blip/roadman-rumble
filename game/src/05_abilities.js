// ============================================================================
// 05 WEAPONS + ABILITIES
// aim = { dx,dy,dz: unit direction from the muzzle, px,py,pz: the point being aimed at }
// ============================================================================
// Shoulder peek uses the same release point for the reticle, bot logic
// and the host simulation. Clip the whole reach so a narrow corner cannot
// put the start of a throw through the other side of the wall.
function endsThrowOrigin(u) {
  const local=u===G.player && !G.auto;
  const side=local ? CAM.shoulder : (u.remote && u.throwSide===-1 ? -1 : 1);
  const focused=local?IN.alt:u.remote && u.focused;
  const reach=side*(focused ? .62 : .46), forward=.28;
  const fx=Math.sin(u.yaw), fz=Math.cos(u.yaw);
  const dx=fx*forward-fz*reach,dz=fz*forward+fx*reach;
  const y=u.y+(u.def?.scooter ? 1.28 : 1.5)+(focused ? .07 : 0);
  const length=hyp(dx,dz);
  const hit=rayWorld(u.x,y,u.z,dx/length,0,dz/length,length+.045);
  const k=clamp((hit-.045)/length,0,1);
  return [u.x+dx*k,y,u.z+dz*k];
}
function muzzleOf(u) {
  if (G.mode==='ends') return endsThrowOrigin(u);
  const fx = Math.sin(u.yaw), fz = Math.cos(u.yaw);
  return [u.x - fz * 0.42 + fx * 0.55, u.y + (u.def && u.def.scooter ? 1.2 : 1.5), u.z + fx * 0.42 + fz * 0.55];
}
function aimAt(u, px, py, pz) {
  const m = muzzleOf(u); let dx = px - m[0], dy = py - m[1], dz = pz - m[2]; const d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
  return { dx: dx / d, dy: dy / d, dz: dz / d, px, py, pz };
}
function spreadDir(a, s) {
  let dx = a.dx + rnd(-s, s), dy = a.dy + rnd(-s, s) * 0.7, dz = a.dz + rnd(-s, s); const d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
  return [dx / d, dy / d, dz / d];
}
function groundPoint(u, aim, maxR) {
  let x = aim.px, z = aim.pz; const dx = x - u.x, dz = z - u.z, d = hyp(dx, dz);
  if (d > maxR) { x = u.x + dx / d * maxR; z = u.z + dz / d * maxR; }
  return [clamp(x, W.minX, W.maxX), clamp(z, W.minZ, W.maxZ)];
}
function flatDir(u, aim) { const d = hyp(aim.dx, aim.dz); return d > 0.05 ? [aim.dx / d, aim.dz / d] : [Math.sin(u.yaw), Math.cos(u.yaw)]; }
const FIREWORK_COLS = [0xff4d6d, 0x4dd2ff, 0xffe14d, 0x7dff6b, 0xff8a2a, 0xd67bff];

function startReload(u) {
  const w = u.def.weapon; if (!w.mag || u.reloadT > 0 || u.ammo >= w.mag) return;
  u.reloadT = G.king ? Math.min(1.1, w.reload) : w.reload;
  if (u.human) viewEv('snd', u.id, 'reload');
}
function tryFire(u, aim) {
  if (u.fireCd > 0 || u.reloadT > 0 || u.stunT > 0 || u.dash || !u.alive) return false;
  const w = G.king ? KING_THROWS[u.def.id] : u.def.weapon;
  if (w.mag && u.ammo <= 0) { startReload(u); return false; }
  const m = muzzleOf(u), me = u === G.player;
  // Carry the fractional frame on consecutive throws so the cadence holds at 30 Hz.
  u.fireCd = 1 / (w.rate * (u.buffs.rateT > 0 ? u.buffs.rateMul : 1)) + Math.max(-0.04, u.fireCd);
  if (w.mag) u.ammo--;
  u.anim.aimT = 0.7; u.anim.kick = 0.3; u.aimPitch = Math.asin(clamp(aim.dy, -1, 1));
  if (u.buffs.stealthT > 0) u.buffs.stealthT = Math.min(u.buffs.stealthT, 0.6); // shooting gives the game away
  const focused=G.mode==='ends' && (u.remote ? u.focused : me && IN.alt && !G.auto);
  const life = w.range / w.speed, sp = w.spread * (focused ? .5 : 1) + (u.blindT > 0 ? 0.12 : 0);
  let d;
  switch (w.kind) {
    case 'wing': d = spreadDir(aim, sp); shoot(u, 'wing', m[0], m[1], m[2], d[0], d[1], d[2], w.speed, { dmg: w.dmg, r: w.radius || 0.22, life }); break;
    case 'cd': d = spreadDir(aim, sp); shoot(u, 'cd', m[0], m[1], m[2], d[0], d[1], d[2], w.speed, { dmg: w.dmg, r: w.radius || 0.28, life, spin: 26 }); break;
    case 'eel': for (let i = 0; i < w.pellets; i++) { d = spreadDir(aim, sp); shoot(u, 'eel', m[0], m[1], m[2], d[0], d[1], d[2], w.speed * rnd(0.85, 1.1), { dmg: w.dmg, r: w.radius || 0.22, life, knock: 1.2 }); } fxSmoke(m[0], m[1], m[2], 3, 0xbbbbbb, 0.5, 0.4, 0.5, 0.35); break;
    case 'slipper': d = spreadDir(aim, sp); shoot(u, 'slipper', m[0], m[1], m[2], d[0], d[1], d[2], w.speed, { dmg: w.dmg, r: w.radius || 0.3, life, spin: 16, tumble: true }); break;
    case 'rocket': d = spreadDir(aim, sp); shoot(u, 'rocket', m[0], m[1], m[2], d[0], d[1], d[2], w.speed, { dmg: w.dmg, aoe: w.aoe, aoeDmg: w.aoeDmg, r: w.radius || 0.26, life, wobble: 7, trail: 0xffc94a, fxColor: pick(FIREWORK_COLS), knock: 4 }); break;
    case 'hoop': d = spreadDir(aim, sp); shoot(u, 'hoop', m[0], m[1], m[2], d[0], d[1], d[2], w.speed, { dmg: w.dmg, r: w.radius || 0.62, life: 6, spin: 24, pierce: true, boom: { t: 0, out: life, speed: w.speed, back: false } }); break;
  }
  sfxAt(w.kind, u.x, u.z, me ? 1 : 0.45);
  fxBurst(m[0], m[1], m[2], 2, 0xffe2a0, 2, 0.12, 0.2, 0);
  if (w.mag && u.ammo <= 0) startReload(u);
  return true;
}

function startDash(u, aim, o) {
  const [dx, dz] = flatDir(u, aim);
  let distance=o.dist;
  if(G.casual && u===G.player) {
    // Intersect the dash ray with an inset circle. Only brake on the far
    // edge, never stop an intentional dash out of danger.
    const zone=G.zones[1], x=u.x-(G.mode==='ends'?zone.x:0), z=u.z-(G.mode==='ends'?zone.z:0);
    const along=-(dx*x+dz*z), radius=zone.r-1.2;
    const chord=radius*radius-(x*x+z*z-along*along);
    if(chord>0 && (along>0 || hyp(x,z)<4))
      distance=Math.min(distance,Math.max(4,along+Math.sqrt(chord)));
  }
  u.dash = { t: 0, time: o.time*distance/o.dist, dx, dz, speed: o.dist / o.time, dmg: o.dmg, knock: o.knock, up: o.up, hit: new Set(), prop: o.prop };
  if (o.prop) u.mesh.add(o.prop);
  u.kbx = u.kbz = 0; sfxAt('dash', u.x, u.z, 1);
}
function ultShout(u) {
  const g = gangOf(u.team);
  floatText(u.x, u.y + 3.2, u.z, u.def.ult.name.toUpperCase(), g.css, 22, 1.8);
  bark(u, pick(u.def.lines.ult)); sfxAt('ult', u.x, u.z, 1);
  viewEv('ult', u.id, u.team, u.name, u.def.ult.name, r2(u.x), r2(u.z));
}

// Each hero: q / e / ult cast functions (return false if it can't be cast right now)
// plus ai hints: given context c = { tgt, d, near, hpf } should a bot press the button?
const ABIL = {
  mealdeal: {
    q(u, aim) { startDash(u, aim, { dist: 16, time: 0.5, dmg: 65, knock: 10, up: 4, prop: bikeModel() }); bark(u, 'Ting ting!'); },
    e(u) {
      const b = u.buffs; b.stealthT = 5; b.speedT = 5; b.speedMul = 1.35; b.dmgT = 5.5; b.dmgMul = 1.25;
      fxSmoke(u.x, 1, u.z, 8, 0x111111, 1, 0.6, 0.9, 0.5); sfxAt('dash', u.x, u.z, 0.7); bark(u, 'Bally’s on.');
    },
    ult(u, aim) {
      const [dx, dz] = flatDir(u, aim), x = u.x + dx * 3, z = u.z + dz * 3, col = gangOf(u.team).color;
      if (pointBlocked(x, 0.45, z) || !losClear(u.x, u.y + 1, u.z, x, 0.45, z)) return false;
      const model = speakerModel(col); model.rotation.y = Math.atan2(dx, dz);
      addHazard({ mtype: 'speaker', myaw: model.rotation.y, x, z, r: 12, life: 8, every: 0.5, team: u.team, src: u, color: col, alpha: 0.1, model,
        pulse(h) { fxRing(h.x, h.z, 1, h.r, col, 0.45); sfxAt('bass', h.x, h.z, 0.9); shakeAt(h.x, h.z, 0.12); model.scale.setScalar(1.12); fxBurst(h.x, 2.6, h.z, 3, col, 3, 0.8, 0.3, -1); },
        frame(h, dt) { model.scale.setScalar(lerp(model.scale.x, 1, Math.min(1, dt * 10))); },
        tick(e, h) { if (e.team !== h.team) { damage(e, 34, h.src); applySlow(e, 0.4, 1); } } });
    },
    ai: { q: (u, c) => c.tgt && c.d > 5 && c.d < 15 && c.hpf > 0.4 && !c.tgt.isStatic, e: (u, c) => c.tgt && c.tgt.kind === 'hero' && c.d < 26, ult: (u, c) => c.near >= 3 || (c.tgt && c.tgt.kind === 'hero' && c.d < 13) },
  },
  pullup: {
    q(u) {
      const h = u.hist[0]; if (!h) return false;
      fxBurst(u.x, 1, u.z, 14, 0xb9f227, 5, 0.4, 0.25); fxRing(u.x, u.z, 2.5, 0.3, 0xb9f227, 0.35);
      u.x = h.x; u.y = h.y; u.z = h.z; u.vy = 0; if (u.remote) u.forceT = 0.5; u.hp = Math.max(u.hp, h.hp); u.slowT = u.burnT = u.stunT = 0; u.hist.length = 0;
      fxRing(u.x, u.z, 0.3, 3, 0xb9f227, 0.4); sfxAt('cd', u.x, u.z, 1); sfxAt('heal', u.x, u.z, 0.8); bark(u, 'PULL UP!');
    },
    e(u, aim) {
      const [x, z] = groundPoint(u, aim, 26), m = muzzleOf(u);
      lob(u, 'cdpile', m[0], m[1], m[2], x, 0.1, z, 0.7, { r: 0.3, spin: 20, dmg: 0, onLand(p) {
        fxBurst(p.x, 0.5, p.z, 22, 0xdfe6ee, 6, 0.6, 0.22); sfxAt('cd', p.x, p.z, 1);
        addHazard({ x: p.x, z: p.z, r: 5.5, life: 6, every: 0.5, team: u.team, src: u, color: 0xdfe6ee, alpha: 0.24,
          pulse(h) { fxBurst(h.x + rnd(-4, 4), 0.2, h.z + rnd(-4, 4), 2, 0xffffff, 1.5, 0.4, 0.16, 0); },
          tick(e, h) { if (e.team !== h.team) { damage(e, 8, h.src, { quiet: true }); applySlow(e, 0.45, 1); } } });
      } });
    },
    ult(u) {
      for (let k = 0; k < 3; k++) after(k * 0.32, () => {
        if (!u.alive) return;
        const fx = Math.sin(u.yaw), fz = Math.cos(u.yaw);
        sfxAt('horn', u.x, u.z, 1); shakeAt(u.x, u.z, 0.35);
        for (let s = 1; s <= 4; s++) fxRing(u.x + fx * s * 5, u.z + fz * s * 5, 0.5, 1.5 + s * 1.6, 0xb9f227, 0.35, 1.2);
        for (const e of G.units) {
          if (!e.alive || e.team === u.team || e.kind === 'hq') continue;
          const dx = e.x - u.x, dz = e.z - u.z, d = hyp(dx, dz); if (d > 22 + e.r) continue;
          if (d > 2 && (dx * fx + dz * fz) / d < 0.76) continue;
          damage(e, 62, u); knock(e, fx, fz, 12, 4); applyStun(e, 0.7);
        }
      });
    },
    ai: { q: (u, c) => c.hpf < 0.5 && u.hist[0] && u.hist[0].hp > u.hp + 110, e: (u, c) => c.tgt && c.d < 26 && !c.tgt.isStatic, ult: (u, c) => c.tgt && c.d < 18 && (c.tgt.kind === 'hero' || c.near >= 3) },
  },
  arry: {
    q(u) {
      blast(u.x, 1, u.z, 9, 46, u.team, u, { knock: 15, up: 5, stun: 1.0, noFx: true, flat: true });
      fxRing(u.x, u.z, 0.5, 9, 0xf0b429, 0.4); fxRing(u.x, u.z, 0.5, 6, 0xffffff, 0.3); sfxAt('eel', u.x, u.z, 1); shakeAt(u.x, u.z, 0.4);
      bark(u, 'LEAVE IT AHT!');
    },
    e(u) { const b = u.buffs; b.drT = 4; b.drMul = 0.35; b.healT = 4; b.healRate = 45; fxRing(u.x, u.z, 0.4, 2.5, 0xf2e6c9, 0.5); sfxAt('heal', u.x, u.z, 0.8); bark(u, 'Collar up.'); },
    ult(u, aim) {
      const [dx, dz] = flatDir(u, aim);
      sfxAt('bus', u.x, u.z, 1);
      addVehicle({ x: u.x + dx * 2.6, z: u.z + dz * 2.6, dx, dz, speed: 23, maxDist: 36, len: 1.5, hitR: 1.5, dmg: 150, knockF: 13, team: u.team, src: u, wallStop: true, vtype: 'motor', model: motorModel(),
        frame(v, dt) { if (Math.random() < dt * 30) fxSmoke(v.x - v.dx * 1.6, 0.5, v.z - v.dz * 1.6, 1, 0x333333, 0.4, 0.7, 0.7, 0.4); },
        end(v) { blast(v.x, 1, v.z, 8, 260, v.team, v.src, { knock: 12, up: 6, burn: 12, burnT: 2 }); } });
    },
    ai: { q: (u, c) => c.near >= 2 || (c.tgt && c.tgt.kind === 'hero' && c.d < 8), e: (u, c) => c.hpf < 0.6 && G.time - u.lastHurtT < 1.5, ult: (u, c) => c.tgt && c.d < 30 && c.d > 6 && (c.tgt.kind !== 'minion' || c.near >= 3) },
  },
  doris: {
    q(u) {
      heal(u, 60); sfxAt('heal', u.x, u.z, 1); bark(u, 'Nice cuppa.');
      addHazard({ mtype: 'urn', x: u.x, z: u.z, r: 8, life: 5, every: 0.5, team: u.team, src: u, color: 0x7dff8a, alpha: 0.14, model: urnModel(),
        pulse(h) { fxSmoke(h.x, 1.1, h.z, 1, 0xffffff, 0.3, 0.9, 0.5, 0.35); },
        tick(a, h) { if (a.team === h.team && !a.isStatic && a.hp < a.maxHp) { heal(a, 26); fxBurst(a.x, a.y + 1.2, a.z, 2, 0x7dff8a, 1.2, 0.5, 0.18, -3); } } });
    },
    e(u, aim) {
      const [x, z] = groundPoint(u, aim, 30), m = muzzleOf(u);
      for (let k = 0; k < 3; k++) lob(u, 'bingo', m[0], m[1] + 0.2, m[2], x + rnd(-2.2, 2.2), 0.1, z + rnd(-2.2, 2.2), 0.6 + k * 0.1, { r: 0.3, spin: 12, tumble: true, dmg: 0, aoe: 4, aoeDmg: 58, bounce: 2, life: 1.5 + k * 0.15, fxColor: 0xff4d6d, knock: 5 });
      sfxAt('slipper', u.x, u.z, 0.9); bark(u, pick(['Two fat ladies!', 'Legs eleven!', 'HOUSE!']));
    },
    ult(u, aim) {
      const [x, z] = groundPoint(u, aim, 46);
      fxRing(x, z, 9, 1, 0xc9902e, 0.6);
      addHazard({ x, z, r: 9, life: 5, every: 0.16, team: u.team, src: u, color: 0xc9902e, alpha: 0.2,
        pulse(h) {
          const a = rnd(TAU), r = Math.sqrt(Math.random()) * h.r;
          spawnProj({ kind: 'spud', x: h.x + Math.cos(a) * r, y: 34, z: h.z + Math.sin(a) * r, vx: 0, vy: -46, vz: 0, r: 0.5, dmg: 30, aoe: 3.6, aoeDmg: 62, team: h.team, src: h.src, life: 2, spin: 6, tumble: true, trail: 0xffc94a, smoke: true, fxColor: 0xe0a030 });
        } });
    },
    ai: { q: (u, c) => c.hpf < 0.6 || c.allyHurt, e: (u, c) => c.tgt && c.d < 30 && c.d > 5, ult: (u, c) => c.tgt && c.d < 44 && (c.tgt.kind !== 'minion' || c.tgtNear >= 3) },
  },
  dazza: {
    q(u) { const fx = Math.sin(u.yaw), fz = Math.cos(u.yaw); spawnPet(u, u.x + fx * 1.4, u.z + fz * 1.4); sfxAt('bark', u.x, u.z, 1); bark(u, 'Get ’em, Tyson!'); },
    e(u) {
      const b = u.buffs; b.healT = 3; b.healRate = 56; b.rateT = 5.5; b.rateMul = 1.4;
      sfxAt('heal', u.x, u.z, 0.9); fxBurst(u.x, 1.8, u.z, 8, 0xffe14d, 2.5, 0.6, 0.2, 4); bark(u, pick(['*psssht*', 'Down in one!']));
      if (u.human) viewEv('wob', u.id);
    },
    ult(u, aim) {
      const [x, z] = groundPoint(u, aim, 62);
      for (let k = 0; k < 8; k++) after(k * 0.08, () => { if (!u.alive) return; const c = pick(FIREWORK_COLS), [r, g, b] = rgbOf(c); for (let j = 0; j < 6; j++) FX.sparks.emit(u.x, u.y + 2 + j * 0.3, u.z, rnd(-1.5, 1.5), 26 + rnd(8), rnd(-1.5, 1.5), 0.8, 0.35, r, g, b, 1, 6); sfxAt('rocket', u.x, u.z, 0.6); });
      fxRing(x, z, 8.5, 1, 0xff4d6d, 0.8);
      after(0.8, () => addHazard({ x, z, r: 8.5, life: 3.6, every: 0.3, team: u.team, src: u, color: 0xff4d6d, alpha: 0.18,
        pulse(h) {
          const a = rnd(TAU), r = Math.sqrt(Math.random()) * h.r;
          spawnProj({ kind: 'rocket', x: h.x + Math.cos(a) * r - 4, y: 36, z: h.z + Math.sin(a) * r, vx: 5.5, vy: -50, vz: 0, r: 0.4, dmg: 40, aoe: 4.3, aoeDmg: 88, team: h.team, src: h.src, life: 2, trail: pick(FIREWORK_COLS), fxColor: pick(FIREWORK_COLS), knock: 6 });
        } }));
    },
    ai: { q: (u, c) => c.tgt && c.d < 26 && !c.tgt.isStatic, e: (u, c) => c.hpf < 0.62, ult: (u, c) => c.tgt && c.d < 55 && c.d > 9 && (c.tgt.kind !== 'minion' || c.tgtNear >= 3) },
  },
  shazza: {
    q(u, aim) { startDash(u, aim, { dist: 14, time: 0.45, dmg: 70, knock: 9, up: 7, prop: pramModel() }); bark(u, 'MIND THE BABY!'); },
    e(u, aim) {
      const [x, z] = groundPoint(u, aim, 26), m = muzzleOf(u);
      lob(u, 'vape', m[0], m[1], m[2], x, 0.1, z, 0.6, { r: 0.3, dmg: 0, trail: 0x7ad7ff, onLand(p) {
        sfxAt('sizzle', p.x, p.z, 1); fxSmoke(p.x, 1, p.z, 16, 0x9fe3ff, 4, 1.6, 2.2, 0.45);
        addHazard({ x: p.x, z: p.z, r: 7, life: 6, every: 0.5, team: u.team, src: u, color: 0x7ad7ff, alpha: 0.2,
          frame(h, dt) { if (Math.random() < dt * 14) fxSmoke(h.x + rnd(-5, 5), rnd(0.3, 2), h.z + rnd(-5, 5), 1, 0x9fe3ff, 1.2, 1.5, 2.2, 0.4); },
          tick(e, h) { if (e.team !== h.team) { damage(e, 8, h.src, { quiet: true }); applySlow(e, 0.35, 1.2); e.blindT = 1.2; } } });
      } });
      bark(u, 'Blue Razz, innit.');
    },
    ult(u) {
      blast(u.x, 1, u.z, 15, 115, u.team, u, { stun: 2.3, knock: 7, up: 3, flat: true, noFx: true });
      for (let k = 0; k < 3; k++) after(k * 0.1, () => fxRing(u.x, u.z, 0.5, 15, k % 2 ? 0xffffff : 0xff4d9d, 0.5, 1.2));
      sfxAt('screech', u.x, u.z, 1); shakeAt(u.x, u.z, 0.6);
    },
    ai: { q: (u, c) => c.tgt && c.d > 5 && c.d < 13 && c.hpf > 0.35 && !c.tgt.isStatic, e: (u, c) => c.tgt && c.d < 26 && !c.tgt.isStatic, ult: (u, c) => (c.tgt && c.tgt.kind === 'hero' && c.d < 12) || c.near >= 4 },
  },
};

function castAbility(u, slot, aim) {
  if (!u.alive || u.stunT > 0 || u.dash) return false;
  if (G.king) {
    if (slot !== 'q' || u.cdQ > 0) return false;
    const special = KING_SPECIAL[u.def.id];
    if (special.cast(u, aim) === false) return false;
    u.cdQ = special.cd;
    u.anim.cheer = 0.42;
    return true;
  }
  const A = ABIL[u.def.id];
  if (slot === 'q') { if (u.cdQ > 0) return false; if (A.q(u, aim) === false) return false; u.cdQ = u.def.q.cd; }
  else if (slot === 'e') { if (u.cdE > 0) return false; if (A.e(u, aim) === false) return false; u.cdE = u.def.e.cd; }
  else { if (u.ult < 100) return false; if (A.ult(u, aim) === false) return false; u.ult = 0; ultShout(u); }
  u.anim.cheer = 0.5;
  return true;
}
