# Hangry Helsinki scores API

A small FastAPI service that stores high scores in Postgres. The game uses it on
the game over screen, and still works when it is offline.

| File | What it is |
|------|------------|
| `main.py` | the API: settings, data checks and the two endpoints |
| `schema.sql` | the SQL for the `scores` table |
| `requirements.txt` | the Python packages |

## Run it locally

You need Python 3.10 or newer and a running Postgres. On a Mac with Homebrew,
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
curl -X POST http://localhost:8001/scores -H "Content-Type: application/json" -d '{"name": "Aino", "score": 1200, "difficulty": "normal"}'
curl "http://localhost:8001/scores/top?difficulty=normal"
```

## Endpoints

**`POST /scores`** saves a score. It answers 201 with the saved score.

| Field | Rule |
|-------|------|
| `name` | 1 to 20 characters |
| `score` | whole number, 0 or more |
| `difficulty` | `easy`, `normal` or `hard` |

The database fills in the date.

**`GET /scores/top?difficulty=normal`** returns up to ten scores, best first. On
a tie, the earlier score comes first.

Invalid input gets a 422 answer that says what is wrong.

## Connecting the game

The game calls the address in `API.url` in `src/config.js`. Browsers only let a
page use the API if its address matches `ALLOWED_ORIGINS` in `main.py`. Any port
on `localhost` or `127.0.0.1` is allowed, so `http.server` and Live Server both work.

If you invent a new difficulty in `src/config.js`, add its key to `Difficulty` in
`main.py` and to the check in `schema.sql` too. Otherwise its scores are refused.

## Using a different database

The default is `postgresql://localhost/hangry_helsinki`, logged in as your own
user. To use another one, set `DATABASE_URL` before starting the API:

```bash
export DATABASE_URL="postgresql://user:password@localhost:5432/hangry_helsinki"
```

## If something goes wrong

- **503 "Database not available"**: Postgres is not running, the database does
  not exist, or the login is wrong. The exact reason is in the API terminal.
- **500 and `relation "scores" does not exist`** in the terminal: run the
  `psql` command from step 1.
- **`address already in use`**: something else uses port 8001. Pick another
  number after `--port`.
