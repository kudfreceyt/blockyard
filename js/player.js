'use strict';
/* Blockvale: js/player.js
   Player model, physics and movement. */

function box(w, h, d, color, x, y, z, parent) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshLambertMaterial({ color }));
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

/* ===== Player (call createPlayer again for other players later) ===== */
function createPlayer(shirt) {
  const model = new THREE.Group();
  box(0.6, 0.65, 0.32, shirt, 0, 1.0, 0, model);
  const head = box(0.5, 0.5, 0.5, 0xf0b98d, 0, 1.58, 0, model);
  box(0.52, 0.14, 0.52, 0x4a2c17, 0, 0.22, 0, head);
  box(0.08, 0.08, 0.02, 0x17301f, -0.11, 0, -0.26, head);
  box(0.08, 0.08, 0.02, 0x17301f, 0.11, 0, -0.26, head);
  const limb = (x, y, w, color) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, 0);
    box(w, 0.68, 0.26, color, 0, -0.34, 0, pivot);
    model.add(pivot);
    return pivot;
  };
  const limbs = [
    limb(-0.15, 0.68, 0.28, 0x30456e), limb(0.15, 0.68, 0.28, 0x30456e),  // legs
    limb(0.41, 1.32, 0.2, 0xf0b98d),   limb(-0.41, 1.32, 0.2, 0xf0b98d)   // arms
  ];
  scene.add(model);
  return { model, limbs, position: new THREE.Vector3(), velocity: new THREE.Vector3(), grounded: false, walk: 0, coyote: 0, jumpBuffer: 0 };
}

function respawn(p) {
  p.position.set(0.5, 1, 0.5);
  p.velocity.set(0, 0, 0);
  p.model.rotation.y = 0;
  events.emit('playerRespawn', { player: p });
}

/* ===== Physics ===== */
function collides(pos) {
  const r = 0.3, height = 1.75, e = 0.001;
  if (Math.abs(pos.x) > CONFIG.half - r || Math.abs(pos.z) > CONFIG.half - r) return true;
  for (let x = Math.floor(pos.x - r); x <= Math.floor(pos.x + r); x++)
    for (let y = Math.floor(pos.y + e); y <= Math.floor(pos.y + height); y++)
      for (let z = Math.floor(pos.z - r); z <= Math.floor(pos.z + r); z++)
        if (isSolid(x, y, z)) return true;
  return false;
}

// Move on one axis; undo if it hits a block
function moveAxis(p, axis, amount) {
  p.position[axis] += amount;
  if (!collides(p.position)) return false;
  p.position[axis] -= amount;
  return true;
}

/* ===== Player update ===== */
function updatePlayer(p, dt, isFirstStep = true, isLastStep = true) {
  const forward = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0);
  const side = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0);
  const sin = Math.sin(view.yaw), cos = Math.cos(view.yaw);
  let x = -sin * forward + cos * side;
  let z = -cos * forward - sin * side;
  const length = Math.hypot(x, z);

  if (length > 0) { x /= length; z /= length; }

  // Ease velocity toward the wanted direction
  const control = p.grounded ? CONFIG.groundControl : CONFIG.airControl;
  const blend = 1 - Math.exp(-control * dt);
  p.velocity.x += (x * CONFIG.speed - p.velocity.x) * blend;
  p.velocity.z += (z * CONFIG.speed - p.velocity.z) * blend;
  if (moveAxis(p, 'x', p.velocity.x * dt)) p.velocity.x = 0;
  if (moveAxis(p, 'z', p.velocity.z * dt)) p.velocity.z = 0;

  // Turn the character smoothly, taking the shortest way round
  if (length > 0) {
    const turn = Math.atan2(-x, -z) - p.model.rotation.y;
    p.model.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - Math.exp(-CONFIG.turnSpeed * dt));
  }
  const moving = Math.hypot(p.velocity.x, p.velocity.z);
  p.walk = moving > 0.3 ? p.walk + moving * 2 * dt : 0;

  // Jump, with a short grace period after walking off a ledge
  if (isFirstStep) {
    p.coyote = p.grounded ? 0.1 : Math.max(0, p.coyote - dt);
    p.jumpBuffer = Math.max(0, p.jumpBuffer - dt);
  }
  if ((p.jumpBuffer > 0 || keys.Space) && p.coyote > 0) {
    p.velocity.y = CONFIG.jump;
    p.coyote = p.jumpBuffer = 0;
  }

  // Gravity and ground collision
  p.velocity.y = Math.max(p.velocity.y - CONFIG.gravity * dt, -15);
  p.grounded = false;
  if (moveAxis(p, 'y', p.velocity.y * dt)) {
    if (p.velocity.y < 0) {
      p.grounded = true;
      p.position.y = Math.floor(p.position.y + p.velocity.y * dt) + 1;  // snap to floor
    }
    p.velocity.y = 0;
  }
  if (p.position.y < -10) respawn(p);   // safety net

  if (isLastStep) {
    const swing = Math.sin(p.walk) * 0.7;
    p.limbs.forEach((limb, i) => limb.rotation.x = i % 2 ? -swing : swing);
    p.model.position.copy(p.position);
  }
}
