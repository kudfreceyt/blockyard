'use strict';
const http = require('http');
const path = require('path');
const crypto = require('crypto');
const express = require('express');
const { WebSocketServer } = require('ws');
const { createStorage } = require('./storage');

const PORT = process.env.PORT || 3000;
const ROOT = __dirname;   // index.html, css/ and js/ live here. Change these paths if your layout differs.
const LIMITS = { half: 24, height: 16, maxPlayers: 16, maxEdits: 20000, maxBatch: 2000, tickMs: 100 };
const BLOCK_TYPES = new Set(['grass', 'dirt', 'stone', 'wood', 'leaves', 'plank']);   // keep in sync with js/blocks.js
const COLORS = [0xe4572e, 0x2e86e4, 0x3fae5a, 0xe4b52e, 0x9b59d0, 0xe45a9b, 0x2ec4b6, 0xf28c28];

const storage = createStorage();
const players = new Map();   // id -> { ws, id, name, color, pos, dirty, alive, strikes, limit }
let lbDirty = false;       // the leaderboard is re-sent only when something changed
const edits = new Map();     // "x,y,z" -> [x, y, z, type|null]: the shared world changes, kept in memory

/* ---------- helpers ---------- */
function bucket(rate, burst) {   // token bucket: `rate` per second, bursts up to `burst`
  let tokens = burst, last = Date.now();
  return (cost = 1) => {
    const now = Date.now();
    tokens = Math.min(burst, tokens + (now - last) / 1000 * rate);
    last = now;
    if (tokens < cost) return false;
    tokens -= cost;
    return true;
  };
}
const send = (ws, msg) => { if (ws.readyState === 1) ws.send(JSON.stringify(msg)); };
const broadcast = (msg, except) => players.forEach(c => { if (c !== except) send(c.ws, msg); });
const editKey = e => `${e[0]},${e[1]},${e[2]}`;

function cleanPos(p) {
  if (!Array.isArray(p) || p.length !== 4 || !p.every(Number.isFinite)) return null;
  const lim = LIMITS.half + 2;
  if (Math.abs(p[0]) > lim || Math.abs(p[2]) > lim || p[1] < -20 || p[1] > 64) return null;
  return p.map(v => Math.round(v * 100) / 100);
}
function cleanEdit(e) {
  if (!Array.isArray(e) || e.length !== 4) return null;
  const [x, y, z, type] = e, h = LIMITS.half;
  if (![x, y, z].every(Number.isInteger) || x < -h || x >= h || z < -h || z >= h || y < 0 || y >= LIMITS.height) return null;
  if (type !== null && !BLOCK_TYPES.has(type)) return null;
  return [x, y, z, type];
}

/* ---------- persistence (debounced, through the adapter) ---------- */
let saveTimer = null;
const scheduleSave = () => { if (!saveTimer) saveTimer = setTimeout(persist, 3000); };
async function persist() {
  clearTimeout(saveTimer);
  saveTimer = null;
  await storage.set('room:main', { v: 1, edits: [...edits.values()] });
  await storage.flush();
}

/* ---------- http ---------- */
const app = express();
app.disable('x-powered-by');
app.get('/healthz', (req, res) => res.json({ ok: true, players: players.size, edits: edits.size, uptime: Math.round(process.uptime()) }));
app.use('/css', express.static(path.join(ROOT, 'css'), { maxAge: '5m' }));
app.use('/js', express.static(path.join(ROOT, 'js'), { maxAge: '5m' }));
app.get('/', (req, res) => res.sendFile(path.join(ROOT, 'index.html')));

const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 128 * 1024 });

/* ---------- websocket room ---------- */
wss.on('connection', ws => {
  if (players.size >= LIMITS.maxPlayers) return ws.close(1013, 'Room is full');
  const id = crypto.randomBytes(3).toString('hex');
  const c = {
    ws, id, name: `Player-${id.slice(0, 4)}`, color: COLORS[parseInt(id, 16) % COLORS.length],
    pos: [0.5, 1, 0.5, 0], dirty: false, alive: true, strikes: 0, score: 0,
    limit: { p: bucket(20, 30), b: bucket(20, LIMITS.maxBatch), ping: bucket(2, 4), chat: bucket(0.5, 3) }   // chat: 3 message burst, then one per 2s
  };
  send(ws, {
    t: 'welcome', you: { id, name: c.name, color: c.color },
    players: Object.fromEntries([...players.values()].map(o => [o.id, { name: o.name, color: o.color, p: o.pos }])),
    edits: [...edits.values()]
  });
  players.set(id, c);
  broadcast({ t: 'join', id, name: c.name, color: c.color, p: c.pos }, c);
  lbDirty = true;

  ws.on('message', data => { c.alive = true; handle(c, data); });
  ws.on('pong', () => { c.alive = true; });
  ws.on('error', () => ws.terminate());
  ws.on('close', () => { players.delete(id); broadcast({ t: 'leave', id }); lbDirty = true; });
});

function handle(c, data) {
  let m;
  try { m = JSON.parse(data); } catch { return; }
  if (!m || typeof m.t !== 'string') return;
  const allowed = key => c.limit[key]() || (++c.strikes > 100 && c.ws.close(1008, 'Too many messages') && false);

  if (m.t === 'ping') { if (allowed('ping')) send(c.ws, { t: 'pong' }); }
  else if (m.t === 'p') {
    const pos = cleanPos(m.p);
    if (pos && allowed('p')) { c.pos = pos; c.dirty = true; }
  } else if (m.t === 'b') {
    const list = Array.isArray(m.e) ? m.e.slice(0, LIMITS.maxBatch).map(cleanEdit).filter(Boolean) : [];
    if (!list.length || !c.limit.b(list.length)) { if (list.length) c.strikes++; return; }
    const accepted = list.filter(e => edits.has(editKey(e)) || edits.size < LIMITS.maxEdits);
    accepted.forEach(e => edits.set(editKey(e), e));
    if (accepted.length) { broadcast({ t: 'b', e: accepted }, c); scheduleSave(); }
    if (list.length <= 5) { c.score += accepted.length; lbDirty = true; }   // big batches (reconnect merges) don't count
  } else if (m.t === 'chat') {
    const text = typeof m.m === 'string'
      ? m.m.replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120)
      : '';
    if (!text) return;
    if (!c.limit.chat()) return send(c.ws, { t: 'sys', m: 'You are chatting too fast. Wait a moment.' });
    broadcast({ t: 'chat', id: c.id, name: c.name, m: text });   // everyone, including the sender
  }
}

// Send position changes in one batched message per tick instead of one message per move
setInterval(() => {
  const dirty = [...players.values()].filter(c => c.dirty);
  if (!dirty.length) return;
  players.forEach(c => {
    const p = {};
    dirty.forEach(d => { if (d !== c) p[d.id] = d.pos; });
    if (Object.keys(p).length) send(c.ws, { t: 's', p });
  });
  dirty.forEach(c => { c.dirty = false; });
}, LIMITS.tickMs);

setInterval(() => {
  if (!lbDirty) return;
  lbDirty = false;
  const rows = [...players.values()].sort((a, b) => b.score - a.score).slice(0, 10).map(c => [c.id, c.name, c.score]);
  broadcast({ t: 'lb', rows });
}, 2000);

// Drop connections that stopped answering (closed laptops, dead networks)
setInterval(() => players.forEach(c => {
  if (!c.alive) return c.ws.terminate();
  c.alive = false;
  c.ws.ping();
}), 30000);

/* ---------- start and stop ---------- */
(async () => {
  try {
    const saved = await storage.get('room:main');
    if (saved && saved.v === 1) saved.edits.map(cleanEdit).filter(Boolean).forEach(e => edits.set(editKey(e), e));
  } catch (err) { console.warn('[storage] could not load:', err.message); }
  server.listen(PORT, '0.0.0.0', () => console.log(`Blockyard listening on ${PORT} (${edits.size} saved edits)`));
})();

async function shutdown() {   // Render sends SIGTERM on every deploy
  players.forEach(c => c.ws.close(1001, 'Server restarting'));
  await persist().catch(() => {});
  server.close();
  setTimeout(() => process.exit(0), 500).unref();
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
