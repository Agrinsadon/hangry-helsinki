# test_backend.py
# Tests for the score server (backend/main.py).
#
# Run them from the project folder:
#   pip install -r backend/requirements-dev.txt
#   python -m pytest tests
#
# Most tests need no database. The ones that do only run when you set
# TEST_DATABASE_URL to an EMPTY test database, for example:
#   createdb hangry_test
#   TEST_DATABASE_URL=postgresql://localhost/hangry_test python -m pytest tests
# They empty the scores table, so never point it at your real database.
# (To be safe, a database called hangry_helsinki is refused.)
#
# TestClient lets us call the API like a browser would, without starting a server.

import os
import sys
from pathlib import Path

import psycopg
import pytest
from fastapi.testclient import TestClient

# Make 'import main' find backend/main.py
BACKEND_FOLDER = Path(__file__).resolve().parent.parent / "backend"
sys.path.insert(0, str(BACKEND_FOLDER))
import main  # noqa: E402  (this import has to come after the line above)

client = TestClient(main.app)

# An address where no database runs (port 1), so a test can never save anything by accident
NO_DATABASE = "postgresql://localhost:1/nothing"
TEST_DATABASE_URL = os.environ.get("TEST_DATABASE_URL")


@pytest.fixture(autouse=True)
def no_real_database(monkeypatch):
    """Runs before every test: point the server at the address with no database."""
    monkeypatch.setattr(main, "DATABASE_URL", NO_DATABASE)


def a_score(**changes):
    """A valid score to send. Change any part with for example a_score(name="Bob")."""
    score = {"name": "Aino", "score": 1000, "difficulty": "normal", "time": 60}
    score.update(changes)
    return score


# ---- The fake score check ----------------------------------------------------

def test_max_score_examples():
    # At the start there are 4 orders: 100 + 200 + 300 + 400
    assert main.max_score(0, "normal") == 1000
    # The example in backend/README.md
    assert main.max_score(60, "normal") == 54000
    # More time means a higher limit, and harder levels have more orders
    assert main.max_score(120, "normal") > main.max_score(60, "normal")
    assert main.max_score(60, "hard") > main.max_score(60, "easy")


def test_an_impossible_score_is_refused():
    response = client.post("/scores", json=a_score(score=999999, time=10))
    assert response.status_code == 400
    assert response.json() == {"detail": "Score is not possible for the time survived"}


def test_numbers_match_the_game():
    """main.py has copies of numbers from src/config.js. Check they are still the same."""
    config = (BACKEND_FOLDER.parent / "src" / "config.js").read_text(encoding="utf-8")
    for difficulty, seconds in main.ORDER_EVERY_MIN.items():
        assert f"orderEveryMin: {seconds}" in config, difficulty
    assert f"points: {main.POINTS}," in config
    assert f"comboMax: {main.COMBO_MAX}," in config
    assert f"name: '{main.AI_NAME}'" in config


def test_vercel_installs_the_same_packages():
    """Vercel installs the packages in pyproject.toml, your computer the ones in
    backend/requirements.txt. Check both lists are the same."""
    import tomllib
    with open(BACKEND_FOLDER.parent / "pyproject.toml", "rb") as file:
        settings = tomllib.load(file)
    for_vercel = set(settings["project"]["dependencies"])

    lines = (BACKEND_FOLDER / "requirements.txt").read_text(encoding="utf-8").splitlines()
    for_local = {line.strip() for line in lines if line.strip() and not line.startswith("#")}

    assert for_vercel == for_local
    assert settings["tool"]["vercel"]["entrypoint"] == "backend.main:app"


# ---- Finding the database address ----------------------------------------------

def test_find_database_url(monkeypatch):
    # Start with none of the names set
    for name in list(os.environ):
        if name in ("DATABASE_URL", "POSTGRES_URL") or name.endswith("_POSTGRES_URL"):
            monkeypatch.delenv(name)
    assert main.find_database_url() == "postgresql://localhost/hangry_helsinki", "local default"

    monkeypatch.setenv("WOLT_POSTGRES_URL", "postgresql://with-prefix")
    assert main.find_database_url() == "postgresql://with-prefix", "a prefix from Vercel"

    monkeypatch.setenv("POSTGRES_URL", "postgresql://postgres-url")
    assert main.find_database_url() == "postgresql://postgres-url", "the plain name wins"

    monkeypatch.setenv("DATABASE_URL", "postgresql://database-url")
    assert main.find_database_url() == "postgresql://database-url", "DATABASE_URL wins over all"

    monkeypatch.setenv("WOLT_POSTGRES_URL_NON_POOLING", "postgresql://not-this-one")
    monkeypatch.delenv("DATABASE_URL")
    monkeypatch.delenv("POSTGRES_URL")
    assert main.find_database_url() == "postgresql://with-prefix", "not the NON_POOLING one"


# ---- Bad requests get a 422, before the database is used ----------------------

@pytest.mark.parametrize("bad_part", [
    {"name": ""},              # empty name
    {"name": "   "},           # only spaces
    {"name": "x" * 21},        # too long
    {"name": "new\nline"},     # a control character
    {"score": -1},             # negative score
    {"difficulty": "insane"},  # not a difficulty
    {"time": -1},              # negative time
    {"time": 3601},            # longer than an hour
])
def test_bad_scores_get_422(bad_part):
    response = client.post("/scores", json=a_score(**bad_part))
    assert response.status_code == 422


def test_missing_name_gets_422():
    score = a_score()
    del score["name"]
    assert client.post("/scores", json=score).status_code == 422


def test_unknown_difficulty_in_top_ten_gets_422():
    assert client.get("/scores/top?difficulty=insane").status_code == 422


# ---- Database down: a clear 503, not a crash ------------------------------------

def test_database_down_gives_503():
    assert client.post("/scores", json=a_score()).status_code == 503
    assert client.get("/scores/top?difficulty=normal").status_code == 503


# ---- The game files ------------------------------------------------------------

def test_the_game_is_served():
    assert client.get("/").status_code == 200
    assert client.get("/style.css").status_code == 200
    assert client.get("/src/main.js").status_code == 200
    assert client.get("/src/game/game.js").status_code == 200


def test_private_files_are_not_served():
    for path in ["/backend/main.py", "/README.md", "/.git/config", "/src/../backend/main.py"]:
        assert client.get(path).status_code == 404, path


# ---- With a real (test) database ----------------------------------------------

needs_database = pytest.mark.skipif(
    TEST_DATABASE_URL is None, reason="set TEST_DATABASE_URL to run the database tests")


@pytest.fixture
def database(monkeypatch):
    """An empty scores table in the test database."""
    database_name = TEST_DATABASE_URL.rstrip("/").split("/")[-1].split("?")[0]
    assert database_name != "hangry_helsinki", "refusing to empty your real database"

    monkeypatch.setattr(main, "DATABASE_URL", TEST_DATABASE_URL)
    monkeypatch.setattr(main, "table_is_ready", False)   # let the server check the table again
    with psycopg.connect(TEST_DATABASE_URL) as db:
        db.execute("DROP TABLE IF EXISTS scores")       # start with an empty database


def save(name, score, difficulty="hard"):
    response = client.post("/scores", json=a_score(name=name, score=score, difficulty=difficulty, time=600))
    assert response.status_code == 201, response.text
    return response.json()


def top_ten(difficulty="hard"):
    response = client.get(f"/scores/top?difficulty={difficulty}")
    assert response.status_code == 200
    return [(row["name"], row["score"]) for row in response.json()]


@needs_database
def test_the_table_is_created_automatically(database):
    # The database fixture starts with no table at all, like a new Neon database
    assert top_ten() == []
    saved = save("First ever", 100)
    assert saved["name"] == "First ever"
    assert main.table_is_ready


@needs_database
def test_save_a_score(database):
    saved = save("  Aino  ", 1500)
    assert saved["name"] == "Aino", "spaces around the name are removed"
    assert saved["score"] == 1500
    assert saved["difficulty"] == "hard"
    assert "date" in saved


@needs_database
def test_top_ten_is_sorted_and_only_ten(database):
    for score in range(100, 1300, 100):   # 12 scores: 100, 200 ... 1200
        save(f"Player {score}", score)
    rows = top_ten()
    assert len(rows) == 10
    assert [score for name, score in rows] == list(range(1200, 200, -100))


@needs_database
def test_on_a_tie_the_earlier_score_wins(database):
    save("First", 500)
    save("Second", 500)
    assert top_ten() == [("First", 500), ("Second", 500)]


@needs_database
def test_difficulties_have_their_own_lists(database):
    save("Hard player", 500, "hard")
    save("Easy player", 300, "easy")
    assert top_ten("hard") == [("Hard player", 500)]
    assert top_ten("easy") == [("Easy player", 300)]
    assert top_ten("normal") == []


@needs_database
def test_the_ai_is_listed_once_with_its_best_score(database):
    save(main.AI_NAME, 700)
    save(main.AI_NAME, 900)
    save(main.AI_NAME, 800)
    save("Aino", 850)
    assert top_ten() == [(main.AI_NAME, 900), ("Aino", 850)]
