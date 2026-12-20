// config.js
// Every number, text and map position of the game lives in this file.
// Change a value here and the game changes, without touching the logic.
// Nothing in this file does any work: it only describes the game.

// ---- The map ---------------------------------------------------------------
// The game always thinks in this size. The page stretches it to fit the screen.
export const MAP_WIDTH = 900;    // pixels
export const MAP_HEIGHT = 600;   // pixels

// Buildings, parks and water are only decoration: [x, y, width, height]
export const BUILDINGS = [
  [40, 60, 150, 90], [250, 55, 120, 110], [560, 60, 150, 80], [760, 80, 100, 140],
  [60, 250, 120, 150], [300, 230, 140, 110], [660, 280, 150, 120],
  [110, 440, 160, 110], [380, 430, 150, 120], [630, 450, 210, 100],
];
export const PARKS = [[455, 250, 120, 120]];
export const WATER = [[0, 540, 900, 60]];

// The restaurants where you pick up food
export const RESTAURANTS = [
  { x: 150, y: 150, emoji: '🍜' },
  { x: 470, y: 110, emoji: '🍔' },
  { x: 800, y: 200, emoji: '🍣' },
  { x: 220, y: 480, emoji: '🥗' },
  { x: 720, y: 390, emoji: '🌯' },
];

// ---- Difficulties ----------------------------------------------------------
// One of these is picked on the start screen.
//   label          the name on the screen
//   trams          how many trams drive around
//   tramSpeed      how fast they drive, in pixels per second
//   topSpeed       top speed of your scooter, in pixels per second
//   coldTime       seconds until carried food is completely cold
//   waitLimit      seconds an order waits at a restaurant before the customer gives up
//   orderEvery     seconds between new orders at the start
//   orderEveryMin  new orders come faster over time, but never faster than this
//                  (backend/main.py has a copy of it in ORDER_EVERY_MIN)
//   gullEvery      [shortest, longest] seconds between seagull attacks
//   patience       city patience at the start (your health)
//   snow           true = snow makes you slower
export const DIFFICULTIES = {
  easy: {
    label: 'Easy', trams: 1, tramSpeed: 110, topSpeed: 250, coldTime: 24, waitLimit: 22,
    orderEvery: 2.6, orderEveryMin: 1.3, gullEvery: [7, 11], patience: 120, snow: false,
  },
  normal: {
    label: 'Normal', trams: 2, tramSpeed: 150, topSpeed: 290, coldTime: 16, waitLimit: 17,
    orderEvery: 2.2, orderEveryMin: 1.0, gullEvery: [5, 9], patience: 100, snow: false,
  },
  hard: {
    label: 'Hard', trams: 3, tramSpeed: 190, topSpeed: 300, coldTime: 12, waitLimit: 14,
    orderEvery: 1.8, orderEveryMin: 0.8, gullEvery: [3.5, 6], patience: 85, snow: true,
  },
};

// ---- The scooter -----------------------------------------------------------
export const PLAYER = {
  edgeMargin: 16,          // the scooter stays this many pixels away from the edge of the map
  steeringSmoothness: 7,   // how quickly the speed follows your steering (bigger = snappier)
  brakeNearTarget: 4.5,    // near the cursor the speed is (distance x this), so it slows down
  turnMinSpeed: 12,        // below this speed the scooter keeps pointing the same way
  trailLength: 14,         // how many dots the trail behind the scooter has
  snowSpeed: 0.82,         // in snow, the top speed is multiplied by this
  speedUpPerSecond: 1.5,   // the city gets faster: this much more top speed every second...
  speedUpMax: 60,          // ...but never more than this much extra
};

// How many orders the courier can carry at once
export const BAG_SIZE = 3;

// Space bar: a short burst of speed in the direction the scooter faces
export const DASH = {
  speed: 750,      // pixels per second during the burst (normal top speed is about 300)
  duration: 0.18,  // seconds the burst lasts
  cooldown: 2,     // seconds after the burst before you can dash again
  ringRadius: 22,  // size of the cooldown ring around the scooter, in pixels
  ringWidth: 3,    // thickness of that ring, in pixels
};

// ---- Orders and points -----------------------------------------------------
// backend/main.py has copies of startOrders, points and comboMax for its fake score check.
export const ORDERS = {
  startOrders: 3,               // orders waiting when a shift starts
  maxOrders: 9,                 // no new orders while this many are in play
  orderSpeedUpPerSecond: 0.02,  // the time between new orders shrinks by this every second
  mapMargin: 60,                // drop off points stay this far from the left, right and top edge
  mapMarginBottom: 90,          // ...and this far from the bottom, so never in the water
  dropMinDistance: 160,         // a drop off is at least this far from its restaurant
  pickupReach: 34,              // how close to a restaurant you must be to pick up
  dropReach: 30,                // how close to a drop off you must be to deliver
  freshHeat: 0.25,              // food above this heat (0 to 1) counts as hot
  points: 100,                  // points for a hot delivery, multiplied by the combo
  coldPoints: 0.4,              // a cold delivery only gets this part of the points
  comboMax: 9,                  // the combo goes 1, 2, 3 ... up to this
  comboTime: 3.2,               // seconds you have for the next delivery to keep the combo
  freshBonus: 2,                // patience you win for a hot delivery
  coldPenalty: 6,               // patience you lose for a cold delivery
  waitPenalty: 8,               // patience you lose when a customer gives up waiting
};

// ---- Trams -----------------------------------------------------------------
// The lanes the trams drive on. The game uses the first few, as many as the difficulty says.
//   direction  'horizontal' = left and right along a row, 'vertical' = up and down along a column
//   lane       the y of the row, or the x of the column
//   heading    1 = towards bigger x or y, -1 = the other way
export const TRAM_LANES = [
  { direction: 'horizontal', lane: 215, heading: 1 },
  { direction: 'horizontal', lane: 470, heading: -1 },
  { direction: 'vertical',   lane: 600, heading: 1 },
];
export const TRAMS = {
  length: 130,                // pixels
  width: 26,                  // pixels
  hitMargin: 14,              // you crash when you come this close to a tram
  speedUpPerSecond: 0.012,    // trams get this much faster every second (0.012 = 1.2 %)
  stunTime: 0.55,             // seconds you cannot steer after a crash
  bounce: -0.5,               // after a crash your speed is multiplied by this (minus = backwards)
  shake: 14,                  // how hard the screen shakes after a crash
};

// ---- Seagulls --------------------------------------------------------------
export const GULLS = {
  diveSpeed: 260,   // pixels per second while diving at you
  reach: 22,        // how close a seagull must get to steal an order
  fleeUp: 200,      // after stealing it flies up this fast...
  fleeSide: 60,     // ...and to the right this fast
  lifeTime: 4,      // seconds before a seagull gives up and leaves
  penalty: 6,       // patience you lose when an order is stolen
};

// ---- Power ups -------------------------------------------------------------
// How they appear on the map. This is the same for every type.
export const POWERUP = {
  every: [8, 14],    // [shortest, longest] seconds between one power up and the next
  lifeTime: 7,       // seconds it stays on the map if nobody grabs it
  blinkTime: 2,      // it blinks for this many seconds before it disappears
  reach: 32,         // how close the scooter must be to grab it, in pixels
  minDistance: 80,   // never appears closer than this to you or a restaurant (keep it small)
};
// What each type does. 'duration' is how many seconds the effect lasts.
// The effects themselves are in the game folder: coffee in player.js (getTopSpeed), bag in orders.js.
export const POWERUP_TYPES = {
  coffee: { emoji: '☕', text: 'Speed boost!',    color: '#ff9f6b', duration: 6, speedBoost: 1.4 }, // top speed x 1.4
  bag:    { emoji: '🎒', text: 'Food stays hot!', color: '#9b8cff', duration: 6 },
};

// ---- Effects ---------------------------------------------------------------
export const EFFECTS = {
  particleSpeed: 180,     // how fast the little sparks fly out, in pixels per second
  particleFriction: 0.92, // every frame the sparks keep this part of their speed
  textRiseSpeed: 34,      // floating texts rise this many pixels per second
  textLifeTime: 1.1,      // seconds a floating text stays
  shakeFade: 40,          // how fast the screen shake calms down
};

// ---- AI player -------------------------------------------------------------
// Used by the "Watch the AI play" button. The logic is in the ai folder.
export const AI = {
  difficulty: 'hard',    // which difficulty the AI plays
  name: '🤖 AI',         // its name in the top ten (also change AI_NAME in backend/main.py)

  // planner.js (the AI the game uses)
  lookAhead: 0.7,        // seconds it looks ahead for trams
  lookStep: 0.05,        // it checks for trams every this many seconds of that look ahead
  directions: 16,        // how many directions it tries when the straight way is blocked
  tramSafety: 10,        // extra pixels it keeps away from trams, on top of TRAMS.hitMargin
  steerDistance: 100,    // when it drives around a tram, it aims this many pixels ahead
  minRouteTime: 0.1,     // seconds: a route never counts as shorter than this

  // simple.js (the first AI, only used to compare)
  minHeat: 0.2,          // cold orders count as this hot (0 to 1), so they still get delivered
};

// ---- High scores -----------------------------------------------------------
// Where the score server (backend) is. The game works without it.
//
// On your own computer, the server has its own port: 8001.
// Online, one server sends both the game and the scores. Then the address is
// empty, which means "the same server this page came from".
// In tests without a browser there is no 'location', so it is empty too.
function scoreServerAddress() {
  if (typeof location === 'undefined') return '';
  const host = location.hostname;
  if (host === 'localhost' || host === '127.0.0.1') return 'http://localhost:8001';
  return '';
}
export const API = {
  url: scoreServerAddress(),
  timeout: 5,      // seconds to wait for an answer before giving up
};

// ---- Texts -----------------------------------------------------------------
export const DISH_NAMES = ['Reindeer Burrito', 'Salmiakki Sundae', '12x Karjalanpiirakka', 'Extra-Löyly Ramen', 'Mämmi Surprise', 'Korvapuusti Tower', 'Sisu Smoothie', 'Rye Brick Deluxe', 'Cloudberry Chaos Bowl', 'Leipäjuusto Fondue', 'Midnight Lihapiirakka', 'Dill Everything Box'];
export const HAPPY_TEXTS = ['Kiitos! 🙏', 'My hero', 'Finally!', 'Absolute legend', '10/10 reorder', 'You beautiful soul'];
export const COLD_TEXTS = ['Cold. 1 star.', 'Ice ramen, really?', 'Chef is crying', 'Refund incoming', 'This is a smoothie now'];
export const CRASH_TEXTS = ['OW', 'MIND THE TRAM', 'my knees', 'RUDE'];
export const GULL_TEXTS = ['SQUAWK', 'bird crime!', 'NOT the sushi', 'winged menace'];
export const ORDER_COLORS = ['#1ad0f0', '#ffc24d', '#45dd84', '#ff8cc6', '#9b8cff', '#ff9f6b'];
