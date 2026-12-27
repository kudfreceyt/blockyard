'use strict';
/* Blockvale: js/config.js
   Settings you can tweak. Loaded first; also checks that Three.js loaded. */

if (!window.THREE) {
  document.getElementById('status').textContent = 'Could not load Three.js. Check your internet connection and reload.';
  throw new Error('Three.js missing');
}

/* ===== Config ===== */
const CONFIG = {
  half: 24,          // world spans -half to +half
  speed: 5,
  groundControl: 14,  // higher = snappier start and stop
  airControl: 6,
  cameraFollow: 12,   // higher = camera follows more tightly
  turnSpeed: 16,
  jump: 8,
  gravity: 24,
  sensitivity: 0.0025,
  reach: 5,          // how far the player can break and place
  buildHeight: 16,
  seed: 1234         // same seed = same world (useful for multiplayer later)
};

// Networking. url: null = same host as the page (needed only if the page is hosted elsewhere, e.g. 'wss://yourapp.onrender.com/ws')
CONFIG.net = { url: null, sendMs: 100, pingMs: 15000, deadMs: 40000, connectTimeoutMs: 20000, quickAttempts: 6 };
