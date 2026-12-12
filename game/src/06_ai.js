// ============================================================================
// 06 AI + MATCH SYSTEMS: youts, hero bots, defences, turf, waves, the night bus
// ============================================================================
function teamObjective(team) {
  if (team === 0) { for (let i = 0; i < 3; i++) if (G.zones[i].owner !== 0) return i; return 'hq'; }
  for (let i = 2; i >= 0; i--) if (G.zones[i].owner !== 1) return i; return 'hq';
}
function objectivePoint(u, off, hero) {
  const o = G.obj[u.team];
  if (o === 'hq') return [off, sideOf(1 - u.team) * (W.hqFrontZ - (hero ? 17 : 8))];
  return [off, G.zones[o].z + (hero ? sideOf(u.team) * 3 : ((u.id % 5) - 2) * 1.3)];
}
// walk toward a point; if a wall is in the way, shuffle sideways for a moment
function steer(u, tx, tz, speed, dt) {
  const ai = u.ai; let dx = tx - u.x, dz = tz - u.z; const d = hyp(dx, dz);
  if (d < 0.25) { u.vx = u.vz = 0; return d; }
  dx /= d; dz /= d;
  if (ai.detourT > 0) { ai.detourT -= dt; dx = ai.detourX * 0.85 + dx * 0.3; dz = ai.detourZ * 0.85 + dz * 0.3; }
  else if (u.blocked && u.anim.speed < speed * 0.35) {
    ai.stuckT += dt;
    if (ai.stuckT > 0.3) {
      ai.stuckT = 0; ai.detourT = 0.6 + rnd(0.6);
      let px = -dz, pz = dx;
      if (px * -Math.sign(u.x || 1) + rnd(-0.6, 0.6) < 0) { px = -px; pz = -pz; }
      ai.detourX = px; ai.detourZ = pz;
    }
  } else ai.stuckT = Math.max(0, ai.stuckT - dt);
  u.vx = dx * speed; u.vz = dz * speed;
  return d;
}
function findTarget(u, range, heroBias) {
  let best = null, bw = 1e9;
  if (u.blindT > 0) range *= 0.4;
  for (const e of G.units) {
    if (!e.alive || e.team === u.team || e.team < 0) continue;
    if (e.kind === 'hq' && !hqVulnerable(e.team)) continue;
    const d = distTo(u, e); if (d > range) continue;
    if (e.kind === 'hero' && e.buffs.stealthT > 0 && d > 7) continue;
    let w = d; if (heroBias && e.kind === 'hero') w *= 0.6; if (e.kind === 'tower') w *= 1.2; if (e.kind === 'hq') w *= 1.6;
    if (w < bw) { bw = w; best = e; }
  }
  return best;
}

// ---------------------------------------------------------------- youts
function updateMinion(u, dt) {
  const ai = u.ai;
  if (u.stunT > 0) { u.vx = u.vz = 0; return; }
  ai.thinkT -= dt;
  if (ai.thinkT <= 0) {
    ai.thinkT = 0.3 + rnd(0.15);
    const t = ai.target;
    if (!t || !t.alive || distTo(u, t) > 17 || (t.kind === 'hero' && t.buffs.stealthT > 0) || (t.kind === 'hq' && !hqVulnerable(t.team))) ai.target = findTarget(u, 13);
    if (G.player && Math.random() < 0.012 && hyp(u.x - G.player.x, u.z - G.player.z) < 22) bark(u, pick(BANTER.minion));
  }
  u.atkCd -= dt;
  const sp = u.speed * speedMul(u), t = ai.target && ai.target.alive ? ai.target : null;
  if (t) {
    const p = targetPoint(t, u), d = hyp(p[0] - u.x, p[2] - u.z), reach = u.range + (u.big ? t.r : 0);
    u.yaw = angLerp(u.yaw, Math.atan2(p[0] - u.x, p[2] - u.z), Math.min(1, dt * 10));
    if (d > reach * 0.9) steer(u, p[0], p[2], sp, dt); else u.vx = u.vz = 0;
    if (d <= reach && u.atkCd <= 0) {
      u.atkCd = 1 / u.atkRate; u.anim.aimT = 0.45; u.anim.kick = 0.5;
      if (u.big) { damage(t, u.dmg, u); sfxAt('thwack', u.x, u.z, 0.6); fxBurst(p[0], p[1], p[2], 4, 0xff6a00, 3, 0.3, 0.18); }
      else { const a = aimAt(u, p[0], p[1] + d * 0.03, p[2]); shoot(u, 'egg', u.x + a.dx * 0.5, u.y + 1.25, u.z + a.dz * 0.5, a.dx, a.dy, a.dz, 30, { dmg: u.dmg, r: 0.2, life: 0.55, g: 3, spin: 9 }); sfxAt('egg', u.x, u.z, 0.5); }
    }
  } else {
    const g = objectivePoint(u, u.laneX, false), d = hyp(g[0] - u.x, g[1] - u.z);
    if (d > 1.2) { steer(u, g[0], g[1], sp, dt); u.yaw = angLerp(u.yaw, Math.atan2(u.vx, u.vz), Math.min(1, dt * 8)); } else u.vx = u.vz = 0;
  }
}
function updatePet(u, dt) {
  u.lifeT -= dt;
  if (u.lifeT <= 0 || !u.owner.alive) { u.alive = false; fxSmoke(u.x, 0.5, u.z, 5, 0xb08a5a, 0.6, 0.5, 0.6); removeUnitMesh(u); return; }
  const ai = u.ai; ai.thinkT -= dt;
  if (ai.thinkT <= 0) { ai.thinkT = 0.3; let b = null, bd = 22; for (const e of G.units) { if (!e.alive || e.team === u.team || e.isStatic) continue; const d = hyp(e.x - u.x, e.z - u.z); if (d < bd) { bd = d; b = e; } } ai.target = b; }
  u.atkCd -= dt;
  const sp = u.stunT > 0 ? 0 : u.speed * speedMul(u), t = ai.target && ai.target.alive ? ai.target : null;
  const gx = t ? t.x : u.owner.x + 1.5, gz = t ? t.z : u.owner.z + 1.5, d = hyp(gx - u.x, gz - u.z);
  if (d > (t ? 0.9 + t.r : 2.5)) steer(u, gx, gz, sp, dt); else u.vx = u.vz = 0;
  if (hyp(u.vx, u.vz) > 0.5) u.yaw = angLerp(u.yaw, Math.atan2(u.vx, u.vz), Math.min(1, dt * 12));
  if (t && d < 1.4 + t.r && u.atkCd <= 0) { u.atkCd = 0.5; damage(t, u.dmg, u); sfxAt('bark', u.x, u.z, 0.7); fxBurst(t.x, t.y + 0.8, t.z, 3, 0xffffff, 3, 0.3, 0.16); }
  const P = u.mesh.userData.P; u.anim.phase += dt * 22 * clamp(u.anim.speed / 6, 0, 1);
  P.legs.forEach((l, i) => { l.rotation.x = Math.sin(u.anim.phase + (i % 3 ? Math.PI : 0)) * 0.8 * clamp(u.anim.speed / 6, 0, 1); });
}

// ---------------------------------------------------------------- hero bots
function botAbilities(u, t, d, aim) {
  const A = ABIL[u.def.id].ai, ai = u.ai;
  const near = enemiesIn(u.x, u.z, 10, u.team).filter((e) => !e.isStatic).length;
  const c = { tgt: t, d, near, hpf: u.hp / u.maxHp, tgtNear: t ? enemiesIn(t.x, t.z, 8, u.team).length : 0, allyHurt: false };
  for (const h of G.heroes) if (h !== u && h.alive && h.team === u.team && h.hp < h.maxHp * 0.6 && hyp(h.x - u.x, h.z - u.z) < 8) c.allyHurt = true;
  const see = !t || ai.los;
  if (u.ult >= 100 && see && A.ult(u, c)) { castAbility(u, 'ult', aim); return; }
  if (u.cdQ <= 0 && see && A.q(u, c)) { castAbility(u, 'q', aim); return; }
  if (u.cdE <= 0 && see && A.e(u, c)) castAbility(u, 'e', aim);
}
function updateBot(u, dt) {
  const ai = u.ai, def = u.def, w = def.weapon;
  if (u.stunT > 0) { u.vx = u.vz = 0; return; }
  if (u.dash) return;
  ai.thinkT -= dt;
  if (ai.thinkT <= 0) {
    ai.thinkT = 0.22 + rnd(0.12);
    const hpf = u.hp / u.maxHp;
    if (ai.mode === 'push' && hpf < 0.3) ai.mode = 'retreat'; else if (ai.mode === 'retreat' && hpf > 0.8) ai.mode = 'push';
    ai.target = findTarget(u, Math.min(w.range, 46) + 4, true);
    if (ai.target) { const p = targetPoint(ai.target, u); ai.los = losClear(u.x, u.y + 1.4, u.z, p[0], p[1], p[2]); } else ai.los = false;
    const err = (G.botTeam[u.team] ? G.diff.botErr : 0.05) * (u.blindT > 0 ? 4 : 1);
    ai.errX = rnd(-err, err); ai.errY = rnd(-err, err) * 0.5;
  }
  const sp = u.speed * speedMul(u), t = ai.target && ai.target.alive ? ai.target : null;
  if (ai.mode === 'retreat') steer(u, ai.off, sideOf(u.team) * (W.spawnZ + 2), sp, dt);
  else if (t) {
    const p = targetPoint(t, u), dx = p[0] - u.x, dz = p[2] - u.z, d = hyp(dx, dz) || 1, want = def.aiRange;
    let mx = 0, mz = 0;
    if (!ai.los || d > want * 1.15) { mx = dx / d; mz = dz / d; } else if (d < want * 0.55 && !t.isStatic) { mx = -dx / d; mz = -dz / d; }
    ai.strafeT -= dt; if (ai.strafeT <= 0) { ai.strafeT = rnd(0.7, 1.8); ai.strafe = Math.random() < 0.5 ? -1 : 1; }
    if (ai.los) { mx += -dz / d * ai.strafe * 0.7; mz += dx / d * ai.strafe * 0.7; }
    const m = hyp(mx, mz);
    if (m > 0.01) steer(u, u.x + mx / m * 4, u.z + mz / m * 4, sp * (ai.los ? 0.8 : 1), dt); else u.vx = u.vz = 0;
  } else {
    const g = objectivePoint(u, ai.off * 0.6, true), d = hyp(g[0] - u.x, g[1] - u.z);
    if (d > 2.5) steer(u, g[0], g[1], sp, dt); else u.vx = u.vz = 0;
  }
  ai.abT -= dt;
  if (t) {
    const p = targetPoint(t, u), d = hyp(p[0] - u.x, p[2] - u.z), tt = d / w.speed;
    const ax = p[0] + (t.vx || 0) * tt * 0.8 + ai.errX * d, ay = p[1] + ai.errY * d, az = p[2] + (t.vz || 0) * tt * 0.8 - ai.errX * d * 0.6;
    u.yaw = angLerp(u.yaw, Math.atan2(ax - u.x, az - u.z), Math.min(1, dt * 9));
    const aim = aimAt(u, ax, ay, az);
    if (ai.los && d <= w.range) tryFire(u, aim);
    if (ai.abT <= 0) { ai.abT = 0.5 + rnd(0.6); botAbilities(u, t, d, aim); }
  } else {
    if (hyp(u.vx, u.vz) > 0.5) u.yaw = angLerp(u.yaw, Math.atan2(u.vx, u.vz), Math.min(1, dt * 8));
    if (ai.abT <= 0) { ai.abT = 1; botAbilities(u, null, 99, aimAt(u, u.x + Math.sin(u.yaw) * 10, 1, u.z + Math.cos(u.yaw) * 10)); }
    if (w.mag && u.ammo < w.mag * 0.5) startReload(u);
  }
}

// ---------------------------------------------------------------- defences
function towerTarget(t) {
  const td = t.td; let best = null, bd = td.range, fallback = null;
  for (const e of G.units) {
    if (!e.alive || e.team === t.team || e.kind === 'hq') continue;
    const d = hyp(e.x - t.x, e.z - t.z);
    if (d > td.range + e.r || (td.minRange && d < td.minRange)) continue;
    if (e.kind === 'hero' && e.buffs.stealthT > 0 && d > 6) continue;
    if (e.kind === 'tower') { if (td.id === 'bin' && !fallback) fallback = e; continue; }
    if (d < bd && (td.id === 'bin' || losClear(t.x, 1.5, t.z, e.x, e.y + e.h * 0.6, e.z))) { bd = d; best = e; }
  }
  return best || fallback;
}
function updateTower(t, dt) {
  if (t.popT > 0) { t.popT -= dt; const k = 1 - Math.max(0, t.popT) / 0.35; t.mesh.scale.setScalar(0.3 + 0.7 * k * (2 - k)); }
  t.cd -= dt; t.thinkT -= dt;
  const td = t.td, P = t.mesh.userData.P;
  if (t.thinkT <= 0) { t.thinkT = 0.35; if (td.id !== 'sound') t.target = towerTarget(t); }
  const e = t.target && t.target.alive ? t.target : null;
  if (e) t.yaw = angLerp(t.yaw, Math.atan2(e.x - t.x, e.z - t.z), Math.min(1, dt * 7));
  const fx = Math.sin(t.yaw), fz = Math.cos(t.yaw);
  if (td.id === 'nan') {
    P.arm.rotation.x = lerp(P.arm.rotation.x, 0, Math.min(1, dt * 5));
    if (e && t.cd <= 0) {
      t.cd = 1 / td.rate; P.arm.rotation.x = -2.6;
      const a = aimAt(t, e.x, e.y + e.h * 0.6, e.z);
      shoot(t, 'slipper', t.x + fx * 0.6, 1.5, t.z + fz * 0.6, a.dx, a.dy, a.dz, 42, { dmg: td.dmg, r: 0.35, life: 1.4, spin: 16, tumble: true, homing: e });
      sfxAt('slipper', t.x, t.z, 0.6);
    }
  } else if (td.id === 'fryer') {
    if (e && t.cd <= 0) {
      t.cd = 1 / td.rate; sfxAt('sizzle', t.x, t.z, 0.6);
      for (let k = 0; k < 3; k++) FX.sparks.emit(t.x + fx * 0.9, 1.7, t.z + fz * 0.9, fx * 15 + rnd(-3, 3), rnd(0, 3), fz * 15 + rnd(-3, 3), 0.55, 0.3, 1, 0.75, 0.25, 1, 7);
      for (const v of G.units) {
        if (!v.alive || v.team === t.team || v.kind === 'hq') continue;
        const dx = v.x - t.x, dz = v.z - t.z, d = hyp(dx, dz); if (d > td.range + v.r) continue;
        if (d > 1.5 && (dx * fx + dz * fz) / d < 0.8) continue;
        damage(v, td.dmg, t, { quiet: true }); applyBurn(v, 9, 2, t);
      }
    }
  } else if (td.id === 'sound') {
    P.pulse.scale.setScalar(lerp(P.pulse.scale.x, 1, Math.min(1, dt * 8)));
    if (t.cd <= 0) {
      const es = enemiesIn(t.x, t.z, td.range, t.team).filter((v) => !v.isStatic);
      if (es.length) {
        t.cd = 1 / td.rate; P.pulse.scale.setScalar(1.14);
        for (const v of es) { damage(v, td.dmg, t, { quiet: true }); applySlow(v, td.slow, 1.3); }
        fxRing(t.x, t.z, 1, td.range, gangOf(t.team).color, 0.5); sfxAt('bass', t.x, t.z, 0.5);
      } else t.cd = 0.25;
    }
  } else if (td.id === 'bin') {
    P.tubes.position.y = lerp(P.tubes.position.y, 1.15, Math.min(1, dt * 6));
    if (e && t.cd <= 0) {
      t.cd = 1 / td.rate; P.tubes.position.y = 0.85;
      const d = hyp(e.x - t.x, e.z - t.z), T = clamp(d / 22, 0.8, 1.7);
      lob(t, 'mortar', t.x, 2, t.z, e.x + (e.vx || 0) * T * 0.7, 0.1, e.z + (e.vz || 0) * T * 0.7, T, { dmg: 10, aoe: td.aoe, aoeDmg: td.dmg, r: 0.3, trail: 0xffc94a, fxColor: pick(FIREWORK_COLS), knock: 5 });
      sfxAt('rocket', t.x, t.z, 0.7); fxSmoke(t.x, 2, t.z, 3, 0xbbbbbb, 0.6, 0.6, 0.7);
    }
  }
}
function updateHQ(h, dt) {
  h.cd -= dt; h.thinkT -= dt;
  const s = sideOf(h.team), fz = s * (W.hqFrontZ - 3);
  if (h.thinkT <= 0) {
    h.thinkT = 0.4; let b = null, bd = 27;
    for (const e of G.units) { if (!e.alive || e.team === h.team || e.isStatic) continue; if (e.kind === 'hero' && e.buffs.stealthT > 0) continue; const d = hyp(e.x, e.z - fz); if (d < bd) { bd = d; b = e; } }
    h.target = b;
  }
  const e = h.target && h.target.alive ? h.target : null;
  if (e && h.cd <= 0) {
    h.cd = 0.55;
    const ox = clamp(e.x, -6, 6), oy = 3.2, oz = s * (W.hqFrontZ - 1.2);
    let dx = e.x - ox, dy = e.y + e.h * 0.6 - oy, dz = e.z - oz; const d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
    spawnProj({ kind: 'throw', color: gangOf(h.team).color, x: ox, y: oy, z: oz, vx: dx / d * 38, vy: dy / d * 38, vz: dz / d * 38, r: 0.35, dmg: 26, team: h.team, src: h, life: 1.2, spin: 12, tumble: true, homing: e });
    sfxAt('slipper', ox, oz, 0.5);
  }
}

// ---------------------------------------------------------------- building rules + the enemy's builder
// '' if a defence can go here, otherwise why not
function buildBlocker(team, x, z) {
  if (x < W.minX + 1.5 || x > W.maxX - 1.5 || Math.abs(z) > 108) return 'Not there';
  let ok = hyp(x, z - sideOf(team) * (W.spawnZ - 4)) < 24;
  for (const zn of G.zones) if (zn.owner === team && hyp(x - zn.x, z - zn.z) < 23) ok = true;
  if (!ok) return 'Too far from your turf. Build by your shop or a block you hold';
  if (Math.abs(x) < 2.8) return 'Not in the middle of the road. The youts need to get through';
  for (const [ox, oz] of [[0, 0], [1.15, 0], [-1.15, 0], [0, 1.15], [0, -1.15], [0.8, 0.8], [-0.8, 0.8], [0.8, -0.8], [-0.8, -0.8]]) if (pointBlocked(x + ox, 0.3, z + oz)) return 'Something is in the way';
  for (const u of G.units) if (u.alive && u.kind === 'tower' && hyp(u.x - x, u.z - z) < 3.2) return 'Too close to another defence';
  return '';
}
function canBuildAt(team, x, z) { return !buildBlocker(team, x, z); }
function towerCount(team) { let n = 0; for (const u of G.units) if (u.alive && u.kind === 'tower' && u.team === team) n++; return n; }
const MAX_TOWERS = 8;
function commanderBuild(team) {
  if (towerCount(team) >= (team === 1 ? G.diff.towers : 6)) return;
  // anchor on the block nearest the front line that this team holds, else its own forecourt
  let anchor = null;
  if (team === 1) { for (let i = 0; i < 3; i++) if (G.zones[i].owner === 1) { anchor = G.zones[i]; break; } }
  else { for (let i = 2; i >= 0; i--) if (G.zones[i].owner === 0) { anchor = G.zones[i]; break; } }
  const az = anchor ? anchor.z : sideOf(team) * (W.spawnZ - 6);
  const opts = TOWERS.filter((t) => t.cost <= G.money[team]); if (!opts.length) return;
  if (G.money[team] < 220 && Math.random() < 0.4) return; // sometimes save for the good stuff
  const td = pick(opts);
  for (let k = 0; k < 14; k++) {
    const x = (Math.random() < 0.5 ? -1 : 1) * rnd(4.5, 14), z = az + rnd(-11, 11);
    if (canBuildAt(team, x, z)) { G.money[team] -= td.cost; spawnTower(team, td.id, x, z, 0); return; }
  }
}
function updateCommander(dt) {
  G.cmdT -= dt; if (G.cmdT > 0) return;
  G.cmdT = G.diff.buildEvery * rnd(0.8, 1.3);
  for (let t = 0; t < 2; t++) if (G.botTeam[t] || (t === 0 && G.auto)) commanderBuild(t);
}

// ---------------------------------------------------------------- turf
function paintZone(z) {
  const col = z.owner < 0 ? 0xffffff : gangOf(z.owner).color;
  W.rings[z.i].material.color.setHex(col);
  const mat = z.owner < 0 ? W.bannerMats.neutral : z.owner === 0 ? W.bannerMats.t0 : W.bannerMats.t1;
  for (const b of W.banners[z.i]) b.material = mat;
}
function onZoneFlip(z, prev) {
  paintZone(z);
  const name = ZONE_NAMES[z.i].toUpperCase();
  if (z.owner < 0) {
    viewEv('zf', z.i, z.owner, prev);
    return;
  }
  const g = gangOf(z.owner);
  G.money[z.owner] += 100;
  for (const h of G.heroes) if (h.alive && h.team === z.owner && hyp(h.x - z.x, h.z - z.z) < z.r) { h.stats.caps++; h.anim.cheer = 1.2; }
  fxRing(z.x, z.z, 1, z.r, g.color, 0.9); fxBurst(z.x, 3, z.z, 40, g.color, 12, 1.2, 0.35, 8);
  viewEv('zf', z.i, z.owner, prev);
}
function paintFill(z) {
  const f = W.fills[z.i];
  f.scale.setScalar(Math.max(0.01, Math.abs(z.prog) * z.r)); f.material.color.setHex(z.prog >= 0 ? gangOf(0).color : gangOf(1).color);
  f.material.opacity = 0.1 + (z.delta !== 0 ? 0.08 + 0.05 * Math.sin(G.time * 8) : 0);
}
function updateZones(dt) {
  for (const z of G.zones) {
    let p0 = 0, p1 = 0;
    for (const u of G.units) {
      if (!u.alive || (u.kind !== 'hero' && u.kind !== 'minion')) continue;
      if (hyp(u.x - z.x, u.z - z.z) > z.r) continue;
      const w = u.kind === 'hero' ? 2 : u.big ? 1.5 : 1; if (u.team === 0) p0 += w; else p1 += w;
    }
    z.p0 = p0; z.p1 = p1;
    const can0 = z.owner === 0 || z.i === 0 || G.zones[z.i - 1].owner === 0, can1 = z.owner === 1 || z.i === 2 || G.zones[z.i + 1].owner === 1;
    let delta = 0;
    if (p0 > p1 && can0) delta = Math.min(p0 - p1, 4); else if (p1 > p0 && can1) delta = -Math.min(p1 - p0, 4);
    z.locked = (p0 > p1 && !can0) || (p1 > p0 && !can1);
    z.delta = delta;
    if (delta !== 0) z.prog = clamp(z.prog + delta * 0.03 * dt, -1, 1);
    else if (p0 === 0 && p1 === 0) { const home = z.owner === 0 ? 1 : z.owner === 1 ? -1 : 0; z.prog += clamp(home - z.prog, -0.05 * dt, 0.05 * dt); }
    const prev = z.owner;
    if (z.owner === 0 && z.prog <= 0) z.owner = -1; else if (z.owner === 1 && z.prog >= 0) z.owner = -1;
    if (z.prog >= 1 && z.owner !== 0) z.owner = 0; else if (z.prog <= -1 && z.owner !== 1) z.owner = 1;
    if (z.owner !== prev) onZoneFlip(z, prev);
    paintFill(z);
  }
  G.obj = [teamObjective(0), teamObjective(1)];
}

// ---------------------------------------------------------------- waves, money, bus
const BUS_SRC = { name: 'The N69 night bus', team: -1, kind: 'bus', alive: false };
function spawnWave() {
  G.wave++;
  const n = Math.min(3 + Math.floor(G.wave / 3), 7), bigs = (G.wave % 3 === 0 ? 1 : 0) + (G.wave >= 9 && G.wave % 2 === 0 ? 1 : 0);
  for (let t = 0; t < 2; t++) {
    let alive = 0; for (const u of G.units) if (u.alive && u.kind === 'minion' && u.team === t) alive++;
    if (alive > 18) continue;
    const s = sideOf(t);
    for (let i = 0; i < n; i++) spawnMinion(t, false, rnd(-3, 3), s * (W.spawnZ + 3 + i * 0.9), G.wave);
    for (let i = 0; i < bigs; i++) spawnMinion(t, true, rnd(-2, 2), s * (W.spawnZ + 1 - i), G.wave);
  }
  viewEv('wave', G.wave);
}
function updateMatch(dt) {
  G.waveT -= dt; if (G.waveT <= 0) { G.waveT = 24; spawnWave(); }
  const own = [0, 0];
  for (const z of G.zones) if (z.owner >= 0) own[z.owner]++;
  for (let t = 0; t < 2; t++) { G.income[t] = (3 + own[t] * 2.5) * (t === 1 && G.botTeam[1] ? G.diff.income : 1); G.money[t] += G.income[t] * dt; }
  // turf pays: whoever holds more blocks drains the other lot's shop. This is what ends a stalemate.
  if (!G.lastOrders && G.time > 420) { G.lastOrders = true; viewEv('banner', 'LAST ORDERS', 'It\u2019s getting late. Holding more blocks now hurts twice as much.', '#ffd447', 4, 'bell', 'Last orders.'); }
  const lead = own[0] - own[1], loser = lead > 0 ? 1 : 0;
  G.bleed[0] = G.bleed[1] = 0;
  if (lead !== 0) {
    const rate = [0, 7, 13, 22][Math.abs(lead)] * (G.lastOrders ? 2 : 1), hq = G.hq[loser];
    G.bleed[loser] = rate; hq.hp -= rate * dt;
    if (G.bleedLead !== Math.sign(lead)) {
      G.bleedLead = Math.sign(lead);
      viewEv('bleed', lead > 0 ? 0 : 1);
    }
    if (hq.hp <= 0) { hq.hp = 0; killUnit(hq, G.hq[1 - loser]); return; }
  } else G.bleedLead = 0;
  // the N69
  G.busT -= dt;
  if (!G.busWarned && G.busT < 4) { G.busWarned = true; viewEv('banner', 'NIGHT BUS N69', 'Coming through Bellend Junction. It does not stop.', '#ff5a4d', 2.4, 'bus', 'Mind the bus.'); }
  if (G.busT <= 0) {
    G.busT = 62 + rnd(20); G.busWarned = false; G.busDir = -(G.busDir || 1);
    const d = G.busDir;
    addVehicle({ x: -d * 86, z: d * 1.2, dx: d, dz: 0, speed: 27, maxDist: 172, len: 5.2, hitR: 1.45, dmg: 190, knockF: 17, team: -1, src: BUS_SRC, vtype: 'bus', model: busModel(),
      frame(v) { if (Math.abs(v.x) < 30 && !v.honked) { v.honked = true; sfxAt('bus', v.x, v.z, 1); } } });
  }
  for (const h of G.heroes) if (!h.alive) { h.respawnT -= dt; if (h.respawnT <= 0) respawnHero(h); }
  updateCommander(dt);
}
