// render.js
// Draws the current game state onto the canvas. This file only reads the game,
// it never changes it. That separation keeps both sides simple.

import { W, H, DASH, BUILDINGS, PARKS, WATER, RESTAURANTS, TRAM_LEN, POWERUP, POWERUP_TYPES } from './config.js';

// Rounded rectangle path helper
function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function render(ctx, g, time) {
  ctx.save();
  if (g.shake > 0) ctx.translate((Math.random() * 2 - 1) * g.shake, (Math.random() * 2 - 1) * g.shake);

  drawCity(ctx, g, time);
  drawTramTracks(ctx, g);
  drawDropoffs(ctx, g, time);
  drawRestaurants(ctx, g, time);
  drawPowerups(ctx, g, time);
  drawTrams(ctx, g);
  drawParticles(ctx, g);
  drawPlayer(ctx, g);
  drawDashRing(ctx, g);
  drawGulls(ctx, g);
  drawFloats(ctx, g);
  if (g.snow) drawSnow(ctx, time);

  ctx.restore();
}

function drawCity(ctx, g, time) {
  // ground
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, '#0e1622'); grad.addColorStop(1, '#0a0f17');
  ctx.fillStyle = grad; ctx.fillRect(-20, -20, W + 40, H + 40);

  // roads under the tram lanes, for a city feel
  ctx.strokeStyle = '#161f2c'; ctx.lineWidth = 40; ctx.lineCap = 'round';
  for (const tr of g.trams) {
    ctx.beginPath();
    if (tr.axis === 'h') { ctx.moveTo(0, tr.lane); ctx.lineTo(W, tr.lane); }
    else { ctx.moveTo(tr.lane, 0); ctx.lineTo(tr.lane, H); }
    ctx.stroke();
  }

  // parks and water
  for (const p of PARKS) { ctx.fillStyle = '#16351f'; rr(ctx, p[0], p[1], p[2], p[3], 14); ctx.fill(); }
  for (const w of WATER) { ctx.fillStyle = '#0c2838'; ctx.fillRect(w[0], w[1], w[2], w[3]); }

  // buildings with a soft top highlight and a few lit windows
  BUILDINGS.forEach((b, i) => {
    ctx.fillStyle = i % 2 ? '#141d2a' : '#121a27';
    rr(ctx, b[0], b[1], b[2], b[3], 10); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.03)';
    rr(ctx, b[0], b[1], b[2], 10, 6); ctx.fill();
    ctx.fillStyle = 'rgba(255,220,120,.06)';
    for (let wx = b[0] + 12; wx < b[0] + b[2] - 10; wx += 20)
      for (let wy = b[1] + 16; wy < b[1] + b[3] - 10; wy += 22)
        ctx.fillRect(wx, wy, 8, 10);
  });
}

function drawTramTracks(ctx, g) {
  ctx.strokeStyle = 'rgba(255,194,77,.12)'; ctx.lineWidth = 22;
  ctx.setLineDash([2, 18]); ctx.lineCap = 'round';
  for (const tr of g.trams) {
    ctx.beginPath();
    if (tr.axis === 'h') { ctx.moveTo(0, tr.lane); ctx.lineTo(W, tr.lane); }
    else { ctx.moveTo(tr.lane, 0); ctx.lineTo(tr.lane, H); }
    ctx.stroke();
  }
  ctx.setLineDash([]);
}

function drawDropoffs(ctx, g, time) {
  for (const o of g.carry) {
    ctx.strokeStyle = o.col; ctx.globalAlpha = 0.25; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(g.player.x, g.player.y); ctx.lineTo(o.dx, o.dy); ctx.stroke();
    ctx.globalAlpha = 1;
    const pulse = 3 * Math.sin(time * 6);
    ctx.fillStyle = o.col; ctx.shadowColor = o.col; ctx.shadowBlur = 16;
    ctx.beginPath(); ctx.arc(o.dx, o.dy, 8 + pulse * 0.4, 0, 7); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#04121a'; ctx.font = 'bold 11px system-ui'; ctx.textAlign = 'center';
    ctx.fillText('▾', o.dx, o.dy + 4);
  }
}

function drawRestaurants(ctx, g, time) {
  RESTAURANTS.forEach((r, ri) => {
    const waiting = g.waiting[ri].length;
    if (waiting) { ctx.shadowColor = '#ffc24d'; ctx.shadowBlur = 18 + 6 * Math.sin(time * 5); }
    ctx.fillStyle = '#ffc24d'; rr(ctx, r.x - 16, r.y - 16, 32, 32, 9); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.font = '18px system-ui'; ctx.textAlign = 'center'; ctx.fillText(r.emoji, r.x, r.y + 6);
    if (waiting) {
      ctx.fillStyle = '#ff5d78'; ctx.beginPath(); ctx.arc(r.x + 16, r.y - 16, 9, 0, 7); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.font = 'bold 12px system-ui'; ctx.fillText(waiting, r.x + 16, r.y - 12);
    }
  });
}

// Power ups on the map: a glowing circle, so they stand out from the square
// restaurants. They blink when they are about to disappear.
function drawPowerups(ctx, g, time) {
  for (const u of g.powerups) {
    if (u.life < POWERUP.blink && Math.sin(time * 18) < 0) continue;   // blinked off
    const t = POWERUP_TYPES[u.type];
    const y = u.y + 3 * Math.sin(time * 4);   // gentle bobbing
    ctx.fillStyle = '#141d2a'; ctx.strokeStyle = t.color; ctx.lineWidth = 3;
    ctx.shadowColor = t.color; ctx.shadowBlur = 18;
    ctx.beginPath(); ctx.arc(u.x, y, 17, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#fff'; ctx.font = '18px system-ui'; ctx.textAlign = 'center';
    ctx.fillText(t.emoji, u.x, y + 6);
  }
}

function drawTrams(ctx, g) {
  for (const tr of g.trams) {
    const b = tr.axis === 'h'
      ? { x: tr.p, y: tr.lane - 13, w: TRAM_LEN, h: 26 }
      : { x: tr.lane - 13, y: tr.p, w: 26, h: TRAM_LEN };
    ctx.fillStyle = '#2f4b6e'; rr(ctx, b.x, b.y, b.w, b.h, 8); ctx.fill();
    ctx.fillStyle = '#8fb4e0';
    if (tr.axis === 'h') for (let i = 14; i < b.w - 10; i += 22) { rr(ctx, b.x + i, b.y + 6, 12, 14, 3); ctx.fill(); }
    else for (let i = 14; i < b.h - 10; i += 22) { rr(ctx, b.x + 6, b.y + i, 14, 12, 3); ctx.fill(); }
    ctx.font = '15px system-ui'; ctx.textAlign = 'center'; ctx.fillText('🚊', b.x + b.w / 2, b.y + b.h / 2 + 5);
  }
}

function drawParticles(ctx, g) {
  for (const p of g.parts) {
    ctx.globalAlpha = Math.max(0, Math.min(1, p.life * 1.6));
    ctx.fillStyle = p.col; ctx.beginPath(); ctx.arc(p.x, p.y, p.sz, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawPlayer(ctx, g) {
  const p = g.player;
  // fading trail
  for (let i = 0; i < p.trail.length; i++) {
    const t = p.trail[i];
    ctx.globalAlpha = (i / p.trail.length) * 0.4;
    ctx.fillStyle = '#1ad0f0'; ctx.beginPath(); ctx.arc(t.x, t.y, 7 * (i / p.trail.length), 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
  // body
  ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.ang);
  ctx.shadowColor = '#1ad0f0'; ctx.shadowBlur = 14;
  ctx.fillStyle = p.stun > 0 ? '#ff5d78' : '#1ad0f0'; rr(ctx, -13, -9, 26, 18, 7); ctx.fill();
  ctx.shadowBlur = 0; ctx.restore();
  ctx.font = '20px system-ui'; ctx.textAlign = 'center';
  ctx.fillText(p.stun > 0 ? '💥' : '🛵', p.x, p.y + 7);
}

// Dash cooldown: a ring around the scooter that fills up, then disappears when
// the dash is ready again.
function drawDashRing(ctx, g) {
  const p = g.player;
  if (p.dashCd <= 0) return;
  const ready = 1 - p.dashCd / DASH.cooldown;   // 0 = just dashed, 1 = ready
  const top = -Math.PI / 2;                     // start filling from 12 o'clock
  ctx.lineWidth = DASH.ringWidth; ctx.lineCap = 'round';
  // faint full circle behind
  ctx.strokeStyle = 'rgba(255,255,255,.15)';
  ctx.beginPath(); ctx.arc(p.x, p.y, DASH.ringRadius, 0, Math.PI * 2); ctx.stroke();
  // bright part that grows as the dash recharges
  ctx.strokeStyle = '#1ad0f0';
  ctx.beginPath(); ctx.arc(p.x, p.y, DASH.ringRadius, top, top + ready * Math.PI * 2); ctx.stroke();
}

function drawGulls(ctx, g) {
  ctx.font = '20px system-ui'; ctx.textAlign = 'center';
  for (const gu of g.gulls) ctx.fillText('🐦', gu.x, gu.y);
}

function drawFloats(ctx, g) {
  for (const f of g.floats) {
    ctx.globalAlpha = Math.max(0, Math.min(1, f.life));
    ctx.fillStyle = f.col; ctx.font = 'bold 14px system-ui'; ctx.textAlign = 'center';
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;
}

function drawSnow(ctx, time) {
  ctx.fillStyle = 'rgba(220,235,255,.5)';
  for (let i = 0; i < 70; i++) {
    const x = (i * 137 + time * 40) % W;
    const y = (i * 83 + time * 70) % H;
    ctx.fillRect(x, y, 2, 2);
  }
}
