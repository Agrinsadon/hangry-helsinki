// game.test.mjs
// Tests for the game rules (the src/game folder).
// Run all JavaScript tests from the project folder with:
//   node --test "tests/*.test.mjs"
//
// Each test sets up a small situation, runs the game for a moment, and checks
// what happened with assert. If a check fails, the test fails and says which one.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/game/game.js';
import { DASH, ORDERS, POWERUP_TYPES, RESTAURANTS, TRAMS } from '../src/config.js';

const NO_KEYS = {};
const ONE_FRAME = 1 / 60;   // seconds

// A game without surprises: no trams, seagulls, power ups or new orders,
// and no orders at all, so each test can add exactly what it needs.
function quietGame(difficulty = 'normal') {
  const game = new Game(difficulty);
  game.trams = [];
  game.orders = [];
  game.waiting = RESTAURANTS.map(() => []);
  game.nextGullIn = Infinity;
  game.nextPowerupIn = Infinity;
  game.nextOrderIn = Infinity;
  return game;
}

// Put one order in the game: waiting at a restaurant, going to dropX, dropY
function addOrder(game, restaurantIndex, dropX, dropY) {
  const order = {
    restaurantIndex: restaurantIndex, dropX: dropX, dropY: dropY,
    color: '#ffffff', dish: 'Test Soup', pickedUp: false, heat: 1, waitTime: 0,
  };
  game.orders.push(order);
  game.waiting[restaurantIndex].push(order);
  return order;
}

// Run the game for some seconds, steering toward 'target'
function runFor(game, seconds, target) {
  const frames = Math.round(seconds / ONE_FRAME);
  for (let i = 0; i < frames; i++) game.update(ONE_FRAME, target, NO_KEYS);
}

// Put the scooter somewhere, standing still
function placePlayer(game, x, y) {
  game.player.x = x;
  game.player.y = y;
  game.player.speedX = 0;
  game.player.speedY = 0;
}

// ---- The scooter ------------------------------------------------------------

test('the scooter drives toward the cursor and stays on the map', () => {
  const game = quietGame();
  placePlayer(game, 450, 300);
  runFor(game, 2, { x: 600, y: 300 });
  assert.ok(Math.abs(game.player.x - 600) < 5, 'it reached the cursor');

  runFor(game, 3, { x: 5000, y: 300 });   // a cursor far off the map
  assert.ok(game.player.x <= 900 - 16, 'it stopped at the edge');
});

test('a dash goes fast the way you face, then needs a cooldown', () => {
  const game = quietGame();
  placePlayer(game, 300, 300);
  game.player.angle = 0;   // facing right

  game.dash();
  game.update(ONE_FRAME, game.player, NO_KEYS);
  assert.equal(game.player.speedX, DASH.speed, 'full dash speed to the right');

  runFor(game, DASH.duration, game.player);   // the dash is over now
  game.dash();
  assert.ok(game.player.dashTimeLeft <= 0, 'no second dash during the cooldown');

  runFor(game, DASH.cooldown + 0.1, game.player);
  game.dash();
  assert.ok(game.player.dashTimeLeft > 0, 'after the cooldown you can dash again');
});

test('no dash right after a crash', () => {
  const game = quietGame();
  game.player.stunTime = 0.3;
  game.dash();
  assert.equal(game.player.dashTimeLeft, 0);
});

// ---- Trams --------------------------------------------------------------------

test('dashing into a tram always crashes, even at a low frame rate', () => {
  for (const framesPerSecond of [20, 60, 144]) {
    const game = quietGame();
    game.trams = [{ direction: 'vertical', lane: 600, heading: 1, position: 250 }];
    placePlayer(game, 540, 300);
    game.player.angle = 0;   // facing the tram
    game.dash();

    let crashed = false;
    for (let i = 0; i < framesPerSecond * 0.3 && !crashed; i++) {
      game.update(1 / framesPerSecond, { x: 890, y: 300 }, NO_KEYS);
      crashed = game.sounds.includes('crash');
    }
    assert.ok(crashed, `crashed at ${framesPerSecond} frames per second`);
    assert.ok(game.player.speedX < 0, 'bounced back');
    assert.equal(game.combo, 1, 'the combo is lost');
    assert.ok(game.player.stunTime > 0 && game.player.stunTime <= TRAMS.stunTime);
  }
});

// ---- Orders ---------------------------------------------------------------------

test('pick up an order and deliver it hot: points, combo and patience', () => {
  const game = quietGame();
  const restaurant = RESTAURANTS[0];
  const order = addOrder(game, 0, 600, 400);
  game.patience = 50;

  placePlayer(game, restaurant.x, restaurant.y);
  game.update(ONE_FRAME, game.player, NO_KEYS);
  assert.deepEqual(game.carried, [order], 'the order is in the bag');
  assert.equal(game.waiting[0].length, 0, 'and no longer waiting');

  placePlayer(game, 600, 400);
  game.update(ONE_FRAME, game.player, NO_KEYS);
  assert.equal(game.score, ORDERS.points, 'points for a hot delivery');
  assert.equal(game.combo, 2, 'the combo goes up');
  assert.equal(game.patience, 50 + ORDERS.freshBonus, 'the city is a bit happier');
  assert.equal(game.carried.length, 0);
  assert.equal(game.orders.length, 0, 'the order is done');
});

test('a cold delivery gives fewer points and costs patience', () => {
  const game = quietGame();
  const order = addOrder(game, 0, 600, 400);
  game.waiting[0] = [];
  order.pickedUp = true;
  order.heat = 0.1;   // cold
  game.carried.push(order);
  game.combo = 5;
  game.patience = 50;

  placePlayer(game, 600, 400);
  game.update(ONE_FRAME, game.player, NO_KEYS);
  assert.equal(game.score, Math.round(ORDERS.points * 5 * ORDERS.coldPoints));
  assert.equal(game.combo, 1, 'the combo is lost');
  assert.equal(game.patience, 50 - ORDERS.coldPenalty);
});

test('carried food cools down, so it is cold after coldTime seconds', () => {
  const game = quietGame();
  const order = addOrder(game, 0, 600, 400);
  game.waiting[0] = [];
  order.pickedUp = true;
  game.carried.push(order);

  placePlayer(game, 100, 500);
  runFor(game, game.difficulty.coldTime, game.player);
  assert.ok(Math.abs(order.heat) < 0.01, 'heat went from 1 to about 0');
});

test('a customer who waits too long gives up, and the city loses patience', () => {
  const game = quietGame();
  addOrder(game, 0, 600, 400);
  game.patience = 50;
  placePlayer(game, 800, 500);   // far from the restaurant

  runFor(game, game.difficulty.waitLimit + 0.1, game.player);
  assert.equal(game.orders.length, 0, 'the order is gone');
  assert.equal(game.waiting[0].length, 0);
  assert.equal(game.patience, 50 - ORDERS.waitPenalty);
});

test('new orders arrive, but never more than the maximum', () => {
  const game = quietGame();
  game.nextOrderIn = 0;
  placePlayer(game, 450, 300);
  runFor(game, 60, game.player);
  assert.ok(game.orders.length > 0, 'orders arrived');
  assert.ok(game.orders.length <= ORDERS.maxOrders);
});

// ---- Seagulls and power ups -------------------------------------------------

test('a seagull steals an order you carry', () => {
  const game = quietGame();
  const order = addOrder(game, 0, 600, 400);
  game.waiting[0] = [];
  order.pickedUp = true;
  game.carried.push(order);
  game.patience = 50;
  game.nextGullIn = 0;   // a seagull right away
  placePlayer(game, 450, 300);

  runFor(game, 4, game.player);
  assert.equal(game.carried.length, 0, 'the order was stolen');
  assert.equal(game.orders.length, 0);
  assert.ok(game.sounds.includes('gull'));
});

test('coffee makes you faster, for as long as it says', () => {
  const normal = quietGame();
  const withCoffee = quietGame();
  withCoffee.powerupTimeLeft.coffee = POWERUP_TYPES.coffee.duration;
  for (const game of [normal, withCoffee]) {
    placePlayer(game, 100, 300);
    runFor(game, 1, { x: 5000, y: 300 });
  }
  const ratio = withCoffee.player.speedX / normal.player.speedX;
  assert.ok(Math.abs(ratio - POWERUP_TYPES.coffee.speedBoost) < 0.01, 'speed times the boost');

  runFor(withCoffee, POWERUP_TYPES.coffee.duration, withCoffee.player);
  assert.equal(withCoffee.powerupTimeLeft.coffee, 0, 'and then it runs out');
});

test('the insulated bag keeps food hot', () => {
  const game = quietGame();
  const order = addOrder(game, 0, 600, 400);
  game.waiting[0] = [];
  order.pickedUp = true;
  game.carried.push(order);
  game.powerupTimeLeft.bag = 5;

  placePlayer(game, 100, 500);
  runFor(game, 4, game.player);
  assert.equal(order.heat, 1, 'no heat lost');
});

test('grabbing a power up turns it on', () => {
  const game = quietGame();
  placePlayer(game, 300, 300);
  game.powerups.push({ type: 'bag', x: 300, y: 300, lifeLeft: 5 });
  game.update(ONE_FRAME, game.player, NO_KEYS);
  assert.equal(game.powerups.length, 0, 'it is gone from the map');
  assert.ok(game.powerupTimeLeft.bag > 0, 'and its effect is on');
});

// ---- The end -------------------------------------------------------------------

test('the shift ends when patience runs out, and then nothing moves', () => {
  const game = quietGame();
  game.patience = 0;
  game.update(ONE_FRAME, game.player, NO_KEYS);
  assert.equal(game.isOver, true);
  assert.ok(game.sounds.includes('over'));

  const timeAtTheEnd = game.time;
  game.update(ONE_FRAME, { x: 0, y: 0 }, NO_KEYS);
  assert.equal(game.time, timeAtTheEnd, 'the game stands still');
});
