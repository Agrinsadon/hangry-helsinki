// seeded-random.mjs
// Random numbers you can repeat: the same seed always gives the same numbers.
// The tests and the benchmark use it, so a game plays out the same way every run.
//
// This is the classic "Park-Miller" formula: multiply, then keep the remainder.

export function seededRandom(seed) {
  let state = seed;
  return function () {
    state = (state * 16807) % 2147483647;
    return (state - 1) / 2147483646;   // a number from 0 up to (not including) 1
  };
}
