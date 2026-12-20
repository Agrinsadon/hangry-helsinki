// effects.js
// Things that are only for show: sparks, floating texts and the screen shake.
// They never change the rules. render.js draws them.
// The combo timer is updated here too, because it also counts down every frame.

import { EFFECTS } from '../config.js';
import { randomBetween } from './helpers.js';

// Move the sparks and texts, and calm down the screen shake
export function updateEffects(game, dt) {
  for (const particle of game.particles) {
    particle.x += particle.speedX * dt;
    particle.y += particle.speedY * dt;
    particle.speedX *= EFFECTS.particleFriction;   // slow down a little every frame
    particle.speedY *= EFFECTS.particleFriction;
    particle.lifeLeft -= dt;
  }
  game.particles = game.particles.filter((particle) => particle.lifeLeft > 0);

  for (const text of game.floatingTexts) {
    text.y -= EFFECTS.textRiseSpeed * dt;
    text.lifeLeft -= dt;
  }
  game.floatingTexts = game.floatingTexts.filter((text) => text.lifeLeft > 0);

  if (game.screenShake > 0) game.screenShake -= dt * EFFECTS.shakeFade;

  // No delivery in time: the combo is lost
  if (game.comboTimeLeft > 0) {
    game.comboTimeLeft -= dt;
    if (game.comboTimeLeft <= 0) game.combo = 1;
  }
}

// A small burst of sparks at x, y
export function addParticles(game, x, y, color, count) {
  const speed = EFFECTS.particleSpeed;
  for (let i = 0; i < count; i++) {
    game.particles.push({
      x: x,
      y: y,
      speedX: randomBetween(-speed, speed),
      speedY: randomBetween(-speed, speed),
      lifeLeft: randomBetween(0.3, 0.7),   // seconds
      color: color,
      size: randomBetween(2, 5),           // pixels
    });
  }
}

// A text that rises and fades, like '+300' or 'MIND THE TRAM'
export function addFloatingText(game, x, y, text, color) {
  game.floatingTexts.push({ x: x, y: y, text: text, color: color, lifeLeft: EFFECTS.textLifeTime });
}
