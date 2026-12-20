// powerups.js
// Power ups appear on the map now and then. Drive over one to grab it.
// What they do is not here: coffee is used in player.js (getTopSpeed),
// the bag in orders.js (step 3, food does not cool down).

import { MAP_WIDTH, MAP_HEIGHT, RESTAURANTS, ORDERS, POWERUP, POWERUP_TYPES } from '../config.js';
import { randomBetween, randomItem, distance } from './helpers.js';
import { addParticles, addFloatingText } from './effects.js';

// A new random power up on the map, not too close to the restaurants or the player
export function spawnPowerup(game) {
  const placesToAvoid = [...RESTAURANTS, game.player];   // '...' copies the restaurants into the new list

  // Try random places until one is far enough from everything
  let x, y;
  let tooClose;
  do {
    x = randomBetween(ORDERS.mapMargin, MAP_WIDTH - ORDERS.mapMargin);
    y = randomBetween(ORDERS.mapMargin, MAP_HEIGHT - ORDERS.mapMarginBottom);
    tooClose = false;
    for (const place of placesToAvoid) {
      if (distance(x, y, place.x, place.y) < POWERUP.minDistance) {
        tooClose = true;
        break;
      }
    }
  } while (tooClose);

  game.powerups.push({
    type: randomItem(Object.keys(POWERUP_TYPES)),   // 'coffee' or 'bag'
    x: x,
    y: y,
    lifeLeft: POWERUP.lifeTime,   // seconds until it disappears
  });
}

export function updatePowerups(game, dt) {
  const player = game.player;

  // Active effects run out
  for (const type in game.powerupTimeLeft) {
    game.powerupTimeLeft[type] = Math.max(0, game.powerupTimeLeft[type] - dt);
  }

  // Time for a new one on the map?
  game.nextPowerupIn -= dt;
  if (game.nextPowerupIn <= 0) {
    game.nextPowerupIn = randomBetween(POWERUP.every[0], POWERUP.every[1]);
    spawnPowerup(game);
  }

  for (const powerup of game.powerups) {
    powerup.lifeLeft -= dt;

    // Grabbed?
    if (distance(player.x, player.y, powerup.x, powerup.y) < POWERUP.reach) {
      const type = POWERUP_TYPES[powerup.type];
      game.powerupTimeLeft[powerup.type] = type.duration;   // grabbing the same one again restarts its time
      powerup.lifeLeft = 0;                                 // used up: removed just below
      addParticles(game, powerup.x, powerup.y, type.color, 14);
      addFloatingText(game, powerup.x, powerup.y - 24, type.text, type.color);
      game.sounds.push('pickup');
    }
  }

  // Forget the ones that were grabbed or ran out of time
  game.powerups = game.powerups.filter((powerup) => powerup.lifeLeft > 0);
}
