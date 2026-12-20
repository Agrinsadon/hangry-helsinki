// main.js
// Connects the game to the web page:
//   - reads the mouse, finger and keyboard
//   - runs the game loop: update the game, then draw it, about 60 times a second
//   - plays the sounds
//   - shows the score, the bag and the power ups above the map (the "HUD")
//   - shows the start screen, the game over screen and the scoreboard
//   - sends scores to the score server and shows the top ten
//
// The rules themselves are in the game folder, the drawing in render.js and the AI in ai/planner.js.

import { MAP_WIDTH, MAP_HEIGHT, AI, API, POWERUP_TYPES } from './config.js';
import { Game } from './game/game.js';
import { aiSteer } from './ai/planner.js';
import { render } from './render.js';

// A short name for document.getElementById, which finds an element of the page by its id
function getElement(id) {
  return document.getElementById(id);
}

const canvas = getElement('cv');
const ctx = canvas.getContext('2d');   // the "pen" that render.js draws with

// ---- What is going on right now --------------------------------------------
let game = null;                         // the current Game (see game/game.js)
let currentDifficulty = AI.difficulty;   // 'easy', 'normal' or 'hard' (the scoreboard opens on it)
let isPlaying = false;                   // true during a shift, false on the menus
let aiIsPlaying = false;                 // true while the AI plays instead of you
let scoreboardDifficulty = null;         // which list the scoreboard shows, null when it is closed
let soundOn = !loadMuted();

// ---- Input -----------------------------------------------------------------

// The point the scooter drives toward: where the mouse or finger is, in map pixels
const pointer = { x: MAP_WIDTH / 2, y: MAP_HEIGHT / 2 };

// Which arrow keys are held down right now
const keys = { up: false, down: false, left: false, right: false };

// The canvas can be shown bigger or smaller than the map, so turn the position
// on the screen into a position on the map
function aimAtPointer(event) {
  const box = canvas.getBoundingClientRect();
  pointer.x = ((event.clientX - box.left) / box.width) * MAP_WIDTH;
  pointer.y = ((event.clientY - box.top) / box.height) * MAP_HEIGHT;
}
canvas.addEventListener('pointermove', aimAtPointer);
canvas.addEventListener('pointerdown', aimAtPointer);

// Touch screens have no space bar, so they get a dash button (see style.css).
// It appears after the first touch and goes away again when a mouse is used.
addEventListener('pointerdown', (event) => {
  const isTouch = event.pointerType === 'touch';
  document.body.classList.toggle('touch', isTouch);
});

// Arrow keys and WASD both steer
const KEY_DIRECTIONS = {
  arrowup: 'up', w: 'up',
  arrowdown: 'down', s: 'down',
  arrowleft: 'left', a: 'left',
  arrowright: 'right', d: 'right',
};
addEventListener('keydown', (event) => {
  const direction = KEY_DIRECTIONS[event.key.toLowerCase()];
  if (direction) keys[direction] = true;
});
addEventListener('keyup', (event) => {
  const direction = KEY_DIRECTIONS[event.key.toLowerCase()];
  if (direction) keys[direction] = false;
});
// When you switch to another window we never hear the keys being released,
// so let go of all of them
addEventListener('blur', () => {
  keys.up = false;
  keys.down = false;
  keys.left = false;
  keys.right = false;
});

// Space dashes. When you cannot dash, space is left alone, so it can still
// press a button on the menus.
addEventListener('keydown', (event) => {
  if (event.code !== 'Space') return;
  if (!isPlaying || aiIsPlaying || scoreboardDifficulty !== null) return;
  event.preventDefault();             // stop space from scrolling the page
  if (event.repeat) return;           // holding the key down only dashes once
  game.dash();
});

// ---- Sound -----------------------------------------------------------------
// Short beeps made by the browser itself (the Web Audio API), no sound files needed.

let audioContext = null;   // made on the first sound: browsers only allow sound after a click

// Each sound: the pitch (frequency, in hertz) and how long it lasts (in seconds)
const SOUNDS = {
  pickup:  { frequency: 680, seconds: 0.08 },
  deliver: { frequency: 780, seconds: 0.12 },
  cold:    { frequency: 200, seconds: 0.12 },
  crash:   { frequency: 90,  seconds: 0.18 },
  gull:    { frequency: 520, seconds: 0.12 },
  over:    { frequency: 140, seconds: 0.4 },
  start:   { frequency: 600, seconds: 0.1 },
};

function playSound(name) {
  if (!soundOn) return;
  const sound = SOUNDS[name];
  if (!sound) return;

  // 'try' means: if anything in here fails (some browsers have no sound), just carry on
  try {
    if (audioContext === null) audioContext = new AudioContext();
    if (audioContext.state !== 'running') audioContext.resume();   // phones pause sound when you switch apps

    // An oscillator makes the tone, the gain sets the volume
    const oscillator = audioContext.createOscillator();
    const volume = audioContext.createGain();
    const harsh = name === 'crash' || name === 'over';
    oscillator.type = harsh ? 'sawtooth' : 'triangle';
    oscillator.frequency.value = sound.frequency;
    volume.gain.value = 0.05;
    oscillator.connect(volume);
    volume.connect(audioContext.destination);   // destination = the speakers

    // Play, fade out, then stop
    const endTime = audioContext.currentTime + sound.seconds;
    oscillator.start();
    volume.gain.exponentialRampToValueAtTime(0.0001, endTime);
    oscillator.stop(endTime);
  } catch (error) {
    // no sound available: ignore
  }
}

// The mute choice is remembered between visits, in the browser's localStorage.
// Some browsers block that. Then the game still works, it just forgets.
function loadMuted() {
  try {
    return localStorage.getItem('hangry-muted') === 'yes';
  } catch (error) {
    return false;
  }
}
function saveMuted() {
  try {
    localStorage.setItem('hangry-muted', soundOn ? 'no' : 'yes');
  } catch (error) {
    // blocked: ignore
  }
}

// ---- HUD: the score, bag and power ups on top of the map --------------------

function updateHUD() {
  if (game === null) return;

  getElement('score').innerHTML = game.score.toLocaleString() + ' <small>pts</small>';

  const comboText = getElement('combo');
  comboText.textContent = 'COMBO ×' + game.combo;
  comboText.style.opacity = game.combo > 1 ? 1 : 0;   // only visible from combo 2

  const patiencePercent = (game.patience / game.maxPatience) * 100;
  getElement('patf').style.width = patiencePercent + '%';

  // Three bag slots. The border colour shows how hot the food is.
  let slotsHtml = '';
  for (let i = 0; i < 3; i++) {
    const order = game.carried[i];
    if (!order) {
      slotsHtml += '<div class="slot"></div>';   // empty slot
      continue;
    }
    let color = '#ff5d78';                        // red: cold
    if (order.heat > 0.25) color = '#ffc24d';     // yellow: warm
    if (order.heat > 0.6) color = '#45dd84';      // green: hot
    const icon = order.heat > 0.25 ? '🍱' : '🧊';
    slotsHtml += `<div class="slot full" style="border-color:${color}" title="${order.dish}">${icon}</div>`;
  }
  getElement('carry').innerHTML = slotsHtml;

  // One icon for each active power up, with a ring that shrinks as its time runs out
  let powersHtml = '';
  for (const name of Object.keys(POWERUP_TYPES)) {
    const type = POWERUP_TYPES[name];
    const timeLeft = game.powerupTimeLeft[name];
    if (timeLeft <= 0) continue;
    const percentLeft = (timeLeft / type.duration) * 100;
    const ring = `conic-gradient(${type.color} ${percentLeft}%, var(--line) 0)`;
    powersHtml += `<div class="power" style="background:${ring}" title="${type.text}"><span>${type.emoji}</span></div>`;
  }
  getElement('powers').innerHTML = powersHtml;
}

// ---- Screens ---------------------------------------------------------------

// Start a shift. withAi = true lets the AI play it.
function startGame(difficulty, withAi = false) {
  game = new Game(difficulty);
  currentDifficulty = difficulty;
  isPlaying = true;
  aiIsPlaying = withAi;

  // The button in the corner goes back to the menu at any time. Nothing is saved then.
  getElement('stopBtn').textContent = aiIsPlaying ? '🤖 AI is playing · stop' : '← Menu';
  getElement('stopBtn').classList.remove('hide');

  if (aiIsPlaying) getElement('dashBtn').classList.add('hide');   // the AI does not dash
  else getElement('dashBtn').classList.remove('hide');

  getElement('startOver').classList.add('hide');
  getElement('endOver').classList.add('hide');
  playSound('start');
}

// The start screen, with a city behind it that stands still
function showStart() {
  game = new Game('normal');
  isPlaying = false;
  getElement('stopBtn').classList.add('hide');
  getElement('dashBtn').classList.add('hide');
  getElement('startOver').classList.remove('hide');
}

// The game over screen
function showEnd() {
  isPlaying = false;
  getElement('stopBtn').classList.add('hide');
  getElement('dashBtn').classList.add('hide');

  getElement('endScore').textContent = game.score.toLocaleString() + ' pts';
  const who = aiIsPlaying ? 'The AI' : 'You';
  const ending = aiIsPlaying ? 'Can you beat it?' : 'The seagulls will remember you.';
  const seconds = Math.round(game.time);
  getElement('endMsg').textContent =
    who + ' survived ' + seconds + ' seconds of ' + game.difficulty.label + ' rush hour. ' + ending;

  resetScoreForm();
  if (aiIsPlaying) {
    // The AI does not need the form: its score is saved straight away
    getElement('scoreForm').classList.add('hide');
    saveScore(AI.name);
  }
  getElement('endOver').classList.remove('hide');
}

// ---- High scores -----------------------------------------------------------
// After a shift: ask for a name, send the score to the score server, then show
// the top ten. If the server is offline, we only show a message.

// Send a request to the score server and return its answer.
// It fails (throws an error) if the server is offline, too slow or says no.
async function callApi(path, options = {}) {
  // AbortSignal.timeout stops waiting after the given number of milliseconds
  const requestOptions = { ...options, signal: AbortSignal.timeout(API.timeout * 1000) };
  const response = await fetch(API.url + path, requestOptions);
  if (!response.ok) {
    const error = new Error('The score server answered with an error');
    error.status = response.status;   // for example 400, 422 or 503
    throw error;
  }
  return response.json();
}

// Ask the score server for the top ten of one difficulty.
// The answer must be a list. If it is something else, we treat it as an error.
async function loadTopTen(difficulty) {
  const scores = await callApi('/scores/top?difficulty=' + encodeURIComponent(difficulty));
  if (!Array.isArray(scores)) throw new Error('The score server did not send a list');
  return scores;
}

// The message line under the score form
function showStatus(text) {
  getElement('scoreStatus').textContent = text;
}

// A fresh form for a new game over. The typed name stays, so you can reuse it.
function resetScoreForm() {
  getElement('scoreForm').classList.remove('hide');
  getElement('saveBtn').disabled = false;
  getElement('topList').replaceChildren();   // empty the list
  showStatus('');
}

// The player pressed "Save score"
function submitScore(event) {
  event.preventDefault();   // a form would normally reload the page
  const name = getElement('nameInput').value.trim();   // trim() removes spaces around it
  if (name === '') {
    showStatus('Type a name first.');
    return;
  }
  saveScore(name);
}
getElement('scoreForm').addEventListener('submit', submitScore);

// Save the score of the shift that just ended, then show the top ten
async function saveScore(name) {
  // Remember which shift this is. The player may start a new one while we wait
  // for the server. Then the answer is old news and must not change the screen.
  const shift = game;
  const difficulty = currentDifficulty;

  getElement('saveBtn').disabled = true;   // so it cannot be sent twice
  showStatus('Saving...');

  let saved;
  try {
    saved = await callApi('/scores', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: name, score: shift.score, difficulty: difficulty, time: shift.time }),
    });
  } catch (error) {
    if (game !== shift) return;   // a new shift has started meanwhile
    if (error.status === 400) {
      showStatus('The score server says that score is not possible, so it was not saved.');
    } else if (error.status === 422) {
      showStatus('The score server did not accept that. Try another name.');
    } else if (aiIsPlaying) {
      showStatus('The score server is offline, so the score is not saved.');
    } else {
      showStatus('The score server is offline, so the score is not saved. You can try again or just keep playing.');
    }
    getElement('saveBtn').disabled = false;
    return;
  }

  if (game !== shift) return;
  getElement('scoreForm').classList.add('hide');   // saved, so it cannot be sent twice
  showStatus('Saved! Loading the top ten...');

  try {
    const topTen = await loadTopTen(difficulty);
    if (game === shift) showTopTen(topTen, saved);
  } catch (error) {
    if (game === shift) showStatus('The score is saved, but the top ten could not be loaded.');
  }
}

// Put a list of scores on the page. If 'saved' is given, that score is highlighted.
// Returns the place of the highlighted score, or 0 if it is not on the list.
function fillList(list, scores, saved) {
  const rows = [];
  let place = 0;

  for (let i = 0; i < scores.length; i++) {
    const score = scores[i];
    const row = document.createElement('li');

    // textContent, not innerHTML: names come from other people and could contain HTML
    for (const text of [(i + 1) + '.', score.name, score.score.toLocaleString()]) {
      const cell = document.createElement('span');
      cell.textContent = text;
      row.append(cell);
    }

    // The same name and the same date (to the microsecond) means it is the one just saved
    if (saved && score.name === saved.name && score.date === saved.date) {
      row.className = 'me';
      if (place === 0) place = i + 1;
    }
    rows.push(row);
  }

  list.replaceChildren(...rows);   // '...' passes every row as its own argument
  return place;
}

// The top ten on the game over screen
function showTopTen(topTen, saved) {
  const place = fillList(getElement('topList'), topTen, saved);
  let message = 'Top ten, ' + game.difficulty.label + '. ';
  if (place === 0) message += 'Not on the list this time.';
  else if (aiIsPlaying) message += 'The AI is number ' + place + '!';
  else message += 'You are number ' + place + '!';
  showStatus(message);
}

// ---- Scoreboard ------------------------------------------------------------
// Opens on top of whatever is showing. The game waits while it is open (see the main loop).

async function showScoreboard(difficulty) {
  scoreboardDifficulty = difficulty;
  getElement('boardOver').classList.remove('hide');

  // Highlight the button of the chosen difficulty
  for (const button of document.querySelectorAll('[data-board]')) {
    button.classList.toggle('primary', button.dataset.board === difficulty);
  }
  getElement('boardList').replaceChildren();
  getElement('boardStatus').textContent = 'Loading...';

  let scores = [];
  let message = '';
  try {
    scores = await loadTopTen(difficulty);
    if (scores.length === 0) message = 'No scores yet. Be the first!';
  } catch (error) {
    message = 'The score server is offline. Try again later.';
  }

  // While we waited, the board may have been closed, or another difficulty picked
  if (scoreboardDifficulty !== difficulty) return;
  fillList(getElement('boardList'), scores);
  getElement('boardStatus').textContent = message;
}

function closeScoreboard() {
  scoreboardDifficulty = null;
  getElement('boardOver').classList.add('hide');   // whatever was under it shows again
}

getElement('boardBtn').addEventListener('click', () => {
  getElement('boardBtn').blur();   // drop the focus, so space does not press it again
  showScoreboard(currentDifficulty);
});
getElement('boardBack').addEventListener('click', closeScoreboard);
for (const button of document.querySelectorAll('[data-board]')) {
  button.addEventListener('click', () => showScoreboard(button.dataset.board));
}

// ---- Buttons ---------------------------------------------------------------

// Easy, Normal and Hard, on the start and game over screens
for (const button of document.querySelectorAll('[data-diff]')) {
  button.addEventListener('click', () => startGame(button.dataset.diff));
}
getElement('watchBtn').addEventListener('click', () => startGame(AI.difficulty, true));
getElement('stopBtn').addEventListener('click', showStart);
getElement('endMenu').addEventListener('click', () => {
  getElement('endOver').classList.add('hide');
  showStart();
});

// The dash button reacts to 'pointerdown', not 'click': while one finger steers,
// a second finger never makes a 'click'.
getElement('dashBtn').addEventListener('pointerdown', (event) => {
  event.preventDefault();
  if (isPlaying && scoreboardDifficulty === null) game.dash();
});

// The sound button. Small screens hide the word and show only the icon.
function showSoundButton() {
  if (soundOn) getElement('soundBtn').innerHTML = '🔊 <span>sound</span>';
  else getElement('soundBtn').innerHTML = '🔇 <span>muted</span>';
}
getElement('soundBtn').addEventListener('click', () => {
  soundOn = !soundOn;
  saveMuted();
  showSoundButton();
  playSound('start');             // silent when muted, otherwise a sign that sound is back
  getElement('soundBtn').blur();  // drop the focus, so space dashes instead of pressing this button
});

// ---- The game loop ---------------------------------------------------------
// requestAnimationFrame asks the browser to call 'loop' before it paints the
// next frame, about 60 times a second. 'now' is the time in milliseconds.

let lastFrameTime = performance.now();
let endScreenShown = false;

function loop(now) {
  // dt = seconds since the last frame. After a pause (like a hidden tab) it can be
  // big, so we cap it: the game should never jump forward a lot at once.
  let dt = (now - lastFrameTime) / 1000;
  lastFrameTime = now;
  if (dt > 0.05) dt = 0.05;

  const scoreboardIsOpen = scoreboardDifficulty !== null;
  if (isPlaying && game !== null && !game.isOver && !scoreboardIsOpen) {
    // Steering comes from the AI, or from your mouse and keys
    if (aiIsPlaying) game.update(dt, aiSteer(game), {});
    else game.update(dt, pointer, keys);

    // Play the sounds the game asked for, then empty the list
    for (const name of game.sounds) playSound(name);
    game.sounds.length = 0;

    if (game.isOver && !endScreenShown) {
      endScreenShown = true;
      showEnd();
    }
  }
  if (game === null || !game.isOver) endScreenShown = false;

  if (game !== null) {
    render(ctx, game, now / 1000);
    updateHUD();
  }
  requestAnimationFrame(loop);   // and again next frame
}

showSoundButton();
showStart();
requestAnimationFrame(loop);
