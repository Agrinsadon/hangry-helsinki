// ai.test.mjs
// Tests for the AI (the src/ai folder).
// Run all JavaScript tests from the project folder with:
//   node --test "tests/*.test.mjs"

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/game/game.js';
import { BAG_SIZE, RESTAURANTS } from '../src/config.js';
import * as planner from '../src/ai/planner.js';
import * as simple from '../src/ai/simple.js';
import { seededRandom } from './seeded-random.mjs';

// A game with no orders and no trams, where the scooter stands in the middle
function emptyGame() {
  const game = new Game('normal');
  game.trams = [];
  game.orders = [];
  game.waiting = RESTAURANTS.map(() => []);
  game.player.x = 450;
  game.player.y = 300;
  return game;
}

// An order that is already in the bag
function carriedOrder(game, dropX, dropY, heat = 1) {
  const order = { restaurantIndex: 0, dropX: dropX, dropY: dropY, pickedUp: true, heat: heat, waitTime: 0 };
  game.orders.push(order);
  game.carried.push(order);
  return order;
}

// An order waiting at a restaurant
function waitingOrder(game, restaurantIndex, waitTime = 0) {
  const order = { restaurantIndex: restaurantIndex, dropX: 450, dropY: 400, pickedUp: false, heat: 1, waitTime: waitTime };
  game.orders.push(order);
  game.waiting[restaurantIndex].push(order);
  return order;
}

// Play one whole shift with an AI, with repeatable random numbers
function playShift(steer, difficulty, seed, maxSeconds) {
  const realRandom = Math.random;
  Math.random = seededRandom(seed);
  const game = new Game(difficulty);
  let crashes = 0;
  while (!game.isOver && game.time < maxSeconds) {
    game.update(1 / 60, steer(game), {});
    for (const sound of game.sounds) if (sound === 'crash') crashes++;
    game.sounds.length = 0;
  }
  Math.random = realRandom;
  return { score: game.score, minutes: game.time / 60, crashes: crashes };
}

// ---- The planner: route planning ---------------------------------------------

test('planner: with nothing to do, it stays where it is', () => {
  const game = emptyGame();
  assert.deepEqual(planner.planRoute(game), []);
  assert.equal(planner.aiSteer(game), game.player);
});

test('planner: delivers in the shortest order', () => {
  // Two drop offs on a line to the right: going to the near one first is shortest
  const game = emptyGame();
  const far = carriedOrder(game, 800, 300);
  const near = carriedOrder(game, 550, 300);
  const route = planner.planRoute(game);
  assert.equal(route[0].order, near);
  assert.equal(route[1].order, far);
});

test('planner: delivers food that is about to go cold first', () => {
  // The near order is fine for a while, the far one has almost no heat left
  const game = emptyGame();
  carriedOrder(game, 350, 300, 1);
  const almostCold = carriedOrder(game, 600, 300, 0.3);
  assert.equal(planner.planRoute(game)[0].order, almostCold);
});

test('planner: picks up on the way, when that delivers more per second', () => {
  // A restaurant with 2 orders, and one order in the bag
  const game = emptyGame();
  carriedOrder(game, 800, 550);
  waitingOrder(game, 2);
  waitingOrder(game, 2);
  const route = planner.planRoute(game);
  assert.ok(route[0].pickup, 'first stop is a pickup');
  assert.equal(route[0].pickup.length, 2, 'it takes both orders');
  assert.equal(route.length, 4, 'pickup, then 3 deliveries');
});

test('planner: never plans more orders than fit in the bag', () => {
  const game = emptyGame();
  carriedOrder(game, 800, 550);
  carriedOrder(game, 100, 550);
  for (let i = 0; i < 4; i++) waitingOrder(game, 1);
  const route = planner.planRoute(game);
  const deliveries = route.filter((stop) => stop.order);
  assert.ok(deliveries.length <= BAG_SIZE);
});

test('planner: skips an order whose customer will give up before it gets there', () => {
  const game = emptyGame();
  waitingOrder(game, 0, game.difficulty.waitLimit - 0.01);   // gives up in 0.01 seconds
  assert.deepEqual(planner.planRoute(game), [], 'no point in driving there');
});

// ---- The planner: driving around trams ----------------------------------------

test('planner: goes straight to the goal when no tram is in the way', () => {
  const game = emptyGame();
  const goal = { x: 700, y: 300 };
  assert.equal(planner.steerAroundTrams(game, goal), goal);
});

test('planner: does not drive into a tram that is coming', () => {
  // The goal is across the vertical lane at x = 600, and a tram is about to pass there
  const game = emptyGame();
  game.player.x = 560;
  game.trams = [{ direction: 'vertical', lane: 600, heading: 1, position: 200 }];
  const goal = { x: 700, y: 300 };
  const target = planner.steerAroundTrams(game, goal);
  assert.notEqual(target, goal, 'it does not go straight');
  assert.ok(target.x <= game.player.x + 1, 'it waits or backs off, instead of crossing');
});

test('planner: the AI only reads the game, it never changes it', () => {
  const realRandom = Math.random;
  Math.random = seededRandom(7);
  const game = new Game('hard');
  for (let i = 0; i < 600; i++) game.update(1 / 60, planner.aiSteer(game), {});
  Math.random = realRandom;

  const before = JSON.stringify(game);
  planner.aiSteer(game);
  assert.equal(JSON.stringify(game), before);
});

// ---- Planner against the simple AI ----------------------------------------------
// The same 10 Hard shifts for both. tests/benchmark.mjs does this with more shifts.

test('planner: scores more and crashes less than the simple AI on Hard', () => {
  let plannerScore = 0, simpleScore = 0, plannerCrashes = 0, simpleCrashes = 0;
  for (let seed = 1; seed <= 10; seed++) {
    const a = playShift(planner.aiSteer, 'hard', seed, 600);
    const b = playShift(simple.aiSteer, 'hard', seed, 600);
    plannerScore += a.score;
    simpleScore += b.score;
    plannerCrashes += a.crashes / a.minutes;
    simpleCrashes += b.crashes / b.minutes;
  }
  assert.ok(plannerScore > simpleScore * 2, `planner ${plannerScore} against simple ${simpleScore}`);
  assert.ok(plannerCrashes < simpleCrashes / 3, 'far fewer crashes per minute');
});

// ---- The simple AI ---------------------------------------------------------------

test('simple AI: picks the stop with the best heat / distance', () => {
  const game = emptyGame();
  carriedOrder(game, 550, 300, 1);
  carriedOrder(game, 400, 300, 1);
  assert.equal(simple.chooseStop(game).x, 400, 'same heat: the nearest');

  game.carried = [];
  carriedOrder(game, 550, 300, 1);
  carriedOrder(game, 370, 300, 0.3);
  assert.equal(simple.chooseStop(game).x, 550, 'a hot order beats a slightly closer cool one');
});

test('simple AI: with nothing to do, it stays where it is', () => {
  const game = emptyGame();
  assert.equal(simple.chooseStop(game), null);
  assert.equal(simple.aiSteer(game), game.player);
});
