'use strict';
/* Blockvale: js/net.js
   WebSocket client: connects in the background, reconnects with backoff, heartbeats and
   sends throttled position updates. The game never waits for it; no server just means solo play.
   States: connecting | waking | reconnecting | online | offline (auto solo, still retrying) | solo (chosen) */

const Net = (() => {
  const cfg = CONFIG.net;
  const api = { state: 'connecting', note: '', id: null };
  let ws = null, attempt = 0, everOnline = false, wantSolo = false;
  let retryTimer = 0, tickTimer = 0, lastRx = 0, lastPing = 0, acc = 0, sent = [];

  const isOpen = () => !!ws && ws.readyState === 1;
  const send = msg => { if (isOpen()) ws.send(JSON.stringify(msg)); };
  const r2 = v => Math.round(v * 100) / 100;

  function setState(state, note = '') {
    api.state = state;
    api.note = note;
    events.emit('net:state', state);
  }

  function connect() {
    clearTimeout(retryTimer);
    if (wantSolo || ws) return;
    if (location.protocol === 'file:' && !cfg.url) return setState('solo', 'Opened from a file. Online play needs the hosted site.');
    if (attempt <= cfg.quickAttempts) setState(everOnline ? 'reconnecting' : attempt ? 'waking' : 'connecting');

    const url = cfg.url || `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`;
    let socket;
    try { socket = new WebSocket(url); } catch (err) { return failed(); }
    ws = socket;
    // A sleeping host can leave the request hanging: call it "waking up" after a few seconds, give up after a while
    const wake = setTimeout(() => { if (api.state === 'connecting') setState('waking'); }, 4000);
    const giveUp = setTimeout(() => socket.close(), cfg.connectTimeoutMs);

    socket.onopen = () => { clearTimeout(wake); clearTimeout(giveUp); lastRx = Date.now(); };
    socket.onmessage = e => {
      lastRx = Date.now();
      let m;
      try { m = JSON.parse(e.data); } catch (err) { return; }
      if (m && handlers[m.t]) handlers[m.t](m);
    };
    socket.onclose = ev => {
      clearTimeout(wake); clearTimeout(giveUp);
      if (socket !== ws) return;   // closed on purpose (solo mode)
      ws = null;
      clearInterval(tickTimer);
      Remote.clear();
      failed(ev.code);
    };
  }

  function failed(code) {
    if (wantSolo) return;
    attempt++;
    const full = code === 1013;
    const quick = attempt <= cfg.quickAttempts && !full;
    const delay = full ? 30000 : Math.min(1000 * 2 ** attempt, quick ? 15000 : 30000) * (0.7 + Math.random() * 0.6);
    if (quick) setState(everOnline ? 'reconnecting' : 'waking');
    else setState('offline', full ? 'The room is full. Playing solo.' : '');
    retryTimer = setTimeout(connect, delay);
  }

  function tick() {   // heartbeat: ping, and reconnect if the server went quiet
    const now = Date.now();
    if (now - lastRx > cfg.deadMs && ws) return ws.close();
    if (now - lastPing >= cfg.pingMs) { lastPing = now; send({ t: 'ping' }); }
  }

  const handlers = {
    welcome(m) {
      attempt = 0; everOnline = true; api.id = m.you.id; sent = []; lastPing = Date.now();
      clearInterval(tickTimer);
      tickTimer = setInterval(tick, 5000);
      Remote.clear();
      for (const id in m.players) Remote.add(id, m.players[id]);
      Save.mergeFromServer(m.edits);
      setState('online');
    },
    join(m) { Remote.add(m.id, m); Chat.system(`${m.name} joined`); },
    leave(m) { const r = Remote.players.get(m.id); if (r) Chat.system(`${r.name} left`); Remote.remove(m.id); },
    s(m) { for (const id in m.p) Remote.setTarget(id, m.p[id]); },
    b(m) { Save.applyRemote(m.e); },
    chat(m) { Chat.receive(m.id, String(m.name), String(m.m)); },
    sys(m) { Chat.system(String(m.m)); },
    lb(m) { Leaderboard.set(m.rows); },
    pong() {}
  };

  // Called every frame. Sends at most every sendMs, and only when something changed.
  function update(dt, p) {
    acc += dt * 1000;
    if (acc < cfg.sendMs || !isOpen() || api.state !== 'online') return;
    acc = 0;
    const now = [r2(p.position.x), r2(p.position.y), r2(p.position.z), r2(p.model.rotation.y)];
    if (now.every((v, i) => Math.abs(v - sent[i]) < 0.02)) return;
    sent = now;
    send({ t: 'p', p: now });
  }

  function goSolo() {
    wantSolo = true;
    clearTimeout(retryTimer); clearInterval(tickTimer);
    if (ws) { const old = ws; ws = null; old.close(1000); }
    Remote.clear();
    setState('solo');
  }
  function retry() { wantSolo = false; attempt = 0; connect(); }

  events.on('blockBroken', e => send({ t: 'b', e: [[e.x, e.y, e.z, null]] }));
  events.on('blockPlaced', e => send({ t: 'b', e: [[e.x, e.y, e.z, e.type]] }));

  const wakeNow = () => { if (!ws && !wantSolo && !document.hidden) { attempt = 0; connect(); } };   // tab visible again / network back
  document.addEventListener('visibilitychange', wakeNow);
  addEventListener('online', wakeNow);

  return Object.assign(api, { connect, goSolo, retry, send, update });
})();
