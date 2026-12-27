'use strict';
// Storage adapter. The server only talks to this contract, so swapping in a real database
// later (Postgres, Redis, Upstash...) means writing one class here and nothing else.
//   async get(key) -> value | null      async set(key, value)
//   async delete(key)                   async list(prefix) -> keys      async flush()
// Free Render disks are wiped on every deploy and restart, so treat both adapters as best effort.
const fs = require('fs');
const path = require('path');

class MemoryStorage {
  constructor() { this.data = new Map(); }
  async get(key) { return this.data.has(key) ? structuredClone(this.data.get(key)) : null; }
  async set(key, value) { this.data.set(key, structuredClone(value)); }
  async delete(key) { this.data.delete(key); }
  async list(prefix = '') { return [...this.data.keys()].filter(k => k.startsWith(prefix)); }
  async flush() {}
}

class JsonFileStorage extends MemoryStorage {
  constructor(file) {
    super();
    this.file = file;
    this.timer = null;
    try { this.data = new Map(Object.entries(JSON.parse(fs.readFileSync(file, 'utf8')))); } catch { /* first run */ }
  }
  async set(key, value) { await super.set(key, value); this.schedule(); }
  async delete(key) { await super.delete(key); this.schedule(); }
  schedule() { if (!this.timer) this.timer = setTimeout(() => this.flush(), 2000); }
  async flush() {
    clearTimeout(this.timer);
    this.timer = null;
    const tmp = this.file + '.tmp';
    try {
      await fs.promises.mkdir(path.dirname(this.file), { recursive: true });
      await fs.promises.writeFile(tmp, JSON.stringify(Object.fromEntries(this.data)));
      await fs.promises.rename(tmp, this.file);   // atomic, so a crash never leaves half a file
    } catch (err) { console.warn('[storage] could not write:', err.message); }
  }
}

// STORAGE=memory (default) or STORAGE=json (optional STORAGE_FILE=/path/store.json)
function createStorage() {
  if (process.env.STORAGE === 'json') {
    return new JsonFileStorage(process.env.STORAGE_FILE || path.join(__dirname, 'data', 'store.json'));
  }
  return new MemoryStorage();
}

module.exports = { createStorage, MemoryStorage, JsonFileStorage };
