'use strict';
/* Blockvale: js/interaction.js
   Targeting, breaking, placing and the breaking effect. */

/* ===== Targeting ===== */
const highlight = new THREE.LineSegments(
  new THREE.EdgesGeometry(new THREE.BoxGeometry(1.01, 1.01, 1.01)),
  new THREE.LineBasicMaterial({ color: 0xffffff })
);
highlight.visible = false;
scene.add(highlight);

// Walk the grid along the crosshair ray and return the first block hit
function findTarget(p) {
  const origin = camera.position;
  const dir = camera.getWorldDirection(new THREE.Vector3());
  const cell = [Math.floor(origin.x), Math.floor(origin.y), Math.floor(origin.z)];
  const o = origin.toArray(), d = dir.toArray();
  const step = d.map(v => v > 0 ? 1 : -1);
  const delta = d.map(v => Math.abs(1 / v));
  const next = d.map((v, i) => (v > 0 ? cell[i] + 1 - o[i] : o[i] - cell[i]) * delta[i]);
  const normal = [0, 0, 0];
  const eye = p.position.clone().add(new THREE.Vector3(0, 1.6, 0));

  for (let travelled = 0; travelled < view.distance + CONFIG.reach + 2; ) {
    const axis = next[0] < next[1] ? (next[0] < next[2] ? 0 : 2) : (next[1] < next[2] ? 1 : 2);
    travelled = next[axis];
    next[axis] += delta[axis];
    cell[axis] += step[axis];
    normal.fill(0);
    normal[axis] = -step[axis];
    if (isSolid(...cell)) {
      const nearest = new THREE.Vector3(...cell.map((c, i) => THREE.MathUtils.clamp(eye.getComponent(i), c, c + 1)));
      return nearest.distanceTo(eye) <= CONFIG.reach ? { cell: [...cell], normal: [...normal] } : null;
    }
  }
  return null;
}

/* ===== Breaking and placing ===== */
function overlapsPlayer(p, x, y, z) {
  const r = 0.3, h = 1.75, pos = p.position;
  return x < pos.x + r && x + 1 > pos.x - r &&
         y < pos.y + h && y + 1 > pos.y &&
         z < pos.z + r && z + 1 > pos.z - r;
}

function breakBlock([x, y, z]) {
  if (y < 0) return;   // the bottom layer is unbreakable
  const type = world.get(`${x},${y},${z}`);
  world.delete(`${x},${y},${z}`);
  rebuildMesh(type);
  spawnDebris(x, y, z, type);
  events.emit('blockBroken', { x, y, z, type });
}

function placeBlock({ cell, normal }) {
  const [x, y, z] = cell.map((c, i) => c + normal[i]);
  const h = CONFIG.half;
  if (x < -h || x >= h || z < -h || z >= h || y < 0 || y >= CONFIG.buildHeight) return;
  if (isSolid(x, y, z) || overlapsPlayer(player, x, y, z)) return;
  setBlock(x, y, z, HOTBAR[selected]);
  rebuildMesh(HOTBAR[selected]);
  events.emit('blockPlaced', { x, y, z, type: HOTBAR[selected] });
}

function interact(button) {
  const hit = findTarget(player);
  if (!hit) return;
  if (button === 0) breakBlock(hit.cell);
  else placeBlock(hit);
}

/* ===== Breaking effect ===== */
const DEBRIS_COLORS = { grass: 0x5cae3f, dirt: 0x8b5a32, stone: 0x8a8f93, wood: 0x6e4a28, leaves: 0x2f7d32, plank: 0xc4975a };
const chip = new THREE.BoxGeometry(0.16, 0.16, 0.16);
const chipMaterials = {};
const debris = [];

function spawnDebris(x, y, z, type) {
  chipMaterials[type] = chipMaterials[type] || new THREE.MeshLambertMaterial({ color: DEBRIS_COLORS[type] });
  for (let i = 0; i < 12; i++) {
    const mesh = new THREE.Mesh(chip, chipMaterials[type]);
    mesh.position.set(x + Math.random(), y + Math.random(), z + Math.random());
    const velocity = new THREE.Vector3((Math.random() - 0.5) * 4, Math.random() * 4, (Math.random() - 0.5) * 4);
    scene.add(mesh);
    debris.push({ mesh, velocity, life: 0.5 });
  }
}

function updateBlocks(dt) {
  for (let i = debris.length - 1; i >= 0; i--) {
    const d = debris[i];
    d.life -= dt;
    if (d.life <= 0) { scene.remove(d.mesh); debris.splice(i, 1); continue; }
    d.velocity.y -= 14 * dt;
    d.mesh.position.addScaledVector(d.velocity, dt);
    d.mesh.scale.setScalar(d.life * 2);
  }

  // Holding a mouse button repeats the action
  if (heldButton >= 0 && (repeatTimer -= dt) <= 0) {
    repeatTimer = 0.22;
    interact(heldButton);
  }

  const hit = findTarget(player);
  highlight.visible = !!hit;
  if (hit) highlight.position.set(...hit.cell).addScalar(0.5);
}
