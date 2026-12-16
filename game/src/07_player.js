// ============================================================================
// 07 PLAYER: input, third-person camera, aiming, placing defences
// ============================================================================
const CAM = { yaw: Math.PI, pitch: -0.045, dist: 4.1, cur: 4.1, zoomK: 0, wobble: 0, sens: 1, recoil: 0,
  shoulder: 1, side: 1, lean: 0, stride: 0, bob: 0, landing: 0, tracked: null, sprintK: 0,
  pos: new THREE.Vector3(), dir: new THREE.Vector3(0, 0, -1), aim: { dx: 0, dy: 0, dz: -1, px: 0, py: 1, pz: 0 }, aimUnit: null };
const IN = { keys: Object.create(null), fire: false, alt: false, locked: false, fallback: false, mx: 0.5, build: null, bx: 0, bz: 0, bOk: false, bWhy: '', ghost: null, tauntT: 0 };

// Input edges are kept briefly so taps between frames and just before landing work.
function resetPlayerInput() {
  for (const key in IN.keys) IN.keys[key] = false;
  IN.fire = IN.alt = NET.fire = false; IN.mx = 0.5;
  IN.jumpBuffer = IN.tap = IN.grace = 0; IN.lastDirection='';
}
function resetPlayerView() {
  resetPlayerInput();
  CAM.tracked = null; CAM.aimUnit = null; CAM.coverBlocked = false;
  CAM.zoomK = CAM.sprintK = CAM.recoil = CAM.bob = CAM.landing = CAM.lean = CAM.wobble = CAM.stride = 0;
  CAM.side = CAM.shoulder = 1;
  IN.tauntT = 0; G.hurtDir = null; G.hurtAt = -10; G.shake = 0;
  if (FX.street) {
    FX.street.lane.visible = false; FX.street.ground.finish(0); FX.street.trails.finish(0);
  }
  for (const p of [FX.smoke, FX.sparks]) if (p) {
    p.life.fill(0); p.size.fill(0); p.used = p.i = 0; p.pts.visible = false;
  }
}
function requestLock() {
  try { const p = G.renderer.domElement.requestPointerLock(); if (p && p.catch) p.catch(() => { IN.fallback = true; }); }
  catch (e) { IN.fallback = true; }
}
// A second key-down after release starts a short, directional evade. It never
// depends on frame rate and cannot be triggered by OS key repeat.
function streetDodge(u,dx,dz) {
  if(!G.king || !u.alive || u.dash || u.dodgeCd>0 || u.stunT>0 || !u.onGround || G.countdown>0)return false;
  const len=hyp(dx,dz); if(!Number.isFinite(len)||len<.1)return false;
  u.evadeX=dx/len; u.evadeZ=dz/len; u.dodgeCd=2.4; u.dodgeT=.17; u.evaded=false;
  if(u.remote){u.forceT=.31; u.vx=u.vz=0;}
  fxRing(u.x,u.z,.2,1.05,gangOf(u.team).color,.22);
  fxSmoke(u.x,.27,u.z,6,0xcbd7ea,1.3,.3,.36,.17);
  sfxAt('dodge',u.x,u.z,.75);
  return true;
}
function dodgeTap(code,u){
  const now=performance.now();
  if(IN.lastDirection!==code || now-IN.lastTapAt>270) {
    IN.lastDirection=code;IN.lastTapAt=now;return;
  }
  IN.lastDirection='';
  const yaw=CAM.yaw+({KeyA:Math.PI/2,KeyD:-Math.PI/2,KeyS:Math.PI,KeyW:0})[code];
  if(NET.role==='guest'){
    NET.cnt.d++; NET.cnt.angle=yaw;
  }else streetDodge(u,Math.sin(yaw),Math.cos(yaw));
}
function bindInput() {
  const canvas = G.renderer.domElement;
  window.addEventListener('keydown', (e) => {
    if (!G.running || G.over || e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented) return;
    if ($('#options:not([hidden]), #guide:not([hidden])')) return;
    if (!e.repeat && (e.code === 'KeyP' || (e.code === 'Escape' && !IN.locked))) {
      if (e.code === 'Escape' && IN.build && !G.paused) { setBuild(null); return; }
      setPaused(!G.paused); return;
    }
    if (G.paused) return;
    if (['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    if (e.repeat) return;
    IN.keys[e.code] = true;
    const u = G.player;
    if (e.code === 'KeyM') {
      APP.set.music = AU.musicOn = !AU.musicOn; saveSettings();
      const music = $('#set-music'); if (music) music.checked = AU.musicOn;
      hudHint(AU.musicOn ? 'Tunes on' : 'Tunes off'); return;
    }
    if (!u.alive || (G.king && G.countdown > 0)) return;
    if(G.king && ['KeyW','KeyA','KeyS','KeyD'].includes(e.code))dodgeTap(e.code,u);
    if (G.king && !['Space','KeyC','KeyQ','KeyT'].includes(e.code)) return;
    switch (e.code) {
      case 'Space': IN.jumpBuffer = 0.14; break;
      case 'KeyC':
        CAM.shoulder *= -1;
        if(G.mode==='ends') {
          hudHint(CAM.shoulder>0?'Right shoulder':'Left shoulder',.85);
          updateCamera(0);
        }
        break;
      case 'KeyQ': if (!playerCast('q')) sfx('nope', 0.6); break;
      case 'KeyE': if (!playerCast('e')) sfx('nope', 0.6); break;
      case 'KeyF': case 'KeyX': if (!playerCast('ult')) sfx('nope', 0.6); break;
      case 'KeyR': if (NET.role === 'guest') NET.cnt.r++; else startReload(u); break;
      case 'KeyT': if (IN.tauntT <= 0) { IN.tauntT = 1.5; if (NET.role === 'guest') NET.cnt.t++; else { bark(u, pick(u.def.lines.taunt)); u.anim.cheer = 1.2; } sfx('click'); } break;
      case 'Digit1': case 'Digit2': case 'Digit3': case 'Digit4': { const id = TOWERS[+e.code.slice(5) - 1].id; setBuild(IN.build === id ? null : id); break; }
    }
  });
  window.addEventListener('keyup', (e) => { IN.keys[e.code] = false; });
  window.addEventListener('blur', resetPlayerInput);
  document.addEventListener('mousedown', (e) => {
    if (!G.running || G.paused || G.over || !G.player.alive) return;
    if (e.target.closest && e.target.closest('button, a, .panel')) return;
    auInit();
    if (!IN.locked) { requestLock(); if (!IN.fallback) return; } // keep asking for the mouse; if it is refused, play on without it
    if (G.king && G.countdown > 0) return;
    if (e.button === 0) { if (IN.build) placeBuild(); else { IN.fire = true; IN.tap = 0.085; } }
    else if (e.button === 2) { if (IN.build) setBuild(null); else IN.alt = true; }
  });
  window.addEventListener('mouseup', (e) => { if (e.button === 0) IN.fire = false; if (e.button === 2) IN.alt = false; });
  document.addEventListener('mousemove', (e) => {
    IN.mx = e.clientX / Math.max(1, innerWidth);
    if (!G.running || G.paused || G.over || !(IN.locked || IN.fallback) || (G.king && G.countdown > 0)) return;
    const friction = G.king && !(G.mode==='ends' && IN.alt) && IN.fire && CAM.aimUnit && Math.abs(e.movementX) < 18 ? .87 : 1;
    const s = 0.0023 * CAM.sens * (1 - CAM.zoomK * 0.5) * friction;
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
  // Scanned outline of the actual defence. Reuse the preview between placements.
  const gm = new THREE.MeshBasicMaterial({ color: 0x7dff6b, transparent: true, opacity: 0.34, depthWrite: false });
  const ring = new THREE.Mesh(GEO.ring, gm); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.1;
  const foot = new THREE.Mesh(GEO.disc, gm); foot.rotation.x = -Math.PI / 2; foot.position.y = 0.11; foot.scale.setScalar(1.15);
  const holo = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { tint: { value: gm.color }, clock: { value: 0 } },
    vertexShader: `varying float h; varying float rim;
      void main() {
        vec4 p = modelViewMatrix * vec4(position, 1.);
        h = (modelMatrix * vec4(position,1.)).y;
        rim = 1. - abs(dot(normalize(normalMatrix * normal), normalize(p.xyz)));
        gl_Position = projectionMatrix*p;
      }`,
    fragmentShader: `uniform vec3 tint; uniform float clock; varying float h; varying float rim;
      void main() {
        float scan = pow(max(0.,cos(h * 42. - clock * 5.)),3.);
        gl_FragColor = vec4(tint, .16 + .52*rim*rim + .15*scan);
      }`
  });
  IN.ghost = grp(ring, foot); IN.ghost.userData = { ring, mat: gm, holo, models: {} }; IN.ghost.visible = false; G.scene.add(IN.ghost);
}
function playerCast(slot) {
  const u = G.player;
  if (G.king && (G.countdown > 0 || slot !== 'q')) return false;
  if (G.king && (CAM.tracked !== u || CAM.yaw !== CAM.lastYaw || CAM.pitch !== CAM.lastPitch || (G.mode==='ends' && IN.alt!==CAM.lastFocus))) {
    u.yaw = CAM.yaw;
    updateCamera(0);
  }
  if (NET.role !== 'guest') return castAbility(u, slot, CAM.aim);
  const ready = slot === 'q' ? u.cdQ <= 0 : slot === 'e' ? u.cdE <= 0 : u.ult >= 100;
  if (ready && u.stunT <= 0) NET.cnt[slot === 'ult' ? 'f' : slot]++;
  return ready;
}
function setBuild(id) {
  if (G.king && id) return;
  IN.build = id; IN.tap = 0; IN.fire = IN.alt = false; IN.bOk = false;
  const g = IN.ghost, gd = g.userData;
  if (gd.preview) gd.preview.visible = false;
  if (!id) { g.visible = false; return; }
  if (!gd.models[id]) {
    const mesh = makeTowerModel(id, 0xffffff);
    mesh.traverse((m) => { if (m.isMesh) { m.castShadow = false; m.material = gd.holo; } });
    gd.models[id] = mesh; g.add(mesh);
  }
  gd.preview = gd.models[id]; gd.preview.visible = true; updateBuild(); sfx('click');
}
function updateBuild() {
  if (!IN.build || !G.player.alive) { IN.ghost.visible = false; return; }
  const u = G.player, td = TOWER_BY_ID[IN.build];
  let x = CAM.aim.px, z = CAM.aim.pz, dx = x - u.x, dz = z - u.z; const d = hyp(dx, dz) || 1;
  if (d > 15) { x = u.x + dx / d * 15; z = u.z + dz / d * 15; } else if (d < 2.6) { x = u.x + dx / d * 2.6; z = u.z + dz / d * 2.6; }
  IN.bx = x; IN.bz = z;
  IN.bWhy = G.money[MT] < td.cost ? 'Not enough P’s' : towerCount(MT) >= MAX_TOWERS ? 'Max ' + MAX_TOWERS + ' defences' : buildBlocker(MT, x, z);
  IN.bOk = !IN.bWhy;
  const g = IN.ghost; g.visible = true; g.position.set(x, 0, z); g.userData.ring.scale.setScalar(td.range); g.userData.mat.color.setHex(IN.bOk ? 0x7dff6b : 0xff4d3d);
  g.userData.preview.rotation.y = CAM.yaw; g.userData.holo.uniforms.clock.value = G.time;
}
function placeBuild() {
  if (!G.player.alive || !IN.build || G.paused || G.over) return;
  updateBuild();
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
  const u = G.player, K = IN.keys, guest = NET.role === 'guest';
  if (G.king && G.countdown > 0) return;
  if (CAM.tracked !== u) {
    CAM.tracked = u; CAM.zoomK = CAM.recoil = CAM.sprintK = CAM.bob = CAM.landing = CAM.lean = 0;
    CAM.side = CAM.shoulder; G.hurtAt = -10; IN.tauntT = 0;
    updateCamera(0);
  }
  IN.tauntT -= dt;
  if (guest) NET.fire = false;
  if (!u.alive) {
    if (IN.build) setBuild(null);
    IN.jumpBuffer = IN.grace = IN.tap = 0; IN.fire = IN.alt = false; u.sprinting = false;
    return;
  }
  if (G.auto) { updateBot(u, dt); CAM.yaw = angLerp(CAM.yaw, u.yaw, Math.min(1, dt * 4)); return; }
  if (G.paused) { u.vx = u.vz = 0; return; }
  if (K.ArrowLeft) CAM.yaw += dt * 2.4; if (K.ArrowRight) CAM.yaw -= dt * 2.4;
  if (K.ArrowUp) CAM.pitch = Math.min(1.05, CAM.pitch + dt * 1.4);
  if (K.ArrowDown) CAM.pitch = Math.max(-1.15, CAM.pitch - dt * 1.4);
  if (IN.fallback && !IN.locked) {
    if (IN.mx < 0.1) CAM.yaw += dt * 2.6 * (0.1 - IN.mx) / 0.1;
    else if (IN.mx > 0.9) CAM.yaw -= dt * 2.6 * (IN.mx - 0.9) / 0.1;
  }
  if (u.stunT > 0) { u.vx *= Math.exp(-14 * dt); u.vz *= Math.exp(-14 * dt); u.sprinting = u.alwaysAim = false; IN.tap = IN.jumpBuffer = 0; return; }
  if (u.dash || u.forced) { u.sprinting = false; IN.tap = IN.jumpBuffer = 0; return; }
  u.yaw = CAM.yaw; u.aimPitch = CAM.pitch;
  const f = (K.KeyW ? 1 : 0) - (K.KeyS ? 1 : 0), r = (K.KeyD ? 1 : 0) - (K.KeyA ? 1 : 0);
  const fx = Math.sin(CAM.yaw), fz = Math.cos(CAM.yaw);
  let mx = fx * f - fz * r, mz = fz * f + fx * r; const m = hyp(mx, mz);
  const firing = (IN.fire || IN.tap > 0) && !IN.build;
  const sprint = !!((K.ShiftLeft || K.ShiftRight) && f > 0 && !firing && !IN.alt && CAM.zoomK < 0.3 && m > 0);
  const sp = u.speed * (guest ? u.netSm : speedMul(u)) * (sprint ? 1.42 : 1) * (1 - CAM.zoomK * 0.35);
  if (m > 0) { mx = mx / m * sp; mz = mz / m * sp; }
  const ice = G.king && G.chaos === 'ice' && u.onGround;
  // Let players brake in the air to land on either of the narrow lifts.
  const airGrip = G.mode==='ends' ? (m ? 7.5 : 13) : 5;
  const grip = ice ? (m ? 3.1 : 1.65) : u.onGround ? (m ? 19 : 26) : airGrip;
  const acc = 1 - Math.exp(-dt * grip);
  u.vx = lerp(u.vx, mx, acc); u.vz = lerp(u.vz, mz, acc);
  IN.grace = u.onGround ? 0.085 : Math.max(0, (IN.grace || 0) - dt);
  if (IN.jumpBuffer > 0 && IN.grace > 0) {
    u.vy = 8.6; u.onGround = false; IN.jumpBuffer = IN.grace = 0;
  }
  IN.jumpBuffer = Math.max(0, (IN.jumpBuffer || 0) - dt);
  u.sprinting = sprint; u.alwaysAim = !sprint;
  if (firing) {
    // A press that arrived with a mouse flick uses this frame's orientation.
    if (!guest && u.fireCd <= 0 && u.reloadT <= 0 && (CAM.yaw !== CAM.lastYaw || CAM.pitch !== CAM.lastPitch || (G.mode==='ends' && IN.alt!==CAM.lastFocus))) updateCamera(0);
    if (guest) {
      NET.fire = true; u.anim.aimT = 0.5;
      // Keep a single click latched until the next input packet.
      if (NET.inT <= dt) IN.tap = 0;
    } else if (tryFire(u, CAM.aim)) {
      IN.tap = 0; shotImpulse(u);
    }
  }
  IN.tap = Math.max(0, (IN.tap || 0) - dt);
}
function shotImpulse(u) {
  const kick = { eel: 0.021, cd: 0.006, wing: 0.004, hoop: 0.008, rocket: 0.015, slipper: 0.012 }[u.def.weapon.kind] || 0.005;
  CAM.recoil = Math.min(0.032, CAM.recoil + kick * (1 - 0.45 * CAM.zoomK));
}

// Forgive small misses without steering the view. Project the rival's body
// onto the sightline, then favour the closest visible silhouette to the dot.
function kingAimAssist(u, prev, dx, dy, dz, wall) {
  const eye = CAM.pos, muzzle = muzzleOf(u), w = KING_THROWS[u.def.id];
  const ends=G.mode==='ends';
  const margin = (G.intro ? .157 : G.casual ? .122 : .079) * (1 - .48 * CAM.zoomK) * (ends ? .66 : 1);
  let best = null, score = 1;
  for (const e of G.heroes) {
    if (e.team === u.team || !e.alive || !e.mesh.visible) continue;
    const x = e.x - eye.x, y = e.y + e.h*.59 - eye.y, z = e.z - eye.z;
    const along = x*dx + y*dy + z*dz;
    if (along < CAM.cur + .38 || along > wall + e.r || along > CAM.cur + w.range) continue;
    if (e.buffs.stealthT > 0 && along > CAM.cur + 6) continue;
    const side = Math.max(0, hyp(x - along*dx,z - along*dz) - e.r);
    const up = Math.max(0, Math.abs(y - along*dy) - e.h*.43);
    // Mild hysteresis avoids flickering between overlapping fighters.
    const miss = hyp(side,up) / Math.min(G.casual?3:2.35, margin * along + .18);
    const cost = miss * (prev === e ? .81 : 1) + along * .001;
    if (cost >= score) continue;
    // Looking over a stall does not make someone behind it a valid lock.
    const height=e.y+e.h*.59;
    if(ends) {
      if(!clearSightline(eye.x,eye.y,eye.z,e.x,height,e.z) ||
         !clearSightline(...muzzle,e.x,height,e.z)) continue;
    } else if(!losClear(...muzzle,e.x,height,e.z)) continue;
    best = e; score = cost;
  }
  if (!best) return false;
  const t = Math.min(.4, hyp(best.x-u.x,best.z-u.z) / w.speed) * .67;
  // On a guest the interpolated opponent has no simulated velocity.
  const vx = NET.role === 'guest' ? clamp((best.tx - best.x)*12,-8,8) : best.vx;
  const vz = NET.role === 'guest' ? clamp((best.tz - best.z)*12,-8,8) : best.vz;
  CAM.aimUnit = best;
  const y=best.y+best.h*.59, x=best.x+vx*t, z=best.z+vz*t;
  CAM.aim = ends && !clearSightline(...muzzle,x,y,z) ? aimAt(u,best.x,y,best.z) : aimAt(u,x,y,z);
  return true;
}

function clearSightline(x,y,z,tx,ty,tz) {
  const dx=tx-x, dy=ty-y, dz=tz-z, d=hyp(dx,dy,dz);
  return d<.001 || rayWorld(x,y,z,dx/d,dy/d,dz/d,d)>=d-.025;
}
// Sweep the edges of the lens as well as the centre. Testing from the
// shoulder pivot outwards keeps the view on this side of narrow posts.
function endsCameraDistance(px,py,pz,dx,dy,dz,rx,rz,want) {
  const bx=-dx, by=.27/want-dy, bz=-dz;
  let limit=rayWorld(px,py,pz,bx,by,bz,want+.28);
  for (const side of [-.235,.235]) {
    const x=px+rx*side, z=pz+rz*side;
    limit=rayWorld(x,py-.18,z,bx,by,bz,limit);
    limit=rayWorld(x,py+.125,z,bx,by,bz,limit);
  }
  // Avoid burying the camera inside the crew while turning in narrow alleys.
  for (const h of G.heroes) {
    if(!h.alive || h===G.player) continue;
    const x=h.x-px,z=h.z-pz, planar=bx*bx+bz*bz;
    const along=(x*bx+z*bz)/planar, lateral=x*rx+z*rz;
    const radius=h.r+.17;
    if(along<=0 || along>limit+radius || Math.abs(lateral)>=radius) continue;
    const edge=Math.sqrt((radius*radius-lateral*lateral)/planar);
    const y=py+by*along;
    if(y>=h.y-.2 && y<h.y+h.h+.16) limit=Math.min(limit,along-edge+.28);
  }
  return clamp(limit-.28,.045,want);
}
function updateCamera(dt) {
  const u = G.player, cam = G.camera;
  const ends=G.mode==='ends';
  CAM.lastYaw = CAM.yaw; CAM.lastPitch = CAM.pitch; CAM.lastFocus=IN.alt;
  CAM.coverBlocked=false;
  CAM.zoomK = lerp(CAM.zoomK, IN.alt && u.alive && !G.auto ? 1 : 0, 1 - Math.exp(-dt * 17));
  CAM.sprintK = lerp(CAM.sprintK, (u.sprinting || u.dash || u.flags & 32) && u.alive ? 1 : 0, 1 - Math.exp(-dt * 9));
  CAM.side = lerp(CAM.side, CAM.shoulder, 1 - Math.exp(-dt * 16));
  if (!u.alive && !G.paused) CAM.yaw += dt * 0.25;
  CAM.recoil *= Math.exp(-dt * 13); CAM.wobble = Math.max(0, CAM.wobble - dt);
  const motion = APP.set.shake !== false;
  const wob = motion ? Math.min(1, CAM.wobble) : 0, yaw = CAM.yaw + Math.sin(G.time * 2.1) * 0.03 * wob;
  const pitch = CAM.pitch + CAM.recoil + Math.sin(G.time * 1.7) * 0.02 * wob;
  const cp = Math.cos(pitch), dx = Math.sin(yaw) * cp, dy = Math.sin(pitch), dz = Math.cos(yaw) * cp, rx = -Math.cos(yaw), rz = Math.sin(yaw);
  const stride = u.onGround && u.alive && !u.def.scooter ? clamp(u.anim.speed / 9, 0, 1) : 0;
  CAM.stride += dt * (5 + 6 * stride);
  CAM.bob = lerp(CAM.bob, stride * (1 - CAM.zoomK), 1 - Math.exp(-dt * 12));
  CAM.lean = lerp(CAM.lean, clamp((u.vx * rx + u.vz * rz) / 9, -1, 1) * (1 - CAM.zoomK), 1 - Math.exp(-dt * 6));
  CAM.landing *= Math.exp(-dt * 14);
  const bobY = motion ? Math.sin(CAM.stride * 2) * CAM.bob * 0.026 - CAM.landing : 0;
  const want = lerp(CAM.dist + 0.46 * CAM.sprintK, 2.05, CAM.zoomK);
  let shoulder = (CAM.side * lerp(1.03, 0.7, CAM.zoomK) + (motion ? Math.cos(CAM.stride) * CAM.bob * 0.025 : 0)) * clamp(cam.aspect, 0.65, 1);
  const py = u.y + (u.def.scooter ? 1.46 : 1.71) + bobY;
  if(ends) {
    const sign=Math.sign(shoulder);
    const avail=rayWorld(u.x,py,u.z,rx*sign,0,rz*sign,Math.abs(shoulder)+.26);
    shoulder=sign*Math.max(0,avail-.26);
  } else if (pointBlocked(u.x + rx * shoulder, py, u.z + rz * shoulder)) shoulder = 0;
  const px = u.x + rx * shoulder, pz = u.z + rz * shoulder;
  // Keep the near plane away from walls on both sides of the camera.
  let ok = ends ? endsCameraDistance(px,py,pz,dx,dy,dz,rx,rz,want) : want;
  if(!ends) for (let d = 0.25; d <= want + 0.24; d += 0.24) {
    const y = py - dy * d + 0.27 * (d / want), x = px - dx * d, z = pz - dz * d;
    if (y < 0.29 || pointBlocked(x, y, z) || pointBlocked(x + rx * 0.2, y, z + rz * 0.2) || pointBlocked(x - rx * 0.2, y, z - rz * 0.2)) {
      ok = Math.max(0.16, d - 0.38); break;
    }
  }
  CAM.cur = ok < CAM.cur ? ok : lerp(CAM.cur, ok, 1 - Math.exp(-dt * 10));
  if (u.alive) u.mesh.visible = CAM.cur > 0.85 && !(ends && Math.abs(shoulder)<.35 && CAM.cur<2.25);
  const d = CAM.cur; let cx = px - dx * d, cy = Math.max(0.3, py - dy * d + 0.27 * (d / want)), cz = pz - dz * d;
  if (!motion) G.shake = 0;
  if (G.shake > 0.001) {
    const s = Math.min(1, G.shake) * 0.123 * (ends ? clamp((d-.18)/1.25,0,1) : 1), t = G.time;
    cx += Math.sin(t * 79) * s; cy += Math.cos(t * 107) * s * 0.72; cz += Math.sin(t * 65) * s;
    G.shake *= Math.exp(-dt * 9);
  }
  if(ends && (pointBlocked(cx,cy,cz) || !clearSightline(u.x,py,u.z,cx,cy,cz))) {
    // A diagonal corner may fit between the two arms of the boom.
    // Pull straight in to keep the fighter on this side of the obstruction.
    const ax=cx-u.x,ay=cy-py,az=cz-u.z, length=hyp(ax,ay,az);
    const safe=rayWorld(u.x,py,u.z,ax/length,ay/length,az/length,length);
    const k=Math.max(0,(safe-.25)/length);
    cx=u.x+ax*k;cy=py+ay*k;cz=u.z+az*k;CAM.cur*=k;
    if(u.alive && CAM.cur<.94)u.mesh.visible=false;
  }
  cam.position.set(cx, cy, cz); cam.lookAt(cx + dx * 10, cy + dy * 10, cz + dz * 10);
  if (motion) cam.rotateZ(Math.sin(G.time * 2.6) * 0.05 * wob + CAM.lean * 0.02);
  const fov = lerp(62, 40, CAM.zoomK) + 6 * CAM.sprintK;
  if (Math.abs(cam.fov - fov) > 0.05) { cam.fov = lerp(cam.fov, fov, 1 - Math.exp(-dt * 14)); cam.updateProjectionMatrix(); }
  cam.updateMatrixWorld(); // world markers are projected before renderer.render()
  CAM.pos.set(cx, cy, cz); CAM.dir.set(dx, dy, dz);
  const start = CAM.cur + 0.12, ox = cx + dx * start, oy = cy + dy * start, oz = cz + dz * start;
  let t = ends ? rayWorld(cx,cy,cz,dx,dy,dz,150+start)-start : rayWorld(ox, oy, oz, dx, dy, dz, 150);
  if (G.king && u.alive && !(ends && IN.alt) && kingAimAssist(u, CAM.aimUnit, dx, dy, dz, t + start)) return;
  CAM.aimUnit = null;
  for (const e of G.units) {
    if (!e.alive || e.team === u.team || e.kind === 'hq') continue;
    if (e.buffs && e.buffs.stealthT > 0 && hyp(e.x-u.x, e.z-u.z) > 7) continue;
    const ex = e.x - ox, ey = e.y + e.h * 0.5 - oy, ez = e.z - oz, tc = ex * dx + ey * dy + ez * dz;
    if (tc < 0 || tc > t) continue;
    const qx = ex - dx * tc, qy = ey - dy * tc, qz = ez - dz * tc, rad = Math.max(e.r, 0.42) * 1.15;
    if (qx * qx + qz * qz < rad * rad && Math.abs(qy) < e.h * 0.55 + 0.1) { t = tc; CAM.aimUnit = e; }
  }
  const ax = ox + dx * t, ay = oy + dy * t, az = oz + dz * t;
  if(ends) {
    const m=muzzleOf(u);
    // A clear camera can still be looking over a ledge or around the
    // opposite side of a stall. Only signal a hit when both lines agree.
    const obstructed=!clearSightline(...m,ax,ay,az);
    CAM.coverBlocked=u.alive && (obstructed || (!CAM.aimUnit && t<1.35 && ay>.08));
    if(CAM.coverBlocked) CAM.aimUnit=null;
    // Never point a throw backwards into the player when a wall touches the lens.
    if((ax-m[0])*dx+(ay-m[1])*dy+(az-m[2])*dz<.12) {
      CAM.aim=aimAt(u,m[0]+dx,m[1]+dy,m[2]+dz);
    } else CAM.aim=aimAt(u,ax,ay,az);
  }
  else if (t < 0.85) { Object.assign(CAM.aim, {dx,dy,dz,px:ax,py:ay,pz:az}); }
  else CAM.aim = aimAt(u, ax, ay, az);
}
