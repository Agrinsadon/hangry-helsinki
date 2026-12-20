// trams.js
// The trams: they drive along their lanes, and you crash if you drive into one.

import { MAP_WIDTH, MAP_HEIGHT, TRAMS, CRASH_TEXTS } from '../config.js';
import { randomItem } from './helpers.js';
import { addParticles, addFloatingText } from './effects.js';

// How fast the trams drive right now, in pixels per second.
// They get a little faster every second. The AI uses this too, to see trams coming.
export function getTramSpeed(game) {
  return game.difficulty.tramSpeed * (1 + game.time * TRAMS.speedUpPerSecond);
}

// The rectangle a tram covers: { x, y, width, height }.
// 'position' is how far along its lane the tram is. Leave it out to use where it is now.
// render.js and the AI use this too, so everybody agrees where a tram is.
export function getTramRectangle(tram, position = tram.position) {
  if (tram.direction === 'horizontal') {
    return { x: position, y: tram.lane - TRAMS.width / 2, width: TRAMS.length, height: TRAMS.width };
  }
  return { x: tram.lane - TRAMS.width / 2, y: position, width: TRAMS.width, height: TRAMS.length };
}

// Is the point x, y inside the rectangle, made 'margin' pixels bigger on every side?
export function isInsideRectangle(x, y, box, margin) {
  const insideX = x > box.x - margin && x < box.x + box.width + margin;
  const insideY = y > box.y - margin && y < box.y + box.height + margin;
  return insideX && insideY;
}

// Move the trams and check if the scooter drove into one
export function moveTrams(game, dt) {
  const player = game.player;

  for (const tram of game.trams) {
    // Drive
    tram.position += getTramSpeed(game) * tram.heading * dt;

    // Off the map on one side? Come back on the other side.
    const laneLength = tram.direction === 'horizontal' ? MAP_WIDTH : MAP_HEIGHT;
    if (tram.position > laneLength + TRAMS.length) tram.position = -TRAMS.length;
    if (tram.position < -TRAMS.length) tram.position = laneLength + TRAMS.length;

    // Crash: the scooter is inside the tram's rectangle, made a bit bigger
    const hit = isInsideRectangle(player.x, player.y, getTramRectangle(tram), TRAMS.hitMargin);
    const alreadyStunned = player.stunTime > 0;

    if (hit && !alreadyStunned) {
      player.stunTime = TRAMS.stunTime;
      player.speedX *= TRAMS.bounce;
      player.speedY *= TRAMS.bounce;
      player.dashTimeLeft = 0;             // a crash ends the dash
      game.combo = 1;                      // and the combo
      game.comboTimeLeft = 0;
      game.screenShake = TRAMS.shake;
      addParticles(game, player.x, player.y, '#ff5d78', 14);
      addFloatingText(game, player.x, player.y - 24, randomItem(CRASH_TEXTS), '#ff5d78');
      game.sounds.push('crash');
    }
  }
}
