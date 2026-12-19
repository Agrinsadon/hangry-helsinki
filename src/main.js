// main.js
// The glue. Sets up the canvas, reads input, runs the loop, plays sounds and
// updates the HUD and the start / game over screens.

import { W, H, API, DIFFICULTIES, POWERUP_TYPES } from './config.js';
import { Game } from './game.js';
import { render } from './render.js';

const canvas = document.getElementById('cv');
const ctx = canvas.getContext('2d');

let game = null;
let diffKey = 'normal';   // difficulty of the current game, sent with the score
let running = false;
let soundOn = true;

// ---- input -----------------------------------------------------------------
const steer = { x: W / 2, y: H / 2 };     // where the scooter drives toward
const keys = { up: false, down: false, left: false, right: false };

function pointerTo(e) {
  const r = canvas.getBoundingClientRect();
  steer.x = ((e.clientX - r.left) / r.width) * W;
  steer.y = ((e.clientY - r.top) / r.height) * H;
}
canvas.addEventListener('pointermove', pointerTo);
canvas.addEventListener('pointerdown', pointerTo);

const KEYMAP = { arrowup: 'up', w: 'up', arrowdown: 'down', s: 'down', arrowleft: 'left', a: 'left', arrowright: 'right', d: 'right' };
addEventListener('keydown', (e) => { const k = KEYMAP[e.key.toLowerCase()]; if (k) keys[k] = true; });
addEventListener('keyup', (e) => { const k = KEYMAP[e.key.toLowerCase()]; if (k) keys[k] = false; });

// Space dashes. Outside a game it is left alone so it can still press buttons.
addEventListener('keydown', (e) => {
  if (e.code !== 'Space' || !running) return;
  e.preventDefault();            // stop the page scrolling
  if (!e.repeat) game.dash();    // one dash per press, holding the key does nothing
});

// ---- sound -----------------------------------------------------------------
// Tiny WebAudio blips. Created on the first click so browsers allow it.
let actx = null;
const TONES = { pickup: [680, 0.08], deliver: [780, 0.12], cold: [200, 0.12], crash: [90, 0.18], gull: [520, 0.12], over: [140, 0.4], start: [600, 0.1] };
function beep(name) {
  if (!soundOn) return;
  const t = TONES[name]; if (!t) return;
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    const o = actx.createOscillator(), g = actx.createGain();
    o.type = name === 'crash' || name === 'over' ? 'sawtooth' : 'triangle';
    o.frequency.value = t[0]; g.gain.value = 0.05;
    o.connect(g); g.connect(actx.destination); o.start();
    g.gain.exponentialRampToValueAtTime(0.0001, actx.currentTime + t[1]);
    o.stop(actx.currentTime + t[1]);
  } catch (e) { /* audio not available, ignore */ }
}

// ---- HUD -------------------------------------------------------------------
const el = (id) => document.getElementById(id);
function updateHUD() {
  if (!game) return;
  el('score').innerHTML = game.score.toLocaleString() + ' <small>pts</small>';
  const cb = el('combo');
  cb.textContent = 'COMBO ×' + game.combo;
  cb.style.opacity = game.combo > 1 ? 1 : 0;
  el('patf').style.width = (game.patience / game.patienceMax * 100) + '%';
  el('carry').innerHTML = [0, 1, 2].map((i) => {
    const o = game.carry[i];
    if (!o) return '<div class="slot"></div>';
    const c = o.heat > 0.6 ? '#45dd84' : o.heat > 0.25 ? '#ffc24d' : '#ff5d78';
    return `<div class="slot full" style="border-color:${c}" title="${o.dish}">${o.heat > 0.25 ? '🍱' : '🧊'}</div>`;
  }).join('');
  // one icon per active power up, with a ring that shrinks as its time runs out
  el('powers').innerHTML = Object.keys(POWERUP_TYPES).map((type) => {
    const t = POWERUP_TYPES[type], left = game.active[type];
    if (left <= 0) return '';
    const ring = `conic-gradient(${t.color} ${left / t.time * 100}%, var(--line) 0)`;
    return `<div class="power" style="background:${ring}" title="${t.text}"><span>${t.emoji}</span></div>`;
  }).join('');
}

// ---- screens ---------------------------------------------------------------
function startGame(key) {
  game = new Game(key);
  diffKey = key;
  running = true;
  el('startOver').classList.add('hide');
  el('endOver').classList.add('hide');
  beep('start');
}
function showEnd() {
  running = false;
  el('endScore').textContent = game.score.toLocaleString() + ' pts';
  el('endMsg').textContent = 'You survived ' + Math.round(game.time) + ' seconds of ' +
    game.diff.label + ' rush hour. The seagulls will remember you.';
  resetScoreForm();
  el('endOver').classList.remove('hide');
}

// ---- high scores -----------------------------------------------------------
// Ask for a name, send the score to the backend, then show the top ten.
// If the backend is offline we only show a message. The game carries on.

// Call the backend and return its answer. Throws if it is offline, too slow or
// answers with an error.
async function callApi(path, options = {}) {
  const res = await fetch(API.url + path, { ...options, signal: AbortSignal.timeout(API.timeout * 1000) });
  if (!res.ok) throw Object.assign(new Error('API error'), { status: res.status });
  return res.json();
}

function showStatus(text) { el('scoreStatus').textContent = text; }

// Fresh form for a new game over. The typed name stays, so you can reuse it.
function resetScoreForm() {
  el('scoreForm').classList.remove('hide');
  el('saveBtn').disabled = false;
  el('topList').replaceChildren();
  showStatus('');
}

async function submitScore(e) {
  e.preventDefault();                  // stop the form from reloading the page
  const name = el('nameInput').value.trim();
  if (!name) { showStatus('Type a name first.'); return; }

  // The player may start a new game while we wait. Then the answer is old news
  // and must not touch the screen.
  const shift = game, difficulty = diffKey;
  const isOld = () => game !== shift;

  el('saveBtn').disabled = true;       // no double submits
  showStatus('Saving...');
  let saved;
  try {
    saved = await callApi('/scores', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, score: shift.score, difficulty }),
    });
  } catch (err) {
    if (isOld()) return;
    showStatus(err.status === 422      // 422 = the backend checked the data and said no
      ? 'The score server did not accept that. Try another name.'
      : 'The score server is offline, so your score is not saved. You can try again or just keep playing.');
    el('saveBtn').disabled = false;
    return;
  }

  if (isOld()) return;
  el('scoreForm').classList.add('hide');   // saved, so it cannot be sent twice
  showStatus('Saved! Loading the top ten...');
  try {
    const top = await callApi('/scores/top?difficulty=' + encodeURIComponent(difficulty));
    if (!isOld()) showTop(top, saved);
  } catch (err) {
    if (!isOld()) showStatus('Your score is saved, but the top ten could not be loaded.');
  }
}

// Draw the list and highlight the score that was just saved
function showTop(top, saved) {
  const rows = top.map((s, i) => {
    const row = document.createElement('li');
    // textContent, not innerHTML: names come from other people and could hold HTML
    for (const text of [i + 1 + '.', s.name, s.score.toLocaleString()]) {
      const cell = document.createElement('span');
      cell.textContent = text;
      row.append(cell);
    }
    if (s.name === saved.name && s.date === saved.date) row.className = 'me';
    return row;
  });
  el('topList').replaceChildren(...rows);
  const place = rows.findIndex((row) => row.className === 'me') + 1;
  showStatus(`Top ten, ${game.diff.label}. ` + (place ? `You are number ${place}!` : 'Not on the list this time.'));
}

el('scoreForm').addEventListener('submit', submitScore);

// difficulty buttons on the start and end screens
document.querySelectorAll('[data-diff]').forEach((b) =>
  b.addEventListener('click', () => startGame(b.dataset.diff)));
el('soundBtn').addEventListener('click', (e) => {
  soundOn = !soundOn;
  e.target.textContent = soundOn ? '🔊 sound' : '🔇 muted';
  e.target.blur();   // drop focus, so space dashes instead of pressing this button
});

// ---- main loop -------------------------------------------------------------
let last = performance.now();
let ended = false;
function loop(now) {
  let dt = (now - last) / 1000; last = now;
  if (dt > 0.05) dt = 0.05;   // never jump too far in one frame

  if (running && game && !game.over) {
    game.update(dt, steer, keys);
    for (const ev of game.events) beep(ev);   // play and clear sound events
    game.events.length = 0;
    if (game.over && !ended) { ended = true; showEnd(); }
  }
  if (!game || !game.over) ended = false;

  if (game) { render(ctx, game, now / 1000); updateHUD(); }
  requestAnimationFrame(loop);
}

// Build a preview game so the city is visible behind the start screen
game = new Game('normal');
running = false;
requestAnimationFrame(loop);
