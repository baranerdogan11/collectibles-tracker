"""Baran's piece: the movers query (api/queries/movers.sql). Skipped until the TODO line is gone.

The seed (tests/api_seed.py) has nine variants; their 7 and 30-day moves are written next to each one there.
"""
import pytest

from api import app as api_app
from api import db as api_db
from tests.test_api import client  # noqa: F401  (the fixture)

pytestmark = pytest.mark.skipif(api_app.MOVERS_TODO in api_db.query("movers"),
                                reason="Baran's piece: see docs/learning/your-piece-movers.md")

COLUMNS = ["direction", "rank", "variant_id", "item_id", "name", "set_name", "image_url", "variant", "market",
           "start_price", "change"]


def movers(client, **params):  # noqa: F811
    r = client.get("/movers", params=params)
    assert r.status_code == 200, r.text
    return r.json()


def test_rows_have_exactly_the_agreed_columns(client):  # noqa: F811
    row = movers(client)["risers"][0]
    assert list(row) == COLUMNS


def test_weekly_risers_and_fallers_in_order(client):  # noqa: F811
    m = movers(client)
    assert [r["variant_id"] for r in m["risers"]] == ["v-etb", "v-char-holo"]
    assert [r["variant_id"] for r in m["fallers"]] == ["v-box"]
    assert [r["rank"] for r in m["risers"]] == [1, 2]
    assert m["fallers"][0]["change"] == pytest.approx(812 / 960 - 1)
    assert m["fallers"][0]["start_price"] == 960.0 and m["fallers"][0]["set_name"] == "Base Set"


def test_cheap_cards_flat_cards_and_new_cards_are_left_out(client):  # noqa: F811
    m = movers(client)
    ids = {r["variant_id"] for r in m["risers"] + m["fallers"]}
    assert "v-pika" not in ids       # +100%, but only $4 today
    assert "v-char-rev" not in ids   # no move this week
    assert "v-new" not in ids        # no price 7 days ago


def test_a_tie_goes_to_the_more_valuable_item(client):  # noqa: F811
    first, second = movers(client)["risers"]
    assert first["change"] == pytest.approx(second["change"], abs=1e-6)
    assert first["market"] > second["market"]


def test_the_30_day_window_uses_the_30_day_price(client):  # noqa: F811
    m = movers(client, window=30)
    assert [r["variant_id"] for r in m["risers"]] == ["v-char-rev", "v-box", "v-umb-1st"]
    assert [r["variant_id"] for r in m["fallers"]] == ["v-char-holo"]


def test_kind_filter_and_limit(client):  # noqa: F811
    m = movers(client, kind="sealed")
    assert [r["variant_id"] for r in m["risers"] + m["fallers"]] == ["v-etb", "v-box"]
    assert len(movers(client, limit=1)["risers"]) == 1


# Feature 5 clean-up: a mover must have started at $5 or more and been priced on at least 5 days of the window.

def test_cheap_start_price_is_not_a_mover(client):  # noqa: F811
    for window in (7, 30):
        m = movers(client, window=window)
        assert "v-umb-rev" not in {r["variant_id"] for r in m["risers"]}   # $0.48 -> $10.24


def test_thinly_traded_is_not_a_mover(client):  # noqa: F811
    ids = {r["variant_id"] for r in movers(client)["risers"]}
    assert "v-umb-holo" not in ids   # +50%, but priced on only 4 of the last 8 days


def test_a_mover_right_at_both_limits_still_ranks(client):  # noqa: F811
    row = next(r for r in movers(client, window=30)["risers"] if r["variant_id"] == "v-umb-1st")
    assert row["start_price"] == 5.0 and row["change"] == pytest.approx(0.15)   # started at $5, 5 priced days
