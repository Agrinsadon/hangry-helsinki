# Hangry Helsinki 🛵

A small, funny, fast arcade game where you are a food courier racing around a
stylized Helsinki. Grab glowing orders, deliver them before the food goes cold,
dodge trams and seagulls, and keep the city patient. Pick **Easy, Normal or
Hard** on the start screen.

It is built to be impressive in two seconds, but the code underneath is clean
and split into small files so it is easy to read and easy to grow.

---

## Run it

The game uses ES modules, so it needs to be served over http. Opening
`index.html` straight from the file system will not load the modules.

**Easiest way in VS Code**
1. Install the "Live Server" extension.
2. Right click `index.html` and choose "Open with Live Server".

**Or from a terminal**
```bash
cd hangry-helsinki
python3 -m http.server 8000
# then open http://localhost:8000
```

**High scores (optional).** Saving scores needs the API in `backend/`. See
`backend/README.md` to start it. Without it the game plays the same, only the top
ten is missing.

---

## How to play

- Move the scooter by moving your **mouse or finger**. It drives toward the cursor.
- Arrow keys or WASD also work.
- Press **space** to dash the way you are facing. The ring around the scooter shows the cooldown.
- Drive onto a **restaurant** (🍜🍔🍣) to pick up a waiting order. You can carry three.
- Drive to the glowing **drop off dot** to deliver. Deliver while the bag is still hot for full points.
- Chain fast deliveries to build a **combo** multiplier.
- Grab **power ups** before they disappear. Coffee ☕ makes you faster, the insulated bag 🎒 stops food cooling.
- Avoid **trams** 🚊. Hitting one spins you out and breaks your combo.
- Watch for **seagulls** 🐦. They dive in and steal an order.
- If an order waits too long the customer leaves and **city patience** drops. At zero, the shift ends.
- After a shift, type your name to save your score and see the **top ten** for that difficulty.

### Difficulty
| | Trams | Speed | Cold timer | Seagulls | Snow |
|-----|-------|-------|-----------|----------|------|
| Easy | 1 | slow | long | rare | no |
| Normal | 2 | medium | medium | medium | no |
| Hard | 3 | fast | short | frequent | yes |

All of these numbers live in `src/config.js`, so you can invent your own
difficulty by adding another entry.

---

## Project structure

```
hangry-helsinki/
  index.html      the page, the HUD and the start / game over screens
  style.css       all the styling
  README.md       this file
  src/
    config.js     every tunable number, the difficulties, the map and the text
    game.js       all the game logic and state (no drawing, no page code)
    render.js     draws the game state (only reads it, never changes it)
    main.js       the glue: canvas, input, sound, HUD and the game loop
  backend/        high score API (FastAPI and Postgres)
```

The important idea is the split. `game.js` holds **what is true** about the
world. `render.js` turns that into pixels. `main.js` connects it to the page and
runs the loop. Because the logic never touches the page, you can read it on its
own and even test it without a browser.

---

## How the code works

**The loop (`main.js`).** Every frame it does two things: `game.update(dt, ...)`
to move the world forward by a small time step, then `render(...)` to draw it.
This update then render split is how real games and live backend services both
work.

**The state (`game.js`).** Everything is plain data: the player, the orders, the
carried bags, the trams, the seagulls and the effects. Each frame the rules read
that data and change it. Nothing else is allowed to.

**The order lifecycle.** Every order moves through stages: waiting at a
restaurant, then carried, then delivered, expired or stolen. That is a small
state machine, and it is the same lifecycle a real delivery app manages.

**Collision and feel.** Trams are box checks, pickups and drop offs are distance
checks. The scooter eases toward the cursor instead of snapping, which is the
one line that makes it feel good instead of stiff.

---

## Ideas to extend it

These are good next steps, roughly from easy to hard.

- **More power ups.** Add an entry to `POWERUP_TYPES` in `src/config.js`, then its effect in `src/game.js`.
- **An AI driver.** Let an algorithm play instead of you. Deciding which order to
  grab next is a priority question (pick by heat left divided by distance), and
  reaching it is routing. That is the matching and routing problem at the heart
  of real delivery platforms, shown as something people can watch.

---

## Why this exists

This started as a portfolio piece. The game is the hook that makes someone stop
and play. The leaderboard and the AI driver are where the real engineering lives:
real time loops, state management, collision, databases, APIs and routing
algorithms. Same project, three layers, each one worth talking about.
