// Roadman Rumble server: serves the game page and relays messages between players in a room.
// The host's browser runs the match; this server never simulates anything.
const http = require('http');
const fs = require('fs');
const path = require('path');
const { WebSocketServer } = require('ws');

const PORT = process.env.PORT || 3000;
const PAGE = path.join(__dirname, 'public', 'index.html');
const MAX_PLAYERS = 8;

const server = http.createServer((req, res) => {
  const url = (req.url || '/').split('?')[0];
  if (url === '/healthz') { res.writeHead(200, { 'Content-Type': 'text/plain' }); res.end('ok'); return; }
  if (url === '/' || url === '/index.html') {
    fs.readFile(PAGE, (err, data) => {
      if (err) { res.writeHead(500); res.end('Game page missing'); return; }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' });
      res.end(data);
    });
    return;
  }
  res.writeHead(404, { 'Content-Type': 'text/plain' }); res.end('Not found');
});

const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 1 << 20 });
const rooms = new Map(); // code -> { host: ws, peers: Map<pid, ws> }
let nextPid = 1;
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
function newCode() {
  for (let i = 0; i < 1000; i++) {
    let c = ''; for (let j = 0; j < 4; j++) c += LETTERS[(Math.random() * LETTERS.length) | 0];
    if (!rooms.has(c)) return c;
  }
  return null;
}
const send = (ws, o) => { if (ws && ws.readyState === 1) ws.send(typeof o === 'string' ? o : JSON.stringify(o)); };

wss.on('connection', (ws) => {
  ws.pid = nextPid++; ws.room = null; ws.isHost = false; ws.alive = true;
  ws.on('pong', () => { ws.alive = true; });
  ws.on('message', (buf) => {
    let m; try { m = JSON.parse(buf); } catch (e) { return; }
    if (m.t === 'create' && !ws.room) {
      const code = newCode(); if (!code) { send(ws, { t: 'error', msg: 'No rooms free. Try again in a bit.' }); return; }
      rooms.set(code, { host: ws, peers: new Map() });
      ws.room = code; ws.isHost = true; ws.name = String(m.name || 'Host').slice(0, 16);
      send(ws, { t: 'created', code, pid: ws.pid });
      return;
    }
    if (m.t === 'join' && !ws.room) {
      const code = String(m.code || '').toUpperCase(), room = rooms.get(code);
      if (!room) { send(ws, { t: 'error', msg: 'No room with that code. Check it with whoever sent it.' }); return; }
      if (room.peers.size + 1 >= MAX_PLAYERS) { send(ws, { t: 'error', msg: 'That room is full (8 max).' }); return; }
      ws.room = code; ws.name = String(m.name || 'Mate').slice(0, 16);
      room.peers.set(ws.pid, ws);
      send(ws, { t: 'joined', code, pid: ws.pid });
      send(room.host, { t: 'peer_join', pid: ws.pid, name: ws.name });
      return;
    }
    const room = ws.room && rooms.get(ws.room); if (!room) return;
    if (m.t === 'to_host' && !ws.isHost) send(room.host, { t: 'msg', from: ws.pid, d: m.d });
    else if (m.t === 'to_all' && ws.isHost) { const s = JSON.stringify({ t: 'msg', from: ws.pid, d: m.d }); for (const p of room.peers.values()) send(p, s); }
    else if (m.t === 'to' && ws.isHost) send(room.peers.get(m.pid), { t: 'msg', from: ws.pid, d: m.d });
  });
  ws.on('close', () => {
    const room = ws.room && rooms.get(ws.room); if (!room) return;
    if (ws.isHost) { for (const p of room.peers.values()) { send(p, { t: 'closed' }); p.room = null; } rooms.delete(ws.room); }
    else { room.peers.delete(ws.pid); send(room.host, { t: 'peer_leave', pid: ws.pid }); }
  });
});

// drop dead connections so rooms do not linger
setInterval(() => {
  for (const ws of wss.clients) { if (!ws.alive) { ws.terminate(); continue; } ws.alive = false; try { ws.ping(); } catch (e) { /* ignore */ } }
}, 25000);

server.listen(PORT, () => console.log('Roadman Rumble on port ' + PORT));
