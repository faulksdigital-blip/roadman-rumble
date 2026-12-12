// ============================================================================
// 07 PLAYER: input, third-person camera, aiming, placing defences
// ============================================================================
const CAM = { yaw: Math.PI, pitch: 0.06, dist: 4.9, cur: 4.9, zoomK: 0, wobble: 0, sens: 1, recoil: 0,
  pos: new THREE.Vector3(), dir: new THREE.Vector3(0, 0, -1), aim: { dx: 0, dy: 0, dz: -1, px: 0, py: 1, pz: 0 }, aimUnit: null, menuT: 0 };
const IN = { keys: Object.create(null), fire: false, alt: false, locked: false, fallback: false, mx: 0.5, build: null, bx: 0, bz: 0, bOk: false, bWhy: '', ghost: null, tauntT: 0 };

function requestLock() {
  try { const p = G.renderer.domElement.requestPointerLock(); if (p && p.catch) p.catch(() => { IN.fallback = true; }); }
  catch (e) { IN.fallback = true; }
}
function bindInput() {
  const canvas = G.renderer.domElement;
  window.addEventListener('keydown', (e) => {
    const live = G.running && !G.over;
    if (live && ['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    if (e.repeat) return;
    IN.keys[e.code] = true;
    if (!live) return;
    if (e.code === 'KeyP' || (e.code === 'Escape' && !IN.locked)) { if (e.code === 'Escape' && IN.build) { setBuild(null); return; } setPaused(!G.paused); return; }
    if (G.paused) return;
    const u = G.player;
    if (e.code === 'KeyM') { AU.musicOn = !AU.musicOn; hudHint(AU.musicOn ? 'Tunes on' : 'Tunes off'); return; }
    if (!u.alive) return;
    switch (e.code) {
      case 'KeyQ': if (!playerCast('q')) sfx('nope', 0.6); break;
      case 'KeyE': if (!playerCast('e')) sfx('nope', 0.6); break;
      case 'KeyF': case 'KeyX': if (!playerCast('ult')) sfx('nope', 0.6); break;
      case 'KeyR': if (NET.role === 'guest') NET.cnt.r++; else startReload(u); break;
      case 'KeyT': if (IN.tauntT <= 0) { IN.tauntT = 1.5; if (NET.role === 'guest') NET.cnt.t++; else { bark(u, pick(u.def.lines.taunt)); u.anim.cheer = 1.2; } sfx('click'); } break;
      case 'Digit1': case 'Digit2': case 'Digit3': case 'Digit4': { const id = TOWERS[+e.code.slice(5) - 1].id; setBuild(IN.build === id ? null : id); break; }
    }
  });
  window.addEventListener('keyup', (e) => { IN.keys[e.code] = false; });
  window.addEventListener('blur', () => { for (const k in IN.keys) IN.keys[k] = false; IN.fire = IN.alt = false; });
  document.addEventListener('mousedown', (e) => {
    if (!G.running || G.paused || G.over) return;
    if (e.target.closest && e.target.closest('button, a, .panel')) return;
    auInit();
    if (!IN.locked) { requestLock(); if (!IN.fallback) return; } // keep asking for the mouse; if it is refused, play on without it
    if (e.button === 0) { if (IN.build) placeBuild(); else IN.fire = true; }
    else if (e.button === 2) { if (IN.build) setBuild(null); else IN.alt = true; }
  });
  window.addEventListener('mouseup', (e) => { if (e.button === 0) IN.fire = false; if (e.button === 2) IN.alt = false; });
  document.addEventListener('mousemove', (e) => {
    IN.mx = e.clientX / Math.max(1, innerWidth);
    if (!G.running || G.paused || G.over || !(IN.locked || IN.fallback)) return;
    const s = 0.0023 * CAM.sens * (1 - CAM.zoomK * 0.5);
    CAM.yaw -= (e.movementX || 0) * s; CAM.pitch = clamp(CAM.pitch - (e.movementY || 0) * s, -1.15, 1.05);
  });
  document.addEventListener('contextmenu', (e) => { if (G.running) e.preventDefault(); });
  document.addEventListener('pointerlockchange', () => {
    IN.locked = document.pointerLockElement === canvas;
    if (IN.locked) IN.fallback = false;
    else if (G.running && !G.over && !G.paused && !IN.fallback) setPaused(true);
  });
  document.addEventListener('pointerlockerror', () => {
    if (!IN.fallback || !IN.warned) hudHint('Mouse capture is blocked here. Move the mouse to look; push it to the screen edge (or use the arrow keys) to keep turning.', 6);
    IN.fallback = true; IN.warned = true;
  });
  // build ghost
  const gm = new THREE.MeshBasicMaterial({ color: 0x7dff6b, transparent: true, opacity: 0.45, depthWrite: false, side: THREE.DoubleSide });
  const ring = new THREE.Mesh(GEO.ring, gm); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.1;
  const foot = new THREE.Mesh(GEO.disc, gm); foot.rotation.x = -Math.PI / 2; foot.position.y = 0.11; foot.scale.setScalar(1.15);
  const body = new THREE.Mesh(GEO.box, gm); body.scale.set(1.2, 2, 1.2); body.position.y = 1;
  IN.ghost = grp(ring, foot, body); IN.ghost.userData = { ring, mat: gm }; IN.ghost.visible = false; G.scene.add(IN.ghost);
}
function playerCast(slot) {
  const u = G.player;
  if (NET.role !== 'guest') return castAbility(u, slot, CAM.aim);
  const ready = slot === 'q' ? u.cdQ <= 0 : slot === 'e' ? u.cdE <= 0 : u.ult >= 100;
  if (ready && u.stunT <= 0) NET.cnt[slot === 'ult' ? 'f' : slot]++;
  return ready;
}
function setBuild(id) { IN.build = id; IN.fire = false; if (!id) IN.ghost.visible = false; else sfx('click'); }
function updateBuild() {
  if (!IN.build || !G.player.alive) { IN.ghost.visible = false; return; }
  const u = G.player, td = TOWER_BY_ID[IN.build];
  let x = CAM.aim.px, z = CAM.aim.pz, dx = x - u.x, dz = z - u.z; const d = hyp(dx, dz) || 1;
  if (d > 15) { x = u.x + dx / d * 15; z = u.z + dz / d * 15; } else if (d < 2.6) { x = u.x + dx / d * 2.6; z = u.z + dz / d * 2.6; }
  IN.bx = x; IN.bz = z;
  IN.bWhy = G.money[MT] < td.cost ? 'Not enough P’s' : towerCount(MT) >= MAX_TOWERS ? 'Max ' + MAX_TOWERS + ' defences' : buildBlocker(MT, x, z);
  IN.bOk = !IN.bWhy;
  const g = IN.ghost; g.visible = true; g.position.set(x, 0, z); g.userData.ring.scale.setScalar(td.range); g.userData.mat.color.setHex(IN.bOk ? 0x7dff6b : 0xff4d3d);
}
function placeBuild() {
  const td = TOWER_BY_ID[IN.build];
  if (!IN.bOk) { sfx('nope'); hudHint(IN.bWhy); return; }
  if (NET.role === 'guest') { toHost({ k: 'build', id: td.id, x: r2(IN.bx), z: r2(IN.bz) }); }
  else {
    G.money[MT] -= td.cost; const t = spawnTower(MT, td.id, IN.bx, IN.bz, G.player.id); t.yaw = CAM.yaw;
    G.player.stats.built++; sfx('build');
    RAW.floatText(IN.bx, 3, IN.bz, '-' + quid(td.cost), '#ffd447', 17, 1);
  }
  if (!(IN.keys.ShiftLeft || IN.keys.ShiftRight)) setBuild(null);
}

function updatePlayer(dt) {
  const u = G.player; IN.tauntT -= dt;
  if (!u.alive) { if (NET.role === 'guest') NET.fire = false; return; }
  if (G.auto) { updateBot(u, dt); CAM.yaw = angLerp(CAM.yaw, u.yaw, Math.min(1, dt * 4)); return; }
  const K = IN.keys;
  if (G.paused) { u.vx = u.vz = 0; return; }
  u.yaw = CAM.yaw; u.aimPitch = CAM.pitch;
  if (NET.role === 'guest') NET.fire = false;
  if (u.stunT > 0) { u.vx *= 0.8; u.vz *= 0.8; u.alwaysAim = false; return; }
  if (u.dash || u.forced) return;
  const f = (K.KeyW ? 1 : 0) - (K.KeyS ? 1 : 0), r = (K.KeyD ? 1 : 0) - (K.KeyA ? 1 : 0);
  const fx = Math.sin(CAM.yaw), fz = Math.cos(CAM.yaw), rx = -fz, rz = fx;
  let mx = fx * f + rx * r, mz = fz * f + rz * r; const m = hyp(mx, mz);
  const firing = IN.fire && !IN.build;
  const sprint = (K.ShiftLeft || K.ShiftRight) && f > 0 && !firing && CAM.zoomK < 0.3 && m > 0;
  const sp = u.speed * (NET.role === 'guest' ? u.netSm : speedMul(u)) * (sprint ? 1.42 : 1) * (1 - CAM.zoomK * 0.35);
  if (m > 0) { mx = mx / m * sp; mz = mz / m * sp; }
  const acc = u.onGround ? 14 : 4;
  u.vx = lerp(u.vx, mx, Math.min(1, dt * acc)); u.vz = lerp(u.vz, mz, Math.min(1, dt * acc));
  if (K.Space && u.onGround) { u.vy = 8.6; u.onGround = false; }
  u.sprinting = sprint; u.alwaysAim = !sprint;
  if (NET.role === 'guest') { NET.fire = firing; if (firing) u.anim.aimT = 0.5; }
  else if (firing && tryFire(u, CAM.aim)) CAM.recoil = Math.min(0.05, CAM.recoil + (u.def.weapon.kind === 'eel' ? 0.03 : 0.006));
}

function updateCamera(dt) {
  const u = G.player, cam = G.camera, K = IN.keys;
  CAM.zoomK = lerp(CAM.zoomK, IN.alt && u.alive && !G.auto ? 1 : 0, Math.min(1, dt * 12));
  if (G.running && !G.paused) {
    if (K.ArrowLeft) CAM.yaw += dt * 2.4; if (K.ArrowRight) CAM.yaw -= dt * 2.4;
    if (K.ArrowUp) CAM.pitch = Math.min(1.05, CAM.pitch + dt * 1.4); if (K.ArrowDown) CAM.pitch = Math.max(-1.15, CAM.pitch - dt * 1.4);
    if (IN.fallback && !IN.locked) { if (IN.mx < 0.1) CAM.yaw += dt * 2.6 * (0.1 - IN.mx) / 0.1; else if (IN.mx > 0.9) CAM.yaw -= dt * 2.6 * (IN.mx - 0.9) / 0.1; }
    if (!u.alive) CAM.yaw += dt * 0.25;
  }
  CAM.recoil *= Math.max(0, 1 - dt * 9); CAM.wobble = Math.max(0, CAM.wobble - dt);
  const wob = Math.min(1, CAM.wobble), yaw = CAM.yaw + Math.sin(G.time * 2.1) * 0.03 * wob, pitch = CAM.pitch + CAM.recoil + Math.sin(G.time * 1.7) * 0.02 * wob;
  const cp = Math.cos(pitch), dx = Math.sin(yaw) * cp, dy = Math.sin(pitch), dz = Math.cos(yaw) * cp, rx = -Math.cos(yaw), rz = Math.sin(yaw);
  let shoulder = lerp(0.85, 0.5, CAM.zoomK); const want = lerp(CAM.dist, 2.3, CAM.zoomK);
  const py = u.y + (u.def.scooter ? 1.45 : 1.62);
  if (pointBlocked(u.x + rx * shoulder, py, u.z + rz * shoulder)) shoulder = 0;
  const px = u.x + rx * shoulder, pz = u.z + rz * shoulder;
  let ok = want;
  for (let d = 0.4; d <= want + 0.01; d += 0.25) {
    const y = py - dy * d + 0.3 * (d / want);
    if (y < 0.3 || pointBlocked(px - dx * d, y, pz - dz * d)) { ok = Math.max(0.6, d - 0.4); break; }
  }
  CAM.cur = ok < CAM.cur ? ok : lerp(CAM.cur, ok, Math.min(1, dt * 6));
  if (u.alive) u.mesh.visible = CAM.cur > 0.95;
  const d = CAM.cur; let cx = px - dx * d, cy = Math.max(0.35, py - dy * d + 0.3 * (d / want)), cz = pz - dz * d;
  if (G.shake > 0.001) { const s = G.shake * 0.25; cx += rnd(-s, s); cy += rnd(-s, s); cz += rnd(-s, s); G.shake *= Math.max(0, 1 - dt * 7); }
  cam.position.set(cx, cy, cz); cam.lookAt(cx + dx * 10, cy + dy * 10, cz + dz * 10);
  if (wob > 0) cam.rotation.z += Math.sin(G.time * 2.6) * 0.06 * wob;
  const fov = lerp(64, 42, CAM.zoomK) + (u.sprinting ? 4 : 0);
  if (Math.abs(cam.fov - fov) > 0.05) { cam.fov = lerp(cam.fov, fov, Math.min(1, dt * 10)); cam.updateProjectionMatrix(); }
  CAM.pos.set(cx, cy, cz); CAM.dir.set(dx, dy, dz);
  // ---- what is the crosshair on?
  const start = d + 0.4, ox = cx + dx * start, oy = cy + dy * start, oz = cz + dz * start;
  let t = rayWorld(ox, oy, oz, dx, dy, dz, 150); CAM.aimUnit = null;
  for (const e of G.units) {
    if (!e.alive || e.team === u.team || e.kind === 'hq') continue;
    const ex = e.x - ox, ey = e.y + e.h * 0.5 - oy, ez = e.z - oz, tc = ex * dx + ey * dy + ez * dz;
    if (tc < 0 || tc > t) continue;
    const qx = ex - dx * tc, qy = ey - dy * tc, qz = ez - dz * tc, rad = Math.max(e.r, 0.42) * 1.2;
    if (qx * qx + qz * qz < rad * rad && Math.abs(qy) < e.h * 0.55 + 0.1) { t = tc; CAM.aimUnit = e; }
  }
  const ax = ox + dx * t, ay = oy + dy * t, az = oz + dz * t;
  if (t < 2.2) { CAM.aim.dx = dx; CAM.aim.dy = dy; CAM.aim.dz = dz; CAM.aim.px = ax; CAM.aim.py = ay; CAM.aim.pz = az; }
  else CAM.aim = aimAt(u, ax, ay, az);
}

// slow orbit over Bellend Junction behind the menus
function updateMenuCamera(dt) {
  CAM.menuT += dt * 0.06;
  const a = CAM.menuT, cam = G.camera;
  cam.position.set(Math.sin(a) * 34, 15 + Math.sin(a * 0.7) * 4, Math.cos(a) * 46);
  cam.lookAt(0, 7, 0);
  CAM.pos.copy(cam.position);
}
