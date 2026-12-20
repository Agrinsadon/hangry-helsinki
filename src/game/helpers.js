// helpers.js
// Small maths helpers that several game files use.

// A random decimal number between min and max
export function randomBetween(min, max) {
  return min + Math.random() * (max - min);
}

// A random item from a list
export function randomItem(list) {
  const index = Math.floor(Math.random() * list.length);
  return list[index];
}

// Keep a value between min and max. For example clamp(130, 0, 100) gives 100.
export function clamp(value, min, max) {
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

// The straight line distance between two points (Pythagoras)
export function distance(x1, y1, x2, y2) {
  return Math.hypot(x1 - x2, y1 - y2);
}
