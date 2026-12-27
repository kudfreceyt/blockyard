'use strict';
/* Blockvale: js/hotbar.js
   Hotbar and selected block. */

/* ===== Hotbar ===== */
const HOTBAR = ['grass', 'dirt', 'stone', 'wood'];
let selected = 0;

function selectSlot(i) {
  selected = i;
  [...document.getElementById('hotbar').children].forEach((el, n) => el.classList.toggle('active', n === i));
  document.getElementById('blockName').textContent = HOTBAR[i][0].toUpperCase() + HOTBAR[i].slice(1);
  events.emit('slotChanged', { slot: i, type: HOTBAR[i] });
}

HOTBAR.forEach((type, i) => {
  const material = Array.isArray(BLOCKS[type]) ? BLOCKS[type][0] : BLOCKS[type];
  const slot = document.createElement('div');
  slot.className = 'slot';
  slot.innerHTML = `<img alt="${type}" src="${material.map.image.toDataURL()}"><span>${i + 1}</span>`;
  document.getElementById('hotbar').appendChild(slot);
});
selectSlot(0);
