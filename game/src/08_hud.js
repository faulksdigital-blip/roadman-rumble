// ============================================================================
// 08 HUD: DOM widgets, world-space overlay (health bars, banter), minimap
// ============================================================================
const HUD = { el: {}, bannerT: 0, hintT: 0, hurtK: 0, hitT: 0, feed: [], v: new THREE.Vector3(), last: {}, mapBase: null, slow: 0 };

function hudInit() {
  const ids = ['hud', 'hq0n', 'hq0b', 'hq1n', 'hq1b', 'hq0s', 'hq1s', 'plates', 'clock', 'banner', 'feed', 'minimap', 'money', 'income', 'vname', 'vcode', 'hpb', 'hpt', 'abQ', 'abE', 'abF', 'ammo', 'build', 'cross', 'hit', 'hint', 'dead', 'overlay', 'fx-hurt', 'fx-vape', 'towers'];
  for (const id of ids) HUD.el[id] = document.getElementById(id);
  HUD.ovx = HUD.el.overlay.getContext('2d'); HUD.mmx = HUD.el.minimap.getContext('2d');
  HUD.el.build.innerHTML = TOWERS.map((t, i) => '<div class="bd" data-id="' + t.id + '"><kbd>' + (i + 1) + '</kbd><span class="bn">' + t.name + '</span><b>' + quid(t.cost) + '</b></div>').join('');
  HUD.bds = $$('#build .bd');
  HUD.plates = [];
}
function setText(key, el, text) { if (HUD.last[key] !== text) { HUD.last[key] = text; el.textContent = text; } }
function setStyle(key, el, prop, val) { if (HUD.last[key] !== val) { HUD.last[key] = val; el.style.setProperty(prop, val); } }

// called once per match
function hudSetup() {
  const E = HUD.el, g0 = gangOf(MT), g1 = gangOf(1 - MT), u = G.player, d = u.def;
  HUD.last = {};
  E.hq0n.textContent = g0.hq; E.hq1n.textContent = g1.hq;
  E.hq0b.style.background = g0.css; E.hq1b.style.background = g1.css;
  E.plates.innerHTML = ZONE_NAMES.map((n, i) => '<li class="plate"><span class="pk">' + 'ABC'[i] + '</span><span class="pn">' + n + '</span><span class="pc"></span><div class="pb"><i></i></div></li>').join('');
  HUD.plates = $$('#plates .plate'); // zone 0 (yours) on the left, zone 2 (theirs) on the right
  E.vname.textContent = NET.inMatch ? u.name : d.name; E.vcode.textContent = g0.code;
  E.hpb.style.background = g0.css;
  const fill = (el, key, a) => { el.querySelector('kbd').textContent = key; el.querySelector('.an').textContent = a.name; };
  fill(E.abQ, 'Q', d.q); fill(E.abE, 'E', d.e); fill(E.abF, 'F', d.ult);
  E.abF.style.setProperty('--c', g0.css);
  E.feed.innerHTML = ''; HUD.feed = [];
  E.dead.hidden = true; E.banner.classList.remove('show'); E.hint.classList.remove('show');
  document.documentElement.style.setProperty('--mine', g0.css); document.documentElement.style.setProperty('--theirs', g1.css);
  // minimap backdrop
  const mw = E.minimap.width, mh = E.minimap.height, c = mkCanvas(mw, mh), x = c.getContext('2d');
  x.fillStyle = '#15171b'; x.fillRect(0, 0, mw, mh);
  x.fillStyle = '#2a2d33'; x.fillRect(mapX(-6), 0, mapX(6) - mapX(-6), mh); x.fillRect(0, mapZ(-6), mw, mapZ(6) - mapZ(-6));
  x.fillStyle = '#4a4f58';
  for (const k of W.colliders) if (k.h > 3 && !k.ghost) x.fillRect(mapX(k.minX), mapZ(k.minZ), mapX(k.maxX) - mapX(k.minX), mapZ(k.maxZ) - mapZ(k.minZ));
  HUD.mapBase = c;
}
const mapX = (x) => (x + 57) / 114 * 140;
const mapZ = (z) => (z + 125) / 250 * 300;

function hudBanner(title, sub, color = '#fff', dur = 3) {
  const b = HUD.el.banner; if (!b) return;
  b.children[0].textContent = title; b.children[1].textContent = sub || ''; b.style.setProperty('--c', color);
  b.classList.remove('show'); void b.offsetWidth; b.classList.add('show'); HUD.bannerT = dur;
}
function hudHint(text, dur = 3) { const h = HUD.el.hint; if (!h) return; h.textContent = text; h.classList.add('show'); HUD.hintT = dur; }
function hudFeed(html) {
  const li = document.createElement('li'); li.innerHTML = html; HUD.el.feed.appendChild(li);
  HUD.feed.push({ li, t: 7 }); if (HUD.feed.length > 5) { const o = HUD.feed.shift(); o.li.remove(); }
}
function hudHitmarker(kill) { const h = HUD.el.hit; h.className = kill ? 'kill' : 'on'; HUD.hitT = kill ? 0.45 : 0.12; }
function hudHurt(amt) { HUD.hurtK = Math.min(1, HUD.hurtK + amt / 90); }
function hudDead(show, killer) {
  const d = HUD.el.dead; d.hidden = !show;
  if (show) { d.children[0].textContent = pick(BANTER.death); HUD.killer = killer || 'the street'; }
}

function hudUpdate(dt) {
  const E = HUD.el, u = G.player, d = u.def, w = d.weapon;
  if (HUD.bannerT > 0) { HUD.bannerT -= dt; if (HUD.bannerT <= 0) E.banner.classList.remove('show'); }
  if (HUD.hintT > 0) { HUD.hintT -= dt; if (HUD.hintT <= 0) E.hint.classList.remove('show'); }
  if (HUD.hitT > 0) { HUD.hitT -= dt; if (HUD.hitT <= 0) E.hit.className = ''; }
  for (let i = HUD.feed.length - 1; i >= 0; i--) { const f = HUD.feed[i]; f.t -= dt; if (f.t <= 0) { f.li.remove(); HUD.feed.splice(i, 1); } }
  HUD.hurtK = Math.max(0, HUD.hurtK - dt * 1.6);
  const low = u.alive && u.hp < u.maxHp * 0.3 ? 0.35 + 0.15 * Math.sin(G.time * 6) : 0;
  E['fx-hurt'].style.opacity = Math.max(HUD.hurtK, low).toFixed(2);
  E['fx-vape'].style.opacity = (u.alive && u.blindT > 0 ? Math.min(1, u.blindT * 2) * 0.85 : 0).toFixed(2);
  // vitals
  setStyle('hp', E.hpb, 'width', (100 * clamp(u.hp / u.maxHp, 0, 1)).toFixed(1) + '%');
  setText('hpt', E.hpt, Math.ceil(Math.max(0, u.hp)) + ' / ' + u.maxHp);
  setText('money', E.money, quid(G.money[MT]));
  setText('inc', E.income, '+' + (+G.income[MT]).toFixed(1) + '/s');
  const m = Math.floor(G.time / 60), s = Math.floor(G.time % 60);
  setText('clock', E.clock, (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s);
  for (let s = 0; s < 2; s++) {
    const t = s === 0 ? MT : 1 - MT, hq = G.hq[t], bar = s === 0 ? E.hq0b : E.hq1b;
    setStyle('hq' + t, bar, 'width', (100 * clamp(hq.hp / hq.maxHp, 0, 1)).toFixed(1) + '%');
    const open = hqVulnerable(t), bl = G.bleed[t], box = bar.parentNode.parentNode;
    const st = (open ? 'Shutters up' : 'Shutters down') + (bl ? ' \u00b7 bleeding \u2212' + bl + '/s' : '');
    setText('hqs' + t, s === 0 ? E.hq0s : E.hq1s, st);
    const cls = (open ? 'open ' : '') + (bl ? 'bleed' : '');
    if (HUD.last['hqc' + t] !== cls) { HUD.last['hqc' + t] = cls; box.classList.toggle('open', open); box.classList.toggle('bleed', !!bl); }
  }
  for (const z of G.zones) {
    const p = HUD.plates[z.i]; if (!p) continue;
    const own = z.owner < 0 ? '' : gangOf(z.owner).code, col = z.owner < 0 ? '#8a8f98' : gangOf(z.owner).css;
    setText('pc' + z.i, p.children[2], own || 'TO LET');
    setStyle('pcol' + z.i, p, '--c', col);
    const bar = p.children[3].firstChild;
    setStyle('pw' + z.i, bar, 'width', (Math.abs(z.prog) * 100).toFixed(0) + '%');
    setStyle('pbc' + z.i, bar, 'background', z.prog >= 0 ? gangOf(0).css : gangOf(1).css);
    const st = z.delta !== 0 ? (z.delta > 0 ? 'push0' : 'push1') : (z.p0 > 0 && z.p1 > 0 ? 'fight' : '') + (G.obj[MT] === z.i ? ' goal' : '');
    if (HUD.last['pst' + z.i] !== st) { HUD.last['pst' + z.i] = st; p.className = 'plate ' + st; }
  }
  // abilities
  const cd = (el, key, left, total, ready) => {
    setStyle(key + 'h', el.querySelector('.cd'), 'height', (100 * clamp(left / total, 0, 1)).toFixed(0) + '%');
    setText(key + 't', el.querySelector('em'), left > 0 ? (left < 10 ? left.toFixed(1) : String(Math.ceil(left))) : '');
    if (HUD.last[key + 'r'] !== ready) { HUD.last[key + 'r'] = ready; el.classList.toggle('ready', ready); }
  };
  cd(E.abQ, 'q', Math.max(0, u.cdQ), d.q.cd, u.cdQ <= 0); cd(E.abE, 'e', Math.max(0, u.cdE), d.e.cd, u.cdE <= 0);
  setStyle('uh', E.abF.querySelector('.cd'), 'height', (100 - u.ult).toFixed(0) + '%');
  setText('ut', E.abF.querySelector('em'), u.ult >= 100 ? '' : Math.floor(u.ult) + '%');
  if (HUD.last.ur !== (u.ult >= 100)) { HUD.last.ur = u.ult >= 100; E.abF.classList.toggle('ready', u.ult >= 100); }
  setText('ammo', E.ammo.children[0], w.mag ? (u.reloadT > 0 ? '…' : String(u.ammo)) : '∞');
  setText('ammon', E.ammo.children[1], u.reloadT > 0 ? 'reloading' : w.name);
  // build bar
  const n = towerCount(MT);
  setText('tw', E.towers, n + ' / ' + MAX_TOWERS + ' defences');
  HUD.bds.forEach((b, i) => {
    const t = TOWERS[i], st = (IN.build === t.id ? 'sel ' : '') + (G.money[MT] < t.cost || n >= MAX_TOWERS ? 'poor' : '');
    if (HUD.last['bd' + i] !== st) { HUD.last['bd' + i] = st; b.className = 'bd ' + st; }
  });
  const cc = CAM.aimUnit ? 'hot' : '';
  if (HUD.last.cross !== cc + IN.build) { HUD.last.cross = cc + IN.build; E.cross.className = cc + (IN.build ? ' build' : ''); }
  if (!u.alive) setText('deadt', E.dead.children[1], 'Merked by ' + HUD.killer + '. Back on road in ' + Math.max(1, Math.ceil(u.respawnT)) + '…');
}

// ---- overlay canvas: everything pinned to things in the world
function toScreen(x, y, z, w, h) {
  const v = HUD.v.set(x, y, z).project(G.camera);
  if (v.z > 1 || v.z < -1) return null;
  return [(v.x * 0.5 + 0.5) * w, (-v.y * 0.5 + 0.5) * h];
}
function drawOverlay(dt) {
  const c = HUD.el.overlay, x = HUD.ovx, w = c.width, h = c.height, u = G.player, sc = h / 900;
  x.clearRect(0, 0, w, h);
  if (!G.running) return;
  x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
  for (const e of G.units) {
    if (!e.alive || e.kind === 'hq') continue;
    const dist = hyp(e.x - CAM.pos.x, e.z - CAM.pos.z); if (dist > 75) continue;
    const foe = e.team !== u.team;
    if (foe && e.kind === 'hero' && e.buffs.stealthT > 0 && dist > 9) continue;
    const p = toScreen(e.x, e.y + e.h + 0.35, e.z, w, h); if (!p) continue;
    const k = clamp(16 / dist, 0.45, 1.15) * sc, col = gangOf(e.team).css;
    if (e !== u) {
      const hurt = e.hp < e.maxHp - 0.5;
      if (e.kind !== 'minion' || hurt || dist < 26) {
        const bw = (e.kind === 'hero' ? 78 : e.kind === 'tower' ? 60 : e.big ? 50 : 34) * k, bh = (e.kind === 'hero' ? 9 : 6) * k, bx = p[0] - bw / 2, by = p[1] - bh;
        x.fillStyle = 'rgba(10,10,12,0.75)'; x.fillRect(bx - 1.5, by - 1.5, bw + 3, bh + 3);
        x.fillStyle = col; x.fillRect(bx, by, bw * clamp(e.hp / e.maxHp, 0, 1), bh);
        if (e.kind === 'hero') {
          x.font = Math.round(17 * k) + 'px ' + FONT_D; x.lineWidth = 3 * k; x.strokeStyle = 'rgba(0,0,0,0.85)'; x.strokeText(e.name.toUpperCase(), p[0], by - 11 * k);
          x.fillStyle = foe ? '#ffffff' : col; x.fillText(e.name.toUpperCase(), p[0], by - 11 * k);
          if (foe) { x.fillStyle = '#ff4d3d'; x.beginPath(); x.moveTo(p[0] - 6 * k, by - 28 * k); x.lineTo(p[0] + 6 * k, by - 28 * k); x.lineTo(p[0], by - 20 * k); x.fill(); }
        }
        if (e.stunT > 0) { x.font = Math.round(13 * k) + 'px ' + FONT_D; x.fillStyle = '#ffe14d'; x.fillText('STUNNED', p[0], by + bh + 9 * k); }
      }
    }
    if (e.barkT > 0 && dist < 45) {
      const a = Math.min(1, e.barkT * 2), fs = Math.round((e.kind === 'hero' ? 21 : 15) * Math.max(0.7, k));
      x.globalAlpha = a; x.font = fs + 'px ' + FONT_M; x.lineWidth = 4; x.strokeStyle = 'rgba(0,0,0,0.9)';
      const ty = p[1] - (e === u ? 14 : e.kind === 'hero' ? 46 : 20) * k;
      x.strokeText(e.barkText, p[0], ty); x.fillStyle = '#fffbe6'; x.fillText(e.barkText, p[0], ty); x.globalAlpha = 1;
    }
  }
  // floating numbers and quips
  for (let i = G.texts.length - 1; i >= 0; i--) {
    const t = G.texts[i]; t.t += dt; if (t.t >= t.life) { G.texts.splice(i, 1); continue; }
    const p = toScreen(t.x, t.y + t.t * 1.6, t.z, w, h); if (!p) continue;
    const k = t.t / t.life; x.globalAlpha = k < 0.7 ? 1 : (1 - k) / 0.3;
    x.font = Math.round(t.size * sc * (1 + Math.max(0, 0.15 - t.t) * 3)) + 'px ' + FONT_D; x.lineWidth = 3.5; x.strokeStyle = 'rgba(0,0,0,0.85)';
    x.strokeText(t.text, p[0], p[1]); x.fillStyle = t.color; x.fillText(t.text, p[0], p[1]);
  }
  x.globalAlpha = 1;
  // where to go next
  const o = G.obj[MT]; let ox = 0, oz, label, sub;
  if (o === 'hq') { oz = sideOf(1 - MT) * (W.hqFrontZ - 2); label = '!'; sub = 'SMASH THEIR ' + gangOf(1 - MT).hqShort.toUpperCase(); }
  else { oz = G.zones[o].z; label = 'ABC'[o]; sub = G.zones[o].owner === 1 - MT || G.zones[o].prog * sideOf(MT) < 0 ? 'TAKE ' : 'CLAIM '; sub += ZONE_NAMES[o].toUpperCase(); }
  const dist = hyp(ox - u.x, oz - u.z);
  if (u.alive && dist > 15) {
    const v = HUD.v.set(ox, 7, oz).project(G.camera); let sx = (v.x * 0.5 + 0.5) * w, sy = (-v.y * 0.5 + 0.5) * h;
    if (v.z > 1) { sx = w - sx; sy = h - 60; }
    sx = clamp(sx, 70, w - 70); sy = clamp(sy, 150 * sc, h - 190 * sc);
    const r = 17 * sc;
    x.save(); x.translate(sx, sy); x.rotate(Math.PI / 4); x.fillStyle = 'rgba(12,12,14,0.8)'; x.fillRect(-r, -r, r * 2, r * 2); x.strokeStyle = gangOf(MT).css; x.lineWidth = 3; x.strokeRect(-r, -r, r * 2, r * 2); x.restore();
    x.fillStyle = '#fff'; x.font = Math.round(24 * sc) + 'px ' + FONT_D; x.fillText(label, sx, sy + 1);
    x.font = Math.round(15 * sc) + 'px ' + FONT_D; x.lineWidth = 3; x.strokeStyle = 'rgba(0,0,0,0.85)';
    const tx = sub + '  ' + Math.round(dist) + 'M'; x.strokeText(tx, sx, sy + r * 2.1); x.fillStyle = '#fff'; x.fillText(tx, sx, sy + r * 2.1);
  }
  if (u.alive) for (const z of G.zones) {
    if (hyp(u.x - z.x, u.z - z.z) > z.r) continue;
    const nm = ZONE_NAMES[z.i].toUpperCase(), pct = Math.round(Math.abs(z.prog) * 100); let msg = '', col = '#ffffff';
    const sg = sideOf(MT), myP = MT === 0 ? z.p0 : z.p1, thP = MT === 0 ? z.p1 : z.p0, myD = z.delta * sg, pre = z.i - sg;
    if (z.locked && myP > thP && ZONE_NAMES[pre]) msg = 'LOCKED. TAKE ' + ZONE_NAMES[pre].toUpperCase() + ' FIRST';
    else if (z.p0 > 0 && z.p1 > 0 && z.delta === 0) { msg = 'CONTESTED. CLEAR THEM OUT'; col = '#ffd447'; }
    else if (myD > 0) msg = (z.prog * sg < 0 ? 'KICKING THEM OUT OF ' : z.owner === MT ? 'SECURING ' : 'TAKING ') + nm + '  ' + pct + '%';
    else if (myD < 0) { msg = 'LOSING ' + nm + '  ' + pct + '%'; col = '#ff6a5a'; }
    if (!msg) break;
    const bw = 300 * sc, bh = 9 * sc, bx = w / 2 - bw / 2, by = 60 + 118 * sc;
    x.font = Math.round(21 * sc) + 'px ' + FONT_D; x.lineWidth = 3.5; x.strokeStyle = 'rgba(0,0,0,0.9)'; x.strokeText(msg, w / 2, by - 15 * sc); x.fillStyle = col; x.fillText(msg, w / 2, by - 15 * sc);
    x.fillStyle = 'rgba(10,10,12,0.8)'; x.fillRect(bx - 2, by - 2, bw + 4, bh + 4);
    x.fillStyle = z.prog >= 0 ? gangOf(0).css : gangOf(1).css; x.fillRect(bx, by, bw * Math.abs(z.prog), bh);
    break;
  }
  if (IN.build && IN.ghost.visible) {
    const p = toScreen(IN.bx, 3.2, IN.bz, w, h), td = TOWER_BY_ID[IN.build];
    if (p) { x.font = Math.round(18 * sc) + 'px ' + FONT_D; x.lineWidth = 3.5; x.strokeStyle = 'rgba(0,0,0,0.9)'; const t = IN.bOk ? td.name.toUpperCase() + '  ' + quid(td.cost) + '  ·  CLICK TO PLACE' : IN.bWhy.toUpperCase(); x.strokeText(t, p[0], p[1]); x.fillStyle = IN.bOk ? '#9cff57' : '#ff6a5a'; x.fillText(t, p[0], p[1]); }
  }
}

function drawMinimap() {
  const x = HUD.mmx, u = G.player; if (!HUD.mapBase) return;
  x.drawImage(HUD.mapBase, 0, 0);
  for (const z of G.zones) {
    const cx = mapX(z.x), cy = mapZ(z.z), r = z.r * 1.2;
    x.fillStyle = z.owner < 0 ? 'rgba(255,255,255,0.12)' : gangOf(z.owner).css + '55'; x.beginPath(); x.arc(cx, cy, r, 0, TAU); x.fill();
    x.strokeStyle = z.owner < 0 ? '#c9c9c9' : gangOf(z.owner).css; x.lineWidth = 1.5; x.stroke();
    if (Math.abs(z.prog) < 1 && z.prog !== 0) { x.strokeStyle = z.prog > 0 ? gangOf(0).css : gangOf(1).css; x.lineWidth = 3; x.beginPath(); x.arc(cx, cy, r - 3, -Math.PI / 2, -Math.PI / 2 + TAU * Math.abs(z.prog)); x.stroke(); }
  }
  for (let t = 0; t < 2; t++) { x.fillStyle = gangOf(t).css; x.fillRect(mapX(-14), mapZ(sideOf(t) * 115.5) - 7, mapX(14) - mapX(-14), 14); }
  for (const e of G.units) {
    if (!e.alive || e.kind === 'hq' || e === u) continue;
    if (e.kind === 'hero' && e.team !== u.team && e.buffs.stealthT > 0) continue;
    const px = mapX(e.x), py = mapZ(e.z); x.fillStyle = gangOf(e.team).css;
    if (e.kind === 'tower') { x.fillRect(px - 2.5, py - 2.5, 5, 5); x.strokeStyle = '#000'; x.lineWidth = 1; x.strokeRect(px - 2.5, py - 2.5, 5, 5); }
    else if (e.kind === 'hero') { x.beginPath(); x.arc(px, py, 4, 0, TAU); x.fill(); x.strokeStyle = '#fff'; x.lineWidth = 1.2; x.stroke(); }
    else { x.beginPath(); x.arc(px, py, e.big ? 2.4 : 1.6, 0, TAU); x.fill(); }
  }
  for (const v of G.vehicles) { x.fillStyle = '#ff3b30'; x.fillRect(mapX(v.x) - 4, mapZ(v.z) - 2, 8, 4); }
  if (u.alive) {
    x.save(); x.translate(mapX(u.x), mapZ(u.z)); x.rotate(-CAM.yaw + Math.PI);
    x.fillStyle = 'rgba(255,255,255,0.14)'; x.beginPath(); x.moveTo(0, 0); x.lineTo(-16, -30); x.lineTo(16, -30); x.fill();
    x.fillStyle = '#fff'; x.strokeStyle = '#000'; x.lineWidth = 1.5; x.beginPath(); x.moveTo(0, -7); x.lineTo(5, 5); x.lineTo(0, 2.5); x.lineTo(-5, 5); x.closePath(); x.fill(); x.stroke();
    x.restore();
  }
}
