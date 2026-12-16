// ---------------------------------------------------------------- match lifecycle
function clearMatch() {
  resetArena(); resetImpacts(); resetPlayerView(); G.busDir = 1;
  APP.round = (APP.round || 0) + 1;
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
  closeDialog(); document.activeElement?.blur();
  auInit(); musicStart(); clearMatch();
  G.king = mp ? !!mp.king : APP.mode==='king';
  G.rush = !G.king && (mp ? !!mp.rush : APP.mode==='rush');
  G.slowMoment=0; G.finishBeat=false; G.casual=G.king&&!mp&&APP.set.rivals==='soft';
  G.countdown=G.king?3:0; G.beat=-1; G.chaos=''; G.chaosEnd=0; G.intro=false;
  if(G.casual){
    try { G.intro=!localStorage.getItem('rr-king-complete'); } catch { G.intro=!APP.completedKing; }
  }
  G.held = [0, 0];
  G.auto = !mp && location.hash === '#auto';
  APP.timeBase = 0; APP.frames = 0; APP.fast = APP.slow = 0;
  show('#fps', APP.set.fps);
  if (!mp && NET.role) netLeave();
  const s = APP.sel;
  let g0, g1;
  if (mp) { g0 = GANGS[mp.gangs[0]]; g1 = GANGS[mp.gangs[1]]; G.diff = DIFFS[mp.diff] || DIFFS.proper; }
  else { g0 = GANGS[s.gang]; const others = Object.keys(GANGS).filter((k) => k !== s.gang); g1 = GANGS[s.opp === 'random' || s.opp === s.gang ? pick(others) : s.opp]; G.diff = DIFFS[s.diff]; }
  MT=mp?.guest ? mp.roster.find(r=>r.uid===mp.myUid).team : mp ? mp.players.find(p=>p.pid===NET.pid).team : 0;
  if(G.king) {
    const teamColour=(g,t)=>{const color=t===MT?0xddff35:0xff534d;return {...g, color, css:hex(color)};};
    g0=teamColour(g0,0); g1=teamColour(g1,1);
    if(!mp) G.diff=DIFFS[APP.set.rivals];
  }
  G.gangs = [g0, g1];
  dressWorld(g0, g1);
  G.zones = W.zones.map((z) => ({ i: z.i, x: z.x, z: z.z, r: z.r, owner: z.i === 0 ? 0 : z.i === 2 ? 1 : -1, prog: z.i === 0 ? 1 : z.i === 2 ? -1 : 0, p0: 0, p1: 0, delta: 0 }));
  if(G.king) G.zones[1].r=11;
  G.zones.forEach(paintZone);
  G.obj = [teamObjective(0), teamObjective(1)];
  G.money = [260, 260]; G.income = [0, 0]; G.bleed = [0, 0]; G.bleedLead = 0; G.lastOrders = false; G.time = 0; G.wave = 0; G.waveT = 3; G.busT = 48; G.busWarned = false; G.cmdT = 20; G.hqWarnT = [-99, -99];
  G.over = false; G.paused = false; G.shake = 0;
  if(G.king){
    G.obj=[1,1];planKing();
    G.hq=[0,1].map(team=>({team,kind:'hq',alive:false,hp:1,maxHp:1}));
  }
  if (mp && mp.guest) {
    // a guest draws the host's match: shops are just numbers, fighters are puppets
    if(!G.king) G.hq = [0, 1].map((t) => ({ kind: 'hq', team: t, hp: 6000, maxHp: 6000, alive: true }));
    for (const r of mp.roster) { const p = makeProxy('hero', r.uid, r.team, r.x, 0, r.z, { hero: r.hero, name: r.name }); p.yaw = p.tyaw = r.team === 0 ? Math.PI : 0; p.look=r.look; G.heroes.push(p); }
    G.units = Array.from(NET.proxies.values());
    G.player = NET.proxies.get(mp.myUid); MT = G.player.team;
  } else if (G.king) {
    const people=mp ? mp.players : [{team:0,hero:s.hero,name:HEROES[s.hero].name}];
    const sideSize=Math.max(3, ...[0,1].map(t=>people.filter(p=>p.team===t).length));
    const used=new Set(people.map(p=>p.hero));
    G.botTeam=[!people.some(p=>p.team===0),!people.some(p=>p.team===1)];
    for(let team=0; team<2; team++){
      const line=people.filter(p=>p.team===team);
      const preferred=[...G.gangs[team].heroes,...HERO_IDS.filter(id=>HEROES[id].gang!==G.gangs[1-team].id),...HERO_IDS];
      while(line.length < sideSize) {
        const hero=preferred.find(id=>!used.has(id)) || pick(HERO_IDS.filter(id=>!line.some(p=>p.hero===id)));
        used.add(hero);line.push({hero,bot:true});
      }
      const slots=sideSize===3 ? [0,-3,3] : [-1,1,-3,3];
      line.forEach((p,i)=>{
        const mine=!p.bot && (!mp||p.pid===NET.pid);
        const u=spawnHero(p.hero,team,mine,!mine&&!p.bot?p:null);
        // One opponent rotates wide to cover the flank in relaxed solo.
        u.ai.wide=G.casual && team===1 && i===2;
        if(G.casual && mine)u.dmgBase=G.intro?1.28:1.12;
        u.x=slots[i]*sideOf(team);u.mesh.position.x=u.x;
        u.cdQ=p.bot ? 5+i : 0;u.cdE=0;u.ult=0;u.bounty=0;
        if (!p.bot) {u.name=p.name;u.pid=p.pid||0;u.look=p.look;}
        if(mine) G.player=u;
      });
    }
  } else if (mp) {
    G.botTeam = [0, 1].map((t) => !mp.players.some((p) => p.team === t));
    spawnHQ(0); spawnHQ(1);
    const used = new Set();
    for (const p of mp.players) {
      const u = p.pid === NET.pid ? spawnHero(p.hero, p.team, true) : spawnHero(p.hero, p.team, false, { pid: p.pid, name: p.name });
      if (p.pid === NET.pid) { G.player = u; u.name = p.name; }
      u.look=p.look; used.add(p.hero);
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
  for (const h of G.heroes){
    h.stats.circle=0;
    if (h===G.player && !mp?.guest) h.look=equippedLook(h.def.id);
    dressFighter(h,h.look);
  }
  setupArena();
  if (G.rush) {
    G.busT = 19;
    for (const h of G.heroes) { h.ult = 60; h.cdQ = h.cdE = 0; }
  }
  CAM.yaw = MT === 0 ? Math.PI : 0; CAM.pitch = -0.045; CAM.cur = CAM.dist; CAM.wobble = 0;
  hudSetup();
  show('#menu', false); show('#end', false); show('#pause', false); show('#lobby', false); show('#hud', true);
  G.running = true; APP.state = 'game'; APP.last = performance.now();
  if (!G.auto) requestLock();
  const mine = gangOf(MT), theirs = gangOf(1 - MT);
  if(G.king){ say('Get in the circle. Thirty points wins.'); return; }
  if (G.rush) {
    hudBanner('Junction Rush', 'Hold B for 30 seconds in total. Most time wins at the buzzer.', mine.css, 3.6);
    after(7, () => hudHint('Take their flag down to stop their clock. Keep going to start yours.', 4.5));
    return;
  }
  hudBanner(mine.code + ' vs ' + theirs.code, 'Take the junction. Push through to their ' + theirs.hqShort + '.', mine.css, 3.2);
  after(7, () => hudHint('Press 1 to 4 to put up defences near your shop or a block you hold', 6));
  after(16, () => hudHint('Stand in the ring to take a block. Hold more blocks than them and their shop bleeds custom.', 7));
  after(29, () => hudHint('Knock out a rival fighter on a block to speed up the takeover.', 5));
  say(mine.code + ' versus ' + theirs.code + '. Do behave.');
}
function endMatch(winner) {
  if (G.over) return;
  const won = winner === MT;
  const best = roundMVP();
  if(G.king && !NET.role && !G.auto){
    APP.completedKing=true;
    try { localStorage.setItem('rr-king-complete','1'); } catch {}
  }
  G.winner=winner;
  for (const u of G.heroes) if(u.alive&&u.team===winner)u.anim.cheer=2.4;
  const reward=G.auto?'':lockerAward(won,best===G.player);
  G.over = true; G.won = won; IN.fire = IN.alt = false; NET.fire = false;
  sfx(won ? 'win' : 'dead'); say(won ? 'You run these ends.' : 'You have been moved out.');
  const round = APP.round;
  show('#fps', false);
  setTimeout(() => {
    if (!G.over || APP.round !== round) return;
    closeDialog(); show('#pause',false);
    saveResult(won);
    try { if (document.pointerLockElement) document.exitPointerLock(); } catch (e) { /* ignore */ }
    const u = G.player, st = u.stats, m = Math.floor(G.time / 60), s = Math.floor(G.time % 60);
    $('#end-title').textContent = won ? 'You run these endz' : 'You got moved out';
    $('#end').className = 'sheet ' + (won ? 'won' : 'lost');
    $('#end-sub').textContent = pick(won ? BANTER.win : BANTER.lose);
    $('#end-stats').innerHTML = [['Time on road', m + ':' + (s < 10 ? '0' : '') + s], ['KOs', st.kills], ['Deaths', st.deaths], ['Youts', st.youts],
      ['Damage', Math.round(st.dmg).toLocaleString('en-GB')], ['Blocks taken', st.caps], ['Defences', st.built], ['Wave', G.wave]]
      .map((r) => '<div><dt>' + r[0] + '</dt><dd>' + r[1] + '</dd></div>').join('');
    $('#mvp').textContent='MVP  /  '+(best===G.player?'You':best.name);
    $('#award').textContent=reward;
    if(G.king){
      $('#end-title').textContent=won?'King of the Ends':'Dethroned';
      $('#end-sub').textContent='Your crew  '+Math.floor(G.held[MT])+'  –  '+Math.floor(G.held[1-MT])+'  Rivals';
      $('#end-stats').innerHTML=[['Time in circle',Math.floor(st.circle||0)+'s'],['Knockouts',st.kills],['Knocked out',st.deaths],['Match time',m+':'+String(s).padStart(2,'0')]].map(([k,v])=>'<div><dt>'+k+'</dt><dd>'+v+'</dd></div>').join('');
    }
    $('#again').textContent = NET.role ? 'Back to the lobby' : 'Run it back';
    $('#change').textContent = NET.role ? 'Leave the room' : 'Change fighter';
    show('#hud', false); show('#end', true);
  }, 1650);
}

// ---------------------------------------------------------------- frame loop
function stepGame(dt) {
  if(G.countdown>0) {kingReady(dt,false);return;}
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
    updateProjs(dt); updateHazards(dt); updateVehicles(dt);
    if(G.king)updateKing(dt);else{updateZones(dt);updateMatch(dt);}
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
  if(G.over)for(const h of G.heroes)if(h.alive)animHumanoid(h,dt);
  updateCamera(dt); if(!G.king)updateBuild(); fxUpdate(dt);
  const p = G.player;
  W.sun.position.set(p.x - 48, 60, p.z + 30); W.sun.target.position.set(p.x, 0, p.z);
  updateRain(dt, CAM.pos.x, CAM.pos.z);
  AU.lx = CAM.pos.x; AU.lz = CAM.pos.z;
  hudUpdate(dt); drawOverlay(dt);
  if (!G.king && APP.frameN % 2 === 0) drawMinimap();
  if (netLive()) netHostTick(dt);
}
// Change only the 3D buffer, keeping the interface at native CSS resolution.
// Require successive slow samples and a longer recovery to avoid oscillation.
function samplePerformance(now) {
  if (!APP.timeBase) { APP.timeBase = now; APP.frames = 0; return; }
  const elapsed = now - APP.timeBase;
  APP.frames++;
  if (elapsed < 1000) return;
  const fps = APP.frames * 1000 / elapsed;
  APP.frames = 0; APP.timeBase = now;
  if (APP.set.fps) $('#fps').textContent = Math.round(fps) + ' FPS';
  if (APP.set.quality !== 'auto' || document.hidden || G.time < 1) return;
  APP.slow = fps < 47 ? APP.slow + 1 : 0;
  APP.fast = fps > 57 ? APP.fast + 1 : 0;
  const change = APP.slow >= 2 ? (fps < 26 ? -.2 : -.1) : APP.fast >= 6 ? .05 : 0;
  const scale = clamp(Math.round((APP.scale + change)*100)/100, .6, 1);
  if (scale !== APP.scale) { APP.scale = scale; APP.slow = APP.fast = 0; resize(); }
}
function frame(now) {
  requestAnimationFrame(frame);
  let dt = clamp((now - APP.last) / 1000, .001, .075); APP.last = now;
  if (APP.state !== 'game' || (G.paused && !NET.inMatch) || !$('#end').hidden) {
    APP.timeBase = 0;
    return;
  }
  APP.frameN++;
  if(G.slowMoment>0&&!NET.inMatch&&!G.over){
    G.slowMoment-=dt;
    dt*=.36;
  }
  if (NET.role === 'guest' && NET.inMatch) guestStep(dt);
  else stepGame(dt);
  if(G.king)kingVisuals(dt);
  G.renderer.render(G.scene, G.camera);
  samplePerformance(now);
}
function resize() {
  const w = Math.max(320, innerWidth), h = Math.max(240, innerHeight);
  const limit = APP.set.quality === 'high' ? 3840 : 2240;
  const pr = Math.min(devicePixelRatio || 1, 1.5, limit / w, limit * .625 / h) * APP.scale;
  // Hysteresis keeps an adaptive render size near the boundary from
  // allocating a fresh shadow target every time it crosses the threshold.
  const shadow = W.sun.shadow;
  const budget = APP.scale < .81 ? 1024 : APP.scale > .94 ? 2048 : shadow.mapSize.x;
  if (shadow.mapSize.x !== budget) {
    shadow.map?.dispose();
    shadow.map = null;
    shadow.mapSize.set(budget,budget);
    shadow.needsUpdate = true;
  }
  W.rain.geometry.setDrawRange(0, APP.scale < .81 ? 1800 : Infinity);
  const r=G.renderer;
  r.setPixelRatio(pr); r.setSize(w, h, false);
  G.camera.aspect = w/h; G.camera.updateProjectionMatrix();
  const o = HUD.el.overlay;
  if(o.width!==w || o.height!==h) {o.width=w; o.height=h;}
  FX.sparks.mat.uniforms.uScale.value = FX.smoke.mat.uniforms.uScale.value = h * pr * .95;
}
function start() {
  loadSettings();
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas: $('#view'), antialias: true, powerPreference: 'high-performance' }); }
  catch (e) { $('#boot').innerHTML = '<b>No WebGL, no rumble.</b><span>This browser would not start 3D graphics. Try a desktop browser with hardware acceleration switched on.</span>'; return; }
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  G.renderer = renderer; G.scene = new THREE.Scene(); G.camera = new THREE.PerspectiveCamera(58, 1, 0.2, 1400);
  buildWorld(G.scene);
  FX.smoke = new PPool(G.scene, 900, false); FX.sparks = new PPool(G.scene, 1800, true);
  netWrapFx();
  hudInit(); bindInput(); buildMenu(); bindMenu(); bindLobby(); applySettings();
  window.addEventListener('resize', resize);
  G.zones = W.zones.map((z) => ({ i: z.i, x: z.x, z: z.z, r: z.r, owner: -1, prog: 0, p0: 0, p1: 0, delta: 0 }));
  APP.state = 'menu'; APP.last = performance.now();
  const b = $('#boot'); if (b) b.remove();
  show('#menu', true);
  requestAnimationFrame(frame);
}
function bootWhenFontsReady() {
  const go = () => { if (APP.state === 'boot') { APP.state = 'starting'; start(); } };
  const fonts = ['34px Anton','34px "League Gothic"', '34px "Alfa Slab One"', '20px "Permanent Marker"', '600 16px "Barlow Condensed"'];
  Promise.allSettled(fonts.map(f => document.fonts.load(f))).then(go);
  setTimeout(go, 1300);
}
window.__rr = { G, APP, CAM, IN, W, HUD, startMatch, stepGame, endMatch, toMenu, castAbility, spawnTower, setBuild };
bootWhenFontsReady();
