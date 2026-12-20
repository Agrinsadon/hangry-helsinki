// simple.js
// The first, simple AI. The game does not use it any more: planner.js is better.
// It stays here so tests/benchmark.mjs can show how much better the planner is.
//
// It only reads the game and answers one question: where should the scooter
// drive right now? Its idea in one line: go to the stop with the best
// "heat left / distance". It only ever looks one stop ahead, and it ignores trams.

import { AI, BAG_SIZE, RESTAURANTS } from '../config.js';

// Matching: make a list of every useful place to go, and return the one with
// the highest priority, like { x: 150, y: 150, heat: 1 }.
// Returns null when there is nothing to do.
export function chooseStop(game) {
  const stops = [];

  // The drop off point of every order we carry
  for (const order of game.carried) {
    stops.push({ x: order.dropX, y: order.dropY, heat: order.heat });
  }

  // Every restaurant with food waiting, if there is room in the bag.
  // Waiting food has not started to cool yet, so its heat is a full 1.
  if (game.carried.length < BAG_SIZE) {
    for (let i = 0; i < RESTAURANTS.length; i++) {
      const restaurant = RESTAURANTS[i];
      const foodIsWaiting = game.waiting[i].length > 0;
      if (foodIsWaiting) {
        stops.push({ x: restaurant.x, y: restaurant.y, heat: 1 });
      }
    }
  }

  // Keep the stop with the highest priority
  let bestStop = null;
  let bestPriority = 0;
  for (const stop of stops) {
    const stopPriority = priority(stop, game.player);
    if (stopPriority > bestPriority) {
      bestStop = stop;
      bestPriority = stopPriority;
    }
  }
  return bestStop;
}

// Priority = heat left / distance. Hot food that is close by comes first.
// Example: heat 1 at 200 pixels gives 0.005, heat 0.3 at 100 pixels gives 0.003,
// so the hot order wins even though it is further away.
function priority(stop, player) {
  const distanceToStop = Math.hypot(stop.x - player.x, stop.y - player.y);

  // Cold food keeps a little heat here. Otherwise its priority would be 0 and it
  // would stay in the bag forever, taking up a place.
  const heat = Math.max(stop.heat, AI.minHeat);

  // At least 1, so we never divide by zero when we are standing on the stop
  return heat / Math.max(distanceToStop, 1);
}

// Routing: there are no walls on the map, so the route is a straight line to the stop.
// main.js calls this every frame, so the AI changes its mind as soon as
// something better shows up.
export function aiSteer(game) {
  const stop = chooseStop(game);
  if (stop === null) return game.player;   // nothing to do: stay where we are
  return stop;
}
