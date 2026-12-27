'use strict';
/* Blockvale: js/leaderboard.js
   Compact "Builders" leaderboard. The server counts each player's block changes and sends the top rows. */

const Leaderboard = (() => {
  let box, list;
  const api = { rows: [] };

  function set(rows) {
    api.rows = Array.isArray(rows) ? rows.slice(0, 10) : [];
    list.replaceChildren(...api.rows.map(([id, name, score]) => {
      const li = document.createElement('li');
      const a = document.createElement('span'), b = document.createElement('span');
      a.textContent = id === Net.id ? `${name} (you)` : name;
      b.textContent = score;
      if (id === Net.id) li.className = 'me';
      li.append(a, b);
      return li;
    }));
  }

  api.init = () => {
    box = document.createElement('div');
    box.id = 'leaderboard';
    box.className = 'hud';
    box.hidden = true;                // only shown while online
    box.innerHTML = '<h4>Builders</h4><ol></ol>';
    document.body.append(box);
    list = box.lastChild;
    events.on('net:state', s => { box.hidden = s !== 'online'; });
  };
  api.set = set;
  return api;
})();
