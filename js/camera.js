'use strict';
/* Blockvale: js/camera.js
   Third-person camera that follows the player. */

/* ===== Camera ===== */
const view = { yaw: 0, pitch: 0.35, distance: 6 };

const target = new THREE.Vector3();
let cameraDistance = view.distance;

function updateCamera(p, dt) {
  const goal = p.position.clone().add(new THREE.Vector3(0, 1.7, 0));
  if (target.distanceTo(goal) > 5) target.copy(goal);   // first frame or respawn
  else target.lerp(goal, 1 - Math.exp(-CONFIG.cameraFollow * dt));
  // Look past the right shoulder, without pushing the view into a wall
  const right = new THREE.Vector3(Math.cos(view.yaw), 0, -Math.sin(view.yaw));
  const focus = target.clone();
  for (let s = 0; s < 0.9; s += 0.1) {
    const next = focus.clone().addScaledVector(right, 0.1);
    const edge = next.clone().addScaledVector(right, 0.2);
    if (isSolid(Math.floor(edge.x), Math.floor(edge.y), Math.floor(edge.z))) break;
    focus.copy(next);
  }
  const back = new THREE.Vector3(
    Math.sin(view.yaw) * Math.cos(view.pitch),
    Math.sin(view.pitch),
    Math.cos(view.yaw) * Math.cos(view.pitch)
  );
  // Pull the camera closer if a block is in the way
  const probe = new THREE.Vector3();
  let d = 0;
  while (d < view.distance) {
    probe.copy(focus).addScaledVector(back, d + 0.3);
    if (isSolid(Math.floor(probe.x), Math.floor(probe.y), Math.floor(probe.z))) break;
    d += 0.1;
  }
  // Move in at once to avoid clipping, ease back out
  cameraDistance = d < cameraDistance ? d : cameraDistance + (d - cameraDistance) * (1 - Math.exp(-6 * dt));
  camera.position.copy(focus).addScaledVector(back, cameraDistance);
  camera.lookAt(camera.position.clone().sub(back));
  p.model.visible = cameraDistance > 0.8;
}
