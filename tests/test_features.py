import math

import numpy as np
import pandas as pd
import pyarrow as pa
import pyarrow.parquet as pq
import pytest

from ct import paths
from ct.model import features as F


def prices(rows: list[tuple]) -> pd.DataFrame:
    """rows: (variant_id, 'YYYY-MM-DD', market) with low = 0.9 x market and high = 1.2 x market."""
    df = pd.DataFrame(rows, columns=["variant_id", "date", "market"])
    df["date"] = pd.to_datetime(df["date"])
    df["low"], df["high"] = df["market"] * 0.9, df["market"] * 1.2
    df["item_id"], df["kind"], df["rarity"] = "pokemon:tcgp:1", "sealed", None
    df["set_id"], df["release_date"] = "pokemon:tcgp:9", pd.Timestamp("2025-01-01")
    return df


def test_daily_panel_fills_short_gaps():
    out = F.daily_panel(prices([("a", "2026-01-01", 10.0), ("a", "2026-01-04", 12.0)]))
    assert list(out["date"].dt.day) == [1, 2, 3, 4]
    assert list(out["market"]) == [10.0, 10.0, 10.0, 12.0]
    assert (out["set_id"] == "pokemon:tcgp:9").all()


def test_daily_panel_drops_days_inside_long_gaps():
    out = F.daily_panel(prices([("a", "2026-01-01", 10.0), ("a", "2026-01-20", 12.0)]))
    assert len(out) == 1 + F.MAX_FILL_DAYS + 1
    assert out["date"].iloc[-1] == pd.Timestamp("2026-01-20")


def test_daily_panel_keeps_variants_apart():
    out = F.daily_panel(prices([("a", "2026-01-01", 10.0), ("b", "2026-01-03", 50.0), ("b", "2026-01-04", 60.0)]))
    assert out.groupby("variant_id").size().to_dict() == {"a": 1, "b": 2}


def test_market_features():
    out = F.add_market_features(prices([("a", "2026-01-01", 20.0)]))
    assert out.loc[0, "log_price"] == pytest.approx(math.log(20))
    assert out.loc[0, "spread"] == pytest.approx(0.3)
    assert out.loc[0, "set_age_days"] == 365


def test_set_momentum_is_the_median_of_the_set_that_day():
    df = pd.DataFrame({"set_id": ["s", "s", "s", "t"], "date": pd.to_datetime(["2026-01-01"] * 4),
                       "mom_30": [0.1, 0.2, 0.9, -0.5]})
    assert list(F.add_set_momentum(df)["set_mom_30"]) == pytest.approx([0.2, 0.2, 0.2, -0.5])


def test_targets_look_forward_exactly_h_days():
    days = pd.date_range("2026-01-01", periods=100, freq="D").strftime("%Y-%m-%d")
    df = F.daily_panel(prices([("a", d, 10.0 * 1.01**i) for i, d in enumerate(days)]))
    out = F.add_targets(df)
    assert out.loc[0, "target_30"] == pytest.approx(30 * math.log(1.01))
    assert out.loc[9, "target_90"] == pytest.approx(90 * math.log(1.01))
    assert np.isnan(out.loc[70, "target_30"]) and np.isnan(out.loc[10, "target_90"])


def test_targets_skip_windows_that_cross_a_long_gap():
    rows = [("a", f"2026-01-{d:02d}", 10.0) for d in range(1, 31)] + [("a", "2026-03-15", 20.0)]
    rows += [("a", f"2026-03-{d:02d}", 20.0) for d in range(16, 32)] + [("a", "2026-04-01", 20.0)]
    out = F.add_targets(F.daily_panel(prices(rows)))
    assert out.loc[0, "target_30"] == 0.0  # Jan 1 -> Jan 31, a filled day exactly 30 days later
    # From Jan 8 the day 30 days later falls in the dropped gap, so 30 rows later is not 30 days later.
    crossing = out[(out["date"] >= "2026-01-08") & (out["date"] < "2026-03-01")]
    assert crossing["target_30"].isna().all()


def test_eligible_needs_history_and_price():
    days = pd.date_range("2026-01-01", periods=130, freq="D").strftime("%Y-%m-%d")
    df = prices([("a", d, 10.0) for d in days] + [("b", d, 2.0) for d in days])
    out = F.mark_eligible(F.daily_panel(df))
    a = out[out["variant_id"] == "a"].reset_index(drop=True)
    assert not a.loc[F.MIN_HISTORY_DAYS - 2, "eligible"] and a.loc[F.MIN_HISTORY_DAYS - 1, "eligible"]
    assert not out.loc[out["variant_id"] == "b", "eligible"].any()


def _write_silver(rows: list[dict]) -> None:
    s = paths.silver_dir()
    (s / "price_obs" / "month=2026-01").mkdir(parents=True)
    pq.write_table(pa.Table.from_pylist(rows), s / "price_obs" / "month=2026-01" / "data.parquet")
    pq.write_table(pa.Table.from_pylist([
        {"item_id": "pokemon:tcgp:1", "kind": "sealed", "rarity": None, "set_id": "pokemon:tcgp:9"},
        {"item_id": "pokemon:tcgp:2", "kind": "single", "rarity": "Rare", "set_id": "pokemon:tcgp:9"}]),
        s / "items.parquet")
    pq.write_table(pa.Table.from_pylist([{"set_id": "pokemon:tcgp:9", "release_date": "2025-06-01"}]),
                   s / "sets.parquet")


def _obs(vid: str, iid: str, day: int, market: float) -> dict:
    return {"variant_id": vid, "item_id": iid, "date": f"2026-01-{day:02d}", "market": market,
            "low": market * 0.9, "high": market * 1.1}


def test_load_prices_joins_attributes_and_skips_cheap_variants(data_dir):
    _write_silver([_obs("v1", "pokemon:tcgp:1", 1, 50.0), _obs("v1", "pokemon:tcgp:1", 2, 51.0),
                   _obs("v2", "pokemon:tcgp:2", 1, 1.0), _obs("v3", "pokemon:tcgp:404", 1, 9.0)])
    out = F.load_prices()
    assert sorted(out["variant_id"].unique()) == ["v1", "v3"]
    v1 = out[out["variant_id"] == "v1"].iloc[0]
    assert v1["kind"] == "sealed" and v1["release_date"] == pd.Timestamp("2025-06-01")
    assert pd.isna(out[out["variant_id"] == "v3"].iloc[0]["kind"])  # orphan keeps its price, no attributes


def test_load_prices_lookback_keeps_only_the_last_days(data_dir):
    _write_silver([_obs("v1", "pokemon:tcgp:1", d, 50.0 + d) for d in range(1, 11)])
    out = F.load_prices(lookback_days=3)
    assert list(out["date"].dt.day) == [8, 9, 10]


def test_derived_features_are_float32():
    days = pd.date_range("2026-01-01", periods=200).strftime("%Y-%m-%d")
    out = F.build_features(prices([("a", d, 10.0 + i / 10) for i, d in enumerate(days)]))
    assert all(out[c].dtype == "float32" for c in F.SMALL_FLOATS)
    assert out["market"].dtype == "float64"
