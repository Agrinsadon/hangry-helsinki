// orders.js
// The food orders. Every order goes through the same steps:
//   waiting at a restaurant -> carried -> delivered (hot or cold)
// or it ends early: the customer gives up waiting, or a seagull steals it.
//
// Every order is a small object (see spawnOrder), and one order is in several lists:
//   game.orders    every order that is still in play
//   game.carried   the orders the courier is carrying
//   game.waiting   one list per restaurant: the orders waiting there

import {
  MAP_WIDTH, MAP_HEIGHT, RESTAURANTS, BAG_SIZE, ORDERS,
  DISH_NAMES, HAPPY_TEXTS, COLD_TEXTS, ORDER_COLORS,
} from '../config.js';
import { randomBetween, randomItem, clamp, distance } from './helpers.js';
import { addParticles, addFloatingText } from './effects.js';

// A new order: it waits at a random restaurant, and goes to a random drop off point
export function spawnOrder(game) {
  const restaurantIndex = Math.floor(Math.random() * RESTAURANTS.length);
  const restaurant = RESTAURANTS[restaurantIndex];

  // Try random places until one is far enough from the restaurant
  let dropX, dropY;
  do {
    dropX = randomBetween(ORDERS.mapMargin, MAP_WIDTH - ORDERS.mapMargin);
    dropY = randomBetween(ORDERS.mapMargin, MAP_HEIGHT - ORDERS.mapMarginBottom);
  } while (distance(dropX, dropY, restaurant.x, restaurant.y) < ORDERS.dropMinDistance);

  const order = {
    restaurantIndex: restaurantIndex,   // where to pick it up (an index into RESTAURANTS)
    dropX: dropX,                       // where to deliver it
    dropY: dropY,
    color: randomItem(ORDER_COLORS),
    dish: randomItem(DISH_NAMES),
    pickedUp: false,
    heat: 1,                            // 1 = hot, 0 or less = cold
    waitTime: 0,                        // seconds it has waited at the restaurant
  };
  game.orders.push(order);
  game.waiting[restaurantIndex].push(order);
}

// Take an order out of the list of orders in play
export function removeOrder(game, order) {
  game.orders = game.orders.filter((other) => other !== order);
}

export function updateOrders(game, dt) {
  const player = game.player;

  // 1. Pick up: standing on a restaurant with food waiting, and room in the bag
  for (let restaurantIndex = 0; restaurantIndex < RESTAURANTS.length; restaurantIndex++) {
    const restaurant = RESTAURANTS[restaurantIndex];
    const queue = game.waiting[restaurantIndex];
    const bagHasRoom = game.carried.length < BAG_SIZE;
    const isClose = distance(player.x, player.y, restaurant.x, restaurant.y) < ORDERS.pickupReach;

    if (bagHasRoom && queue.length > 0 && isClose) {
      const order = queue.shift();   // shift() takes the first (oldest) order out of the list
      order.pickedUp = true;
      order.heat = 1;
      game.carried.push(order);
      addParticles(game, restaurant.x, restaurant.y, order.color, 10);
      addFloatingText(game, restaurant.x, restaurant.y - 28, '+ ' + order.dish, order.color);
      game.sounds.push('pickup');
    }
  }

  // 2. Waiting orders: if one waits too long, the customer gives up
  //    (removeOrder gives game.orders a new list. The loop keeps going through
  //    the old list, so no order is skipped.)
  for (const order of game.orders) {
    if (order.pickedUp) continue;   // 'continue' skips to the next order
    order.waitTime += dt;

    if (order.waitTime > game.difficulty.waitLimit) {
      const queue = game.waiting[order.restaurantIndex];
      const index = queue.indexOf(order);
      if (index >= 0) queue.splice(index, 1);
      removeOrder(game, order);
      game.patience = clamp(game.patience - ORDERS.waitPenalty, 0, game.maxPatience);
      const restaurant = RESTAURANTS[order.restaurantIndex];
      addFloatingText(game, restaurant.x, restaurant.y - 26, 'left ☹', '#ff5d78');
    }
  }

  // 3. Carried food cools down, unless the insulated bag power up is active
  if (game.powerupTimeLeft.bag <= 0) {
    for (const order of game.carried) {
      order.heat -= dt / game.difficulty.coldTime;
    }
  }

  // 4. Deliver: standing on a drop off point.
  //    The loop goes backwards, so removing an order does not skip the next one.
  for (let i = game.carried.length - 1; i >= 0; i--) {
    const order = game.carried[i];
    if (distance(player.x, player.y, order.dropX, order.dropY) >= ORDERS.dropReach) continue;

    const isHot = order.heat > ORDERS.freshHeat;
    game.comboTimeLeft = ORDERS.comboTime;
    const heatFactor = isHot ? 1 : ORDERS.coldPoints;
    const points = Math.round(ORDERS.points * game.combo * heatFactor);
    game.score += points;

    let color;
    if (isHot) {
      game.combo = Math.min(ORDERS.comboMax, game.combo + 1);
      game.patience = clamp(game.patience + ORDERS.freshBonus, 0, game.maxPatience);
      color = '#45dd84';   // green
      addParticles(game, order.dropX, order.dropY, color, 16);
      addFloatingText(game, order.dropX, order.dropY - 24, '+' + points, color);
      addFloatingText(game, order.dropX, order.dropY + 14, randomItem(HAPPY_TEXTS), color);
      game.sounds.push('deliver');
    } else {
      game.combo = 1;
      game.patience = clamp(game.patience - ORDERS.coldPenalty, 0, game.maxPatience);
      color = '#8da0b5';   // grey
      addParticles(game, order.dropX, order.dropY, color, 8);
      addFloatingText(game, order.dropX, order.dropY - 24, '+' + points, color);
      addFloatingText(game, order.dropX, order.dropY + 14, randomItem(COLD_TEXTS), '#ff5d78');
      game.sounds.push('cold');
    }
    game.carried.splice(i, 1);
    removeOrder(game, order);
  }

  // 5. New orders arrive, a bit faster as time goes on
  game.nextOrderIn -= dt;
  const timeBetweenOrders = Math.max(
    game.difficulty.orderEveryMin,
    game.difficulty.orderEvery - game.time * ORDERS.orderSpeedUpPerSecond,
  );
  if (game.nextOrderIn <= 0 && game.orders.length < ORDERS.maxOrders) {
    game.nextOrderIn = timeBetweenOrders;
    spawnOrder(game);
  }
}
