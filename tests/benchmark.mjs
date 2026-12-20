// benchmark.mjs
// Plays many shifts with each AI and compares them.
//
// Run it from the project folder:
//   node tests/benchmark.mjs          30 shifts per AI and difficulty
//   node tests/benchmark.mjs 100      or as many as you like
//
// Fair comparison: shift number 1 uses the same "random" numbers for both AIs,
// shift number 2 too, and so on (see seededRandom). So both AIs start every
// shift with the same orders and trams. And you get the same result every time
// you run it.

import { Game } from '../src/game/game.js';
import * as simpleAi from '../src/ai/simple.js';
import * as plannerAi from '../src/ai/planner.js';
import { seededRandom } from './seeded-random.mjs';

const SHIFTS = Number(process.argv[2]) || 30;   // from the command line, or 30
const FRAMES_PER_SECOND = 60;
const MAX_SHIFT_SECONDS = 600;                  // stop a shift after 10 minutes

const AIS = [
  { name: 'simple (heat / distance)', steer: simpleAi.aiSteer },
  { name: 'planner (routes + trams)', steer: plannerAi.aiSteer },
];

// Play one shift with one AI. Returns what happened.
function playShift(steer, difficulty, seed) {
  Math.random = seededRandom(seed);   // the game now uses our repeatable numbers
  const game = new Game(difficulty);
  let crashes = 0;

  while (!game.isOver && game.time < MAX_SHIFT_SECONDS) {
    game.update(1 / FRAMES_PER_SECOND, steer(game), {});
    for (const sound of game.sounds) {
      if (sound === 'crash') crashes++;
    }
    game.sounds.length = 0;
  }
  return { score: game.score, seconds: game.time, crashes: crashes, survived: !game.isOver };
}

// The middle value of a list of numbers (half are lower, half are higher)
function median(numbers) {
  const sorted = [...numbers].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

const realRandom = Math.random;
const rows = [];
for (const difficulty of ['easy', 'normal', 'hard']) {
  for (const ai of AIS) {
    const results = [];
    for (let seed = 1; seed <= SHIFTS; seed++) {
      results.push(playShift(ai.steer, difficulty, seed));
    }
    const minutes = results.map((result) => result.seconds / 60);
    const crashesPerMinute = results.map((result) => result.crashes / (result.seconds / 60));
    rows.push({
      difficulty: difficulty,
      AI: ai.name,
      'median score': median(results.map((result) => result.score)),
      'median shift (s)': Math.round(median(minutes) * 60),
      'crashes / min': Number(median(crashesPerMinute).toFixed(1)),
      'lasted 10 min': results.filter((result) => result.survived).length + ' of ' + SHIFTS,
    });
  }
}
Math.random = realRandom;

console.log(`${SHIFTS} shifts per AI and difficulty, each stopped after ${MAX_SHIFT_SECONDS / 60} minutes:`);
console.table(rows);
