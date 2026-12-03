"""Model and backtest tests on synthetic clues where the future really does depend on momentum."""
import json

import numpy as np
import pandas as pd
import pytest

from ct.model import backtest, train


def synthetic(n_variants: int = 60, n_days: int = 420, seed: int = 1) -> pd.DataFrame:
    rng = np.random.default_rng(seed)
    days = pd.date_range("2025-01-01", periods=n_days, freq="D")
    rows = len(days) * n_variants
    df = pd.DataFrame({
        "variant_id": np.repeat([f"v{i}" for i in range(n_variants)], len(days)),
        "date": np.tile(days, n_variants),
    })
    df["mom_30"] = rng.normal(0, 0.1, rows)
    df["mom_7"], df["mom_90"] = df["mom_30"] / 3, df["mom_30"] * 2
    df["vol_30"] = 0.02
    df["market"] = np.repeat(rng.uniform(6, 300, n_variants), len(days))
    df["log_price"] = np.log(df["market"])
    df["spread"], df["set_age_days"], df["set_mom_30"] = 0.2, 400, df["mom_30"]
    df["kind"] = np.where(np.arange(rows) // len(days) % 2 == 0, "sealed", "single")
    df["rarity"] = None
    df["eligible"] = True
    df["target_30"] = 0.6 * df["mom_30"] + rng.normal(0, 0.03, rows)
    df["target_90"] = 1.2 * df["mom_30"] + rng.normal(0, 0.06, rows)
    end = days[-1]
    df.loc[df["date"] > end - pd.Timedelta(days=30), "target_30"] = np.nan
    df.loc[df["date"] > end - pd.Timedelta(days=90), "target_90"] = np.nan
    return df


@pytest.fixture(autouse=True)
def _small_leaves(monkeypatch):
    monkeypatch.setitem(train.PARAMS, "min_data_in_leaf", 20)


def test_predictions_are_ordered_and_follow_the_signal():
    df = synthetic()
    preds = train.predict(train.fit(df, 30, num_rounds=60), df.iloc[:500])
    assert (preds["p10"] <= preds["p50"]).all() and (preds["p50"] <= preds["p90"]).all()
    assert np.corrcoef(preds["p50"], 0.6 * df["mom_30"].iloc[:500])[0, 1] > 0.9


def test_training_uses_one_day_a_week_and_only_known_targets():
    df = synthetic(n_variants=2, n_days=60)
    rows = train.training_rows(df, 30)
    assert rows["target_30"].notna().all()
    assert rows.groupby("variant_id")["date"].diff().dropna().dt.days.eq(7).all()


def test_backtest_never_trains_on_answers_from_after_the_cutoff():
    df = synthetic(n_variants=2, n_days=200)
    cut = pd.Timestamp("2025-06-01")
    rows = backtest.train_rows_before(df, cut, 30)
    assert (rows["date"] + pd.Timedelta(days=30) < cut).all()
    assert rows["date"].max() == cut - pd.Timedelta(days=31)


def test_cutoffs_are_month_starts_with_known_answers():
    df = synthetic(n_variants=1, n_days=420)
    cuts = backtest.cutoffs(df, 90, n=3)
    assert all(c.day == 1 for c in cuts)
    assert cuts[-1] + pd.Timedelta(days=90) <= df["date"].max()


def test_decide():
    def g(pin, cov, n=500):
        return {"model": {"pinball": pin, "coverage": cov, "n": n}, "no_change": {"pinball": 0.02},
                "momentum": {"pinball": 0.03}}
    s = {30: {"all": g(0.01, 0.8), "wide": g(0.01, 0.97), "worse": g(0.025, 0.8), "tiny": g(0.01, 0.8, n=12)}}
    assert backtest.decide(s) == {30: {"all": "GO", "wide": "NO-GO", "worse": "NO-GO", "tiny": "TOO-FEW"}}


def test_full_backtest_beats_the_baselines_and_writes_the_card(data_dir):
    card = backtest.run(synthetic(), n_cutoffs=2, num_rounds=60)
    s = card["scores"][30]["all"]
    assert s["model"]["pinball"] < s["no_change"]["pinball"] and s["model"]["pinball"] < s["momentum"]["pinball"]
    assert card["decisions"][30]["all"] in {"GO", "NO-GO", "TOO-FEW"}
    out = train.models_dir()
    assert json.loads((out / "model_card.json").read_text())["cutoffs"] == card["cutoffs"]
    assert "## 30-day horizon" in (out / "model_card.md").read_text()
    assert (out / "backtest_predictions.parquet").exists()


def test_save_and_load_round_trip(data_dir):
    df = synthetic(n_variants=10, n_days=200)
    models = {30: train.fit(df, 30, num_rounds=10)}
    version = train.save(models, train_end="2025-07-19")
    loaded = train.load()
    reg = json.loads((train.models_dir() / "registry.json").read_text())
    assert reg["live"] == version and reg["horizons"] == [30]
    pd.testing.assert_frame_equal(train.predict(loaded[30], df.head(50)), train.predict(models[30], df.head(50)))
