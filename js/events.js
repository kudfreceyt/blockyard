'use strict';
/* Blockvale: js/events.js
   Event bus so systems can talk without depending on each other. */

/* ===== Events ===== */
// A tiny event bus. Systems announce what happened; other systems (and later,
// world scripts) listen without the two needing to know about each other.
//   events.on('blockBroken', e => console.log(e.type, e.x, e.y, e.z));
// Current events: blockBroken, blockPlaced, slotChanged, playerRespawn
const events = {
  handlers: {},
  on(name, fn) {
    (this.handlers[name] = this.handlers[name] || []).push(fn);
    return () => this.off(name, fn);   // returns an unsubscribe function
  },
  off(name, fn) {
    this.handlers[name] = (this.handlers[name] || []).filter(f => f !== fn);
  },
  emit(name, data) {
    (this.handlers[name] || []).forEach(fn => fn(data));
  }
};
