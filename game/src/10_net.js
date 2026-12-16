// ============================================================================
// 10 NET: online play with mates.
// One player hosts: their browser runs the real match. Everyone else is a guest:
// they move their own fighter locally, send inputs, and draw what the host sends.
// The server (server.js) only relays messages between people in the same room.
// ============================================================================
const NET = {
  role: null, inMatch: false, ws: null, pid: 0, room: '', name: '',
  players: [], cfg: { king:true, mode:'ends', gangs: ['mandem', 'firm'], diff: 'proper' }, myTeam: 0, myHero: 'pullup',
  ev: [], sendT: 0, inT: 0, myUid: 0, proxies: new Map(), projs: new Map(), haz: new Map(), veh: new Map(),
  cnt: { q: 0, e: 0, f: 0, r: 0, t: 0, d: 0, angle: 0 }, fire: false, lastSnapAt: 0, roster: [],
};
const RAW = {};
const r2 = (v) => (typeof v === 'number' ? Math.round(v * 100) / 100 : v);
const r1 = (v) => Math.round(v * 10) / 10;
const myUid = () => (NET.role === 'guest' ? NET.myUid : (G.player ? G.player.id : 0));
const netLive = () => NET.inMatch && NET.role === 'host';

// ---------------------------------------------------------------- effects that the host mirrors to guests
function netWrapFx() {
  const wrap = (fn, code) => function (...a) { fn(...a); if (netLive()) NET.ev.push([code, ...a.map(r2)]); };
  RAW.floatText = floatText; RAW.sfxAt = sfxAt;
  fxBurst = wrap(fxBurst, 'fb'); fxSmoke = wrap(fxSmoke, 'fs'); fxRing = wrap(fxRing, 'fr'); fxBlob = wrap(fxBlob, 'fo');
  sfxAt = wrap(sfxAt, 'sx'); floatText = wrap(floatText, 'ft'); shakeAt = wrap(shakeAt, 'sh');
  const rawBark = bark; RAW.bark = rawBark;
  bark = function (u, text) { rawBark(u, text); if (netLive() && u) NET.ev.push(['bk', u.id, text]); };
}
const FX_CODES = { fb: () => fxBurst, fs: () => fxSmoke, fr: () => fxRing, fo: () => fxBlob, sx: () => sfxAt, ft: () => floatText, sh: () => shakeAt };

// a thing that happens in the match that each player sees from their own side
function viewEv(type, ...a) { applyView(type, a); if (netLive()) NET.ev.push(['v', type, ...a]); }
function ntag(uid, name, team) {
  const col = team >= 0 && G.gangs[team] ? gangOf(team).css : '#fff';
  return '<b style="color:' + col + '">' + (uid && uid === myUid() ? 'You' : (name ? escapeHtml(name) : '<i>The street</i>')) + '</b>';
}
function applyView(type, a) {
  const me = myUid(), mine = gangOf(MT), theirs = gangOf(1 - MT);
  switch (type) {
    case 'blink': if(a[0]===me){ CAM.yaw=a[1]; CAM.pitch=-.04; } break;
    case 'streetHit': streetHit(...a); break;
    case 'route': streetCall(...a); break;
    case 'radio': case 'fizz': sideGoalEffect(type,...a); break;
    case 'lead': sfx(a[0]===MT?'bell':'nope',.34); break;
    case 'point': if(a[0]===MT)sfx('coin', a[1]%5===0?.36:.1); break;
    case 'hint': if (a[0] === me) hudHint(a[1]); break;
    case 'dmg': if (a[0] === me) { hudHitmarker(false); RAW.floatText(a[1], a[2], a[3], String(a[4]), a[5] ? '#ffd447' : '#ffffff', a[5] ? 20 : 15, 0.7); } break;
    case 'hurt': if (a[0] === me) { if (Number.isFinite(a[2])) { G.hurtDir=a[2]; G.hurtAt=G.time; } hudHurt(a[1]); G.shake = Math.min(1, G.shake + a[1] / 120); sfx('hurt', clamp(a[1] / 60, 0.3, 1)); } break;
    case 'bounty': if (a[0] === me) RAW.floatText(a[1], a[2], a[3], '+' + quid(a[4]), '#9cff57', 17, 1.1); break;
    case 'hqwarn': if (a[0] === MT) { hudBanner('THEY’RE AT YOUR ' + mine.hqShort.toUpperCase(), 'Sort it out.', '#ff5a4d'); sfx('lost'); } break;
    case 'towerdead': hudFeed(ntag(a[0], a[1], a[2]) + ' flattened ' + (a[4] === MT ? 'your ' : 'their ') + '<b>' + a[3] + '</b>'); break;
    case 'kill': {
      const [kid, kname, kteam, khero, vid, vname, vteam, verb, streak] = a;
      if(G.king) {
        const victim=G.heroes.find(h=>h.id===vid), source=G.heroes.find(h=>h.id===kid);
        if(victim)kingKO(victim,source,streak);
        if(source?.def.id==='doris') say("Someone's nan just folded another one!");
        else if(source===G.player) {
          const lines={
            mealdeal:'Extra hot. No refund.',
            pullup:'That mixtape finally did some damage.',
            arry:'Straight into the top bins!',
            dazza:'Now you see him. Now you need a new tracksuit.',
            shazza:'That pram has right of way.'
          };
          say(pick([lines[source.def.id]||'Mind the kerb!', 'Send them the bus fare.', 'That was personal.']));
        }
      }
      hudFeed(ntag(kid, kname, kteam) + ' ' + verb + ' ' + ntag(vid, vname, vteam));
      if (kid === me && khero && kid !== vid) {
        hudHitmarker(true); sfx('merk');
        if (streak === 3) { hudBanner('ON A MAD ONE', '3 merks without dying', '#ffd447'); say('On a mad one.'); }
        else if (streak === 5) { hudBanner('ABSOLUTE MENACE', '5 merks. Someone call their mums.', '#ffd447'); say('Absolute menace.'); }
      }
      if (vid === me) { hudDead(true, kid === me ? 'yourself, somehow' : (kname || 'the street')); say(pick(['You got merked.', 'Oh dear.', 'Embarrassing.'])); }
      break;
    }
    case 'zf': {
      const [i, owner, prev] = a, name = ZONE_NAMES[i].toUpperCase();
      if (owner < 0) { hudBanner(name + ' IS UP FOR GRABS', prev === MT ? 'They’re taking liberties.' : 'Their banner’s down. Finish it.', '#ffffff'); sfx(prev === MT ? 'lost' : 'bell'); break; }
      const g = gangOf(owner);
      if (owner === MT) { hudBanner(name + ' IS NOW ' + g.code, '+£100. The block is yours.', g.css); sfx('capture'); say(ZONE_NAMES[i] + ' captured.'); }
      else { hudBanner(g.code + ' HAVE TAKEN ' + name, 'Liberties. Absolute liberties.', '#ff5a4d'); sfx('lost'); say('They have taken ' + ZONE_NAMES[i] + '.'); }
      const doorstep = (t) => (t === 0 ? 2 : 0); // the block on the doorstep of team t's opponent
      if (owner === MT && i === doorstep(MT)) after(2.6, () => hudBanner('THEIR SHUTTERS ARE UP', 'Go and smash up the ' + theirs.hqShort + '.', mine.css));
      if (owner !== MT && i === doorstep(1 - MT)) after(2.6, () => hudBanner('YOUR SHUTTERS ARE UP', 'They can hit your ' + mine.hqShort + ' now. Take the block back.', '#ff5a4d'));
      break;
    }
    case 'wave':
      if (a[0] > 1) hudFeed('<i>Wave ' + a[0] + ': ' + pick(BANTER.wave).toLowerCase() + '.</i>');
      if (a[0] % 3 === 0) hudBanner('WAVE ' + a[0], 'A ' + theirs.big + ' is coming down the road', '#ffffff', 2);
      break;
    case 'bleed':
      if (a[0] === MT) hudFeed('<i>You hold more blocks. Their ' + theirs.hqShort + ' is losing custom.</i>');
      else { hudFeed('<i>They hold more blocks. Your ' + mine.hqShort + ' is losing custom.</i>'); hudHint('They hold more blocks than you, so your ' + mine.hqShort + ' is bleeding custom. Take one back.', 6); }
      break;
    case 'banner': hudBanner(a[0], a[1], a[2], a[3]); if (a[4]) sfx(a[4]); if (a[5]) say(a[5]); break;
    case 'ult': if (a[1] !== MT && G.player && G.player.alive && hyp(a[4] - G.player.x, a[5] - G.player.z) < 45) hudBanner(String(a[2]).toUpperCase() + ': ' + String(a[3]).toUpperCase(), 'Might want to move.', '#ff5a4d', 1.6); break;
    case 'snd': if (a[0] === me) sfx(a[1]); break;
    case 'wob': if (a[0] === me) CAM.wobble = 5.5; break;
    case 'end': endMatch(a[0]); break;
  }
}
function applyEvent(e) {
  const c = e[0];
  if (c === 'v') { applyView(e[1], e.slice(2)); return; }
  if (c === 'bk') { const u = NET.proxies.get(e[1]); if (u) RAW.bark(u, e[2]); return; }
  const f = FX_CODES[c]; if (f) { try { f()(...e.slice(1)); } catch (err) { /* a bad effect is not worth a crash */ } }
}

// ---------------------------------------------------------------- connection
function netUrl() { return (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws'; }
function netStatus(t) { const el = $('#mp-status'); if (el) el.textContent = t; }
function netConnect(first) {
  if (NET.ws) { try { NET.ws.close(); } catch (e) { /* ignore */ } }
  if (!/^https?:$/.test(location.protocol)) { netStatus('Online play only works on the hosted version of the game.'); return; }
  netStatus('Connecting… (the server can take up to a minute to wake up)');
  let ws;
  try { ws = new WebSocket(netUrl()); } catch (e) { netStatus('Could not reach the game server. Online play only works on the hosted version.'); return; }
  NET.ws = ws;
  ws.onopen = () => { if(ws!==NET.ws)return; netStatus(''); ws.send(JSON.stringify(first)); };
  ws.onmessage = (m) => { if (ws !== NET.ws) return; let d; try { d = JSON.parse(m.data); } catch (e) { return; } netOnServer(d); };
  ws.onerror = () => { if(ws!==NET.ws)return; netStatus('Could not reach the game server. Online play only works on the hosted version.'); };
  ws.onclose = () => {
    if (NET.ws !== ws) return;
    const was = NET.role; NET.ws = null; NET.role = null; NET.inMatch = false;
    if (was) { show('#lobby', false); toMenu(); menuPanel('mp'); netStatus('Disconnected from the room.'); }
  };
}
function netSend(o) { if (NET.ws && NET.ws.readyState === 1) NET.ws.send(JSON.stringify(o)); }
function toHost(d) { netSend({ t: 'to_host', d }); }
function toAll(d) { netSend({ t: 'to_all', d }); }
function toPeer(pid, d) { netSend({ t: 'to', pid, d }); }
function netLeave() {
  const ws = NET.ws; NET.ws = null; NET.role = null; NET.inMatch = false; NET.players = [];
  if (ws) { try { ws.close(); } catch (e) { /* ignore */ } }
  show('#lobby', false);
}

function netOnServer(d) {
  switch (d.t) {
    case 'created':
      NET.role = 'host'; NET.pid = d.pid; NET.room = d.code;
      NET.players = [{ pid: d.pid, name: NET.name, team: 0, hero: NET.myHero }];
      NET.myTeam = 0; NET.cfg.gangs = [APP.sel.gang, APP.sel.opp==='random'?Object.keys(GANGS).find(k=>k!==APP.sel.gang):APP.sel.opp]; NET.cfg.diff=APP.sel.diff; NET.cfg.king=true; NET.cfg.mode='ends'; showLobby(); hostBroadcastLobby(); break;
    case 'joined': NET.role = 'guest'; NET.players = []; NET.pid = d.pid; NET.room = d.code; showLobby();
      toHost({k:'style',hero:APP.sel.hero,look:equippedLook(APP.sel.hero)});break;
    case 'error': netStatus(d.msg); netLeave(); break;
    case 'closed': netLeave(); toMenu(); menuPanel('mp'); netStatus('The host left, so the room has closed.'); break;
    case 'peer_join': if (NET.role === 'host') hostPeerJoin(d.pid, d.name); break;
    case 'peer_leave': if (NET.role === 'host') hostPeerLeave(d.pid); break;
    case 'msg': if (NET.role === 'host') hostOnMsg(d.from, d.d); else guestOnMsg(d.d); break;
  }
}

// ---------------------------------------------------------------- lobby
const HERO_IDS = Object.keys(HEROES);
function showLobby() {
  show('#menu', false); show('#end', false); show('#pause', false); show('#hud', false); show('#lobby', true);
  if (APP.state === 'game') { clearMatch(); G.running = false; APP.state = 'menu'; }
  renderLobby();
}
function renderLobby() {
  const host = NET.role === 'host', c = NET.cfg, me = NET.players.find((p) => p.pid === NET.pid);
  if (me) { NET.myTeam = me.team; NET.myHero = me.hero; }
  const link = location.origin + location.pathname + '?room=' + NET.room;
  $('#lb-code').textContent = NET.room; $('#lb-link').textContent = link;
  for (let t = 0; t < 2; t++) {
    const g = GANGS[c.gangs[t]], box = $('#lb-t' + t);
    const size=c.king ? Math.max(3,...[0,1].map(t=>NET.players.filter(p=>p.team===t).length)) : 2;
    box.style.setProperty('--c', c.king ? (NET.myTeam===t?'#ddff35':'#ff534d') : g.css);
    box.querySelector('h3').textContent = c.king ? (NET.myTeam===t?'Your crew':'Rival crew') : 'Side ' + 'AB'[t] + ': ' + g.name;
    const ps = NET.players.filter((p) => p.team === t);
    box.querySelector('ul').innerHTML = ps.map((p) => '<li><b>' + escapeHtml(p.name) + '</b> as ' + HEROES[p.hero].name + (p.pid === NET.pid ? ' <em>(you)</em>' : '') + '</li>').join('') +
      (ps.length < size ? '<li class="bot">' + (size - ps.length) + ' bot' + (size-ps.length===1 ? '' : 's') + ' will fill in</li>' : '');
    box.querySelector('button').hidden = NET.myTeam === t || c.king && ps.length>=4;
  }
  $('#lb-heroes').innerHTML = HERO_IDS.map((id) => '<button type="button" class="chip' + (id === NET.myHero ? ' on' : '') + '" data-hero="' + id + '">' + HEROES[id].name + '</button>').join('');
  $('#lb-host').hidden = !host;
  if (host) {
    for (let t = 0; t < 2; t++) $('#lb-g' + t).innerHTML = '<span class="lbl">Side ' + 'AB'[t] + '</span>' + Object.values(GANGS).map((g) =>
      '<button type="button" class="chip' + (c.gangs[t] === g.id ? ' on' : '') + '" data-gang="' + t + ':' + g.id + '"' + (c.gangs[1 - t] === g.id ? ' disabled' : '') + '><i style="background:' + g.css + '"></i>' + g.code + '</button>').join('');
    $('#lb-diff').innerHTML = Object.values(DIFFS).map((d) => '<button type="button" class="chip' + (c.diff === d.id ? ' on' : '') + '" data-diff="' + d.id + '">' + d.name + '</button>').join('');
  }
  $('#lb-crews').hidden=!!c.king;
  const rules={ends:'Take the junction, then their shop', trolley:'Push it through their shutters',
    crown:'Deliver three crowns',king:'First to 30 points',war:'Shut down the rival shop'};
  $('#lb-rules').textContent = MODE_NAMES[c.mode]+' / '+rules[c.mode];
  for (const b of $$('#lb-mode button')) {
    const on = b.dataset.mode===c.mode;
    b.classList.toggle('on', on); b.setAttribute('aria-pressed', on);
  }
  $('#lb-start').hidden = !host;
  $('#lb-wait').textContent = host ? (NET.players.length < 2 ? 'Waiting for your mates to join. You can start on your own too.' : NET.players.length + ' of you in the room.')
    : (NET.matchOn ? 'A match is already going. You’ll be in the next one.' : 'Waiting for the host to start…');
}
function escapeHtml(s) { return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function bindLobby() {
  $('#mp-create').addEventListener('click', () => { auInit(); NET.name = mpName(); NET.myHero = APP.sel.hero; netConnect({ t: 'create', name: NET.name }); });
  $('#mp-join').addEventListener('click', () => {
    auInit(); NET.name = mpName(); const code = ($('#mp-code').value || '').trim().toUpperCase();
    if (!/^[A-Z]{4}$/.test(code)) { netStatus('Room codes are four letters.'); return; }
    netConnect({ t: 'join', code, name: NET.name });
  });
  $('#mp-code').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('#mp-join').click(); });
  $('#lobby').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b || b.disabled) return;
    sfx('click');
    if (b.id === 'lb-leave') { netLeave(); show('#menu', true); return; }
    if (b.id === 'lb-copy') { try { navigator.clipboard.writeText($('#lb-link').textContent).then(() => { b.textContent = 'Copied'; setTimeout(() => { b.textContent = 'Copy link'; }, 1500); }, () => {}); } catch (err) { /* no clipboard */ } return; }
    if (b.id === 'lb-start') { hostStart(); return; }
    let pick2 = null;
    if (b.dataset.team !== undefined) pick2 = { team: +b.dataset.team, hero: NET.myHero };
    if (b.dataset.hero) pick2 = { team: NET.myTeam, hero: b.dataset.hero };
    if (pick2) { pick2.look=equippedLook(pick2.hero); if (NET.role === 'host') { hostSetPick(NET.pid, pick2); } else { NET.myTeam = pick2.team; NET.myHero = pick2.hero; toHost({ k: 'pick', ...pick2 }); } return; }
    if (b.dataset.gang && NET.role === 'host') { const [t, g] = b.dataset.gang.split(':'); NET.cfg.gangs[+t] = g; hostBroadcastLobby(); return; }
    if (b.dataset.mode && NET.role === 'host') {
      NET.cfg.mode=b.dataset.mode; NET.cfg.king=b.dataset.mode!=='war';
      if(NET.cfg.king){
        for(const t of [0,1])for(const p of NET.players.filter(v=>v.team===t).slice(4))p.team=1-t;
      }
      hostBroadcastLobby(); }
    if (b.dataset.diff && NET.role === 'host') { NET.cfg.diff = b.dataset.diff; hostBroadcastLobby(); }
  });
  const q = new URLSearchParams(location.search).get('room');
  if (q) { $('#mp-code').value = q.toUpperCase().slice(0, 4); setTimeout(() => { try { $('#mp').scrollIntoView({ block: 'center' }); $('#mp-name').focus(); } catch (e) { /* ignore */ } }, 300); }
  try { const n = localStorage.getItem('rr-name'); if (n) $('#mp-name').value = n; } catch (e) { /* fine */ }
}
function mpName() {
  let n = ($('#mp-name').value || '').trim().slice(0, 16);
  if (!n) { n = pick(['Wasteman', 'Little Kev', 'Big Dave', 'Shaz', 'Tel', 'Bossman']) + ' ' + ((Math.random() * 90 + 10) | 0); $('#mp-name').value = n; }
  try { localStorage.setItem('rr-name', n); } catch (e) { /* fine */ }
  return n;
}

// ---------------------------------------------------------------- host side
function hostBroadcastLobby() { renderLobby(); toAll({ k: 'lobby', players: NET.players, cfg: NET.cfg, matchOn: NET.inMatch }); }
function hostPeerJoin(pid, name) {
  const n = [0, 1].map((t) => NET.players.filter((p) => p.team === t).length);
  NET.players.push({ pid, name: String(name || 'Mate').slice(0, 16), team: n[0] <= n[1] ? 0 : 1, hero: pick(HERO_IDS), late: NET.inMatch });
  hostBroadcastLobby();
  if (NET.inMatch) hudFeed('<i>' + escapeHtml(name) + ' is in the lobby for the next match.</i>');
}
function hostPeerLeave(pid) {
  const p = NET.players.find((x) => x.pid === pid);
  NET.players = NET.players.filter((x) => x.pid !== pid);
  if (NET.inMatch) {
    const u = G.heroes.find((h) => h.pid === pid);
    if (u) { u.remote = false; u.human = false; u.name = u.def.name; u.dmgBase = 0.75; }
    if (p) hudFeed('<i>' + escapeHtml(p.name) + ' left. A bot has taken over.</i>');
  }
  hostBroadcastLobby();
}
function hostSetPick(pid, d) {
  const p = NET.players.find((x) => x.pid === pid); if (!p) return;
  if ((d.team === 0 || d.team === 1) && (!NET.cfg.king || NET.players.filter(o=>o.team===d.team).length<4)) p.team = d.team;
  if(Array.isArray(d.look))p.look=d.look.slice(0,5).map(v=>Number.isSafeInteger(v)?v:0);
  if (Object.hasOwn(HEROES,d.hero)) p.hero = d.hero;
  hostBroadcastLobby();
}
function hostOnMsg(from, d) {
  if (!d) return;
  if(d.k==='style'){hostSetPick(from,{hero:d.hero,look:d.look});return;}
  if (d.k === 'pick') { if (!NET.inMatch) hostSetPick(from, d); return; }
  if (!NET.inMatch) return;
  const u = G.heroes.find((h) => h.pid === from && h.remote); if (!u) return;
  if (d.k === 'in' && Array.isArray(d.c) && d.c.length===6 && Number.isFinite(d.da) && d.c.every(Number.isFinite)
      && [d.x,d.y,d.z,d.vy,d.w,d.p,d.ax,d.ay,d.az].every(Number.isFinite)) u.netIn = d;
  else if (d.k === 'build') hostRemoteBuild(u, d);
}
function hostStart() {
  if (NET.role !== 'host') return;
  const c = NET.cfg;
  for (const p of NET.players) p.late = false;
  startMatch({ mode:c.mode, gangs: c.gangs, diff: c.diff, players: NET.players });
  NET.inMatch = true; NET.ev = [];
  const roster = G.heroes.map((h) => ({ uid: h.id, look:h.look, hero: h.def.id, team: h.team, name: h.name, pid: h.pid || 0, x: r2(h.x), z: r2(h.z) }));
  toAll({ k: 'start', cfg: c, roster, players: NET.players });
  hostBroadcastLobby();
}
function hostRemoteBuild(u, d) {
  if (G.king || !Object.hasOwn(TOWER_BY_ID, d.id) || !Number.isFinite(d.x) || !Number.isFinite(d.z) || !u.alive) return;
  const td = TOWER_BY_ID[d.id];
  const why = G.money[u.team] < td.cost ? 'Not enough P’s' : towerCount(u.team) >= MAX_TOWERS ? 'Max ' + MAX_TOWERS + ' defences' : hyp(d.x - u.x, d.z - u.z) > 17 ? 'Too far away' : buildBlocker(u.team, d.x, d.z);
  if (why) { viewEv('hint', u.id, why); viewEv('snd', u.id, 'nope'); return; }
  G.money[u.team] -= td.cost; const t = spawnTower(u.team, td.id, d.x, d.z, u.id); t.yaw = u.yaw;
  u.stats.built++; viewEv('snd', u.id, 'build');
  RAW.floatText(d.x, 3, d.z, '-' + quid(td.cost), '#ffd447', 17, 1);
}
// a guest-controlled fighter on the host: trust where they say they are, unless something is shoving them about
function updateRemote(u, dt) {
  const I = u.netIn;
  if (u.forceT > 0) u.forceT -= dt;
  if (!I) { if (!u.dash) { u.vx = u.vz = 0; } return; }
  u.yaw = I.w; u.aimPitch = I.p; u.sprinting = !!I.sp; u.alwaysAim = !I.sp;
  if(G.king && I.c[5]>(u.netCnt?.[5]||0)) streetDodge(u,Math.sin(I.da),Math.cos(I.da));
  const forced = u.forceT > 0 || u.dash;
  if (u.stunT > 0) { if (!u.dash) { u.vx = u.vz = 0; } }
  else if (!forced) {
    const dx = I.x - u.x, dz = I.z - u.z, d = hyp(dx, dz);
    if (d > 9) { u.x = I.x; u.z = I.z; u.vx = u.vz = 0; }
    else { const k = 1 / Math.max(dt, 1 / 144); u.vx = dx * k; u.vz = dz * k; }
    u.y = Math.max(u.y, I.y - 0.05); if (I.vy > 0 || I.y > u.y + 0.3) { u.y = I.y; u.vy = I.vy; }
  }
  u.throwSide=I.side===-1?-1:1;
  u.focused=!!I.focus;
  const aim = aimAt(u, I.ax, I.ay, I.az), c = I.c || [0, 0, 0, 0, 0], n = u.netCnt || [0,0,0,0,0];
  if (c[0] > n[0]) castAbility(u, 'q', aim);
  if (!G.king && c[1] > n[1]) castAbility(u, 'e', aim);
  if (!G.king && c[2] > n[2]) castAbility(u, 'ult', aim);
  if (c[3] > n[3]) startReload(u);
  if (c[4] > n[4]) { bark(u, pick(u.def.lines.taunt)); u.anim.cheer = 1.2; }
  u.netCnt = c.slice();
  if (I.fi && !u.dash) tryFire(u, aim);
}
function unitFlags(u) {
  return (u.anim && u.anim.aimT > 0 ? 1 : 0) | (u.stunT > 0 ? 2 : 0) | (u.buffs && u.buffs.stealthT > 0 ? 4 : 0) | (u.anim && u.anim.cheer > 0 ? 8 : 0) |
    (u.flashT > 0 ? 16 : 0) | (u.dash ? 32 : 0) | (u.burnT > 0 ? 64 : 0);
}
function netHostTick(dt) {
  NET.sendT -= dt; if (NET.sendT > 0 && !NET.ev.some(e=>e[0]==='v'&&e[1]==='end')) return;
  NET.sendT = Math.max(0, NET.sendT + 1 / 15);
  const H = [], U = [], P = [], Hz = [], V = [];
  for (const u of G.units) {
    if (u.kind === 'hq') continue;
    if (u.kind === 'hero') {
      const s = u.stats;
      H.push({ i: u.id, x: r2(u.x), y: r2(u.y), z: r2(u.z), w: r2(u.yaw), p: r2(u.aimPitch || 0), hp: Math.ceil(u.hp), al: u.alive ? 1 : 0, f: unitFlags(u),
        q: r1(Math.max(0, u.cdQ)), e: r1(Math.max(0, u.cdE)), u: Math.floor(u.ult), a: u.ammo, rl: r1(Math.max(0, u.reloadT)), rs: r1(Math.max(0, u.respawnT)),
        bl: r1(Math.max(0, u.blindT)), sm: r2(speedMul(u)), fo: (u.forceT > 0 || u.dash) ? 1 : 0, s: [s.kills, s.deaths, s.youts, Math.round(s.dmg), s.built, s.caps, r2(s.circle||0), s.meals], dc:r2(u.dodgeCd||0), streak:u.streak||0 });
      continue;
    }
    if (!u.alive) continue;
    const k = u.kind === 'minion' ? (u.big ? 'M' : 'm') : u.kind === 'pet' ? 'p' : 't:' + u.td.id;
    U.push([u.id, k, r2(u.x), r2(u.y), r2(u.z), r2(u.yaw), Math.ceil(u.hp), Math.ceil(u.maxHp), u.team, unitFlags(u)]);
  }
  for (const p of G.projs) P.push([p.id, p.kind, r2(p.x), r2(p.y), r2(p.z), r2(p.vx), r2(p.vy), r2(p.vz), p.g || 0, p.color || 0]);
  for (const h of G.hazards) Hz.push([h.id, r2(h.x), r2(h.z), h.r, h.color, h.alpha, h.mtype || '', r2(h.myaw || 0),r2(h.delay||0),r2(h.t)]);
  for (const v of G.vehicles) V.push([v.id, v.vtype || 'bus', r2(v.x), r2(v.z), v.dx, v.dz, v.speed, r2(v.y)]);
  toAll({ k: 's', route:G.king?G.route:undefined, sudden:G.sudden, held:G.mode==='king' ? G.held.slice() : undefined, countdown:G.countdown, chaos:G.chaos, bt:r1(G.busT), bd:G.busDir, t: r1(G.time), m: G.money.map(Math.floor), n: G.income.map(r1), b: G.bleed.slice(), hq: G.hq.map((h) => Math.ceil(h.hp)), wv: G.wave, o: G.obj,
    z: G.zones.map((z) => [z.owner, Math.round(z.prog * 1000) / 1000, z.p0, z.p1, z.delta, z.locked ? 1 : 0,r2(z.x),r2(z.z),z.r]), H, U, P, Hz, V, e: NET.ev });
  NET.ev = [];
}

// ---------------------------------------------------------------- guest side
function guestOnMsg(d) {
  if (!d) return;
  if (d.k === 'lobby') {
    NET.players = d.players; NET.cfg = d.cfg; NET.matchOn = d.matchOn;
    const me = d.players.find((p) => p.pid === NET.pid);
    if (!NET.inMatch && APP.state !== 'game') { if ($('#lobby').hidden && $('#end').hidden) showLobby(); else renderLobby(); }
    else if (me) { NET.myTeam = me.team; NET.myHero = me.hero; }
    return;
  }
  if (d.k === 'start') { guestStart(d); return; }
  if (d.k === 's' && NET.inMatch) guestSnap(d);
}
function heroMesh(id) { const m = makeHumanoid(HERO_LOOKS[id]); m.userData.P.armR.add(heroWeaponProp(HEROES[id].weapon.kind)); return m; }
function makeProxy(kind, id, team, x, y, z, extra) {
  let o;
  if (kind === 'hero') {
    const def = HEROES[extra.hero];
    o = baseUnit('hero', team, x, z, { def, name: extra.name, mesh: heroMesh(def.id), hp: def.hp, maxHp: def.hp, r: def.scooter ? 0.55 : 0.45, speed: def.speed,
      ammo: def.weapon.mag, reloadT: 0, cdQ: 0, cdE: 0, ult: 0, respawnT: 0, buffs: { stealthT: 0 }, stats: { kills: 0, deaths: 0, dmg: 0, youts: 0, built: 0, caps: 0 }, aimPitch: 0, netSm: 1 });
  } else if (kind === 'minion') {
    const big = extra.big, g = gangOf(team), mesh = makeHumanoid(minionLook(g.id, big)); mesh.userData.P.armR.add(heroWeaponProp(big ? 'conebat' : 'egg'));
    o = baseUnit('minion', team, x, z, { big, mesh, name: big ? g.big : 'a ' + g.minion, r: big ? 0.6 : 0.38, h: big ? 2.3 : 1.55, buffs: { stealthT: 0 } });
  } else if (kind === 'pet') {
    o = baseUnit('pet', team, x, z, { mesh: makeDog(), name: 'Tyson the Staffy', r: 0.4, h: 0.9, buffs: { stealthT: 0 } });
  } else {
    const td = TOWER_BY_ID[extra.td];
    o = baseUnit('tower', team, x, z, { td, name: td.name, mesh: makeTowerModel(td.id, gangOf(team).color), r: 1.05, h: 2.2, isStatic: true, buffs: { stealthT: 0 } });
  }
  o.id = id; o.y = y; o.tx = x; o.ty = y; o.tz = z; o.tyaw = o.yaw;
  registerUnit(o); NET.proxies.set(id, o);
  return o;
}
function guestClear() {
  for (const p of NET.projs.values()) G.scene.remove(p.mesh);
  for (const h of NET.haz.values()) { G.scene.remove(h.disc); h.disc.material.dispose(); if (h.model) G.scene.remove(h.model); }
  for (const v of NET.veh.values()) G.scene.remove(v.model);
  NET.projs.clear(); NET.haz.clear(); NET.veh.clear(); NET.proxies.clear();
}
function guestStart(d) {
  show('#lobby', false); guestClear();
  const me = d.roster.find((r) => r.pid === NET.pid);
  if (!me) { NET.matchOn = true; renderLobby(); return; } // joined too late for this one
  NET.lastSnapAt=0; NET.inT=0; NET.inMatch = true; NET.myUid = me.uid; NET.cnt = { q: 0, e: 0, f: 0, r: 0, t: 0, d: 0, angle: 0 };
  startMatch({ mode:d.cfg.mode, gangs: d.cfg.gangs, diff: d.cfg.diff, guest: true, roster: d.roster, myUid: me.uid });
}
function guestSnap(s) {
  NET.lastSnapAt = performance.now();
  if (s.held) G.held = s.held;
  if(s.route) G.route=s.route; G.sudden=!!s.sudden;
  G.countdown=s.countdown||0;G.chaos=s.chaos||'';
  G.time = s.t; G.busT = s.bt; G.busDir = s.bd; G.money = s.m; G.income = s.n; G.bleed = s.b; G.wave = s.wv; G.obj = s.o;
  G.hq[0].hp = s.hq[0]; G.hq[1].hp = s.hq[1];
  s.z.forEach((a, i) => {
    const z = G.zones[i], prev = z.owner;
    z.showdown = i === 1 && G.time >= GOLDEN_START;
    z.owner = a[0]; z.prog = a[1]; z.p0 = a[2]; z.p1 = a[3]; z.delta = a[4]; z.locked = !!a[5]; z.x=a[6];z.z=a[7];z.r=a[8];
    if (!G.king) { if(z.owner!==prev)paintZone(z);paintFill(z); }
  });
  const seen = new Set();
  for (const h of s.H) {
    const p = NET.proxies.get(h.i); if (!p) continue;
    seen.add(h.i);
    const was = p.alive;
    p.tx = h.x; p.ty = h.y; p.tz = h.z; p.tyaw = h.w; p.aimPitch = h.p; p.hp = h.hp; p.alive = !!h.al; p.flags = h.f;
    if(p===G.player && was && h.a < p.ammo) shotImpulse(p);
    p.cdQ = h.q; p.cdE = h.e; p.ult = h.u; p.ammo = h.a; p.reloadT = h.rl; p.respawnT = h.rs; p.blindT = h.bl || 0; p.netSm = h.sm; p.forced = !!h.fo;
    p.stunT = h.f & 2 ? 0.2 : 0; p.buffs.stealthT = h.f & 4 ? 1 : 0;
    const st = p.stats; [st.kills, st.deaths, st.youts, st.dmg, st.built, st.caps, st.circle, st.meals] = h.s; p.dodgeCd=h.dc; p.streak=h.streak;
    if (p === G.player) {
      if (!was && p.alive) { p.x = h.x; p.y = h.y; p.z = h.z; p.vy = 0; hudDead(false); CAM.yaw = streetHeading(p); CAM.pitch = -0.045; }
    } else if (!was && p.alive) { p.x = h.x; p.y = h.y; p.z = h.z; }
    p.mesh.visible = p.alive;
  }
  for (const a of s.U) {
    const [id, k, x, y, z, yaw, hp, maxHp, team, f] = a; seen.add(id);
    let p = NET.proxies.get(id);
    if (!p) p = makeProxy(k === 'm' || k === 'M' ? 'minion' : k === 'p' ? 'pet' : 'tower', id, team, x, y, z, { big: k === 'M', td: k.slice(2) });
    p.tx = x; p.ty = y; p.tz = z; p.tyaw = yaw; p.hp = hp; p.maxHp = maxHp; p.flags = f; p.stunT = f & 2 ? 0.2 : 0;
  }
  let gone = false;
  for (const [id, p] of NET.proxies) if (!seen.has(id) && p.kind !== 'hero') { p.alive = false; removeUnitMesh(p); NET.proxies.delete(id); gone = true; }
  if (gone || G.units.length !== NET.proxies.size) G.units = Array.from(NET.proxies.values());
  // projectiles
  const ps = new Set();
  for (const a of s.P) {
    const [id, kind, x, y, z, vx, vy, vz, g, color] = a; ps.add(id);
    let p = NET.projs.get(id);
    if (!p) { p = { kind, mesh: projMesh(kind, color), spin: { wing: 0, egg: 9, eel: 0, slipper: 16, rocket: 0, mortar: 0, hoop: 24, cd: 26, cdpile: 20, bingo: 12, spud: 6, throw: 12 }[kind] || 0 }; G.scene.add(p.mesh); NET.projs.set(id, p); }
    Object.assign(p, { x, y, z, vx, vy, vz, g });
  }
  for (const [id, p] of NET.projs) if (!ps.has(id)) { G.scene.remove(p.mesh); NET.projs.delete(id); }
  // floor effects
  const hs = new Set();
  for (const a of s.Hz) {
    const [id, x, z, r, color, alpha, mtype, myaw, delay, age] = a; hs.add(id);
    let h = NET.haz.get(id);
    if (!h) {
      const m = new THREE.Mesh(GEO.disc, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: alpha, depthWrite: false }));
      m.rotation.x = -Math.PI / 2; m.scale.setScalar(r); m.position.set(x, 0.1, z); G.scene.add(m);
      h = { disc: m, alpha, mtype, delay, t: age||0, model: null };
      if (mtype === 'speaker') h.model = speakerModel(color); else if (mtype === 'urn') h.model = urnModel(); else if (mtype === 'drop'||mtype==='lunch') h.model = takeawayDrop();
      if (h.model) { h.model.position.set(x, 0, z); h.model.rotation.y = myaw; G.scene.add(h.model); }
      NET.haz.set(id, h);
    }
  }
  for (const [id, h] of NET.haz) if (!hs.has(id)) { G.scene.remove(h.disc); h.disc.material.dispose(); if (h.model) G.scene.remove(h.model); NET.haz.delete(id); }
  // things with wheels
  const vs = new Set();
  for (const a of s.V) {
    const [id, type, x, z, dx, dz, speed, y=0] = a; vs.add(id);
    let v = NET.veh.get(id);
    if (!v) { v = { model: type==='football'||type==='pram'?kingVehicleModel(type):type === 'motor' ? motorModel() : busModel() }; v.model.rotation.y = Math.atan2(dx, dz); G.scene.add(v.model); NET.veh.set(id, v); }
    Object.assign(v, { x, y, z, dx, dz, speed });
  }
  for (const [id, v] of NET.veh) if (!vs.has(id)) { G.scene.remove(v.model); NET.veh.delete(id); }
  for (const e of s.e) applyEvent(e);
}
function guestSeparate(u) {
  for (const o of G.units) {
    if (o === u || !o.alive || o.kind === 'hero' && !o.mesh.visible) continue;
    const dx = u.x - o.x, dz = u.z - o.z, rr = u.r + o.r, d2 = dx * dx + dz * dz;
    if (d2 >= rr * rr || d2 < 1e-6 || Math.abs(u.y - o.y) > 1.6) continue;
    const d = Math.sqrt(d2), push = (rr - d) * (o.isStatic ? 1 : 0.4);
    u.x += dx / d * push; u.z += dz / d * push;
  }
}
const DASH_PROP = { mealdeal: bikeModel, shazza: pramModel };
function guestStep(dt) {
  if(G.countdown>0){kingReady(dt,true);return;}
  for (let i = G.timers.length - 1; i >= 0; i--) { const t = G.timers[i]; t.t -= dt; if (t.t <= 0) { G.timers.splice(i, 1); t.fn(); } }
  const me = G.player;
  if (!G.over) {
    updatePlayer(dt);
    if (me.alive) {
      if (me.forced) { const k = Math.min(1, dt * 18); me.x = lerp(me.x, me.tx, k); me.y = lerp(me.y, me.ty, k); me.z = lerp(me.z, me.tz, k); me.vx = me.vz = me.vy = 0; me.anim.speed = 6; }
      else { moveUnit(me, dt); guestSeparate(me); resolveCircle(me); }
    }
  }
  const k = Math.min(1, dt * 12);
  for (const u of G.units) {
    if (u !== me) {
      const ox = u.x, oz = u.z;
      if (hyp(u.tx - u.x, u.tz - u.z) > 12) { u.x = u.tx; u.z = u.tz; }
      u.x = lerp(u.x, u.tx, k); u.y = lerp(u.y, u.ty, k); u.z = lerp(u.z, u.tz, k); u.yaw = angLerp(u.yaw, u.tyaw, k);
      u.anim.speed = lerp(u.anim.speed, hyp(u.x - ox, u.z - oz) / Math.max(dt, 1e-3), 0.3);
      if (u.flags & 1) u.anim.aimT = 0.3;
    } else u.yaw = CAM.yaw;
    if (u.flags & 8) u.anim.cheer = 0.3;
    if (u.barkT > 0) u.barkT -= dt;
    setOverride(u, u.flags & 16 ? MAT_FLASH : (u.flags & 4 ? MAT_GHOST : null));
    if (u.kind === 'hero' && DASH_PROP[u.def.id]) {
      const on = !!(u.flags & 32);
      if (on && !u.dashProp) { u.dashProp = DASH_PROP[u.def.id](); u.mesh.add(u.dashProp); }
      else if (!on && u.dashProp) { u.mesh.remove(u.dashProp); u.dashProp = null; }
    }
    if ((u.flags & 64) && Math.random() < dt * 5) FX.sparks.emit(u.x, u.y + 1, u.z, rnd(-1, 1), 1.5, rnd(-1, 1), 0.4, 0.2, 1, 0.55, 0.15, 1, -2);
    u.mesh.position.set(u.x, u.y, u.z); u.mesh.rotation.y = u.yaw;
    if (u.kind === 'hero' || u.kind === 'minion') animHumanoid(u, dt);
    else if (u.kind === 'pet') { const P = u.mesh.userData.P; u.anim.phase += dt * 22 * clamp(u.anim.speed / 6, 0, 1); P.legs.forEach((l, i) => { l.rotation.x = Math.sin(u.anim.phase + (i % 3 ? Math.PI : 0)) * 0.8 * clamp(u.anim.speed / 6, 0, 1); }); }
  }
  for (const p of NET.projs.values()) {
    p.vy -= (p.g || 0) * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    const m = p.mesh; m.position.set(p.x, Math.max(0.05, p.y), p.z);
    if (p.spin) { m.rotation.y += p.spin * dt; m.rotation.x += p.spin * 0.5 * dt; } else m.lookAt(p.x + p.vx, p.y + p.vy, p.z + p.vz);
  }
  for (const h of NET.haz.values()) { h.t += dt; h.disc.material.opacity = h.alpha * (0.8 + 0.2 * Math.sin(h.t * 6)); }
  for (const v of NET.veh.values()) { v.x += v.dx * v.speed * dt; v.z += v.dz * v.speed * dt; v.model.position.set(v.x, v.y, v.z); if(G.king)animateKingVehicle(v,dt); }
  updateCamera(dt); if(!G.king)updateBuild(); fxUpdate(dt);
  W.sun.position.set(me.x - 48, 60, me.z + 30); W.sun.target.position.set(me.x, 0, me.z);
  updateRain(dt, CAM.pos.x, CAM.pos.z);
  AU.lx = CAM.pos.x; AU.lz = CAM.pos.z;
  hudUpdate(dt); drawOverlay(dt);
  if (!G.king && APP.frameN % 2 === 0) drawMinimap();
  NET.inT -= dt;
  if (NET.inT <= 0 && !G.over) {
    NET.inT = 1 / 30;
    const a = CAM.aim, c = NET.cnt;
    toHost({ k: 'in', side:CAM.shoulder, focus:!!IN.alt, x: r2(me.x), y: r2(me.y), z: r2(me.z), vy: r2(me.vy), w: r2(CAM.yaw), p: r2(CAM.pitch), sp: me.sprinting ? 1 : 0, fi: NET.fire && me.alive ? 1 : 0,
      ax: r2(a.px), ay: r2(a.py), az: r2(a.pz), da:c.angle, c: [c.q, c.e, c.f, c.r, c.t, c.d] });
  }
  if (performance.now() - NET.lastSnapAt > 6000 && NET.lastSnapAt) { hudHint('Lost touch with the host…', 1); }
}
// keep the host's match ticking if they switch tabs
setInterval(() => {
  if (NET.role === 'host' && NET.inMatch && APP.state === 'game' && document.hidden && performance.now() - APP.last > 120) {
    const dt = Math.min(0.1, (performance.now() - APP.last) / 1000); APP.last = performance.now(); stepGame(dt);
  }
}, 50);
window.__rr.NET = NET; window.__rr.guestStep = guestStep;
