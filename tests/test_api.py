"""API contract tests against a real (throwaway) Postgres seeded with tests/api_seed.py."""
import os

import psycopg
import pytest
from fastapi.testclient import TestClient
from psycopg.rows import dict_row

from api import app as api_app
from api import db as api_db
from api import entitlements
from tests.api_seed import seed


@pytest.fixture
def client(pg):
    seed(pg)

    def conn():
        with psycopg.connect(os.environ["TEST_DATABASE_URL"], autocommit=True, row_factory=dict_row) as c:
            yield c

    api_app.app.dependency_overrides[api_db.get_conn] = conn
    yield TestClient(api_app.app)
    api_app.app.dependency_overrides.clear()


def test_health_says_which_day_is_live(client):
    assert client.get("/health").json()["price_date"] == "2026-12-06"


def test_search_allows_typos_and_returns_the_top_variant(client):
    r = client.get("/search", params={"q": "charzard"}).json()["results"]
    assert r[0]["item_id"] == "i-char" and r[0]["variant_id"] == "v-char-holo" and r[0]["market"] == 96.0
    assert r[0]["set_name"] == "Base Set" and r[0]["image_url"] == "https://img/i-char.jpg"


def test_search_finds_short_words_inside_names(client):
    assert [x["item_id"] for x in client.get("/search", params={"q": "151"}).json()["results"]] == ["i-etb"]


def test_search_needs_two_characters(client):
    assert client.get("/search", params={"q": "c"}).status_code == 422


def test_item_lists_variants_with_changes_and_the_free_reading(client):
    body = client.get("/items/i-char").json()
    assert body["name"] == "Charizard ex" and body["set_name"] == "Base Set"
    holo, rev = body["variants"]
    assert holo["variant_id"] == "v-char-holo" and holo["change_7d"] == pytest.approx(0.2)
    assert holo["change_30d"] == pytest.approx(-0.2)
    assert holo["reading"]["line_trend"] == "Steady: +1% in 30 days." and holo["reading"]["typical"] == 90
    assert rev["reading"] is None


def test_the_suggestion_is_locked_without_a_paid_plan(client):
    reading = client.get("/items/i-char").json()["variants"][0]["reading"]
    assert reading["suggestion"] == {"locked": True}
    assert "Fair price" not in str(reading)


def test_paid_users_see_the_suggestion_and_forecast(client, monkeypatch):
    monkeypatch.setattr(api_app, "can_see_paid", lambda request: True)
    reading = client.get("/items/i-char").json()["variants"][0]["reading"]
    assert reading["suggestion"]["suggestion"] == "fair_price" and reading["suggestion"]["offer_low"] == 85
    f = client.get("/variants/v-char-holo/forecast").json()
    assert f["locked"] is False and [h["horizon"] for h in f["horizons"]] == [30, 90]
    assert f["horizons"][0]["price_p50"] == pytest.approx(97.9)


def test_forecast_is_locked_for_everyone_today(client):
    assert entitlements.can_see_paid(None) is False
    assert client.get("/variants/v-char-holo/forecast").json() == {"variant_id": "v-char-holo", "locked": True}


def test_history_trims_to_the_range_and_keeps_the_band(client):
    full = client.get("/variants/v-char-holo/history", params={"range": "all"}).json()
    assert full["start_date"] == "2024-02-08" and len(full["prices"]) == 1002
    year = client.get("/variants/v-char-holo/history").json()
    assert len(year["prices"]) == 366 and year["prices"][-3:] == [48.0, None, 96.0]
    assert year["usual_range"] == {"low": 80.0, "typical": 90.0, "high": 110.0}
    assert year["big_moves"] == ["2026-11-01"]          # the 2024 one is outside the year


def test_unknown_ids_are_404(client):
    assert client.get("/items/nope").status_code == 404
    assert client.get("/variants/nope/history").status_code == 404


def test_movers_says_not_yet_until_the_query_is_written(client):
    if api_app.MOVERS_TODO not in api_db.query("movers"):
        pytest.skip("movers query written; see tests/test_movers.py")
    assert client.get("/movers").status_code == 501


def test_api_imports_no_pipeline_code():
    """Vercel deploys api/ without ct/ (and without pandas or DuckDB), so the app must not import them."""
    import subprocess
    import sys
    code = "import sys, api.app; bad = [m for m in sys.modules if m.split('.')[0] in ('ct', 'pandas', 'duckdb')]; " \
           "assert not bad, bad"
    subprocess.run([sys.executable, "-c", code], check=True)
