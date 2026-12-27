'use strict';
/* Blockvale: js/remote.js
   Other players: spawns their avatars and smooths movement between network updates. */

const Remote = {
  players: new Map(),   // id -> { avatar, name, target: [x, y, z, rotationY] }

  add(id, info) {
    if (this.players.has(id)) return;
    const avatar = createPlayer(info.color);
    const target = info.p || [0.5, 1, 0.5, 0];
    avatar.position.set(target[0], target[1], target[2]);
    avatar.model.position.copy(avatar.position);
    avatar.model.rotation.y = target[3];
    this.players.set(id, { avatar, name: info.name, target });
    events.emit('net:players', this.players.size);
  },

  remove(id) {
    const r = this.players.get(id);
    if (!r) return;
    scene.remove(r.avatar.model);
    r.avatar.model.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
    this.players.delete(id);
    events.emit('net:players', this.players.size);
  },

  clear() { [...this.players.keys()].forEach(id => this.remove(id)); },

  setTarget(id, p) { const r = this.players.get(id); if (r) r.target = p; },

  update(dt) {
    const k = 1 - Math.exp(-12 * dt);
    this.players.forEach(({ avatar: a, target: t }) => {
      const x = a.position.x, z = a.position.z;
      a.position.x += (t[0] - a.position.x) * k;
      a.position.y += (t[1] - a.position.y) * k;
      a.position.z += (t[2] - a.position.z) * k;
      const turn = t[3] - a.model.rotation.y;
      a.model.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * k;
      const speed = Math.hypot(a.position.x - x, a.position.z - z) / Math.max(dt, 0.001);
      a.walk = speed > 0.3 ? a.walk + speed * 2 * dt : 0;
      const swing = Math.sin(a.walk) * 0.7;
      a.limbs.forEach((limb, i) => limb.rotation.x = i % 2 ? -swing : swing);
      a.model.position.copy(a.position);
    });
  }
};
