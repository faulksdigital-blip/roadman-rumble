// ============================================================================
// 09 MAIN: boot, menus, match start/end, the frame loop
// ============================================================================
const APP = { state: 'boot', sel: { gang: 'mandem', hero: 'mealdeal', opp: 'random', diff: 'proper' }, last: 0, frameN: 0, set: { sens: 1, music: true, voice: true, shadows: true } };

function saveSettings() { try { localStorage.setItem('rr-settings', JSON.stringify({ set: APP.set, sel: APP.sel })); } catch (e) { /* storage can be unavailable */ } }
function loadSettings() {
  try { const o = JSON.parse(localStorage.getItem('rr-settings') || 'null'); if (o) { Object.assign(APP.set, o.set || {}); Object.assign(APP.sel, o.sel || {}); } } catch (e) { /* fine */ }
  if (!GANGS[APP.sel.gang]) APP.sel.gang = 'mandem';
  if (!HEROES[APP.sel.hero] || HEROES[APP.sel.hero].gang !== APP.sel.gang) APP.sel.hero = GANGS[APP.sel.gang].heroes[0];
  if (!DIFFS[APP.sel.diff]) APP.sel.diff = 'proper';
}
function applySettings() {
  CAM.sens = APP.set.sens; AU.musicOn = APP.set.music; AU.voice = APP.set.voice;
  if (G.renderer) { G.renderer.shadowMap.enabled = APP.set.shadows; if (W.sun) W.sun.castShadow = APP.set.shadows; }
}

// ---------------------------------------------------------------- menus
function buildMenu() {
  const s = APP.sel;
  $('#gangs').innerHTML = Object.values(GANGS).map((g) =>
    '<button type="button" class="gang' + (g.id === s.gang ? ' on' : '') + '" data-g="' + g.id + '" style="--c:' + g.css + '">' +
    '<span class="np"><span class="np-b">' + g.manor + '</span><span class="np-n">' + g.name.replace(g.code, '').replace('The', '').trim() + '</span><span class="np-c">' + g.code + '</span></span>' +
    '<span class="g-blurb">' + g.blurb + '</span><span class="g-hq"><i></i>Home turf: ' + g.hq + '</span></button>').join('');
  const g = GANGS[s.gang];
  $('#heroes').innerHTML = g.heroes.map((id) => {
    const h = HEROES[id], w = h.weapon;
    return '<button type="button" class="fighter' + (id === s.hero ? ' on' : '') + '" data-h="' + id + '" style="--c:' + g.css + '">' +
      '<span class="f-top"><span class="f-name">' + h.name + '</span><span class="f-role">' + h.role + '</span></span>' +
      '<span class="f-tag">' + h.tagline + '</span>' +
      '<span class="tape"><span><b>' + h.hp + '</b> health</span><span><b>' + h.speed.toFixed(1) + '</b> pace</span><span><b>' + Math.round(w.dmg * (w.pellets || 1) * w.rate) + '</b> dmg/sec</span></span>' +
      '<span class="kit">' + [['Click', w], ['Q', h.q], ['E', h.e], ['F', h.ult]].map((k) => '<span><kbd>' + k[0] + '</kbd><span><b>' + k[1].name + '</b> ' + k[1].desc + '</span></span>').join('') + '</span></button>';
  }).join('');
  const others = Object.values(GANGS).filter((x) => x.id !== s.gang);
  if (s.opp === s.gang) s.opp = 'random';
  $('#opps').innerHTML = '<button type="button" class="chip' + (s.opp === 'random' ? ' on' : '') + '" data-o="random">Surprise me</button>' +
    others.map((o) => '<button type="button" class="chip' + (s.opp === o.id ? ' on' : '') + '" data-o="' + o.id + '" style="--c:' + o.css + '"><i></i>' + o.name + '</button>').join('');
  $('#diffs').innerHTML = Object.values(DIFFS).map((d) => '<button type="button" class="chip' + (s.diff === d.id ? ' on' : '') + '" data-d="' + d.id + '">' + d.name + '</button>').join('');
  $('#diff-sub').textContent = DIFFS[s.diff].sub;
}
function bindMenu() {
  $('#menu').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    auInit(); sfx('click');
    const s = APP.sel;
    if (b.dataset.g) { s.gang = b.dataset.g; s.hero = GANGS[s.gang].heroes[0]; buildMenu(); }
    else if (b.dataset.h) { s.hero = b.dataset.h; buildMenu(); }
    else if (b.dataset.o) { s.opp = b.dataset.o; buildMenu(); }
    else if (b.dataset.d) { s.diff = b.dataset.d; buildMenu(); }
    else if (b.id === 'go') startMatch();
    saveSettings();
  });
  $('#resume').addEventListener('click', () => { setPaused(false); });
  $('#quit').addEventListener('click', () => { toMenu(); });
  $('#again').addEventListener('click', () => {
    if (!NET.role) { startMatch(); return; }
    if (NET.role === 'host') { clearMatch(); NET.inMatch = false; G.running = false; APP.state = 'menu'; G.over = false; hostBroadcastLobby(); }
    else { clearMatch(); guestClear(); NET.inMatch = false; G.running = false; APP.state = 'menu'; G.over = false; }
    showLobby();
  });
  $('#change').addEventListener('click', () => { toMenu(); });
  const sens = $('#set-sens'), mus = $('#set-music'), voi = $('#set-voice'), shd = $('#set-shadows');
  sens.value = APP.set.sens; mus.checked = APP.set.music; voi.checked = APP.set.voice; shd.checked = APP.set.shadows;
  const upd = () => { APP.set.sens = +sens.value; APP.set.music = mus.checked; APP.set.voice = voi.checked; APP.set.shadows = shd.checked; applySettings(); saveSettings(); };
  for (const el of [sens, mus, voi, shd]) el.addEventListener('input', upd);
}
function show(id, on) { $(id).hidden = !on; }
function setPaused(p) {
  if (!G.running || G.over) return;
  G.paused = p; show('#pause', p); APP.last = performance.now();
  $('#mp-pause-note').hidden = !NET.inMatch;
  if (p) { IN.fire = IN.alt = false; NET.fire = false; try { if (document.pointerLockElement) document.exitPointerLock(); } catch (e) { /* ignore */ } $('#tip').textContent = pick(BANTER.tips); }
  else requestLock();
}
function toMenu() {
  if (NET.role) { netLeave(); }
  if (NET.proxies.size) guestClear();
  NET.inMatch = false;
  clearMatch(); G.running = false; G.paused = false; G.over = false; APP.state = 'menu'; MT = 0;
  show('#pause', false); show('#end', false); show('#hud', false); show('#menu', true);
  try { if (document.pointerLockElement) document.exitPointerLock(); } catch (e) { /* ignore */ }
  HUD.ovx.clearRect(0, 0, HUD.el.overlay.width, HUD.el.overlay.height);
  $('#fx-hurt').style.opacity = 0; $('#fx-vape').style.opacity = 0;
  G.camera.fov = 58; G.camera.updateProjectionMatrix();
}

// ---------------------------------------------------------------- match lifecycle
function clearMatch() {
  for (const u of G.units) removeUnitMesh(u);
  for (const p of G.projs) G.scene.remove(p.mesh);
  for (const h of G.hazards) { G.scene.remove(h.disc); h.disc.material.dispose(); if (h.model) G.scene.remove(h.model); }
  for (const v of G.vehicles) G.scene.remove(v.model);
  for (const o of FX.rings) { G.scene.remove(o.m); o.m.material.dispose(); }
  for (const o of FX.blobs) { G.scene.remove(o.m); o.m.material.dispose(); }
  FX.rings.length = FX.blobs.length = 0;
  G.units = []; G.projs = []; G.hazards = []; G.vehicles = []; G.timers = []; G.texts = []; G.heroes = []; G.hq = [null, null];
  W.hqCol[0].unit = W.hqCol[1].unit = null;
  if (IN.ghost) IN.ghost.visible = false; IN.build = null; IN.fire = IN.alt = false;
}
// mp (optional): { gangs:[id,id], diff, players:[{pid,name,team,hero}] } when hosting, or { guest:true, roster, myUid } when joining
function startMatch(mp) {
  auInit(); musicStart(); clearMatch();
  if (!mp && NET.role) netLeave();
  const s = APP.sel;
  let g0, g1;
  if (mp) { g0 = GANGS[mp.gangs[0]]; g1 = GANGS[mp.gangs[1]]; G.diff = DIFFS[mp.diff] || DIFFS.proper; }
  else { g0 = GANGS[s.gang]; const others = Object.keys(GANGS).filter((k) => k !== s.gang); g1 = GANGS[s.opp === 'random' || s.opp === s.gang ? pick(others) : s.opp]; G.diff = DIFFS[s.diff]; }
  G.gangs = [g0, g1];
  dressWorld(g0, g1);
  G.zones = W.zones.map((z) => ({ i: z.i, x: z.x, z: z.z, r: z.r, owner: z.i === 0 ? 0 : z.i === 2 ? 1 : -1, prog: z.i === 0 ? 1 : z.i === 2 ? -1 : 0, p0: 0, p1: 0, delta: 0 }));
  G.zones.forEach(paintZone);
  G.obj = [teamObjective(0), teamObjective(1)];
  G.money = [260, 260]; G.income = [0, 0]; G.bleed = [0, 0]; G.bleedLead = 0; G.lastOrders = false; G.time = 0; G.wave = 0; G.waveT = 3; G.busT = 48; G.busWarned = false; G.cmdT = 20; G.hqWarnT = [-99, -99];
  G.over = false; G.paused = false; G.shake = 0;
  if (mp && mp.guest) {
    // a guest draws the host's match: shops are just numbers, fighters are puppets
    G.hq = [0, 1].map((t) => ({ kind: 'hq', team: t, hp: 6000, maxHp: 6000, alive: true }));
    for (const r of mp.roster) { const p = makeProxy('hero', r.uid, r.team, r.x, 0, r.z, { hero: r.hero, name: r.name }); p.yaw = p.tyaw = r.team === 0 ? Math.PI : 0; G.heroes.push(p); }
    G.units = Array.from(NET.proxies.values());
    G.player = NET.proxies.get(mp.myUid); MT = G.player.team;
  } else if (mp) {
    G.botTeam = [0, 1].map((t) => !mp.players.some((p) => p.team === t));
    spawnHQ(0); spawnHQ(1);
    const used = new Set();
    for (const p of mp.players) {
      const u = p.pid === NET.pid ? spawnHero(p.hero, p.team, true) : spawnHero(p.hero, p.team, false, { pid: p.pid, name: p.name });
      if (p.pid === NET.pid) { G.player = u; u.name = p.name; }
      used.add(p.hero);
    }
    for (let t = 0; t < 2; t++) {
      let n = G.heroes.filter((h) => h.team === t).length;
      const pool = G.gangs[t].heroes.concat(HERO_IDS).filter((h, i, a) => a.indexOf(h) === i);
      for (const h of pool) { if (n >= 2) break; if (used.has(h)) continue; spawnHero(h, t, false); used.add(h); n++; }
    }
    MT = G.player.team;
  } else {
    G.botTeam = [false, true]; MT = 0;
    spawnHQ(0); spawnHQ(1);
    G.player = spawnHero(s.hero, 0, true);
    spawnHero(g0.heroes.find((h) => h !== s.hero), 0, false);
    for (const h of g1.heroes) spawnHero(h, 1, false);
  }
  CAM.yaw = MT === 0 ? Math.PI : 0; CAM.pitch = 0.05; CAM.cur = CAM.dist; CAM.wobble = 0;
  hudSetup();
  show('#menu', false); show('#end', false); show('#pause', false); show('#lobby', false); show('#hud', true);
  G.running = true; APP.state = 'game'; APP.last = performance.now();
  if (!G.auto) requestLock();
  const mine = gangOf(MT), theirs = gangOf(1 - MT);
  hudBanner(mine.code + ' vs ' + theirs.code, 'Take the blocks in order, from your end. Then smash up their ' + theirs.hqShort + '.', mine.css, 5.5);
  after(7, () => hudHint('Press 1 to 4 to put up defences near your shop or a block you hold', 6));
  after(16, () => hudHint('Stand in the ring to take a block. Hold more blocks than them and their shop bleeds custom.', 7));
  say(mine.code + ' versus ' + theirs.code + '. Do behave.');
}
function endMatch(winner) {
  if (G.over) return;
  const won = winner === MT;
  G.over = true; G.won = won; IN.fire = IN.alt = false; NET.fire = false;
  sfx(won ? 'win' : 'dead'); say(won ? 'You run these ends.' : 'You have been moved out.');
  setTimeout(() => {
    if (!G.over) return;
    try { if (document.pointerLockElement) document.exitPointerLock(); } catch (e) { /* ignore */ }
    const u = G.player, st = u.stats, m = Math.floor(G.time / 60), s = Math.floor(G.time % 60);
    $('#end-title').textContent = won ? 'You run these endz' : 'You got moved out';
    $('#end').className = 'sheet ' + (won ? 'won' : 'lost');
    $('#end-sub').textContent = pick(won ? BANTER.win : BANTER.lose);
    $('#end-stats').innerHTML = [['Time on road', m + ':' + (s < 10 ? '0' : '') + s], ['Opps merked', st.kills], ['Times you got merked', st.deaths], ['Youts sent home', st.youts],
      ['Damage dished out', Math.round(st.dmg).toLocaleString('en-GB')], ['Blocks taken', st.caps], ['Defences put up', st.built], ['Waves survived', G.wave]]
      .map((r) => '<div><dt>' + r[0] + '</dt><dd>' + r[1] + '</dd></div>').join('');
    $('#again').textContent = NET.role ? 'Back to the lobby' : 'Run it back';
    $('#change').textContent = NET.role ? 'Leave the room' : 'Change fighter';
    show('#hud', false); show('#end', true);
  }, 2600);
}

// ---------------------------------------------------------------- frame loop
function stepGame(dt) {
  for (let i = G.timers.length - 1; i >= 0; i--) { const t = G.timers[i]; t.t -= dt; if (t.t <= 0) { G.timers.splice(i, 1); t.fn(); } }
  if (!G.over) {
    G.time += dt;
    updatePlayer(dt);
    const us = G.units;
    for (let i = 0; i < us.length; i++) {
      const u = us[i]; if (!u.alive) continue;
      tickStatus(u, dt); if (!u.alive) continue;
      switch (u.kind) {
        case 'hero': tickHero(u, dt); if (u.remote) updateRemote(u, dt); else if (!u.isPlayer) updateBot(u, dt); break;
        case 'minion': updateMinion(u, dt); break;
        case 'pet': updatePet(u, dt); break;
        case 'tower': updateTower(u, dt); break;
        case 'hq': updateHQ(u, dt); break;
      }
    }
    for (let i = 0; i < us.length; i++) { const u = us[i]; if (u.alive && !u.isStatic) moveUnit(u, dt); }
    separateUnits();
    updateProjs(dt); updateHazards(dt); updateVehicles(dt); updateZones(dt); updateMatch(dt);
    let dead = false;
    for (let i = 0; i < us.length; i++) {
      const u = us[i];
      if (!u.alive) { if (u.kind !== 'hero' && u.kind !== 'hq') dead = true; continue; }
      if (u.kind === 'hq') continue;
      u.mesh.position.set(u.x, u.y, u.z); u.mesh.rotation.y = u.yaw;
      if (u.kind === 'hero' || u.kind === 'minion') animHumanoid(u, dt);
    }
    if (dead) G.units = us.filter((u) => u.alive || u.kind === 'hero' || u.kind === 'hq');
  }
  updateCamera(dt); updateBuild(); fxUpdate(dt);
  const p = G.player;
  W.sun.position.set(p.x - 48, 60, p.z + 30); W.sun.target.position.set(p.x, 0, p.z);
  updateRain(dt, CAM.pos.x, CAM.pos.z);
  AU.lx = CAM.pos.x; AU.lz = CAM.pos.z;
  hudUpdate(dt); drawOverlay(dt);
  if (APP.frameN % 2 === 0) drawMinimap();
  if (netLive()) netHostTick(dt);
}
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, Math.max(0.001, (now - APP.last) / 1000)); APP.last = now; APP.frameN++;
  if (APP.state === 'game') { if (NET.role === 'guest' && NET.inMatch) guestStep(dt); else if (!G.paused || NET.inMatch) stepGame(dt); }
  else if (APP.state === 'menu') {
    updateMenuCamera(dt); fxUpdate(dt); updateRain(dt, CAM.pos.x, CAM.pos.z);
    W.sun.position.set(-48, 60, 30); W.sun.target.position.set(0, 0, 0);
  }
  G.renderer.render(G.scene, G.camera);
}
function resize() {
  const w = Math.max(320, innerWidth), h = Math.max(240, innerHeight), pr = Math.min(window.devicePixelRatio || 1, 1.5);
  G.renderer.setPixelRatio(pr); G.renderer.setSize(w, h, false);
  G.camera.aspect = w / h; G.camera.updateProjectionMatrix();
  const o = HUD.el.overlay; o.width = w; o.height = h;
  const sc = h * pr * 0.95;
  FX.sparks.mat.uniforms.uScale.value = sc; FX.smoke.mat.uniforms.uScale.value = sc;
}

function start(saved) {
  loadSettings();
  if (saved && saved.gang && GANGS[saved.gang]) Object.assign(APP.sel, saved);
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas: $('#view'), antialias: true, powerPreference: 'high-performance' }); }
  catch (e) { $('#boot').innerHTML = '<b>No WebGL, no rumble.</b><span>This browser would not start 3D graphics. Try a desktop browser with hardware acceleration switched on.</span>'; return; }
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  G.renderer = renderer; G.scene = new THREE.Scene(); G.camera = new THREE.PerspectiveCamera(58, 1, 0.2, 1400);
  buildWorld(G.scene);
  FX.smoke = new PPool(G.scene, 900, false); FX.sparks = new PPool(G.scene, 1800, true);
  netWrapFx();
  hudInit(); bindInput(); buildMenu(); bindMenu(); bindLobby(); applySettings(); resize();
  window.addEventListener('resize', resize);
  G.zones = W.zones.map((z) => ({ i: z.i, x: z.x, z: z.z, r: z.r, owner: -1, prog: 0, p0: 0, p1: 0, delta: 0 }));
  APP.state = 'menu'; APP.last = performance.now();
  const b = $('#boot'); if (b) b.remove();
  show('#menu', true);
  if (/#auto/.test(location.hash)) G.auto = true;
  requestAnimationFrame(frame);
}
function bootWhenFontsReady(saved) {
  const go = () => { if (APP.state === 'boot') { APP.state = 'starting'; start(saved); } };
  try {
    const fs = ['34px "League Gothic"', '34px "Alfa Slab One"', '20px "Permanent Marker"', '600 16px "Barlow Condensed"'];
    Promise.all(fs.map((f) => document.fonts.load(f))).then(go, go);
  } catch (e) { go(); }
  setTimeout(go, 2500);
}
window.__rr = { G, APP, CAM, IN, W, HUD, startMatch, stepGame, endMatch, toMenu, castAbility, spawnTower, setBuild };
// keep menu choices across a republish; fresh load starts with {}
try { if (window.claude && window.claude.hot && window.claude.hot.snapshot) window.claude.hot.snapshot(() => APP.sel); } catch (e) { /* not in the viewer */ }
if (window.claude && window.claude.hot && window.claude.hot.ready) window.claude.hot.ready(bootWhenFontsReady);
else bootWhenFontsReady((window.claude && window.claude.hot && window.claude.hot.data) || {});
