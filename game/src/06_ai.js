// ============================================================================
// 06 AI + MATCH SYSTEMS: youts, hero bots, defences, turf, waves, the night bus
// ============================================================================
const GOLDEN_START = 360, GOLDEN_END = 420;
function teamObjective(team) {
  if (G.king || G.zones[1]?.showdown) return 1;
  if (team === 0) { for (let i = 0; i < 3; i++) if (G.zones[i].owner !== 0) return i; return 'hq'; }
  for (let i = 2; i >= 0; i--) if (G.zones[i].owner !== 1) return i; return 'hq';
}
function objectivePoint(u, off, hero) {
  const o = G.obj[u.team];
  if (o === 'hq') return [off, sideOf(1 - u.team) * (W.hqFrontZ - (hero ? 17 : 8))];
  return [off, G.zones[o].z + (hero ? sideOf(u.team) * 3 : ((u.id % 5) - 2) * 1.3)];
}
// Look a full stride ahead on both shoulders, including the edge of parked
// vehicles. Pick an open side before colliding; keep it long enough to clear
// the corner. Recheck at 7Hz, not at the display refresh rate.
function probeStride(u, dx, dz, stride) {
  const r = u.r * 0.9, y = u.y + 0.46;
  const x = u.x + dx * stride, z = u.z + dz * stride;
  return pointBlocked(x, y, z) || pointBlocked(x + dz*r, y, z - dx*r) || pointBlocked(x - dz*r, y, z + dx*r);
}
function steer(u, tx, tz, speed, dt) {
  const ai = u.ai; let dx = tx - u.x, dz = tz - u.z; const d = hyp(dx, dz);
  if (d < 0.25) { u.vx = u.vz = 0; return d; }
  dx /= d; dz /= d;
  ai.probeT = (ai.probeT || 0) - dt;
  if (ai.detourT <= 0 && ai.probeT <= 0 && speed > 0) {
    ai.probeT = 0.14;
    const obstacle = probeStride(u, dx, dz, Math.min(d, 1.55));
    if (obstacle) {
      let side = (u.x - (obstacle.minX + obstacle.maxX) / 2) * dz - (u.z - (obstacle.minZ + obstacle.maxZ) / 2) * dx >= 0 ? 1 : -1;
      if (probeStride(u, dz * side, -dx * side, 1.1)) side *= -1;
      ai.detourT = 0.4; ai.detourX = dz * side; ai.detourZ = -dx * side;
    } else {
      // A player can build a defence across a route mid-wave.
      for (const tower of G.units) {
        if (tower.kind !== 'tower' || !tower.alive) continue;
        const x = tower.x - u.x, z = tower.z - u.z;
        const along = x * dx + z * dz, across = x * dz - z * dx;
        if (along <= 0 || along > 2.5 || Math.abs(across) > tower.r + u.r + 0.1) continue;
        const side = across > 0 ? -1 : 1;
        ai.detourT = 0.38; ai.detourX = dz * side; ai.detourZ = -dx * side;
        break;
      }
    }
  }
  if (ai.detourT > 0) {
    ai.detourT -= dt;
    const x = ai.detourX * 0.92 + dx * 0.38, z = ai.detourZ * 0.92 + dz * 0.38, norm = hyp(x, z) || 1;
    dx = x / norm; dz = z / norm;
  }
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
    if (e.kind !== 'hq' && (Math.abs(u.x-e.x) > range || Math.abs(u.z-e.z) > range)) continue;
    const d = distTo(u, e); if (d > range) continue;
    if (e.kind === 'hero' && e.buffs.stealthT > 0 && d > 7) continue;
    let w = d;
    if (heroBias) {
      if (e.kind === 'hero') w *= 0.65;
      if (e.hp < e.maxHp * 0.28) w *= 0.74;
      if (u.lastHitBy === e && G.time - u.lastHurtT < 1.4) w *= 0.72;
      if (u.ai.target === e) w *= 0.9;
      if (e.kind === 'hq') w *= 0.65;
    } else if (e.kind === 'tower') w *= 1.2;
    if (w >= bw) continue;
    if (e.kind !== 'hq' && !losClear(u.x, u.y + 1.3, u.z, e.x, e.y + e.h * 0.6, e.z)) continue;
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
    ai.target = findTarget(u, 13);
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
  if (t && u.stunT <= 0 && d < 1.4 + t.r && u.atkCd <= 0 && losClear(u.x,u.y+0.5,u.z,t.x,t.y+t.h*0.5,t.z)) { u.atkCd = 0.5; damage(t, u.dmg, u); sfxAt('bark', u.x, u.z, 0.7); fxBurst(t.x, t.y + 0.8, t.z, 3, 0xffffff, 3, 0.3, 0.16); }
  const P = u.mesh.userData.P; u.anim.phase += dt * 22 * clamp(u.anim.speed / 6, 0, 1);
  P.legs.forEach((l, i) => { l.rotation.x = Math.sin(u.anim.phase + (i % 3 ? Math.PI : 0)) * 0.8 * clamp(u.anim.speed / 6, 0, 1); });
}

// ---------------------------------------------------------------- hero bots
const KING_BOT_RANGE = { mealdeal: 13, doris: 17, pullup: 9, arry: 25, shazza: 21, dazza: 16 };

// A crew fights for space in the circle. Split targets instead of having
// all three fighters chase the nearest human, and leave spawn areas alone.
function kingBotTarget(u, ring, rookie) {
  let best = null, score = Infinity;
  const snatch = G.mode === 'crown', king = G.mode === 'king';
  for (const e of G.heroes) {
    if (!e.alive || e.team === u.team || (rookie && e.human && G.time < 5)) continue;
    const fromRing = hyp(e.x - ring.x, e.z - ring.z);
    const distance = hyp(e.x - u.x, e.z - u.z);
    const carrying = snatch && e.id === G.route.carrier;
    if (king) {
      if (fromRing > ring.r + 5) continue;
    } else {
      // Protect the respawn exit. A runner can't use it to hide the crown.
      if (!carrying && e.z * sideOf(e.team) > SHOP_Z + 7) continue;
      if (fromRing > (snatch ? 16 : ring.r + 5) && distance > 9) continue;
    }
    if (distance > Math.min(27, KING_THROWS[u.def.id].range) || (e.buffs.stealthT > 0 && distance > 6)) continue;
    if (u.blindT > 0 && distance > 6) continue;
    let weight = distance + (fromRing > (snatch ? 9 : ring.r) ? 9 : 0) - (u.ai.rival === e ? 2 : 0);
    if (carrying) weight -= G.sudden ? 24 : 12;
    // An escort peels off opponents between the carrier and the shop first.
    if (snatch && (e.z - ring.z) * sideOf(u.team) < 0) weight -= 3;
    for (const mate of G.heroes) {
      if (mate !== u && mate.alive && mate.team === u.team && mate.ai.rival === e) weight += carrying && G.casual ? 5 : e.human ? 16 : 6;
    }
    if (e.human) weight += rookie ? 10 : 2;
    if (weight < score && losClear(u.x, u.y + 1.3, u.z, e.x, e.y + e.h * .58, e.z)) {
      best = e; score = weight;
    }
  }
  return best;
}

// The road narrows between the parked cars on the way to each shutter.
// Keep runners in the carriageway on approach, then spread out on arrival.
function streetRunTo(u, x, z, speed, dt, sprint, pace = 1) {
  const distance = hyp(x - u.x, z - u.z);
  if (distance < .46) { u.vx = u.vz = 0; return; }
  const closeToDrop = G.mode === 'crown' && G.route.carrier < 0 && distance < 9;
  if (!closeToDrop && (Math.abs(z) > 18 || Math.abs(u.z) > 18) && Math.abs(x) < 6) x = clamp(x, -3, 3);
  if (Math.abs(u.x) > 3.3 && Math.abs(u.z) > 18 && Math.abs(x) < 3.5) {
    // Use the gaps between parked vehicles if a knockback put us on the pavement.
    const sign = Math.sign(u.z);
    if (Math.abs(u.z) < 24) z = 19 * sign;
    else if (Math.abs(u.z) < 33) z = 26.6 * sign;
    else z = 39.9 * sign;
  }
  u.sprinting = sprint && distance > 5;
  steer(u, x, z, speed * (u.sprinting ? 1.35 : pace), dt);
}

function crownRun(u, ring, speed, dt, rookie) {
  const {carrier} = G.route, home = sideOf(u.team), ai = u.ai;
  const lane = u.id % 3 - 1;
  const runner = carrier < 0 ? null : G.heroes.find(h => h.id === carrier && h.alive);
  if (runner === u) {
    // A clear break is worth more than turning back for another KO.
    streetRunTo(u, ai.holdX * 3, -home * SHOP_Z, speed, dt, true);
    return;
  }
  const gap = hyp(ring.x - u.x, ring.z - u.z);
  if (!runner) {
    // Send one teammate for the loose crown. The others screen the approach
    // instead of body-blocking the pickup. Let a nearby human lead the break.
    const nearer = G.heroes.some(h => {
      if (!h.alive || h.team !== u.team || h === u) return false;
      const d = hyp(h.x - ring.x, h.z - ring.z);
      if (h.human && d < gap + 4 && hyp(h.vx,h.vz) > 2 &&
          (ring.x - h.x) * h.vx + (ring.z - h.z) * h.vz > d) return true;
      return !h.human && (d < gap || (d === gap && h.id < u.id));
    });
    if(nearer && !lane && G.route.deliveries[u.team]<G.route.deliveries[1-u.team]){
      streetRunTo(u,0,home*16,speed,dt,true);
      return;
    }
    const opening = G.casual && G.time < (rookie ? 3.2 : 1.7);
    const x = ring.x + (nearer ? (lane || Math.sign(ai.holdX)) * 3.1 : 0);
    const z = ring.z - (nearer ? home * (lane ? 1 : 3) : 0);
    streetRunTo(u, x, z, speed, dt, !opening && !nearer, rookie && opening ? .73 : 1);
    return;
  }
  if (runner.team === u.team) {
    const x = runner.x + (lane || Math.sign(ai.holdX)) * 2.7;
    const z = runner.z - home * (lane ? 3.4 : -2.1);
    streetRunTo(u, x, z, speed, dt, gap > 7);
  } else {
    // Cut the diagonal to the shop rather than following a faster carrier.
    const ahead = (u.z - runner.z) * home;
    // When behind, one defender protects the shutters rather than joining
    // both chasers. The runner can bait them or wait for their escort.
    if(lane===0 && G.route.deliveries[u.team]<G.route.deliveries[1-u.team]
        && ahead>4 && ring.z*home<SHOP_Z-12){
      streetRunTo(u,clamp(runner.x*.42,-2,2),home*(SHOP_Z-8),speed,dt,true);
      return;
    }
    const lead = clamp((ahead > 0 ? 2.6 : 1.4) + gap * .22, 1.4, 8);
    const z = home * Math.min(SHOP_Z, home * runner.z + lead);
    const x = runner.x * clamp(1 - lead / Math.max(1, SHOP_Z - home * runner.z), 0, 1);
    streetRunTo(u, x + lane * 1.4, z, speed, dt, gap > 11 || (ahead < -6 && !ai.rival));
  }
}

function contestStreet(u, ring, speed, dt, dist, rookie) {
  if (G.mode === 'crown') { crownRun(u, ring, speed, dt, rookie); return; }
  const ai = u.ai, front = sideOf(u.team), cart = G.mode === 'trolley';
  const siege = G.route.phase === 'shop';
  const opening = G.time < 4;
  let x = ai.holdX * ring.r, z = ai.holdZ * ring.r;
  if (cart) {
    // Keep one fighter ahead of the moving sound system and two on its flanks.
    const lane = u.id % 3 - 1;
    x = lane * 2.1 + ai.holdX * 1.7;
    z = lane ? ai.holdZ * 5 : -front * 2.9;
  } else if (siege) {
    x = clamp(x, -2.85, 2.85);
    z += front * .9;
  }
  const flank = ai.wide && !G.sudden && G.time % 15 < (G.intro ? 9 : 5);
  if (flank && (!siege || G.route.attack !== u.team) && (!cart || (G.intro && G.time < 5))) {
    // The relaxed rival's covering position follows the fight down the road.
    x = (Math.floor(G.time / 15) % 2 ? 1 : -1) * (Math.abs(ring.z) < 9 ? .56 * ring.r : 2.8);
    z = front * (ring.r + .12);
  }
  const outside = dist > ring.r * .85;
  const sprint = !opening && outside && dist > ring.r + 5 && !ai.rival;
  const pace = rookie && opening ? .71 : outside ? 1 : cart ? .84 : G.diff.id === 'soft' ? .52 : .75;
  streetRunTo(u, ring.x + x, ring.z + z, speed, dt, sprint, pace);
}

function dodgeStreetVehicle(u) {
  if (u.dodgeCd > 0 || !u.onGround || G.diff.id !== 'naughty') return;
  for (const v of G.vehicles) {
    if (v.team === u.team || v.hit.has(u.id) || v.vtype === 'bus') continue;
    const x = u.x - v.x, z = u.z - v.z;
    const gap = x*v.dx + z*v.dz, side = x*v.dz - z*v.dx;
    if (gap > 3 && gap < 6 && Math.abs(side) < v.hitR + u.r) {
      const dir = side >= 0 ? 1 : -1;
      if (!probeStride(u, v.dz * dir, -v.dx * dir, 2)) streetDodge(u, v.dz * dir, -v.dx * dir);
      return;
    }
  }
}

function updateKingBot(u, dt) {
  if (u.dash) return;
  if (u.stunT > 0) { u.vx = u.vz = 0; return; }
  const ring = G.zones[1], ai = u.ai, rookie = G.intro && u.team !== G.player.team;
  const soft = rookie || G.diff.id === 'soft';
  // A rolling objective or sprinting runner needs a quicker response than
  // a stationary circle. Keep relaxed damage and the opening grace period.
  const chasing = G.casual && G.botTeam[u.team] && (G.mode === 'crown' || G.mode === 'trolley');
  const dx = ring.x - u.x, dz = ring.z - u.z, dist = hyp(dx,dz);
  ai.thinkT -= dt;
  if (ai.thinkT <= 0) {
    ai.thinkT = rnd(.19, .33);
    const target = kingBotTarget(u, ring, rookie);
    if (target !== ai.rival) ai.react = chasing ? .24 : soft ? .39 : .17;
    // Damage can set ai.target immediately. Keep the role-based choice
    // independent so a new player's first hit doesn't draw the whole team.
    ai.rival = target;
    const error = chasing ? .068 : rookie ? .105 : (NET.inMatch || G.botTeam[u.team]) ? G.diff.botErr : .054;
    ai.errX = rnd(-error, error);
    ai.errY = rnd(-error, error) * .54;
  }
  const t = ai.rival?.alive ? ai.rival : null;
  const front = sideOf(u.team), speed = u.speed * speedMul(u);
  // Stagger entries and hold separate lanes. Alternate a short, readable
  // sideways step with a pause so new players can line up a throw.
  ai.strafeT -= dt;
  if (ai.strafeT <= 0) {
    ai.strafeT = rnd(1.35, 2.6);
    const lane = u.id % 3 - 1;
    ai.holdX = clamp(lane * .46 + rnd(-.21,.21), -.67,.67);
    ai.holdZ = front * rnd(-.08,.47);
  }
  const oldX = u.vx, oldZ = u.vz;
  const bus = G.vehicles.find(v => v.vtype === 'bus');
  const crossing = bus && (u.x - bus.x) * bus.dx;
  u.sprinting = false;
  if (!soft && crossing > 4 && crossing < 22 && Math.abs(u.z - bus.z) < 2.7) {
    steer(u, u.x, bus.z + (u.z >= bus.z ? 4 : -4), speed, dt);
  } else if (G.mode !== 'king') {
    contestStreet(u, ring, speed, dt, dist, rookie);
    dodgeStreetVehicle(u);
  } else if (ai.wide && G.time%15 < (G.intro?10:7)) {
    // Play off the outside shoulder. Two teammates still contest the ring.
    steer(u,(Math.floor(G.time/15)%2 ? 1 : -1)*6.7,front*10.4,speed*.87,dt);
  } else if (dist > ring.r * .88) {
    const pace = rookie && G.time < 4 ? .67 : 1;
    steer(u, ring.x + ai.holdX * ring.r, ring.z + ai.holdZ * ring.r, speed * pace, dt);
  } else {
    const x = ring.x + ai.holdX * ring.r, z = ring.z + ai.holdZ * ring.r;
    if (hyp(x - u.x, z - u.z) > .7) steer(u, x, z, speed * (soft ? .46 : .68), dt);
    else u.vx = u.vz = 0;
  }
  if (G.chaos === 'ice' && u.onGround) {
    const grip = 1 - Math.exp(-dt * 2.2);
    u.vx = lerp(oldX, u.vx, grip); u.vz = lerp(oldZ, u.vz, grip);
  }
  ai.abT -= dt; ai.react = Math.max(0, (ai.react || 0) - dt);
  const w = KING_THROWS[u.def.id];
  if (!t || u.sprinting) {
    if (hyp(u.vx,u.vz) > .5) u.yaw = angLerp(u.yaw, Math.atan2(u.vx,u.vz), Math.min(1, dt * 8));
    if (u.ammo < w.mag * .5) startReload(u);
    return;
  }
  const x = t.x - u.x, z = t.z - u.z, d = hyp(x,z) || .1;
  const yaw = Math.atan2(x,z);
  u.yaw = angLerp(u.yaw, yaw, Math.min(1,dt * 8));
  if ((rookie && G.time < 5) || ai.react || Math.abs(angDiff(u.yaw,yaw)) > .32 || d > w.range) return;
  const lead = d / w.speed * (chasing ? .52 : soft ? .28 : .66);
  const aim = aimAt(u, t.x + t.vx*lead + z*ai.errX, t.y + t.h*.58 + ai.errY*d, t.z + t.vz*lead - x*ai.errX);
  // Let the player try the special before the opening volley of knockbacks.
  if (u.cdQ <= 0 && ai.abT <= 0 && G.time > (rookie ? 10 : 4) + u.id % 4) {
    ai.abT = rnd(.45,1.05);
    const dash = ['doris','mealdeal','dazza'].includes(u.def.id);
    const leaveCarrier = G.mode === 'crown' && G.route.carrier === u.id && z * front > 0;
    if (d < KING_BOT_RANGE[u.def.id] && !(dash && leaveCarrier) && castAbility(u,'q',aim)) return;
  }
  if (u.fireCd <= 0 && tryFire(u,aim) && soft && Math.random() < (chasing ? .12 : .25)) u.fireCd += .26;
}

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
  if (G.king) { updateKingBot(u, dt); return; }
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
  // Don't let long-range roles hover outside the capture radius for the
  // whole match. One runner pushes while a healthier ally covers them.
  const front = G.zones[G.obj[u.team]], sign = sideOf(u.team);
  const dFront = front ? hyp(u.x - front.x, u.z - front.z) : 0;
  const delivery = activeBag();
  const bus = G.vehicles.find(v => v.vtype === 'bus');
  const crossing = bus && Math.abs(u.z - bus.z) < 2.8 && (u.x - bus.x) * bus.dx;
  const runner = front && !G.heroes.some(h => h !== u && h.alive && h.team === u.team && (h.human || h.def.aiRange < def.aiRange || h.def.aiRange === def.aiRange && h.id < u.id) && hyp(h.x, h.z - front.z) < dFront + 3);
  u.sprinting = false;
  if (crossing > 5 && crossing < 23 && G.diff.id !== 'soft') {
    steer(u, u.x, bus.z + (u.z >= bus.z ? 4 : -4), sp, dt);
  } else if (delivery && hyp(u.x - delivery.x, u.z - delivery.z) < 19 && (u.hp < u.maxHp * 0.7 || runner)) {
    steer(u, delivery.x, delivery.z, sp, dt);
  } else if (ai.mode === 'retreat') steer(u, ai.off, sign * (spawnLine() + 2), sp, dt);
  else if (front && t && dFront > front.r * 0.72 && (runner || dFront > 26)) {
    steer(u, ai.off * 0.7, front.z + sign * 2, sp, dt);
  }
  else if (t) {
    const p = targetPoint(t, u), dx = p[0] - u.x, dz = p[2] - u.z, d = hyp(dx, dz) || 1, want = def.aiRange;
    let mx = 0, mz = 0;
    if (!ai.los || d > want * 1.15) { mx = dx / d; mz = dz / d; } else if (d < want * 0.55 && !t.isStatic) { mx = -dx / d; mz = -dz / d; }
    ai.strafeT -= dt; if (ai.strafeT <= 0) { ai.strafeT = rnd(0.7, 1.8); ai.strafe = Math.random() < 0.5 ? -1 : 1; }
    if (ai.los) { mx += -dz / d * ai.strafe * 0.7; mz += dx / d * ai.strafe * 0.7; }
    if (front && dFront > front.r * 0.64 && dFront < front.r * 1.6) {
      mx -= (u.x - front.x) / dFront * 1.25;
      mz -= (u.z - front.z) / dFront * 1.25;
    }
    const m = hyp(mx, mz);
    if (m > 0.01) steer(u, u.x + mx / m * 4, u.z + mz / m * 4, sp * (ai.los ? 0.8 : 1), dt); else u.vx = u.vz = 0;
  } else {
    const g = objectivePoint(u, ai.off * 0.6, true), d = hyp(g[0] - u.x, g[1] - u.z);
    u.sprinting = d > 24 && G.time - u.lastHurtT > 3;
    if (d > 2.5) steer(u, g[0], g[1], u.sprinting ? sp * 1.32 : sp, dt); else u.vx = u.vz = 0;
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
  let ok = hyp(x, z - sideOf(team) * (spawnLine() - 4)) < 24;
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
  // Counter bunched waves, mix range and slow effects instead of covering
  // a block with redundant copies of the same defence.
  const neighbours = G.units.filter(u => u.alive && u.kind === 'tower' && u.team === team && Math.abs(u.z-az) < 21);
  const horde = G.units.filter(u => u.alive && u.team !== team && u.kind === 'minion' && Math.abs(u.z-az) < 34).length;
  const preference = horde > 4 ? ['bin', 'sound', 'fryer', 'nan'] : ['nan', 'fryer', 'sound', 'bin'];
  const td = preference.map(id => opts.find(t => t.id === id && !neighbours.some(v => v.td.id === id))).find(Boolean) || pick(opts);
  for (let k = 0; k < 14; k++) {
    const x = (Math.random() < 0.5 ? -1 : 1) * rnd(3.5, Math.min(13, td.range * 0.7));
    const z = az + (td.id === 'bin' ? sideOf(team) * rnd(8,16) : rnd(-8,8));
    if (canBuildAt(team, x, z)) { G.money[team] -= td.cost; spawnTower(team, td.id, x, z, 0); return; }
  }
}
function updateCommander(dt) {
  G.cmdT -= dt; if (G.cmdT > 0) return;
  G.cmdT = G.diff.buildEvery * rnd(0.8, 1.3);
  for (let t = 0; t < 2; t++) if (G.botTeam[t] || (t === 0 && G.auto)) commanderBuild(t);
}

// ---------------------------------------------------------------- turf
// A takedown on the next objective earns a brief push. The crew still needs
// boots inside the ring and a majority – it cannot take a locked block.
function rallyBlock(u) {
  const z = G.zones[teamObjective(u.team)];
  if (!z || hyp(u.x-z.x, u.z-z.z) > z.r) return;
  z.rallyTeam = u.team; z.rallyUntil = G.time + 5;
  const gang = gangOf(u.team);
  fxRing(z.x,z.z,z.r,0.5,gang.color,0.85);
  floatText(u.x,u.y+2.8,u.z,'FAST CAPTURE  ·  5s',gang.css,18,1.5);
  if (u.human) viewEv('hint',u.id,'Keep a majority on the block. Double capture speed for 5s.');
}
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
  if (G.over) return;
  const junction = G.zones[1];
  if (G.time >= GOLDEN_START - 30 && G.time < GOLDEN_START && !junction.finalWarned) {
    junction.finalWarned = true;
    viewEv('banner', '30 SECONDS TO OVERTIME', 'At 6:00 the junction resets. First to capture it wins.', '#ffcc67', 4, 'bell');
  }
  if (G.time >= GOLDEN_START && !junction.showdown) {
    Object.assign(junction, { showdown:true, owner:-1, prog:0, rallyUntil:0 });
    paintZone(junction);
    G.bleed[0] = G.bleed[1] = 0;
    viewEv('banner', 'GOLDEN BLOCK', 'Take the junction to win. Healthier shop wins at 7:00.', '#ffcc67', 4, 'bell');
  }
  for (const z of G.zones) {
    if (junction.showdown && z.i !== 1) {
      z.p0 = z.p1 = z.delta = 0; z.locked = true; paintFill(z);
      continue;
    }
    let p0 = 0, p1 = 0;
    for (const u of G.units) {
      if (!u.alive || (u.kind !== 'hero' && u.kind !== 'minion')) continue;
      if (hyp(u.x - z.x, u.z - z.z) > z.r) continue;
      const w = u.kind === 'hero' ? 2 : u.big ? 1.5 : 1; if (u.team === 0) p0 += w; else p1 += w;
    }
    z.p0 = p0; z.p1 = p1;
    const can0 = z.showdown || z.owner === 0 || z.i === 0 || G.zones[z.i - 1].owner === 0;
    const can1 = z.showdown || z.owner === 1 || z.i === 2 || G.zones[z.i + 1].owner === 1;
    let delta = 0;
    if (p0 > p1 && can0) delta = Math.min(p0 - p1, 4); else if (p1 > p0 && can1) delta = -Math.min(p1 - p0, 4);
    z.locked = (p0 > p1 && !can0) || (p1 > p0 && !can1);
    z.delta = delta;
    if (delta !== 0) {
      const rally = z.rallyUntil > G.time && (delta > 0 ? 0 : 1) === z.rallyTeam;
      // An uncontested solo hero needs 10 seconds from neutral, 5 with backup.
      z.prog = clamp(z.prog + delta * (rally ? 0.1 : 0.05) * dt, -1, 1);
    }
    else if (p0 === 0 && p1 === 0) { const home = z.owner === 0 ? 1 : z.owner === 1 ? -1 : 0; z.prog += clamp(home - z.prog, -0.05 * dt, 0.05 * dt); }
    const prev = z.owner;
    if (z.owner === 0 && z.prog <= 0) z.owner = -1; else if (z.owner === 1 && z.prog >= 0) z.owner = -1;
    if (z.prog >= 1 && z.owner !== 0) z.owner = 0; else if (z.prog <= -1 && z.owner !== 1) z.owner = 1;
    if (z.owner !== prev) {
      if (z.owner >= 0) junction.lastClaim = z.owner;
      onZoneFlip(z, prev);
    }
    paintFill(z);
  }
  G.obj = [teamObjective(0), teamObjective(1)];
  if (junction.showdown) {
    if (junction.owner !== -1) viewEv('end',junction.owner);
    else if (G.time >= GOLDEN_END) {
      const margin = G.hq[0].hp - G.hq[1].hp || junction.prog ||
        G.heroes.reduce((n,h) => n + sideOf(h.team)*h.stats.caps,0) ||
        G.heroes.reduce((n,h) => n + sideOf(h.team)*h.stats.dmg,0);
      // Only a perfect tie without a single capture goes to a host-side coin toss.
      const winner = margin ? (margin > 0 ? 0 : 1) : (junction.lastClaim ?? pick([0, 1]));
      viewEv('banner', G.hq[0].hp !== G.hq[1].hp ? 'SHOP HEALTH DECIDES IT' : 'TIEBREAK', gangOf(winner).name + ' take the street.', gangOf(winner).css, 2.5, 'bell');
      viewEv('end',winner);
    }
  }
}

// ---------------------------------------------------------------- waves, money, bus
const BUS_SRC = { name: 'The N69 night bus', team: -1, kind: 'bus', alive: false };
let takeawayPrefab;
function takeawayDrop() {
  if (!takeawayPrefab) {
    const foil = 0xfff4da, ginger = 0xe44c16;
    const parcel = grp(
      B(0.92, 1.05, 0.51, ginger, 0, 0.62, 0),
      B(0.94, 0.17, 0.53, foil, 0, 1.09, 0),
      B(0.94, 0.1, 0.53, foil, 0, 0.22, 0),
      TO(0.22, 0x623928, 0, 1.17, 0.09), TO(0.22, 0x623928, 0, 1.17, -0.09)
    );
    for (const dir of [-1, 1]) {
      const badge = MB(0xfff5be);
      parcel.add(B(0.46, 0.13, 0.02, badge, 0, 0.63, dir * 0.26),
                 B(0.13, 0.46, 0.02, badge, 0, 0.63, dir * 0.26));
    }
    const mark = MB(0xffda68);
    for (const side of [-1,1]) {
      const wing = B(0.46, 0.11, 0.16, mark, side * 0.17, 2.02, 0);
      wing.rotation.z = side * Math.PI * 0.23; parcel.add(wing);
    }
    takeawayPrefab = mergeStatic(parcel, false);
    takeawayPrefab.userData.takeaway = true;
  }
  return takeawayPrefab.clone();
}
function activeBag() {
  for (const h of G.hazards) if (h.mtype === 'drop' && h.life > 0) return h;
  return null;
}
function dropTakeaway(direction) {
  const x = 6.4 * direction, z = 4.9 * direction, gold = 0xffc249;
  addHazard({ mtype:'drop', model:takeawayDrop(), x, z, r:1.75, life:18, every:0.08,
    team:-1, color:gold, alpha:0.38,
    pulse(h) {
      if (h.t >= (h.pulseT || 0)) {
        h.pulseT = h.t + (h.life < 4 ? 0.38 : 1.2);
        fxRing(x,z,0.3,h.r,gold,0.45);
      }
      let nearest = null, best = h.r;
      for (const u of G.heroes) {
        if (!u.alive || u.y > 2) continue;
        const d = hyp(u.x-x,u.z-z);
        if (d < best) { best = d; nearest = u; }
      }
      if (!nearest) return;
      h.life = 0;
      const g = gangOf(nearest.team);
      G.money[nearest.team] += 100;
      heal(nearest,nearest.maxHp * 0.4); nearest.ult = Math.min(100, nearest.ult + 25);
      fxBurst(x,1.45,z,27,gold,5,0.65,0.21,7);
      fxRing(x,z,0.4,5,g.color,0.55);
      floatText(x,2.8,z,'+£100   '+g.code,g.css,18,1.3);
      sfxAt('heal',x,z,0.95);
      if (nearest.human) viewEv('hint',nearest.id,'Takeaway  ·  +40% health   +25% ultimate   +£100 for the crew');
    }
  });
  viewEv('banner','TAKEAWAY DROP','Bellend Junction  ·  Grab the bag for health, charge and £100.', '#ffcc67', 2.6, 'bell');
}
function spawnWave() {
  G.wave++;
  const n = Math.min(3 + Math.floor(G.wave / 3), 7), bigs = (G.wave % 3 === 0 ? 1 : 0) + (G.wave >= 9 && G.wave % 2 === 0 ? 1 : 0);
  for (let t = 0; t < 2; t++) {
    let alive = 0; for (const u of G.units) if (u.alive && u.kind === 'minion' && u.team === t) alive++;
    if (alive > 18) continue;
    const s = sideOf(t);
    for (let i = 0; i < n; i++) spawnMinion(t, false, rnd(-3, 3), s * (spawnLine() + 3 + i * 0.9), G.wave);
    for (let i = 0; i < bigs; i++) spawnMinion(t, true, rnd(-2, 2), s * (spawnLine() + 1 - i), G.wave);
  }
  viewEv('wave', G.wave);
}
function updateMatch(dt) {
  if (G.over) return;
  G.waveT -= dt; if (G.waveT <= 0) { G.waveT = 24; spawnWave(); }
  const own = [0, 0];
  for (const z of G.zones) if (z.owner >= 0) own[z.owner]++;
  for (let t = 0; t < 2; t++) { G.income[t] = (3 + own[t] * 2.5) * (t === 1 && G.botTeam[1] ? G.diff.income : 1); G.money[t] += G.income[t] * dt; }
  // turf pays: whoever holds more blocks drains the other lot's shop. This is what ends a stalemate.
  if (!G.lastOrders && G.time > 300) { G.lastOrders = true; viewEv('banner', 'LAST ORDERS', 'It\u2019s getting late. Holding more blocks now hurts twice as much.', '#ffd447', 4, 'bell', 'Last orders.'); }
  const lead = own[0] - own[1], loser = lead > 0 ? 1 : 0;
  G.bleed[0] = G.bleed[1] = 0;
  if (lead !== 0 && !G.zones[1].showdown) {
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
      frame(v) {
        if (Math.abs(v.x) < 30 && !v.honked) { v.honked = true; sfxAt('bus', v.x, v.z, 1); }
        if (!v.dropped && v.x * d >= 8) { v.dropped = true; dropTakeaway(d); }
      } });
  }
  for (const h of G.heroes) if (!h.alive) { h.respawnT -= dt; if (h.respawnT <= 0) respawnHero(h); }
  updateCommander(dt);
}
