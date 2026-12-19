# main.py
# A small high score API for Hangry Helsinki.
#   POST /scores                        save a score
#   GET  /scores/top?difficulty=normal  the ten best scores for a difficulty

import os
from datetime import datetime
from typing import Annotated, Literal

import psycopg
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from psycopg.rows import dict_row
from pydantic import BaseModel, Field, StringConstraints

# ---- Settings ----------------------------------------------------------------
# Set DATABASE_URL if your database is not the default local one.
DATABASE_URL = os.environ.get("DATABASE_URL", "postgresql://localhost/hangry_helsinki")
TOP_COUNT = 10            # how many scores the top list returns
NAME_MAX = 20             # longest allowed name (schema.sql has the same limit)
SCORE_MAX = 2_147_483_647  # the largest number a Postgres INTEGER can hold
# Web pages allowed to call this API: anything served from this computer.
ALLOWED_ORIGINS = r"http://(localhost|127\.0\.0\.1)(:\d+)?"

# ---- Data shapes -------------------------------------------------------------
# FastAPI checks requests against these and answers 422 if something is wrong.

# Same keys as DIFFICULTIES in src/config.js. schema.sql lists them too.
Difficulty = Literal["easy", "normal", "hard"]

# Spaces around the name are removed. Control characters are not allowed.
Name = Annotated[str, StringConstraints(
    strip_whitespace=True, min_length=1, max_length=NAME_MAX, pattern=r"^[^\x00-\x1f]+$")]


class ScoreIn(BaseModel):
    """What the client sends. The date is not here: the database sets it."""
    name: Name
    score: int = Field(ge=0, le=SCORE_MAX)
    difficulty: Difficulty


class ScoreOut(BaseModel):
    """What the API sends back."""
    name: str
    score: int
    difficulty: Difficulty
    date: datetime


# ---- Database ----------------------------------------------------------------
def connect():
    """Open a connection. Used with 'with', it commits and closes by itself."""
    return psycopg.connect(DATABASE_URL, row_factory=dict_row, connect_timeout=5)


app = FastAPI(title="Hangry Helsinki scores")

# The game runs on another port, so the browser asks if it may call us (CORS).
app.add_middleware(
    CORSMiddleware,
    allow_origin_regex=ALLOWED_ORIGINS,
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type"],
)


@app.exception_handler(psycopg.OperationalError)
def database_down(request, error):
    """Postgres is not running or the database does not exist."""
    print("Database error:", error)   # the details go to the terminal, not the client
    return JSONResponse(status_code=503, content={"detail": "Database not available"})


# ---- Endpoints ---------------------------------------------------------------
# Values are passed separately from the SQL (the %s parts), which is what
# protects against SQL injection.

@app.post("/scores", status_code=201)
def submit_score(new: ScoreIn) -> ScoreOut:
    """Save one score and return it, including the date."""
    with connect() as db:
        return db.execute(
            """INSERT INTO scores (name, score, difficulty)
               VALUES (%s, %s, %s)
               RETURNING name, score, difficulty, date""",
            (new.name, new.score, new.difficulty),
        ).fetchone()


@app.get("/scores/top")
def top_scores(difficulty: Difficulty) -> list[ScoreOut]:
    """The best scores for one difficulty. On a tie, the earlier score wins."""
    with connect() as db:
        return db.execute(
            """SELECT name, score, difficulty, date
               FROM scores
               WHERE difficulty = %s
               ORDER BY score DESC, date
               LIMIT %s""",
            (difficulty, TOP_COUNT),
        ).fetchall()
