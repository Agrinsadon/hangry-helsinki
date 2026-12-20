// planner.js
// The AI that plays when you press "Watch the AI play".
//
// It only reads the game and answers one question: where should the scooter
// drive right now? main.js uses that answer instead of your mouse, so the AI
// plays by exactly the same rules as you do. It never dashes.
//
// It answers in two parts, the same two questions a delivery company has:
//
//   1. Route planning (planRoute): which stops, in which order?
//      It writes down every sensible plan, like "pick up at 🍔, then deliver
//      order B, then order A", works out how long each plan takes and how much
//      food arrives hot, and keeps the plan that delivers the most per second.
//
//   2. Driving (steerAroundTrams): how to get to the first stop without crashing?
//      It imagines driving in 16 directions for a moment, looks where the trams
//      will be, and drops the directions that hit one.
//
// The first, simpler AI is in simple.js. tests/benchmark.mjs plays both and
// compares them.

import { MAP_WIDTH, MAP_HEIGHT, AI, BAG_SIZE, RESTAURANTS, ORDERS, PLAYER, TRAMS } from '../config.js';
import { distance, clamp } from '../game/helpers.js';
import { getTopSpeed } from '../game/player.js';
import { getTramSpeed, getTramRectangle, isInsideRectangle } from '../game/trams.js';

// main.js calls this every frame and drives toward the point it returns
export function aiSteer(game) {
  const route = planRoute(game);
  if (route.length === 0) return game.player;   // nothing to do: stay where we are
  const firstStop = route[0];
  return steerAroundTrams(game, firstStop);
}

// ---- Part 1: route planning ------------------------------------------------
// A route is a list of stops. A stop is one of these:
//   { x, y, order }    deliver this order here
//   { x, y, pickup }   pick up these orders (a list) at this restaurant

// Returns the best route, or an empty list when there is nothing to do
export function planRoute(game) {
  const routes = [];

  // Plan A: only deliver what we carry, in every possible order
  for (const orderList of allOrderings(game.carried)) {
    routes.push(deliveryStops(orderList));
  }

  // Plan B: first pick up at one restaurant, then deliver everything, in every possible order
  const room = BAG_SIZE - game.carried.length;
  if (room > 0) {
    for (let i = 0; i < RESTAURANTS.length; i++) {
      const restaurant = RESTAURANTS[i];
      const pickup = ordersWeCanGet(game, i, room);
      if (pickup.length === 0) continue;

      const pickupStop = { x: restaurant.x, y: restaurant.y, pickup: pickup };
      const toDeliver = [...game.carried, ...pickup];   // '...' puts both lists into one new list
      for (const orderList of allOrderings(toDeliver)) {
        routes.push([pickupStop, ...deliveryStops(orderList)]);
      }
    }
  }

  // Keep the route with the highest score
  let bestRoute = [];
  let bestScore = -1;
  for (const route of routes) {
    const score = scoreRoute(game, route);
    if (score > bestScore) {
      bestRoute = route;
      bestScore = score;
    }
  }
  return bestRoute;
}

// The orders we would get at a restaurant: the oldest ones first (the game
// hands them out in that order), as many as fit in the bag. An order whose
// customer will give up before we get there is skipped: that trip would be wasted.
function ordersWeCanGet(game, restaurantIndex, room) {
  const restaurant = RESTAURANTS[restaurantIndex];
  const secondsToGetThere = distance(game.player.x, game.player.y, restaurant.x, restaurant.y) / getTopSpeed(game);

  const result = [];
  for (const order of game.waiting[restaurantIndex]) {
    if (result.length === room) break;
    const stillWaiting = order.waitTime + secondsToGetThere < game.difficulty.waitLimit;
    if (stillWaiting) result.push(order);
  }
  return result;
}

// Turn a list of orders into a list of delivery stops
function deliveryStops(orders) {
  const stops = [];
  for (const order of orders) {
    stops.push({ x: order.dropX, y: order.dropY, order: order });
  }
  return stops;
}

// Every possible ordering of a list. For [A, B, C] that is
// ABC, ACB, BAC, BCA, CAB, CBA. The bag holds at most 3 orders, so there are
// never more than 6, and we can simply try them all.
//
// How it works (recursion): pick each item to go first, and put every
// ordering of the remaining items after it.
function allOrderings(list) {
  if (list.length <= 1) return [list];
  const result = [];
  for (let i = 0; i < list.length; i++) {
    const first = list[i];
    const rest = [...list.slice(0, i), ...list.slice(i + 1)];   // the list without item i
    for (const restOrdering of allOrderings(rest)) {
      result.push([first, ...restOrdering]);
    }
  }
  return result;
}

// How good a route is: deliveries per second.
// A hot delivery counts as 1, a cold one less (like the points in the game).
// Imagine driving the route at top speed, and check how hot each order is when it arrives.
function scoreRoute(game, route) {
  const speed = getTopSpeed(game);
  let x = game.player.x;
  let y = game.player.y;
  let time = 0;                    // seconds from now
  let deliveries = 0;
  const pickupTimes = new Map();   // order -> the time we pick it up on this route

  for (const stop of route) {
    time += distance(x, y, stop.x, stop.y) / speed;
    x = stop.x;
    y = stop.y;

    if (stop.pickup) {
      for (const order of stop.pickup) pickupTimes.set(order, time);
    } else {
      let heat;
      if (pickupTimes.has(stop.order)) {
        // picked up on this route: hot at pickup, then cooling down
        heat = 1 - coolingBetween(game, pickupTimes.get(stop.order), time);
      } else {
        // already in the bag: cooling down from its heat now
        heat = stop.order.heat - coolingBetween(game, 0, time);
      }
      const isHot = heat > ORDERS.freshHeat;
      deliveries += isHot ? 1 : ORDERS.coldPoints;
    }
  }

  // At least AI.minRouteTime, so a stop we are already standing on does not divide by zero
  return deliveries / Math.max(time, AI.minRouteTime);
}

// How much heat food loses between two moments (seconds from now).
// While the insulated bag power up is active, food does not cool down at all.
function coolingBetween(game, fromTime, toTime) {
  const coolingStarts = Math.max(fromTime, game.powerupTimeLeft.bag);
  if (toTime <= coolingStarts) return 0;
  return (toTime - coolingStarts) / game.difficulty.coldTime;
}

// ---- Part 2: driving without crashing --------------------------------------

// Returns the point to drive toward: the goal itself if the straight way there
// is safe, otherwise a point in the safest direction that still gets us closer.
export function steerAroundTrams(game, goal) {
  const player = game.player;
  const speed = getTopSpeed(game);

  // 1. The straight way to the goal. If it is safe, just go.
  const distanceToGoal = distance(player.x, player.y, goal.x, goal.y);
  if (distanceToGoal < 1) return goal;
  const goalDirectionX = (goal.x - player.x) / distanceToGoal;
  const goalDirectionY = (goal.y - player.y) / distanceToGoal;
  const secondsToGoal = distanceToGoal / speed;
  const lookTime = Math.min(AI.lookAhead, secondsToGoal);
  if (secondsUntilCrash(game, goalDirectionX, goalDirectionY, speed, lookTime) === Infinity) {
    return goal;
  }

  // 2. Not safe. Try 16 directions all around us, and standing still.
  //    Of the safe ones, take the one that ends closest to the goal.
  //    If none is safe, take the one where the crash comes latest.
  const options = [{ directionX: 0, directionY: 0 }];   // standing still
  for (let i = 0; i < AI.directions; i++) {
    const angle = (i / AI.directions) * Math.PI * 2;
    options.push({ directionX: Math.cos(angle), directionY: Math.sin(angle) });
  }

  let bestOption = null;
  let bestIsSafe = false;
  let bestDistance = Infinity;       // how far from the goal the safe option ends
  let bestCrashTime = -1;            // when the unsafe option crashes
  for (const option of options) {
    const crashTime = secondsUntilCrash(game, option.directionX, option.directionY, speed, AI.lookAhead);
    const end = positionAfter(player, option.directionX, option.directionY, speed, AI.lookAhead);
    const endDistance = distance(end.x, end.y, goal.x, goal.y);

    if (crashTime === Infinity) {
      if (!bestIsSafe || endDistance < bestDistance) {
        bestOption = option;
        bestIsSafe = true;
        bestDistance = endDistance;
      }
    } else if (!bestIsSafe && crashTime > bestCrashTime) {
      bestOption = option;
      bestCrashTime = crashTime;
    }
  }

  // Drive toward a point a bit away in that direction (far enough for full speed)
  return {
    x: player.x + bestOption.directionX * AI.steerDistance,
    y: player.y + bestOption.directionY * AI.steerDistance,
  };
}

// Imagine driving in one direction for a while, and check every small time step
// if we would be inside a tram then. Returns the seconds until the first crash,
// or Infinity (a number bigger than every other number) when there is none.
function secondsUntilCrash(game, directionX, directionY, speed, seconds) {
  const tramSpeed = getTramSpeed(game);
  const safeDistance = TRAMS.hitMargin + AI.tramSafety;

  for (let time = AI.lookStep; time <= seconds; time += AI.lookStep) {
    const position = positionAfter(game.player, directionX, directionY, speed, time);
    for (const tram of game.trams) {
      const futurePosition = tram.position + tramSpeed * tram.heading * time;
      const box = getTramRectangle(tram, futurePosition);
      if (isInsideRectangle(position.x, position.y, box, safeDistance)) return time;
    }
  }
  return Infinity;
}

// Where we would be after driving in a straight line for some seconds (staying on the map)
function positionAfter(player, directionX, directionY, speed, seconds) {
  const margin = PLAYER.edgeMargin;
  return {
    x: clamp(player.x + directionX * speed * seconds, margin, MAP_WIDTH - margin),
    y: clamp(player.y + directionY * speed * seconds, margin, MAP_HEIGHT - margin),
  };
}
