'use strict';
/* Blockvale: js/main.js
   Wires everything together and starts the game. Loaded last. */

/* ===== Start ===== */
generateWorld();
buildWorldMeshes();
Save.captureBaseline();   // remember the natural world so only changes are saved

const player = createPlayer(0xe4572e);
respawn(player);

// Order matters: move the player, then the camera, then block targeting.
Game.onUpdate(dt => {
  // Small physics steps keep collisions accurate
  const steps = Math.ceil(dt * 120);
  for (let i = 0; i < steps; i++) updatePlayer(player, dt / steps, i === 0, i === steps - 1);
});
Game.onUpdate(dt => updateCamera(player, dt));
Game.onUpdate(updateBlocks);
Game.onUpdate(dt => Remote.update(dt));
Game.onUpdate(dt => Net.update(dt, player));
Game.onUpdate(() => Chat.update());

Game.start();

HUD.init();
Chat.init();
Leaderboard.init();     // the game is already running; the network connects in the background
Net.connect();
