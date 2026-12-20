// player.js
// The scooter: how it drives, and the dash.

import { MAP_WIDTH, MAP_HEIGHT, PLAYER, DASH, POWERUP_TYPES } from '../config.js';
import { clamp } from './helpers.js';

// How fast the scooter may go right now, in pixels per second.
// The AI uses this too, to guess how long a trip takes.
export function getTopSpeed(game) {
  const snowFactor = game.snow ? PLAYER.snowSpeed : 1;
  const baseSpeed = game.difficulty.topSpeed * snowFactor;
  const coffeeFactor = game.powerupTimeLeft.coffee > 0 ? POWERUP_TYPES.coffee.speedBoost : 1;
  const cityExtra = Math.min(PLAYER.speedUpMax, game.time * PLAYER.speedUpPerSecond);
  return (baseSpeed + cityExtra) * coffeeFactor;
}

// Start a dash, if one is allowed right now
export function startDash(game) {
  const player = game.player;
  if (game.isOver) return;
  if (player.stunTime > 0) return;       // no dashing right after a crash
  if (player.dashTimeLeft > 0) return;   // already dashing
  if (player.dashCooldown > 0) return;   // the last dash was too recent
  player.dashTimeLeft = DASH.duration;
  player.dashCooldown = DASH.cooldown;   // starts counting down once the dash is over
}

// The scooter does not jump to the speed you ask for: its speed slides toward
// it a little every frame. That is what makes it feel smooth.
//   target  the point to drive toward, like { x: 300, y: 200 } (the cursor)
//   keys    which arrow keys are held down, like { up: false, down: true, left: false, right: false }
export function movePlayer(game, dt, target, keys) {
  const player = game.player;
  const topSpeed = getTopSpeed(game);

  // Arrow keys: -1, 0 or 1 in each direction
  let keyX = 0;
  if (keys.right) keyX = keyX + 1;
  if (keys.left) keyX = keyX - 1;
  let keyY = 0;
  if (keys.down) keyY = keyY + 1;
  if (keys.up) keyY = keyY - 1;

  // The speed we would like to have
  let wantedSpeedX, wantedSpeedY;
  if (keyX !== 0 || keyY !== 0) {
    // Keys: full speed in that direction. Dividing by the length makes diagonal
    // movement just as fast as straight movement.
    const length = Math.hypot(keyX, keyY);
    wantedSpeedX = (keyX / length) * topSpeed;
    wantedSpeedY = (keyY / length) * topSpeed;
  } else {
    // Cursor: drive toward it, slower when it is close so we do not overshoot
    const toTargetX = target.x - player.x;
    const toTargetY = target.y - player.y;
    let distanceToTarget = Math.hypot(toTargetX, toTargetY);
    if (distanceToTarget === 0) distanceToTarget = 1;   // avoid dividing by zero
    const speed = Math.min(topSpeed, distanceToTarget * PLAYER.brakeNearTarget);
    wantedSpeedX = (toTargetX / distanceToTarget) * speed;
    wantedSpeedY = (toTargetY / distanceToTarget) * speed;
  }

  // The dash cooldown only starts counting once the dash itself is over
  if (player.dashTimeLeft <= 0 && player.dashCooldown > 0) {
    player.dashCooldown = Math.max(0, player.dashCooldown - dt);
  }

  if (player.stunTime > 0) {
    // Just crashed: no control, the scooter keeps sliding
    player.stunTime -= dt;
  } else if (player.dashTimeLeft > 0) {
    // Dashing: full dash speed in the direction we face, steering is ignored
    player.dashTimeLeft -= dt;
    player.speedX = Math.cos(player.angle) * DASH.speed;
    player.speedY = Math.sin(player.angle) * DASH.speed;
  } else {
    // Normal driving: move the speed part of the way toward the wanted speed
    const step = Math.min(1, dt * PLAYER.steeringSmoothness);
    player.speedX += (wantedSpeedX - player.speedX) * step;
    player.speedY += (wantedSpeedY - player.speedY) * step;
  }

  // Move, but stay on the map
  const margin = PLAYER.edgeMargin;
  player.x = clamp(player.x + player.speedX * dt, margin, MAP_WIDTH - margin);
  player.y = clamp(player.y + player.speedY * dt, margin, MAP_HEIGHT - margin);

  // Face the way we are going (only when actually moving)
  if (Math.hypot(player.speedX, player.speedY) > PLAYER.turnMinSpeed) {
    player.angle = Math.atan2(player.speedY, player.speedX);
  }

  // Remember the last few positions for the trail
  player.trail.push({ x: player.x, y: player.y });
  if (player.trail.length > PLAYER.trailLength) player.trail.shift();   // drop the oldest
}
