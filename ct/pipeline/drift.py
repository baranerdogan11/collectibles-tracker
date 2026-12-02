"""Drift guard: stop the run when too many prices jump at once, which usually means a feed glitch.

Population: variants with a market price on both days and a previous price of at least $1.
Big move: |ln(today / previous)| > ln 2 (the price doubled or halved).
Threshold: max(5%, 3 x the 99th percentile of the daily big-move share over the previous 90 days);
with fewer than 30 such days of history, 5%.
Coverage: the run also fails when today has fewer than 90% of the previous day's usable market prices
(non-null and above zero), so a feed that blanks or zeroes prices can't pass by leaving nothing to compare.
"""
from dataclasses import dataclass
from datetime import date, timedelta

import duckdb

from ct import paths

FLOOR = 0.05
MULTIPLIER = 3.0
TRAILING_DAYS = 90
MIN_HISTORY = 30
MIN_PRICE = 1.0
MIN_COVERAGE = 0.90


@dataclass
class DriftResult:
    share_big_moves: float
    threshold: float
    failed: bool
    population: int
    market_count_today: int = 0
    market_count_prev: int = 0


def _con() -> duckdb.DuckDBPyConnection:
    con = duckdb.connect()
    glob = (paths.silver_dir() / "price_obs" / "*" / "*.parquet").as_posix()
    con.execute(f"create view price_obs as select variant_id, date, market from read_parquet('{glob}')")
    return con


PAIR_SQL = f"""
    select count(*) population,
           count(*) filter (where abs(ln(t.market / p.market)) > ln(2)) big
    from price_obs t join price_obs p using (variant_id)
    where t.date = ? and p.date = ? and t.market is not null and p.market is not null
      and p.market >= {MIN_PRICE} and t.market > 0"""


def _share(con, today: str, prev: str) -> tuple[float, int]:
    population, big = con.execute(PAIR_SQL, [today, prev]).fetchone()
    return (big / population if population else 0.0), population


def check_drift(price_date: str, previous_date: str) -> DriftResult:
    con = _con()
    share, population = _share(con, price_date, previous_date)
    start = (date.fromisoformat(price_date) - timedelta(days=TRAILING_DAYS)).isoformat()
    dates = [r[0] for r in con.execute(
        "select distinct date from price_obs where date >= ? and date < ? order by 1", [start, price_date]).fetchall()]
    shares = [_share(con, d, p)[0] for p, d in zip(dates, dates[1:], strict=False)]
    threshold = FLOOR
    if len(shares) >= MIN_HISTORY:
        p99 = con.execute("select quantile_cont(s, 0.99) from (select unnest(?) s)", [shares]).fetchone()[0]
        threshold = max(FLOOR, MULTIPLIER * p99)
    count_sql = "select count(*) from price_obs where date = ? and market > 0"
    today_n = con.execute(count_sql, [price_date]).fetchone()[0]
    prev_n = con.execute(count_sql, [previous_date]).fetchone()[0]
    low_coverage = prev_n > 0 and today_n < MIN_COVERAGE * prev_n
    return DriftResult(share_big_moves=share, threshold=threshold, failed=share > threshold or low_coverage,
                       population=population, market_count_today=today_n, market_count_prev=prev_n)
