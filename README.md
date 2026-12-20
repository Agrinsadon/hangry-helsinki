# Hangry Helsinki 🛵

[![Tests](https://github.com/Agrinsadon/hangry-helsinki/actions/workflows/tests.yml/badge.svg)](https://github.com/Agrinsadon/hangry-helsinki/actions/workflows/tests.yml)

A fast little arcade game about being a food courier in Helsinki. Pick up orders,
deliver them before the food goes cold, dodge trams and seagulls, and keep the
city patient. Or lean back and watch an AI courier that plans its own routes.

<!-- After deploying, put your link here: **[Play it online](https://YOUR-PROJECT.vercel.app)** -->

![The AI playing on Hard: two orders in the bag, a route to each drop off, a seagull diving in](docs/screenshot.png)

**What is inside**

- **The game:** plain JavaScript on a canvas. No framework and no build step.
- **The AI:** plans delivery routes and drives around trams. A benchmark shows it
  scores about 7× more than a simple version.
- **The backend:** a small FastAPI + Postgres API with a shared top ten, which
  refuses impossible scores.
- **Tests:** 26 for the game and the AI, 22 for the backend. GitHub runs them
  on every push.

---

## How to play

- Steer with your **mouse or finger**: the scooter drives toward it. Arrow keys or WASD work too.
- Drive onto a **restaurant** (🍜🍔🍣🥗🌯) to pick up an order. You can carry three.
- Drive to the glowing **drop off dot** to deliver. Hot food gives full points.
- Deliver quickly in a row to build a **combo** (up to ×9).
- **Space** (or the Dash button on a phone) gives a short burst of speed.
- **Power ups:** coffee ☕ makes you faster, the insulated bag 🎒 keeps food hot.
- Avoid **trams** 🚊 and **seagulls** 🐦. Trams knock you back, seagulls steal an order.
- When customers wait too long or get cold food, **city patience** drops. At zero, the shift ends.
- Afterwards, save your score to the **top ten**. The **🏆 Scoreboard** button shows it at any time.

| | Trams | Speed | Food cools | Seagulls | Snow |
|---|---|---|---|---|---|
| Easy | 1 | slow | slowly | rarely | no |
| Normal | 2 | medium | medium | sometimes | no |
| Hard | 3 | fast | fast | often | yes |

---

## The AI

Press **Watch the AI play**. The AI follows the same rules as you: every frame it
only decides where to steer. It answers the same two questions a delivery company
has, in [src/ai/planner.js](src/ai/planner.js).

**1. Which stops, in which order?** It writes down every sensible plan: deliver what
is in the bag, or first pick up at one of the restaurants and then deliver. It tries
every delivery order (the bag holds 3 orders, so that is at most 6). For each plan it
imagines the drive, works out how hot each order will be on arrival, and scores it:

```
score = deliveries / seconds the plan takes     (a cold delivery counts less)
```

It also skips customers who will give up before it gets there.

**2. How to get there without crashing?** If a tram is coming, it imagines driving
in 16 directions for 0.7 seconds, drops the ones that hit a tram, and takes the
safe direction that gets it closest to its stop.

**Measured, not guessed.** [tests/benchmark.mjs](tests/benchmark.mjs) plays 30 shifts per
difficulty with this AI and with a first, simple one ([src/ai/simple.js](src/ai/simple.js)).
The simple one drives to the stop with the best `heat / distance` and ignores trams.
Both get the same random orders and trams, and each shift stops after 10 minutes.

| Difficulty | AI | Median score | Median shift | Crashes per minute | Lasted 10 min |
|---|---|---:|---:|---:|---:|
| Easy | simple | 148,660 | 600 s | 8.4 | 30 of 30 |
| Easy | **planner** | **265,500** | 600 s | **0.6** | 30 of 30 |
| Normal | simple | 81,440 | 418 s | 12.9 | 0 of 30 |
| Normal | **planner** | **341,300** | **600 s** | **2.5** | **30 of 30** |
| Hard | simple | 12,620 | 94 s | 12.3 | 0 of 30 |
| Hard | **planner** | **87,400** | **198 s** | **1.3** | 0 of 30 |

The AI plays on Hard, and its score is saved to the top ten as 🤖 AI (only its best
one is listed), so you have something to beat.

---

## How it is built

```
index.html, style.css   the page
src/
  config.js     every number, text and map position (change the game here)
  main.js       connects it all to the page: input, sound, screens, the game loop
  render.js     draws the game (only reads it, never changes it)
  game/         the rules, one file per part:
                game.js (the Game object), player, trams, gulls, powerups, orders, effects
  ai/           planner.js (the AI the game uses), simple.js (to compare against)
backend/
  main.py       the API: save a score, get the top ten, the fake score check
  schema.sql    the scores table
tests/          game, AI and backend tests, and the AI benchmark
```

A few ideas hold it together:

- **Update, then draw.** About 60 times a second, `main.js` calls `game.update(dt)`
  to move the world forward by a small step of time, then `render()` to draw it.
- **All state in one place.** Everything that is true right now (the scooter, the
  orders, the trams, the score) is plain data in one `Game` object. Only the rules in
  `src/game/` change it, so they can be tested without a browser.
- **Every order has a lifecycle:** waiting at a restaurant, carried, then delivered,
  given up on, or stolen by a seagull.
- **The server does not trust the browser.** You cannot deliver more orders than the
  game has created, so the API refuses any score that is impossible for the time
  played. Details are in [backend/README.md](backend/README.md).
- **The game works without the server.** If the API is down or slow, the game says
  so and carries on.

---

## Run it on your computer

```bash
git clone https://github.com/Agrinsadon/hangry-helsinki.git
cd hangry-helsinki
python3 -m http.server 8000
```

Then open http://localhost:8000. (The game uses JavaScript modules, so it has to come
from a server. Opening `index.html` as a file does not work.) If the page ever stays
dark, reload it: Python's built-in server sometimes drops a file.

**The score server** is optional. Without it the game works the same, and says
the scores are offline. You need Python 3.12+ and Postgres:

```bash
cd backend
createdb hangry_helsinki
psql -d hangry_helsinki -f schema.sql
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --reload --port 8001
```

The game finds it on port 8001 by itself. It also serves the game, at http://localhost:8001.

**The tests**

```bash
node --test "tests/*.test.mjs"            # game and AI (Node 22+, nothing to install)
node tests/benchmark.mjs                  # the AI comparison table, about 15 seconds

pip install -r backend/requirements-dev.txt
python -m pytest tests                    # backend
```

The backend tests that need a database only run when you give them an **empty
test database**, because they empty the table first:
`createdb hangry_test`, then `TEST_DATABASE_URL=postgresql://localhost/hangry_test python -m pytest tests`.

---

## Put it online (Vercel + Neon)

Vercel runs the game and the API together, and Neon (from Vercel's marketplace)
is the Postgres database. Both have free plans. `pyproject.toml` already tells
Vercel what to install and where the API is.

1. **Push** the project to GitHub.
2. **Create the project:** on [vercel.com](https://vercel.com) choose *Add New → Project*,
   import the repository, and press *Deploy*. Leave the settings as they are.
3. **Add the database:** in the project open the *Storage* tab, choose *Create Database*,
   pick **Neon**, and connect it to the project. This gives the API its `DATABASE_URL`
   automatically, so you never copy a password anywhere.
4. **Create the table:** on the same page, *Open in Neon*, go to the *SQL Editor*,
   paste everything from [backend/schema.sql](backend/schema.sql) and run it.
5. **Redeploy:** in *Deployments*, open the menu of the latest one and choose *Redeploy*,
   so the API sees the new database.

Open your `.vercel.app` link, play a shift and save a score. It should show up in the
🏆 Scoreboard, for everybody.

**Bringing your local scores along (optional).** In Neon, press *Connect* and copy the
connection string. It contains a password, so never commit it or put it in a file:

```bash
pg_dump --data-only --table=scores hangry_helsinki | psql "PASTE-THE-CONNECTION-STRING"
```

---

## Ideas to extend it

- **More power ups:** add one to `POWERUP_TYPES` in `src/config.js`, and its effect in `src/game/`.
- **A braver AI:** let it dash, and dodge seagulls.
- **Several couriers:** give the AI two scooters and let it decide which one takes
  which order. That is the matching problem real delivery companies solve all day.
