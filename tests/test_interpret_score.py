"""Readings and nightly scoring."""
import json

import numpy as np
import pandas as pd
import pytest

from ct.model import backtest, interpret, score, train
from tests.test_model import synthetic


def series(prices: list[float], vid: str = "a", eligible: bool = True, mom_30: float = 0.0,
           vol_30: float = 0.01) -> pd.DataFrame:
    return pd.DataFrame({"variant_id": vid, "date": pd.date_range("2026-01-01", periods=len(prices), freq="D"),
                         "market": prices, "mom_30": mom_30, "vol_30": vol_30, "eligible": eligible})


def test_usual_range_uses_the_last_90_days_only():
    df = series([1000.0] * 50 + [100.0] * 90)
    r = interpret.usual_range(df).loc["a"]
    assert r["usual_low"] == r["typical"] == r["usual_high"] == 100.0


def test_big_moves_mark_weekly_jumps_over_20_percent():
    df = series([100.0] * 20 + [130.0] * 20)
    assert interpret.big_moves(df).loc["a"] == [f"2026-01-{d:02d}" for d in range(21, 28)]


@pytest.mark.parametrize("mom,vol,label", [(0.10, 0.01, "rising"), (-0.10, 0.01, "falling"), (0.02, 0.01, "steady"),
                                           (0.10, 0.05, "steady"), (np.nan, 0.01, "unknown")])
def test_trend_is_judged_against_normal_wobble(mom, vol, label):
    assert interpret.trend_label(mom, vol) == label


@pytest.mark.parametrize("pos,p50,vol,s", [(0.2, 0.08, 0.01, "good_time_to_offer"), (0.5, 0.0, 0.01, "fair_price"),
                                           (0.9, 0.08, 0.01, "fair_price"),    # near the top, not above: fine
                                           (1.2, 0.0, 0.01, "pull_back"),      # above its usual range
                                           (0.5, -0.1, 0.01, "pull_back"),     # drop bigger than the wobble
                                           (0.5, -0.05, 0.03, "fair_price"),   # same size as a normal wobble
                                           (0.2, np.nan, 0.01, "not_enough_signal")])
def test_suggestion_rules(pos, p50, vol, s):
    assert interpret.suggest(pos, p50, interpret.DEFAULT_CUTOFFS, vol) == s


def test_readings_without_a_model_give_the_free_lines():
    df = pd.concat([series(list(np.linspace(80, 120, 120)), mom_30=0.2),
                    series([10.0] * 30, vid="new", eligible=False)])
    r = interpret.build_readings(df, None).set_index("variant_id")
    assert r.loc["a", "trend"] == "rising" and r.loc["a", "line_trend"] == "Rising: +22% in 30 days."
    assert r.loc["a", "line_position"].startswith("Near the top of") or r.loc["a", "line_position"].startswith("Above")
    assert r.loc["a", "suggestion"] == "not_enough_signal"
    assert r.loc["new", "suggestion"] == "not_enough_data"


def test_readings_with_a_forecast_suggest_an_offer():
    df = series([100.0] * 60 + [120.0] * 60 + [100.0])
    f = pd.DataFrame({"variant_id": ["a"], "horizon": [30], "p50": [0.1], "status": ["ok"]})
    r = interpret.build_readings(df, f).iloc[0]
    assert r["suggestion"] == "good_time_to_offer"
    assert r["line_suggestion"] == "Good time to offer: a fair offer is around $100 to $120."


def test_calibrate_cutoffs_picks_the_smallest_level_that_came_true_often():
    rng = np.random.default_rng(0)
    p50 = rng.uniform(-0.2, 0.2, 5000)
    actual = np.where(np.abs(p50) > 0.12, np.sign(p50), -np.sign(p50)) * 0.1  # only strong calls come true
    preds = pd.DataFrame({"method": "model", "horizon": 30, "p50": p50, "actual": actual})
    # Above 0.08, 0.08 of the 0.12 range is right: 67% >= 60%. At 0.05 it is 0.08 of 0.15: 53%, too low.
    assert interpret.calibrate_cutoffs(preds) == {"up": 0.08, "down": -0.08}
    assert interpret.calibrate_cutoffs(preds.head(10)) == interpret.DEFAULT_CUTOFFS


@pytest.fixture
def small_leaves(monkeypatch):
    monkeypatch.setitem(train.PARAMS, "min_data_in_leaf", 20)


def test_score_without_a_model_writes_readings_only(data_dir):
    out = score.run(synthetic(n_variants=5, n_days=150))
    assert out["forecasts"] == 0 and out["readings"] == 5
    day = out["date"]
    assert (score.gold_dir() / "readings" / f"day={day}" / "data.parquet").exists()
    assert not (score.gold_dir() / "forecasts").exists()


def test_score_with_a_live_model_forecasts_go_groups_only(data_dir, small_leaves):
    panel = synthetic(n_variants=20, n_days=200)
    train.save({30: train.fit(panel, 30, num_rounds=20), 90: train.fit(panel, 90, num_rounds=20)}, "2025-07-19")
    sealed_band = score.group_of(panel[panel["kind"] == "sealed"]).iloc[0]
    decisions = {"30": {sealed_band: "GO"}, "90": {}}
    (train.models_dir() / "model_card.json").write_text(json.dumps({"decisions": decisions}))
    out = score.run(panel)
    f = pd.read_parquet(score.gold_dir() / "forecasts" / f"day={out['date']}" / "data.parquet")
    ok = f[f["status"] == "ok"]
    assert len(ok) > 0 and (ok["horizon"] == 30).all()
    assert (ok["price_p10"] <= ok["price_p50"]).all() and (ok["price_p50"] <= ok["price_p90"]).all()
    assert f.loc[f["status"] != "ok", "p50"].isna().all()
    r = pd.read_parquet(score.gold_dir() / "readings" / f"day={out['date']}" / "data.parquet")
    assert set(r["suggestion"]) <= {"good_time_to_offer", "fair_price", "pull_back", "not_enough_signal"}
    assert isinstance(json.loads(r["big_moves"].iloc[0]), list)


def test_group_of_matches_the_backtest_groups():
    df = pd.DataFrame({"kind": ["sealed", None], "market": [50.0, 500.0]})
    assert list(score.group_of(df)) == ["sealed $20-100", "unknown $100+"]
    assert backtest.price_band(df["market"]).tolist() == ["$20-100", "$100+"]
