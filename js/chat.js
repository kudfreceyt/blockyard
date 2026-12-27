'use strict';
/* Blockvale: js/chat.js
   Chat log, text input (press Enter) and speech bubbles above players' heads.
   The server checks and rate-limits every message; solo play keeps messages local. */

const Chat = (() => {
  const MAX_LINES = 50, FADE_MS = 10000, BUBBLE_MS = 6000;
  const history = [];                // { name, text } for every line, newest last
  const bubbles = new Map();         // 'me' or a player id -> { el, until }
  const v = new THREE.Vector3();
  let root, log, input, offlineWarned = false;

  function addLine(cls, name, text) {
    history.push({ name, text });
    if (history.length > MAX_LINES) history.shift();
    const line = document.createElement('div');
    line.className = cls;
    if (name) { const b = document.createElement('b'); b.textContent = name + ': '; line.append(b); }
    line.append(document.createTextNode(text));   // text nodes only, so messages can never inject HTML
    log.append(line);
    while (log.children.length > MAX_LINES) log.firstChild.remove();
    setTimeout(() => line.classList.add('faded'), FADE_MS);
  }

  function say(key, text) {
    let b = bubbles.get(key);
    if (!b) {
      b = { el: document.createElement('div') };
      b.el.className = 'bubble';
      document.body.append(b.el);
      bubbles.set(key, b);
    }
    b.el.textContent = text;
    b.until = performance.now() + BUBBLE_MS;
  }

  function receive(id, name, text) {
    const key = id === Net.id ? 'me' : id;
    addLine('', key === 'me' ? 'You' : name, text);
    say(key, text);
  }
  const system = text => addLine('sys', null, text);

  function open() {
    if (!input.hidden) return;
    const menu = document.getElementById('menuBack');
    if (menu && !menu.hidden) return;
    document.exitPointerLock();
    for (const k in keys) keys[k] = false;   // stop walking while typing
    root.classList.add('open');
    input.hidden = false;
    input.value = '';
    input.focus();
  }

  function close(relock) {
    input.hidden = true;
    root.classList.remove('open');
    input.blur();
    if (relock) { const r = canvas.requestPointerLock(); if (r && r.catch) r.catch(() => {}); }
  }

  function submit() {
    const text = input.value.trim().slice(0, 120);
    close(true);
    if (!text) return;
    if (Net.state === 'online') Net.send({ t: 'chat', m: text });
    else {
      receive('me', 'You', text);
      if (!offlineWarned) { offlineWarned = true; system('You are playing solo. Only you can see your messages.'); }
    }
  }

  // Keep bubbles above heads and fade them out. Runs every frame.
  function update() {
    if (!bubbles.size) return;
    camera.updateMatrixWorld();
    const now = performance.now();
    bubbles.forEach((b, key) => {
      const who = key === 'me' ? player : (Remote.players.get(key) || {}).avatar;
      if (!who || now > b.until) { b.el.remove(); bubbles.delete(key); return; }
      v.set(who.position.x, who.position.y + 2.2, who.position.z).project(camera);
      const visible = v.z < 1 && Math.abs(v.x) < 1.2 && Math.abs(v.y) < 1.2;
      b.el.style.display = visible ? '' : 'none';
      if (visible) b.el.style.transform = `translate(-50%, -100%) translate(${(v.x * 0.5 + 0.5) * innerWidth}px, ${(-v.y * 0.5 + 0.5) * innerHeight}px)`;
    });
  }

  function init() {
    root = document.createElement('div');
    root.id = 'chat';
    root.innerHTML = '<div id="chatLog"></div><input id="chatInput" maxlength="120" placeholder="Say something… (Enter to send, Esc to cancel)" autocomplete="off" hidden>';
    document.body.append(root);
    log = root.firstChild;
    input = root.lastChild;
    input.onkeydown = e => { if (e.key === 'Enter') submit(); else if (e.key === 'Escape') close(false); };
    input.onblur = () => { if (!input.hidden) close(false); };
    addEventListener('keydown', e => {
      if (e.code === 'Enter' && !(e.target && e.target.tagName === 'INPUT')) open();
    });
    events.on('net:state', s => { if (s === 'online') offlineWarned = false; });
  }

  return { init, receive, system, update, history };
})();
