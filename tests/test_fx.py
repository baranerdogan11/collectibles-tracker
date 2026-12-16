"""Exchange rates: fetched from Frankfurter (ECB), kept in silver, published to fx_rates, served by GET /fx."""
import json
from datetime import date, timedelta
from pathlib import Path

import pandas as pd
import pytest

from ct import paths, publish
from ct.sources import fx
from tests.test_api import client  # noqa: F401  (the fixture)
from tests.test_publish import night, standard

FIX = Path(__file__).parent / "fixtures" / "frankfurter"


class FakeResponse:
    def __init__(self, body, status: int = 200):
        self.body, self.status_code = body, status

    def json(self):
        return self.body

    def raise_for_status(self):
        if self.status_code >= 400:
            raise fx.requests.HTTPError(f"HTTP {self.status_code}")


class FakeSession:
    """Answers every GET with the next prepared response and remembers what was asked."""

    def __init__(self, *responses):
        self.responses, self.calls, self.headers = list(responses), [], {}

    def get(self, url, params=None, timeout=None):
        self.calls.append((url, params))
        r = self.responses.pop(0)
        if isinstance(r, Exception):
            raise r
        return r


def recorded(name: str) -> FakeResponse:
    return FakeResponse(json.loads((FIX / name).read_text()))


# ---------- fetching ----------

def test_fetch_rates_parses_a_recorded_frankfurter_answer():
    s = FakeSession(recorded("latest.json"))
    day, rates = fx.fetch_rates(session=s)
    assert day == date(2026, 12, 15)
    assert rates == {"GBP": 0.7797, "TRY": 51.25}
    url, params = s.calls[0]
    assert url == "https://api.frankfurter.dev/v2/providers/ecb/rates"
    assert params == {"base": "USD", "quotes": "GBP,TRY"}


def test_fetch_rates_for_a_given_day_asks_for_that_date():
    s = FakeSession(recorded("sunday-2026-12-13.json"))
    fx.fetch_rates(date(2026, 12, 13), session=s)
    assert s.calls[0][1]["date"] == "2026-12-13"


def test_fetch_rates_retries_a_server_error_then_gives_up():
    s = FakeSession(FakeResponse({}, 502), recorded("latest.json"))
    assert fx.fetch_rates(session=s, backoff_s=0)[1]["GBP"] == 0.7797
    s = FakeSession(*[FakeResponse({}, 503)] * fx.ATTEMPTS)
    with pytest.raises(fx.FxError, match="HTTP 503"):
        fx.fetch_rates(session=s, backoff_s=0)


def test_fetch_rates_refuses_an_answer_missing_a_currency():
    s = FakeSession(FakeResponse([{"date": "2026-12-15", "base": "USD", "quote": "GBP", "rate": 0.78}]))
    with pytest.raises(fx.FxError, match="TRY"):
        fx.fetch_rates(session=s)


def test_fetch_rates_refuses_a_zero_rate():
    body = json.loads((FIX / "latest.json").read_text())
    body[1]["rate"] = 0
    with pytest.raises(fx.FxError, match="TRY"):
        fx.fetch_rates(session=FakeSession(FakeResponse(body)))


# ---------- silver ----------

def silver_rows() -> list[tuple]:
    df = pd.read_parquet(paths.silver_dir() / "fx_rates.parquet")
    return sorted((str(d), c, round(float(r), 5)) for d, c, r in df.itertuples(index=False, name=None))


def test_update_adds_the_day_to_silver_and_overwrites_a_repeat(data_dir):
    fx.update(session=FakeSession(recorded("sunday-2026-12-13.json")))
    fx.update(session=FakeSession(recorded("latest.json")))
    fx.update(session=FakeSession(recorded("latest.json")))   # a second run on the same day changes nothing
    assert silver_rows() == [("2026-12-11", "GBP", 0.77177), ("2026-12-11", "TRY", 51.207),
                             ("2026-12-15", "GBP", 0.7797), ("2026-12-15", "TRY", 51.25)]


def test_fx_keeps_friday_rate_on_sunday(data_dir):
    """The ECB publishes nothing at weekends: Sunday's run stores Friday's rate under Friday's date."""
    out = fx.update(date(2026, 12, 13), session=FakeSession(recorded("sunday-2026-12-13.json")))
    assert out == {"date": "2026-12-11", "rates": {"GBP": 0.77177, "TRY": 51.207}}
    assert {r[0] for r in silver_rows()} == {"2026-12-11"}


# ---------- publish ----------

def write_fx(days: dict[date, tuple[float, float]]) -> None:
    paths.silver_dir().mkdir(parents=True, exist_ok=True)
    pd.DataFrame([{"date": d, "currency": c, "per_usd": r} for d, (gbp, try_) in days.items()
                  for c, r in (("GBP", gbp), ("TRY", try_))]).to_parquet(paths.silver_dir() / "fx_rates.parquet")


def test_publish_keeps_the_last_30_days_of_rates(data_dir, pg):
    night(standard())
    last = date(2026, 12, 15)
    write_fx({last - timedelta(days=n): (0.78, 51.0 + n) for n in range(40)})
    counts = publish.run(pg)["counts"]
    assert counts["fx_rates"] == 60
    first, latest = pg.execute("select min(date), max(date) from fx_rates").fetchone()
    assert (first, latest) == (last - timedelta(days=29), last)


def test_a_big_change_in_rates_rows_does_not_stop_the_publish(data_dir, pg):
    night(standard())
    write_fx({date(2026, 12, 15): (0.78, 51.0)})
    publish.run(pg)
    night(standard())
    write_fx({date(2026, 12, 15) - timedelta(days=n): (0.78, 51.0) for n in range(10)})   # 2 rows -> 20
    assert publish.run(pg)["counts"]["fx_rates"] == 20


def test_rates_swap_all_or_nothing_with_the_market_tables(data_dir, pg):
    night(standard())
    write_fx({date(2026, 12, 15): (0.78, 51.0)})
    publish.run(pg)
    night({"pricey": ("i1", [21.0] * 40)})                               # trips the variants check
    write_fx({date(2026, 12, 16): (0.80, 52.0)})
    with pytest.raises(publish.PublishError):
        publish.run(pg)
    assert pg.execute("select date, currency, per_usd from fx_rates order by currency").fetchall() == [
        (date(2026, 12, 15), "GBP", 0.78), (date(2026, 12, 15), "TRY", 51.0)]


def test_no_rates_in_silver_keeps_the_live_rates(data_dir, pg):
    """A night without fx_rates.parquet (Frankfurter down since the start) must not wipe the rates the app shows."""
    night(standard())
    write_fx({date(2026, 12, 15): (0.78, 51.0)})
    publish.run(pg)
    night(standard())
    (paths.silver_dir() / "fx_rates.parquet").unlink(missing_ok=True)
    counts = publish.run(pg)["counts"]
    assert counts["fx_rates"] == 2 and counts["fx_rates_carried_over"] == 2
    assert pg.execute("select count(*) from fx_rates").fetchone()[0] == 2


def test_publish_works_before_any_rates_exist(data_dir, pg):
    night(standard())
    assert publish.run(pg)["counts"]["fx_rates"] == 0


# ---------- GET /fx ----------

def test_fx_returns_the_latest_days_rates_with_usd_added(client, pg):  # noqa: F811
    pg.execute("insert into fx_rates values ('2026-12-14', 'GBP', 0.7), ('2026-12-14', 'TRY', 50), "
               "('2026-12-15', 'GBP', 0.7797), ('2026-12-15', 'TRY', 51.25)")
    r = client.get("/fx")
    assert r.status_code == 200
    assert r.json() == {"date": "2026-12-15", "base": "USD", "rates": {"USD": 1.0, "GBP": 0.7797, "TRY": 51.25}}


def test_fx_reports_fridays_date_on_sunday(client, pg):  # noqa: F811
    pg.execute("insert into fx_rates values ('2026-12-11', 'GBP', 0.77177), ('2026-12-11', 'TRY', 51.207)")
    assert client.get("/fx").json()["date"] == "2026-12-11"


def test_fx_is_503_on_an_empty_table(client):  # noqa: F811
    r = client.get("/fx")
    assert r.status_code == 503
    assert r.json() == {"detail": "no exchange rates yet"}


def test_fetch_rates_refuses_an_answer_that_is_not_a_list():
    with pytest.raises(fx.FxError, match="unexpected answer"):
        fx.fetch_rates(session=FakeSession(FakeResponse({"status": 422, "message": "invalid currency"})))


def test_fx_is_503_before_the_first_publish_creates_the_table(client, pg):  # noqa: F811
    pg.execute("drop table fx_rates")
    assert client.get("/fx").status_code == 503
