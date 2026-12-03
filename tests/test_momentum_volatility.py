"""Tests for Baran's piece, ct.model.features.momentum_volatility.

They are skipped while the function still raises NotImplementedError, so CI stays green until it is written.
Run just these with:  pytest tests/test_momentum_volatility.py -v
"""
import math

import numpy as np
import pandas as pd
import pytest

from ct.model.features import momentum_volatility


def panel(prices_by_variant: dict[str, list[float]]) -> pd.DataFrame:
    rows = []
    for vid, prices in prices_by_variant.items():
        for i, p in enumerate(prices):
            rows.append({"variant_id": vid, "date": pd.Timestamp("2026-01-01") + pd.Timedelta(days=i), "market": p})
    return pd.DataFrame(rows)


def run(df: pd.DataFrame) -> pd.DataFrame:
    try:
        return momentum_volatility(df)
    except NotImplementedError:
        pytest.skip("Baran's piece is not written yet")


def growing(n: int, start: float = 10.0, rate: float = 1.1) -> list[float]:
    return [start * rate**i for i in range(n)]


def test_adds_the_four_columns_and_keeps_the_rest():
    df = panel({"a": growing(5)})
    out = run(df)
    assert {"mom_7", "mom_30", "mom_90", "vol_30"} <= set(out.columns)
    pd.testing.assert_frame_equal(out[df.columns], df)


def test_momentum_is_the_log_change_over_n_rows():
    out = run(panel({"a": growing(100)}))
    assert out.loc[7, "mom_7"] == pytest.approx(7 * math.log(1.1))
    assert out.loc[50, "mom_30"] == pytest.approx(30 * math.log(1.1))
    assert out.loc[99, "mom_90"] == pytest.approx(90 * math.log(1.1))


def test_momentum_is_nan_without_enough_history():
    out = run(panel({"a": growing(100)}))
    assert out.loc[6, "mom_7"] != out.loc[6, "mom_7"]  # NaN is the only value not equal to itself
    assert np.isnan(out.loc[29, "mom_30"]) and not np.isnan(out.loc[30, "mom_30"])
    assert np.isnan(out.loc[89, "mom_90"]) and not np.isnan(out.loc[90, "mom_90"])


def test_volatility_of_a_steady_climb_is_zero():
    out = run(panel({"a": growing(40)}))
    assert out.loc[35, "vol_30"] == pytest.approx(0.0, abs=1e-12)


def test_volatility_of_a_zigzag():
    out = run(panel({"a": [10.0 if i % 2 == 0 else 11.0 for i in range(40)]}))
    a = math.log(1.1)  # the daily return alternates +a and -a
    assert out.loc[35, "vol_30"] == pytest.approx(a * math.sqrt(30 / 29))


def test_volatility_needs_30_returns():
    out = run(panel({"a": growing(40)}))
    assert np.isnan(out.loc[29, "vol_30"]) and not np.isnan(out.loc[30, "vol_30"])


def test_variants_never_mix():
    out = run(panel({"a": growing(10), "b": growing(10, start=500.0)}))
    b = out[out["variant_id"] == "b"].reset_index(drop=True)
    assert b["mom_7"].isna().sum() == 7
    assert b.loc[7, "mom_7"] == pytest.approx(7 * math.log(1.1))
