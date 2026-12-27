'use strict';
/* Blockvale: js/hud.js
   HUD shell: connection pill, status banner, and the Menu (press M) with export/import. */

const HUD = (() => {
  const make = html => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstChild; };
  const LABELS = {
    connecting: ['Connecting…', 'busy'], waking: ['Server waking up…', 'busy'], reconnecting: ['Reconnecting…', 'busy'],
    online: ['Online', 'ok'], offline: ['Offline · solo', 'off'], solo: ['Solo', 'off']
  };
  let pill, banner, bannerText, bannerBtn, menuBack, connInfo, connBtn, importHint, fileInput;
  let bannerTimer = 0, hadTrouble = false;

  function say(text, { solo = false, ms = 0 } = {}) {
    clearTimeout(bannerTimer);
    bannerText.textContent = text;
    bannerBtn.hidden = !solo;
    banner.hidden = false;
    if (ms) bannerTimer = setTimeout(() => { banner.hidden = true; }, ms);
  }

  function refresh() {
    const s = Net.state, [label, cls] = LABELS[s], n = Remote.players.size + 1;
    pill.className = 'hud ' + cls;
    pill.lastChild.textContent = s === 'online' ? `Online · ${n} player${n > 1 ? 's' : ''}` : label;
    connInfo.textContent = Net.note || label;
    connBtn.textContent = s === 'solo' ? 'Reconnect' : 'Play solo';
    importHint.textContent = s === 'solo' ? '' : 'Import replaces your world, so it only works in solo mode.';
  }

  function onState(s) {
    if (s === 'waking') { hadTrouble = true; say('Server waking up… free hosting can take up to a minute. You can keep playing.', { solo: true }); }
    else if (s === 'reconnecting') { hadTrouble = true; say('Connection lost. Reconnecting…', { solo: true }); }
    else if (s === 'offline') say(Net.note || "Can't reach the server. Playing solo and still trying in the background.", { ms: 8000 });
    else if (s === 'solo') say(Net.note || 'Solo mode', { ms: 3000 });
    else if (s === 'online' && hadTrouble) { hadTrouble = false; say('Connected!', { ms: 2500 }); }
    else banner.hidden = true;
    refresh();
  }

  function toggleMenu(open = menuBack.hidden) {
    menuBack.hidden = !open;
    if (open) { document.exitPointerLock(); refresh(); }
  }

  async function onAction(act) {
    if (act === 'export') { Save.download(); say('World exported.', { ms: 2500 }); }
    else if (act === 'import') {
      if (Net.state === 'solo') fileInput.click();
      else say('Switch to solo mode first (Menu → Play solo).', { ms: 4000 });
    } else if (act === 'conn') { if (Net.state === 'solo') Net.retry(); else Net.goSolo(); }
    else if (act === 'close') toggleMenu(false);
  }

  function init() {
    const top = make('<div id="hudTop"><div id="netPill" class="hud"><i></i><span></span></div><button id="menuBtn">Menu (M)</button></div>');
    banner = make('<div id="banner" class="hud" hidden><span></span><button>Play solo</button></div>');
    menuBack = make(`<div id="menuBack" hidden><div id="menu">
      <h2>Menu</h2>
      <h3>World</h3>
      <button data-act="export">Export world (.json)</button>
      <button data-act="import">Import world…</button>
      <p id="importHint"></p>
      <h3>Connection</h3>
      <p id="connInfo"></p>
      <button data-act="conn"></button>
      <button data-act="close">Close</button></div></div>`);
    fileInput = make('<input type="file" accept="application/json,.json" hidden>');
    document.body.append(top, banner, menuBack, fileInput);

    pill = top.firstChild;
    bannerText = banner.firstChild;
    bannerBtn = banner.lastChild;
    connInfo = menuBack.querySelector('#connInfo');
    connBtn = menuBack.querySelector('[data-act="conn"]');
    importHint = menuBack.querySelector('#importHint');

    top.lastChild.onclick = () => toggleMenu(true);
    bannerBtn.onclick = () => Net.goSolo();
    menuBack.onclick = e => { if (e.target === menuBack) toggleMenu(false); else if (e.target.dataset.act) onAction(e.target.dataset.act); };
    fileInput.onchange = async () => {
      const file = fileInput.files[0];
      fileInput.value = '';
      if (!file) return;
      const result = await Save.importFile(file);
      toggleMenu(false);
      say(result.message, { ms: 4000 });
    };
    addEventListener('keydown', e => {
      if (e.target && e.target.tagName === 'INPUT') return;
      if (e.code === 'KeyM' && !e.repeat) toggleMenu();
      else if (e.code === 'Escape' && !menuBack.hidden) toggleMenu(false);
    });
    events.on('net:state', onState);
    events.on('net:players', refresh);
    onState(Net.state);
  }

  return { init, say };
})();
