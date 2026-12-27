'use strict';
/* Blockvale: js/blocks.js
   Block types and their textures. Add new blocks here. */

/* ===== Block types (add new blocks here) ===== */
function texture(color, topStrip) {
  const c = document.createElement('canvas');
  c.width = c.height = 16;
  const g = c.getContext('2d');
  for (let x = 0; x < 16; x++) {
    for (let y = 0; y < 16; y++) {
      const base = topStrip && y < 3 + (x % 3 === 0) ? topStrip : color;
      g.fillStyle = '#' + new THREE.Color(base).multiplyScalar(0.88 + Math.random() * 0.22).getHexString();
      g.fillRect(x, y, 1, 1);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.magFilter = t.minFilter = THREE.NearestFilter;
  return t;
}
const mat = (color, strip) => new THREE.MeshLambertMaterial({ map: texture(color, strip) });

const dirt = mat('#8b5a32');
const grassSide = mat('#8b5a32', '#5cae3f');
const BLOCKS = {
  grass:  [grassSide, grassSide, mat('#5cae3f'), dirt, grassSide, grassSide],
  dirt:   dirt,
  stone:  mat('#8a8f93'),
  wood:   mat('#6e4a28'),
  leaves: mat('#2f7d32'),
  plank:  mat('#c4975a')
};
