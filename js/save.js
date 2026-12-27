'use strict';
/* Blockvale: js/save.js
   Tracks what changed in the world and handles JSON export/import.
   File format (version 1): { format, version, exportedAt, world: { seed, edits }, checkpoints, avatar, wallet }
   An edit is [x, y, z, blockType] or [x, y, z, null] for a removed block.
   "wallet" is the in-game coin balance only. */

const Save = (() => {
  const FORMAT = 'blockyard-save', VERSION = 1;
  let baseline = new Map();                       // the natural world, captured after generation
  const edits = new Map();                        // "x,y,z" -> edit, only where the world differs from baseline
  const extras = { checkpoints: [], avatar: { shirt: '#e4572e' }, wallet: { coins: 0 } };

  const keyOf = (x, y, z) => `${x},${y},${z}`;

  function cleanEdit(e) {
    if (!Array.isArray(e) || e.length !== 4) return null;
    const [x, y, z, type] = e, h = CONFIG.half;
    if (![x, y, z].every(Number.isInteger) || x < -h || x >= h || z < -h || z >= h || y < 0 || y >= CONFIG.buildHeight) return null;
    if (type !== null && !(typeof type === 'string' && Object.hasOwn(BLOCKS, type))) return null;
    return [x, y, z, type];
  }

  function record(x, y, z, type) {
    const key = keyOf(x, y, z);
    if (type === (baseline.get(key) || null)) edits.delete(key);   // changed back to natural: nothing to save
    else edits.set(key, [x, y, z, type]);
  }

  function captureBaseline() { baseline = new Map(world); }

  // A change made by another player
  function applyRemote(list) {
    const clean = (Array.isArray(list) ? list.slice(0, 2000) : []).map(cleanEdit).filter(Boolean);
    if (clean.length <= 4) clean.forEach(([x, y, z, type]) => {
      const old = world.get(keyOf(x, y, z));
      if (!type && old) spawnDebris(x, y, z, old);
    });
    applyBlockChanges(clean);
    clean.forEach(e => record(...e));
  }

  // On (re)connect: the server's world wins, and edits only we have are sent up
  function mergeFromServer(list) {
    const clean = (Array.isArray(list) ? list : []).map(cleanEdit).filter(Boolean);
    const known = new Set(clean.map(e => keyOf(e[0], e[1], e[2])));
    const pending = [...edits].filter(([key]) => !known.has(key)).map(([, e]) => e);
    applyBlockChanges(clean);
    clean.forEach(e => record(...e));
    if (pending.length) Net.send({ t: 'b', e: pending.slice(0, 2000) });
  }

  function replaceEdits(list) {
    world.clear();
    baseline.forEach((type, key) => world.set(key, type));
    edits.clear();
    list.forEach(([x, y, z, type]) => { if (type) setBlock(x, y, z, type); else world.delete(keyOf(x, y, z)); record(x, y, z, type); });
    buildWorldMeshes();
  }

  function exportJSON() {
    return {
      format: FORMAT, version: VERSION, exportedAt: new Date().toISOString(),
      world: { seed: CONFIG.seed, edits: [...edits.values()] },
      checkpoints: extras.checkpoints, avatar: extras.avatar, wallet: extras.wallet
    };
  }

  function download() {
    const blob = new Blob([JSON.stringify(exportJSON())], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `blockvale-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  async function importFile(file) {
    try {
      if (file.size > 2e6) throw new Error('That file is too large.');
      let data;
      try { data = JSON.parse(await file.text()); } catch { throw new Error('That file is not valid JSON.'); }
      if (!data || data.format !== FORMAT) throw new Error('That is not a Blockvale save file.');
      if (data.version !== VERSION) throw new Error(`Unsupported save version: ${data.version}.`);
      if (!data.world || data.world.seed !== CONFIG.seed) throw new Error('This save was made with a different world seed.');
      const list = (Array.isArray(data.world.edits) ? data.world.edits : []).slice(0, 20000).map(cleanEdit);
      if (list.some(e => !e)) throw new Error('The save contains invalid blocks.');

      extras.avatar = /^#[0-9a-f]{6}$/i.test(data.avatar && data.avatar.shirt) ? { shirt: data.avatar.shirt } : extras.avatar;
      const coins = data.wallet && data.wallet.coins;
      extras.wallet = { coins: Number.isInteger(coins) && coins >= 0 ? Math.min(coins, 1e9) : 0 };
      extras.checkpoints = (Array.isArray(data.checkpoints) ? data.checkpoints : [])
        .filter(c => Array.isArray(c) && c.length === 3 && c.every(Number.isFinite)).slice(0, 50);
      replaceEdits(list);
      return { ok: true, message: `Imported ${list.length} block changes.` };
    } catch (err) {
      return { ok: false, message: err.message || 'Import failed.' };
    }
  }

  events.on('blockBroken', e => record(e.x, e.y, e.z, null));
  events.on('blockPlaced', e => record(e.x, e.y, e.z, e.type));

  return { captureBaseline, applyRemote, mergeFromServer, exportJSON, download, importFile, edits, extras };
})();
