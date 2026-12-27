'use strict';
/* Blockvale: js/engine.js
   Renderer, scene, lights and the shared game loop. */

/* ===== Renderer and scene ===== */
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x8fd0ff);
scene.fog = new THREE.Fog(0x8fd0ff, 25, 60);
const camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.1, 200);

scene.add(new THREE.HemisphereLight(0xffffff, 0x556644, 0.75));
const sun = new THREE.DirectionalLight(0xfff2cc, 0.6);
sun.position.set(10, 20, 6);
scene.add(sun);

/* ===== Game loop ===== */
// Systems register an update function; each runs once per frame, in the order added.
const Game = {
  updaters: [],
  onUpdate(fn) { this.updaters.push(fn); },
  start() {
    const clock = new THREE.Clock();
    renderer.setAnimationLoop(() => {
      const dt = Math.min(clock.getDelta(), 0.05);
      this.updaters.forEach(fn => fn(dt));
      renderer.render(scene, camera);
    });
  }
};
