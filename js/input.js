'use strict';
/* Blockvale: js/input.js
   Keyboard, mouse and pointer lock. */

/* ===== Input ===== */
const keys = {};
const canvas = renderer.domElement;
let dragging = false;

addEventListener('keydown', e => {
  if (e.target && e.target.tagName === 'INPUT') return;   // typing in chat
  keys[e.code] = true;
  if (e.code === 'Space') {
    e.preventDefault();
    if (!e.repeat) player.jumpBuffer = 0.12;   // remember a slightly early press
  }
  if (e.code === 'KeyR') respawn(player);
  const slot = ['Digit1', 'Digit2', 'Digit3', 'Digit4'].indexOf(e.code);
  if (slot >= 0) selectSlot(slot);
});
addEventListener('keyup', e => keys[e.code] = false);
addEventListener('blur', () => { for (const k in keys) keys[k] = false; dragging = false; heldButton = -1; });

let heldButton = -1, repeatTimer = 0;
let everLocked = false, lockUnavailable = !canvas.requestPointerLock;
document.addEventListener('pointerlockerror', () => { if (!everLocked) lockUnavailable = true; });
canvas.addEventListener('contextmenu', e => e.preventDefault());

canvas.addEventListener('mousedown', e => {
  const locked = document.pointerLockElement === canvas;
  if (e.button === 0) dragging = true;
  // The first click only locks the mouse, so it never breaks a block by accident.
  // If the browser cannot lock the mouse, clicks act straight away.
  if ((locked || lockUnavailable) && (e.button === 0 || e.button === 2)) {
    heldButton = e.button;
    repeatTimer = 0.3;
    interact(e.button);
  }
  if (!locked && canvas.requestPointerLock) {
    const request = canvas.requestPointerLock();
    if (request) request.catch(() => {});   // drag-to-look still works
  }
});
addEventListener('mouseup', () => { dragging = false; heldButton = -1; });
addEventListener('mousemove', e => {
  if (!dragging && document.pointerLockElement !== canvas) return;
  view.yaw -= e.movementX * CONFIG.sensitivity;
  view.pitch = THREE.MathUtils.clamp(view.pitch + e.movementY * CONFIG.sensitivity, -0.9, 1.3);
});
document.addEventListener('pointerlockchange', () => {
  const locked = document.pointerLockElement === canvas;
  dragging = false;
  heldButton = -1;
  if (locked) everLocked = true;
  document.getElementById('status').textContent =
    locked ? 'Press Esc to release the mouse' : 'Click the world to look around';
});
addEventListener('wheel', e => {
  view.distance = THREE.MathUtils.clamp(view.distance + Math.sign(e.deltaY), 3, 12);
});
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});
