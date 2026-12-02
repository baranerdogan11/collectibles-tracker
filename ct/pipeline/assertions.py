"""SQL assertions over silver. Every check is a query returning offending rows; zero rows means it holds.

Failures stop the run before anything is published; warnings are reported in status.json.
"""
import argparse
import json
import sys
from dataclasses import asdict, dataclass, field

import duckdb

from ct import paths

ORPHAN_WARN_SHARE = 0.02

# (name, severity, sql). {d} is the price date. Views: sets, items, variants, price_obs.
CHECKS = [
    ("items_pk_unique", "fail", "select item_id from items group by 1 having count(*) > 1"),
    ("sets_pk_unique", "fail", "select set_id from sets group by 1 having count(*) > 1"),
    ("variants_pk_unique", "fail", "select variant_id from variants group by 1 having count(*) > 1"),
    ("price_obs_pk_unique", "fail", "select variant_id, date from price_obs group by 1, 2 having count(*) > 1"),
    ("items_set_exists", "fail", "select item_id, set_id from items anti join sets using (set_id)"),
    ("prices_non_negative", "fail",
     "select variant_id, date from price_obs where market < 0 or low < 0 or mid < 0 or high < 0"),
    ("today_has_prices", "fail", "select 1 where (select count(*) from price_obs where date = '{d}') = 0"),
    ("low_le_market_le_high", "warn",
     "select variant_id from price_obs where date = '{d}' and low is not null and market is not null "
     "and high is not null and not (low <= market and market <= high)"),
    ("orphans_today_le_2pct", "warn",
     f"""select 1 from (
           select count(*) filter (where i.item_id is null) orphans, count(*) total
           from price_obs p left join items i using (item_id) where p.date = '{{d}}')
         where total > 0 and orphans > {ORPHAN_WARN_SHARE} * total"""),
]


@dataclass
class AssertionResult:
    failures: list[str] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)
    checks_run: int = 0


def _connect() -> duckdb.DuckDBPyConnection:
    s = paths.silver_dir()
    con = duckdb.connect()
    for name in ("sets", "items", "variants"):
        con.execute(f"create view {name} as select * from read_parquet('{(s / f'{name}.parquet').as_posix()}')")
    con.execute(f"create view price_obs as select * from read_parquet('{(s / 'price_obs/*/*.parquet').as_posix()}')")
    return con


def run_assertions(price_date: str) -> AssertionResult:
    res = AssertionResult()
    con = _connect()
    for name, severity, sql in CHECKS:
        rows = con.execute(sql.format(d=price_date)).fetchall()
        res.checks_run += 1
        if rows:
            msg = f"{name}: {len(rows)} offending row(s), e.g. {rows[0]}"
            (res.failures if severity == "fail" else res.warnings).append(msg)
    return res


def latest_silver_date() -> str | None:
    glob = (paths.silver_dir() / "price_obs" / "*" / "*.parquet").as_posix()
    if not list(paths.silver_dir().glob("price_obs/*/*.parquet")):
        return None
    return duckdb.sql(f"select max(date) from read_parquet('{glob}')").fetchone()[0]


def main() -> None:
    """usage: python -m ct.pipeline.assertions [--date YYYY-MM-DD]
    Default date: the latest in silver. Exits 1 when any failure check fires."""
    ap = argparse.ArgumentParser()
    ap.add_argument("--date")
    d = ap.parse_args().date or latest_silver_date()
    if d is None:
        print("no silver price data")
        sys.exit(1)
    res = run_assertions(d)
    print(json.dumps({"date": d, **asdict(res)}, indent=1))
    sys.exit(1 if res.failures else 0)


if __name__ == "__main__":
    main()
