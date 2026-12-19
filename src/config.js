// config.js
// All the numbers, content and map layout live here.
// Keeping them in one place means you can tune the game without touching the logic.

export const W = 900;   // internal game width in pixels
export const H = 600;   // internal game height in pixels

export const CARRY_CAP = 3;   // how many orders the courier can hold at once

// ---- Dash ------------------------------------------------------------------
// Space bar gives a short burst of speed in the direction the scooter faces.
export const DASH = {
  speed: 750,      // pixels per second during the burst (normal top speed is about 300)
  time: 0.18,      // seconds the burst lasts
  cooldown: 2,     // seconds after the burst before you can dash again
  ringRadius: 22,  // size of the cooldown ring around the scooter, in pixels
  ringWidth: 3,    // thickness of that ring, in pixels
};

// ---- Power ups -------------------------------------------------------------
// How they appear on the map. These apply to every type.
export const POWERUP = {
  spawn: [8, 14],  // [min, max] seconds between one power up and the next
  life: 7,         // seconds it stays on the map if nobody grabs it
  blink: 2,        // it blinks for this many seconds before it disappears
  reach: 32,       // how close the scooter must be to grab it, in pixels
  clearance: 80,   // never spawns closer than this to you or a restaurant (keep it small)
};
// What each one does. 'time' is how many seconds the effect lasts.
// The effects themselves are in game.js: coffee in _move, bag in _orders.
export const POWERUP_TYPES = {
  coffee: { emoji: '☕', text: 'Speed boost!',    color: '#ff9f6b', time: 6, boost: 1.4 }, // boost multiplies max speed
  bag:    { emoji: '🎒', text: 'Food stays hot!', color: '#9b8cff', time: 6 },
};

// ---- High scores -----------------------------------------------------------
// Where the backend runs. The game works without it, only the top ten is missing.
export const API = {
  url: 'http://localhost:8001',
  timeout: 5,      // seconds to wait for an answer before giving up
};

// ---- Difficulty presets ----------------------------------------------------
// Pick one on the start screen. Each value changes how the game feels.
//  trams      how many trams are on the map
//  tramSpeed  how fast they move
//  maxSpeed   top speed of your scooter
//  coldTime   seconds for a hot order to go fully cold
//  expire     seconds a waiting order sits before the customer gives up
//  spawn      seconds between new orders at the start
//  spawnMin   fastest the spawn rate ramps to over time
//  gull       [min, max] seconds between seagull attacks
//  patience   starting city patience (your health bar)
//  snow       snow slows you down and looks colder
export const DIFFICULTIES = {
  easy:   { label: 'Easy',   trams: 1, tramSpeed: 110, maxSpeed: 250, coldTime: 24, expire: 22, spawn: 2.6, spawnMin: 1.3, gull: [7, 11],  patience: 120, snow: false },
  normal: { label: 'Normal', trams: 2, tramSpeed: 150, maxSpeed: 290, coldTime: 16, expire: 17, spawn: 2.2, spawnMin: 1.0, gull: [5, 9],   patience: 100, snow: false },
  hard:   { label: 'Hard',   trams: 3, tramSpeed: 190, maxSpeed: 300, coldTime: 12, expire: 14, spawn: 1.8, spawnMin: 0.8, gull: [3.5, 6], patience: 85,  snow: true  },
};

// ---- Map layout ------------------------------------------------------------
// Decorative city blocks: [x, y, width, height]
export const BUILDINGS = [
  [40, 60, 150, 90], [250, 55, 120, 110], [560, 60, 150, 80], [760, 80, 100, 140],
  [60, 250, 120, 150], [300, 230, 140, 110], [660, 280, 150, 120],
  [110, 440, 160, 110], [380, 430, 150, 120], [630, 450, 210, 100],
];

// Parks (green) and water (blue), purely visual flavour: [x, y, width, height]
export const PARKS = [[455, 250, 120, 120]];
export const WATER = [[0, 540, 900, 60]];

// Restaurants you pick up from
export const RESTAURANTS = [
  { x: 150, y: 150, emoji: '🍜' },
  { x: 470, y: 110, emoji: '🍔' },
  { x: 800, y: 200, emoji: '🍣' },
  { x: 220, y: 480, emoji: '🥗' },
  { x: 720, y: 390, emoji: '🌯' },
];

// Tram lanes. The game uses the first N of these, where N comes from difficulty.
//  axis 'h' = moves left/right along a row,  'v' = moves up/down along a column
export const TRAM_LANES = [
  { axis: 'h', lane: 215, dir: 1 },
  { axis: 'h', lane: 470, dir: -1 },
  { axis: 'v', lane: 600, dir: 1 },
];
export const TRAM_LEN = 130;   // length of a tram in pixels

// ---- Flavour text ----------------------------------------------------------
export const DISHES = ['Reindeer Burrito', 'Salmiakki Sundae', '12x Karjalanpiirakka', 'Extra-Löyly Ramen', 'Mämmi Surprise', 'Korvapuusti Tower', 'Sisu Smoothie', 'Rye Brick Deluxe', 'Cloudberry Chaos Bowl', 'Leipäjuusto Fondue', 'Midnight Lihapiirakka', 'Dill Everything Box'];
export const HAPPY = ['Kiitos! 🙏', 'My hero', 'Finally!', 'Absolute legend', '10/10 reorder', 'You beautiful soul'];
export const COLD = ['Cold. 1 star.', 'Ice ramen, really?', 'Chef is crying', 'Refund incoming', 'This is a smoothie now'];
export const CRASH = ['OW', 'MIND THE TRAM', 'my knees', 'RUDE'];
export const GULL = ['SQUAWK', 'bird crime!', 'NOT the sushi', 'winged menace'];
export const COLORS = ['#1ad0f0', '#ffc24d', '#45dd84', '#ff8cc6', '#9b8cff', '#ff9f6b'];
