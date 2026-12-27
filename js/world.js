'use strict';
/* Blockvale: js/world.js
   World data, terrain and tree generation, block meshes. */

/* ===== World data ===== */
const world = new Map();   // "x,y,z" -> block type
const setBlock = (x, y, z, type) => world.set(`${x},${y},${z}`, type);
const isSolid = (x, y, z) => world.has(`${x},${y},${z}`);

let seed = CONFIG.seed;
const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

function groundHeight(x, z) {
  if (Math.hypot(x, z) < 6) return 0;   // flat spawn area
  return Math.max(0, Math.floor(Math.sin(x * 0.22) * 2 + Math.cos(z * 0.18) * 2));
}

function addTree(x, z) {
  const base = groundHeight(x, z) + 1;
  const top = base + 3;
  for (let y = base; y <= top; y++) setBlock(x, y, z, 'wood');
  for (let dx = -2; dx <= 2; dx++)
    for (let dz = -2; dz <= 2; dz++)
      for (let dy = 0; dy <= 2; dy++) {
        if (Math.abs(dx) + Math.abs(dz) + dy > 3) continue;
        if (!isSolid(x + dx, top + dy, z + dz)) setBlock(x + dx, top + dy, z + dz, 'leaves');
      }
}

function generateWorld() {
  const h = CONFIG.half;
  for (let x = -h; x < h; x++) {
    for (let z = -h; z < h; z++) {
      const height = groundHeight(x, z);
      setBlock(x, -1, z, 'stone');
      for (let y = 0; y < height; y++) setBlock(x, y, z, 'dirt');
      setBlock(x, height, z, 'grass');
    }
  }
  for (let i = 0; i < 40; i++) {
    const x = Math.floor(random() * (h * 2 - 6)) - h + 3;
    const z = Math.floor(random() * (h * 2 - 6)) - h + 3;
    if (Math.hypot(x, z) > 8) addTree(x, z);
  }
  // A few starter blocks near spawn
  [[4,1,-4,'plank'], [5,1,-4,'plank'], [5,2,-4,'plank'], [-5,1,-3,'stone'], [-5,1,-4,'stone']]
    .forEach(b => setBlock(...b));
}

// One InstancedMesh per block type keeps drawing fast
const cube = new THREE.BoxGeometry(1, 1, 1);
const meshes = {};

// Call this for a block type whenever blocks of that type are added or removed
function rebuildMesh(type) {
  if (meshes[type]) { scene.remove(meshes[type]); meshes[type].dispose(); }
  const cells = [];
  world.forEach((t, key) => { if (t === type) cells.push(key.split(',').map(Number)); });
  const mesh = new THREE.InstancedMesh(cube, BLOCKS[type], cells.length);
  const m = new THREE.Matrix4();
  cells.forEach(([x, y, z], i) => mesh.setMatrixAt(i, m.makeTranslation(x + 0.5, y + 0.5, z + 0.5)));
  mesh.frustumCulled = false;
  meshes[type] = mesh;
  scene.add(mesh);
}

function buildWorldMeshes() {
  Object.keys(BLOCKS).forEach(rebuildMesh);
}

// Apply block changes from other players, the server or an import. type = null removes the block.
function applyBlockChanges(list) {
  const touched = new Set();
  for (const [x, y, z, type] of list) {
    const key = `${x},${y},${z}`, old = world.get(key);
    if (old === (type || undefined)) continue;
    if (old) touched.add(old);
    if (type) { world.set(key, type); touched.add(type); } else world.delete(key);
  }
  touched.forEach(rebuildMesh);   // each type is redrawn once, however many blocks changed
}
