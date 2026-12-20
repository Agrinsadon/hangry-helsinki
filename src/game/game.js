// game.js
// The heart of the game: everything that is true about the world right now
// (where the scooter is, the orders, the trams, the score...) lives in one
// Game object. The rules that change it are split over the files next to this one:
//
//   player.js    the scooter: driving and the dash
//   trams.js     trams drive, and you crash into them
//   gulls.js     seagulls steal your food
//   powerups.js  coffee and the insulated bag
//   orders.js    orders: pick up, cool down, deliver, new ones arrive
//   effects.js   sparks, floating texts, screen shake (only for show)
//   helpers.js   small maths helpers
//
// Each of those files has functions that get the game as their first input,
// like movePlayer(game, dt, ...), and change it.
//
// Nothing in this folder draws or touches the web page.
// render.js draws the game, and main.js connects it to the page.
//
// How time works: main.js calls game.update(dt, ...) about 60 times a second.
// 'dt' is the time since the last call, in seconds (about 0.016). Every rule
// moves the world forward by that small step. For example, a tram that drives
// 150 pixels per second moves 150 * dt pixels in one update.

import { MAP_WIDTH, MAP_HEIGHT, RESTAURANTS, DIFFICULTIES, ORDERS, TRAM_LANES, POWERUP } from '../config.js';
import { randomBetween } from './helpers.js';
import { movePlayer, startDash } from './player.js';
import { moveTrams } from './trams.js';
import { updateGulls } from './gulls.js';
import { updatePowerups } from './powerups.js';
import { spawnOrder, updateOrders } from './orders.js';
import { updateEffects } from './effects.js';

export class Game {
  // difficultyKey is 'easy', 'normal' or 'hard'
  constructor(difficultyKey) {
    this.difficulty = DIFFICULTIES[difficultyKey];
    this.reset();
  }

  // Put everything back to the start of a shift
  reset() {
    const difficulty = this.difficulty;

    this.player = {
      x: MAP_WIDTH / 2,      // position, in pixels
      y: MAP_HEIGHT / 2,
      speedX: 0,             // speed, in pixels per second (minus = left or up)
      speedY: 0,
      angle: 0,              // the direction the scooter faces, in radians (0 = right)
      stunTime: 0,           // seconds left without control, after a crash
      trail: [],             // the last few positions, drawn as a fading trail
      dashTimeLeft: 0,       // seconds left in the current dash
      dashCooldown: 0,       // seconds until the next dash is allowed
    };

    // The orders (see orders.js for what one order looks like)
    this.orders = [];                          // every order that is still in play
    this.carried = [];                         // the orders the courier is carrying
    this.waiting = RESTAURANTS.map(() => []);  // one list per restaurant: orders waiting there

    this.gulls = [];
    this.powerups = [];                        // power ups lying on the map
    this.powerupTimeLeft = { coffee: 0, bag: 0 };   // seconds left of each effect (0 = off)
    this.nextPowerupIn = randomBetween(POWERUP.every[0], POWERUP.every[1]);   // seconds

    // Only for show: render.js draws them, they do not change the rules
    this.particles = [];       // little sparks
    this.floatingTexts = [];   // texts like '+300' that rise and fade
    this.sounds = [];          // names of sounds to play. main.js plays them and empties the list
    this.screenShake = 0;      // how hard the screen shakes, 0 = not at all

    // The trams this difficulty uses, each starting at a random place on its lane
    this.trams = [];
    for (let i = 0; i < difficulty.trams; i++) {
      const lane = TRAM_LANES[i];
      this.trams.push({
        direction: lane.direction,
        lane: lane.lane,
        heading: lane.heading,
        position: randomBetween(0, MAP_WIDTH),   // how far along its lane, in pixels
      });
    }

    this.snow = difficulty.snow;
    this.score = 0;
    this.combo = 1;
    this.comboTimeLeft = 0;          // seconds left to keep the combo going
    this.patience = difficulty.patience;
    this.maxPatience = difficulty.patience;
    this.time = 0;                   // seconds since the shift started
    this.nextOrderIn = 0;            // seconds until the next new order
    this.nextGullIn = randomBetween(difficulty.gullEvery[0], difficulty.gullEvery[1]);
    this.isOver = false;

    for (let i = 0; i < ORDERS.startOrders; i++) {
      spawnOrder(this);
    }
  }

  // The main update, called about 60 times a second
  //   dt      seconds since the last update
  //   target  the point the scooter drives toward, like { x: 300, y: 200 } (the cursor)
  //   keys    which arrow keys are held down, like { up: false, down: true, left: false, right: false }
  update(dt, target, keys) {
    if (this.isOver) return;
    this.time += dt;
    movePlayer(this, dt, target, keys);
    moveTrams(this, dt);
    updateGulls(this, dt);
    updatePowerups(this, dt);
    updateOrders(this, dt);
    updateEffects(this, dt);

    // Out of patience: the shift is over
    if (this.patience <= 0) {
      this.isOver = true;
      this.sounds.push('over');
    }
  }

  // Start a dash, if one is allowed. main.js calls this when you press space.
  dash() {
    startDash(this);
  }
}
