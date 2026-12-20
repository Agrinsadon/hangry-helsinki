// gulls.js
// Every few seconds a seagull dives at you, but only when you carry food.
// If it reaches you, it steals one order and flies away.

import { MAP_WIDTH, GULLS, GULL_TEXTS } from '../config.js';
import { randomBetween, randomItem, clamp } from './helpers.js';
import { addParticles, addFloatingText } from './effects.js';
import { removeOrder } from './orders.js';

export function updateGulls(game, dt) {
  const player = game.player;

  // Time for a new seagull?
  game.nextGullIn -= dt;
  if (game.nextGullIn <= 0 && game.carried.length > 0) {
    const gullEvery = game.difficulty.gullEvery;
    game.nextGullIn = randomBetween(gullEvery[0], gullEvery[1]);
    game.gulls.push({
      x: randomBetween(0, MAP_WIDTH),
      y: -20,                    // just above the top of the map
      state: 'diving',           // 'diving' at you, or 'fleeing' with the food
      lifeLeft: GULLS.lifeTime,  // seconds before it gives up
    });
  }

  for (const gull of game.gulls) {
    if (gull.state === 'diving') {
      // Fly straight at the scooter
      const toPlayerX = player.x - gull.x;
      const toPlayerY = player.y - gull.y;
      let distanceToPlayer = Math.hypot(toPlayerX, toPlayerY);
      if (distanceToPlayer === 0) distanceToPlayer = 1;   // avoid dividing by zero
      gull.x += (toPlayerX / distanceToPlayer) * GULLS.diveSpeed * dt;
      gull.y += (toPlayerY / distanceToPlayer) * GULLS.diveSpeed * dt;

      // Close enough: steal a random carried order
      if (distanceToPlayer < GULLS.reach && game.carried.length > 0) {
        const index = Math.floor(Math.random() * game.carried.length);
        const stolen = game.carried[index];
        game.carried.splice(index, 1);    // splice(index, 1) removes 1 item at that index
        removeOrder(game, stolen);
        gull.state = 'fleeing';
        game.patience = clamp(game.patience - GULLS.penalty, 0, game.maxPatience);
        addParticles(game, gull.x, gull.y, '#ffffff', 10);
        addFloatingText(game, gull.x, gull.y - 16, randomItem(GULL_TEXTS), '#ffffff');
        game.sounds.push('gull');
      }
    } else {
      // Fleeing: up and to the right
      gull.y -= GULLS.fleeUp * dt;
      gull.x += GULLS.fleeSide * dt;
    }
    gull.lifeLeft -= dt;
  }

  // Forget the seagulls that gave up or flew off the top of the map
  game.gulls = game.gulls.filter((gull) => gull.lifeLeft > 0 && gull.y > -40);
}
