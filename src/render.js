// render.js
// Draws the game onto the canvas, about 60 times a second.
// It only reads the game, it never changes it.
//
// A few canvas basics, used all over this file:
//   ctx                    the "pen" that draws on the canvas
//   ctx.fillStyle = ...    the colour for filled shapes
//   ctx.beginPath()        start a new shape, then add lines, circles... to it
//   ctx.fill()             paint the inside of that shape
//   ctx.stroke()           paint only its outline
//   ctx.globalAlpha = 0.5  everything after this is half see-through (1 = solid)
//   ctx.shadowBlur = 16    a soft glow around what is drawn next (0 = none)
// The order matters: what is drawn later lies on top.

import {
  MAP_WIDTH, MAP_HEIGHT, DASH, BUILDINGS, PARKS, WATER, RESTAURANTS, POWERUP, POWERUP_TYPES,
} from './config.js';
import { getTramRectangle } from './game/trams.js';

const FULL_CIRCLE = Math.PI * 2;   // a full turn, in radians

// The colours used more than once
const CYAN = '#1ad0f0';
const AMBER = '#ffc24d';
const RED = '#ff5d78';

// Add a rectangle with rounded corners to the current shape
function roundedRectangle(ctx, x, y, width, height, radius) {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + width, y, x + width, y + height, radius);   // top right corner
  ctx.arcTo(x + width, y + height, x, y + height, radius);  // bottom right corner
  ctx.arcTo(x, y + height, x, y, radius);                   // bottom left corner
  ctx.arcTo(x, y, x + width, y, radius);                    // top left corner
  ctx.closePath();
}

// Add a filled circle
function fillCircle(ctx, x, y, radius) {
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, FULL_CIRCLE);
  ctx.fill();
}

// Draw the whole game. 'time' is in seconds and only used for animations.
export function render(ctx, game, time) {
  ctx.save();   // remember the pen settings, so ctx.restore() below can undo the shake

  // Screen shake: move everything a random bit, a little less every frame
  if (game.screenShake > 0) {
    const shakeX = (Math.random() * 2 - 1) * game.screenShake;
    const shakeY = (Math.random() * 2 - 1) * game.screenShake;
    ctx.translate(shakeX, shakeY);
  }

  drawCity(ctx, game);
  drawTramTracks(ctx, game);
  drawDropOffs(ctx, game, time);
  drawRestaurants(ctx, game, time);
  drawPowerups(ctx, game, time);
  drawTrams(ctx, game);
  drawParticles(ctx, game);
  drawPlayer(ctx, game);
  drawDashRing(ctx, game);
  drawGulls(ctx, game);
  drawFloatingTexts(ctx, game);
  if (game.snow) drawSnow(ctx, time);

  ctx.restore();
}

// The ground, the roads, parks, water and buildings
function drawCity(ctx, game) {
  // Ground: a colour that goes from a bit lighter at the top to darker at the bottom
  const gradient = ctx.createLinearGradient(0, 0, 0, MAP_HEIGHT);
  gradient.addColorStop(0, '#0e1622');
  gradient.addColorStop(1, '#0a0f17');
  ctx.fillStyle = gradient;
  ctx.fillRect(-20, -20, MAP_WIDTH + 40, MAP_HEIGHT + 40);   // a bit bigger, so the shake shows no edge

  // A wide dark road under each tram lane
  ctx.strokeStyle = '#161f2c';
  ctx.lineWidth = 40;
  ctx.lineCap = 'round';
  for (const tram of game.trams) {
    drawLaneLine(ctx, tram);
  }

  for (const park of PARKS) {
    ctx.fillStyle = '#16351f';
    roundedRectangle(ctx, park[0], park[1], park[2], park[3], 14);
    ctx.fill();
  }
  for (const water of WATER) {
    ctx.fillStyle = '#0c2838';
    ctx.fillRect(water[0], water[1], water[2], water[3]);
  }

  // Buildings: a block, a light strip on top, and a grid of dim windows
  for (let i = 0; i < BUILDINGS.length; i++) {
    const [x, y, width, height] = BUILDINGS[i];   // take the four numbers out of the list
    ctx.fillStyle = i % 2 === 1 ? '#141d2a' : '#121a27';   // every other building a bit lighter
    roundedRectangle(ctx, x, y, width, height, 10);
    ctx.fill();

    ctx.fillStyle = 'rgba(255,255,255,.03)';
    roundedRectangle(ctx, x, y, width, 10, 6);
    ctx.fill();

    ctx.fillStyle = 'rgba(255,220,120,.06)';
    for (let windowX = x + 12; windowX < x + width - 10; windowX += 20) {
      for (let windowY = y + 16; windowY < y + height - 10; windowY += 22) {
        ctx.fillRect(windowX, windowY, 8, 10);
      }
    }
  }
}

// A line along the whole lane of a tram (used for the road and the tracks)
function drawLaneLine(ctx, tram) {
  ctx.beginPath();
  if (tram.direction === 'horizontal') {
    ctx.moveTo(0, tram.lane);
    ctx.lineTo(MAP_WIDTH, tram.lane);
  } else {
    ctx.moveTo(tram.lane, 0);
    ctx.lineTo(tram.lane, MAP_HEIGHT);
  }
  ctx.stroke();
}

// Dotted yellow tracks on the roads
function drawTramTracks(ctx, game) {
  ctx.strokeStyle = 'rgba(255,194,77,.12)';
  ctx.lineWidth = 22;
  ctx.setLineDash([2, 18]);   // 2 pixels line, 18 pixels gap
  ctx.lineCap = 'round';
  for (const tram of game.trams) {
    drawLaneLine(ctx, tram);
  }
  ctx.setLineDash([]);        // back to solid lines
}

// For every carried order: a faint line from the scooter and a pulsing dot where it must go
function drawDropOffs(ctx, game, time) {
  const player = game.player;
  for (const order of game.carried) {
    ctx.strokeStyle = order.color;
    ctx.globalAlpha = 0.25;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(player.x, player.y);
    ctx.lineTo(order.dropX, order.dropY);
    ctx.stroke();
    ctx.globalAlpha = 1;

    const pulse = 3 * Math.sin(time * 6);   // goes up and down between -3 and 3
    ctx.fillStyle = order.color;
    ctx.shadowColor = order.color;
    ctx.shadowBlur = 16;
    fillCircle(ctx, order.dropX, order.dropY, 8 + pulse * 0.4);
    ctx.shadowBlur = 0;

    ctx.fillStyle = '#04121a';
    ctx.font = 'bold 11px system-ui';
    ctx.textAlign = 'center';
    ctx.fillText('▾', order.dropX, order.dropY + 4);
  }
}

// Yellow squares with the food emoji. A red badge shows how many orders wait there.
function drawRestaurants(ctx, game, time) {
  for (let i = 0; i < RESTAURANTS.length; i++) {
    const restaurant = RESTAURANTS[i];
    const waitingCount = game.waiting[i].length;

    if (waitingCount > 0) {   // food waiting: let it glow
      ctx.shadowColor = AMBER;
      ctx.shadowBlur = 18 + 6 * Math.sin(time * 5);
    }
    ctx.fillStyle = AMBER;
    roundedRectangle(ctx, restaurant.x - 16, restaurant.y - 16, 32, 32, 9);
    ctx.fill();
    ctx.shadowBlur = 0;

    ctx.font = '18px system-ui';
    ctx.textAlign = 'center';
    ctx.fillText(restaurant.emoji, restaurant.x, restaurant.y + 6);

    if (waitingCount > 0) {
      ctx.fillStyle = RED;
      fillCircle(ctx, restaurant.x + 16, restaurant.y - 16, 9);
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 12px system-ui';
      ctx.fillText(waitingCount, restaurant.x + 16, restaurant.y - 12);
    }
  }
}

// Power ups: a glowing circle, so they look different from the square restaurants.
// They blink when they are about to disappear.
function drawPowerups(ctx, game, time) {
  for (const powerup of game.powerups) {
    const almostGone = powerup.lifeLeft < POWERUP.blinkTime;
    const blinkedOff = Math.sin(time * 18) < 0;   // true about half of the time, quickly switching
    if (almostGone && blinkedOff) continue;       // skip drawing it this frame

    const type = POWERUP_TYPES[powerup.type];
    const y = powerup.y + 3 * Math.sin(time * 4);   // bob gently up and down
    ctx.fillStyle = '#141d2a';
    ctx.strokeStyle = type.color;
    ctx.lineWidth = 3;
    ctx.shadowColor = type.color;
    ctx.shadowBlur = 18;
    ctx.beginPath();
    ctx.arc(powerup.x, y, 17, 0, FULL_CIRCLE);
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;

    ctx.fillStyle = '#fff';
    ctx.font = '18px system-ui';
    ctx.textAlign = 'center';
    ctx.fillText(type.emoji, powerup.x, y + 6);
  }
}

// Blue trams with a row of windows
function drawTrams(ctx, game) {
  for (const tram of game.trams) {
    const box = getTramRectangle(tram);
    ctx.fillStyle = '#2f4b6e';
    roundedRectangle(ctx, box.x, box.y, box.width, box.height, 8);
    ctx.fill();

    ctx.fillStyle = '#8fb4e0';
    if (tram.direction === 'horizontal') {
      for (let i = 14; i < box.width - 10; i += 22) {
        roundedRectangle(ctx, box.x + i, box.y + 6, 12, 14, 3);
        ctx.fill();
      }
    } else {
      for (let i = 14; i < box.height - 10; i += 22) {
        roundedRectangle(ctx, box.x + 6, box.y + i, 14, 12, 3);
        ctx.fill();
      }
    }

    ctx.font = '15px system-ui';
    ctx.textAlign = 'center';
    ctx.fillText('🚊', box.x + box.width / 2, box.y + box.height / 2 + 5);
  }
}

// Sparks fade out at the end of their life
function drawParticles(ctx, game) {
  for (const particle of game.particles) {
    ctx.globalAlpha = Math.max(0, Math.min(1, particle.lifeLeft * 1.6));
    ctx.fillStyle = particle.color;
    fillCircle(ctx, particle.x, particle.y, particle.size);
  }
  ctx.globalAlpha = 1;
}

// The scooter: a fading trail, a glowing body that turns, and the emoji on top
function drawPlayer(ctx, game) {
  const player = game.player;

  // Trail: the oldest dots are the smallest and the most see-through
  for (let i = 0; i < player.trail.length; i++) {
    const dot = player.trail[i];
    const age = i / player.trail.length;   // 0 = oldest, almost 1 = newest
    ctx.globalAlpha = age * 0.4;
    ctx.fillStyle = CYAN;
    fillCircle(ctx, dot.x, dot.y, 7 * age);
  }
  ctx.globalAlpha = 1;

  // Body: move the pen to the scooter and turn it, so the body points where it drives
  const isStunned = player.stunTime > 0;
  ctx.save();
  ctx.translate(player.x, player.y);
  ctx.rotate(player.angle);
  ctx.shadowColor = CYAN;
  ctx.shadowBlur = 14;
  ctx.fillStyle = isStunned ? RED : CYAN;
  roundedRectangle(ctx, -13, -9, 26, 18, 7);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.restore();   // the pen is back where it was, not turned

  ctx.font = '20px system-ui';
  ctx.textAlign = 'center';
  ctx.fillText(isStunned ? '💥' : '🛵', player.x, player.y + 7);
}

// Dash cooldown: a ring around the scooter that fills up, and disappears when
// you can dash again
function drawDashRing(ctx, game) {
  const player = game.player;
  if (player.dashCooldown <= 0) return;

  const ready = 1 - player.dashCooldown / DASH.cooldown;   // 0 = just dashed, 1 = ready
  const twelveOClock = -Math.PI / 2;                       // angles start at 3 o'clock
  ctx.lineWidth = DASH.ringWidth;
  ctx.lineCap = 'round';

  // A faint full circle behind
  ctx.strokeStyle = 'rgba(255,255,255,.15)';
  ctx.beginPath();
  ctx.arc(player.x, player.y, DASH.ringRadius, 0, FULL_CIRCLE);
  ctx.stroke();

  // The bright part, which grows as the dash recharges
  ctx.strokeStyle = CYAN;
  ctx.beginPath();
  ctx.arc(player.x, player.y, DASH.ringRadius, twelveOClock, twelveOClock + ready * FULL_CIRCLE);
  ctx.stroke();
}

function drawGulls(ctx, game) {
  ctx.font = '20px system-ui';
  ctx.textAlign = 'center';
  for (const gull of game.gulls) {
    ctx.fillText('🐦', gull.x, gull.y);
  }
}

// Texts like '+300' fade out during their last second
function drawFloatingTexts(ctx, game) {
  for (const text of game.floatingTexts) {
    ctx.globalAlpha = Math.max(0, Math.min(1, text.lifeLeft));
    ctx.fillStyle = text.color;
    ctx.font = 'bold 14px system-ui';
    ctx.textAlign = 'center';
    ctx.fillText(text.text, text.x, text.y);
  }
  ctx.globalAlpha = 1;
}

// 70 snowflakes. Each one moves with time, and '%' (the remainder after dividing)
// makes it start again at the top or left when it leaves the map.
function drawSnow(ctx, time) {
  ctx.fillStyle = 'rgba(220,235,255,.5)';
  for (let i = 0; i < 70; i++) {
    const x = (i * 137 + time * 40) % MAP_WIDTH;
    const y = (i * 83 + time * 70) % MAP_HEIGHT;
    ctx.fillRect(x, y, 2, 2);
  }
}
