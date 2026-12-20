# Hangry Helsinki scores API

A small FastAPI service that stores high scores in Postgres. The game uses it on
the game over screen, and still works when it is offline.

| File | What it is |
|------|------------|
| `main.py` | the API: settings, data checks and the two endpoints |
| `schema.sql` | the SQL for the `scores` table |
| `requirements.txt` | the Python packages |
| `requirements-dev.txt` | the extra packages for the tests (`tests/test_backend.py`) |

## Run it locally

You need Python 3.12 or newer and a running Postgres. On a Mac with Homebrew,
`brew services list` shows whether Postgres is running. If you do not have it:
`brew install postgresql@14 && brew services start postgresql@14`.

Run everything from the `backend` folder.

**1. Create the database and the table** (only once)
```bash
cd hangry-helsinki/backend
createdb hangry_helsinki
psql -d hangry_helsinki -f schema.sql
```

**2. Install the Python packages** (only once)
```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

**3. Start the API**
```bash
source .venv/bin/activate
uvicorn main:app --reload --port 8001
```

It runs on port 8001 because the game uses 8000. Stop it with Ctrl+C.

## Try it

Open http://localhost:8001/docs for a page where you can call both endpoints.
Or use a second terminal:

```bash
curl -X POST http://localhost:8001/scores -H "Content-Type: application/json" -d '{"name": "Aino", "score": 1200, "difficulty": "normal", "time": 60}'
curl "http://localhost:8001/scores/top?difficulty=normal"
```

## Endpoints

**`POST /scores`** saves a score. It answers 201 with the saved score.

| Field | Rule |
|-------|------|
| `name` | 1 to 20 characters |
| `score` | whole number, 0 or more |
| `difficulty` | `easy`, `normal` or `hard` |
| `time` | seconds survived, 0 to 3600. Used for the check below, not stored |

The database fills in the date.

**`GET /scores/top?difficulty=normal`** returns up to ten scores, best first. On
a tie, the earlier score comes first. The AI player is listed once, with its best score.

**`GET /`** sends the game itself.

Invalid input gets a 422 answer that says what is wrong. A score that is not
possible gets a 400.

## The fake score check

**The rule:** you cannot deliver more orders than the game has created. A shift
starts with 4 orders, and new ones never come faster than `orderEveryMin` seconds
apart. So the highest possible score is all of those orders delivered hot, with
the combo growing from 1 to 9. Anything above that is refused. On Normal, 60
seconds allows at most 64 orders, which is 54,000 points.

**What it does not catch:**
- The limit is generous. No real player gets close to it, so a fake score that
  is only a bit too good still passes.
- The time comes from the player's browser, so a cheater can lie about that too.
  Shifts over an hour are refused, which caps how far that goes.

The numbers are copied from the game into `main.py`. If you change `orderEveryMin`,
the points or the combo in the game, change them there too.

## Connecting the game

The game calls the address in `API.url` in `src/config.js`: port 8001 when it runs
on your own computer, otherwise the server the page came from. Browsers only let a
page use the API if its address matches `ALLOWED_ORIGINS` in `main.py`. Any port
on `localhost` or `127.0.0.1` is allowed, so `http.server` and Live Server both work.

If you invent a new difficulty in `src/config.js`, add its key to `Difficulty` and
`ORDER_EVERY_MIN` in `main.py`, and to the check in `schema.sql` too. Otherwise its scores are refused.

## Online (Vercel)

On Vercel the same `main.py` runs as the API, and Vercel's Neon database gives it
the address (`DATABASE_URL`, `POSTGRES_URL`, or with a prefix like `WOLT_POSTGRES_URL`).
The first time it connects, it runs `schema.sql`, so the table is created by itself. `pyproject.toml` in the project folder tells Vercel which
packages to install (keep it the same as `requirements.txt`, a test checks this)
and that the app is `backend.main:app`. The steps are in the main README under
"Put it online".

## Using a different database

The default is `postgresql://localhost/hangry_helsinki`, logged in as your own
user. To use another one, set `DATABASE_URL` before starting the API:

```bash
export DATABASE_URL="postgresql://USER:PASSWORD@HOST:5432/hangry_helsinki"
```

## If something goes wrong

- **503 "Database not available"**: Postgres is not running, the database does
  not exist, or the login is wrong. The exact reason is in the API terminal.
- **500 and `relation "scores" does not exist`** in the terminal: the API creates
  the table by itself, but only if its database login may create tables. Otherwise
  run the `psql` command from step 1.
- **`address already in use`**: something else uses port 8001. Pick another
  number after `--port`.
