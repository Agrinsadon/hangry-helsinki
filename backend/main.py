# main.py
# A small high score server (an "API") for Hangry Helsinki.
#   POST /scores                        save a score
#   GET  /scores/top?difficulty=normal  the ten best scores for one difficulty
# It also sends the game itself, so one server is enough to put the game online.
#
# It uses FastAPI. In FastAPI you write a normal Python function and put a line
# like @app.get("/scores/top") above it. When a browser asks for that address,
# FastAPI calls the function and sends back what it returns, as JSON.

import os
from datetime import datetime
from pathlib import Path
from typing import Annotated, Literal

import psycopg
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from psycopg.rows import dict_row
from pydantic import BaseModel, Field, StringConstraints

# ---- Settings ----------------------------------------------------------------
def find_database_url():
    """Where the database is.

    Online, Vercel's Neon database puts the address in an environment variable
    called DATABASE_URL or POSTGRES_URL. If you typed a prefix when you connected
    the database (for example WOLT), the name starts with it: WOLT_POSTGRES_URL.
    On your own computer none of these is set, so the local database is used."""
    for name in ["DATABASE_URL", "POSTGRES_URL"]:
        if os.environ.get(name):
            return os.environ[name]

    # A name with a prefix, like WOLT_POSTGRES_URL. (sorted, so it is always the same one)
    for name in sorted(os.environ):
        if name.endswith("_POSTGRES_URL") and os.environ[name]:
            return os.environ[name]

    return "postgresql://localhost/hangry_helsinki"


DATABASE_URL = find_database_url()

TOP_COUNT = 10      # how many scores the top list returns
NAME_MAX = 20       # the longest allowed name (schema.sql has the same limit)
TIME_MAX = 3600     # the longest believable shift, in seconds
AI_NAME = "🤖 AI"   # the same as AI.name in src/config.js. Only its best score is listed.

# The project folder, the one with index.html.
# __file__ is this file, .parent is the backend folder, and .parent again is the project folder.
GAME_FOLDER = Path(__file__).resolve().parent.parent

# Web pages that may call this server: anything on this computer, on any port.
# This is a regular expression: (localhost|127\.0\.0\.1) means either name,
# and (:\d+)? means "maybe a colon and a port number".
ALLOWED_ORIGINS = r"http://(localhost|127\.0\.0\.1)(:\d+)?"

# ---- Fake score check --------------------------------------------------------
# The rule: you cannot deliver more orders than the game has created.
#
# These numbers are copied from src/config.js. If you change them there, change
# them here too, or real scores may be refused.
ORDER_EVERY_MIN = {"easy": 1.3, "normal": 1.0, "hard": 0.8}  # orderEveryMin in DIFFICULTIES
START_ORDERS = 4    # ORDERS.startOrders is 3, and one more order comes right away
POINTS = 100        # ORDERS.points: points for one delivery, times the combo
COMBO_MAX = 9       # ORDERS.comboMax: the combo goes 1, 2, 3 ... and stops here


def max_score(time: float, difficulty: str) -> int:
    """The best possible score after this many seconds: every order delivered
    hot, the moment it appears, without ever losing the combo."""
    # New orders never come faster than one every ORDER_EVERY_MIN seconds
    order_count = START_ORDERS + int(time / ORDER_EVERY_MIN[difficulty])

    # Delivery 1 is worth 100, delivery 2 is worth 200 ... up to 900 from delivery 9 on
    total = 0
    for delivery in range(1, order_count + 1):
        combo = min(delivery, COMBO_MAX)
        total = total + POINTS * combo
    return total


# ---- What the data looks like ------------------------------------------------
# These classes describe the JSON that comes in and goes out (they use Pydantic).
# FastAPI checks every request against them, and answers 422 when something is
# wrong, for example a missing name. Our own code never sees such a request.

# The same keys as DIFFICULTIES in src/config.js. schema.sql lists them too.
Difficulty = Literal["easy", "normal", "hard"]

# A name: the spaces around it are removed, it must be 1 to NAME_MAX characters,
# and the pattern does not allow control characters (like a new line).
Name = Annotated[str, StringConstraints(
    strip_whitespace=True, min_length=1, max_length=NAME_MAX, pattern=r"^[^\x00-\x1f]+$")]


class ScoreIn(BaseModel):
    """What the game sends. There is no date here: the database sets it."""
    name: Name
    score: int = Field(ge=0)                 # ge = greater than or equal to
    difficulty: Difficulty
    time: float = Field(ge=0, le=TIME_MAX)   # seconds survived, only used for the fake score check


class ScoreOut(BaseModel):
    """What the server sends back."""
    name: str
    score: int
    difficulty: Difficulty
    date: datetime


# ---- Database ----------------------------------------------------------------
SCHEMA_FILE = Path(__file__).resolve().parent / "schema.sql"
table_is_ready = False   # becomes True once we have made sure the scores table exists


def connect():
    """Open a connection to the database.
    Used with 'with', it saves the changes (commits) and closes by itself at the end.
    dict_row gives each row as a dictionary, like {"name": "Agrin", "score": 4600, ...}.
    prepare_threshold=None turns off "prepared statements". Online, Neon's connection
    pooler sits between us and the database, and it works best without them."""
    db = psycopg.connect(DATABASE_URL, row_factory=dict_row, connect_timeout=5, prepare_threshold=None)
    create_table_if_missing(db)
    return db


def create_table_if_missing(db):
    """The first time we connect, run schema.sql, so the scores table exists.
    It only creates what is missing, so this is safe on a database that already has
    the table. After that, table_is_ready is True and we skip this."""
    global table_is_ready   # 'global': change the variable above, not make a new one
    if table_is_ready:
        return

    # schema.sql has several SQL commands, separated by ';'. Run them one at a time.
    for command in SCHEMA_FILE.read_text(encoding="utf-8").split(";"):
        if command.strip():
            db.execute(command)
    db.commit()   # save it now, even if the request after this fails
    table_is_ready = True


app = FastAPI(title="Hangry Helsinki scores")

# On your own computer the game and this server run on different ports.
# Browsers then ask this server first if the game may call it (that is called CORS).
app.add_middleware(
    CORSMiddleware,
    allow_origin_regex=ALLOWED_ORIGINS,
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type"],
)


@app.exception_handler(psycopg.OperationalError)
def database_down(request, error):
    """Runs when Postgres is not running or the database does not exist.
    The game then gets a clear 503 'not available', instead of a crash."""
    print("Database error:", error)   # the details go to the terminal, not to the player
    return JSONResponse(status_code=503, content={"detail": "Database not available"})


# ---- Endpoints ---------------------------------------------------------------
# The values are sent to the database separately from the SQL (the %s parts).
# The database then never mixes them up with SQL, which protects against SQL injection.

@app.post("/scores", status_code=201)
def submit_score(new_score: ScoreIn) -> ScoreOut:
    """Save one score and send it back, with its date."""
    if new_score.score > max_score(new_score.time, new_score.difficulty):
        raise HTTPException(400, "Score is not possible for the time survived")

    with connect() as db:
        saved = db.execute(
            """INSERT INTO scores (name, score, difficulty)
               VALUES (%s, %s, %s)
               RETURNING name, score, difficulty, date""",
            (new_score.name, new_score.score, new_score.difficulty),
        ).fetchone()
    return saved


@app.get("/scores/top")
def top_scores(difficulty: Difficulty) -> list[ScoreOut]:
    """The best scores for one difficulty. On a tie, the earlier score wins.

    The AI plays a lot, so it would fill the whole list. That is why it gets one row:
    the inner SELECT finds the id of its best score, and every other AI row is left out."""
    with connect() as db:
        rows = db.execute(
            """SELECT name, score, difficulty, date
               FROM scores
               WHERE difficulty = %s
                 AND (name <> %s OR id = (
                   SELECT id FROM scores
                   WHERE difficulty = %s AND name = %s
                   ORDER BY score DESC, date
                   LIMIT 1))
               ORDER BY score DESC, date
               LIMIT %s""",
            (difficulty, AI_NAME, difficulty, AI_NAME, TOP_COUNT),
        ).fetchall()
    return rows


# ---- The game ----------------------------------------------------------------
# Only these files are public: the page, the style and the src folder.
# The rest of the project folder (like this backend code) is not.

@app.get("/", include_in_schema=False)
def game_page():
    return FileResponse(GAME_FOLDER / "index.html")


@app.get("/style.css", include_in_schema=False)
def game_style():
    return FileResponse(GAME_FOLDER / "style.css")


app.mount("/src", StaticFiles(directory=GAME_FOLDER / "src"))
