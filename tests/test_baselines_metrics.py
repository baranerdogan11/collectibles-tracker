import math

import numpy as np
import pandas as pd
import pytest

from ct.model.baselines import Z90, momentum, no_change
from ct.model.metrics import coverage, pinball_loss


def test_no_change_is_centred_on_zero_with_a_volatility_band():
    out = no_change(pd.DataFrame({"vol_30": [0.02, np.nan], "mom_30": [0.1, 0.1]}), horizon=25)
    assert out.loc[0, "p50"] == 0.0
    assert out.loc[0, "p90"] == pytest.approx(Z90 * 0.02 * 5)
    assert out.loc[0, "p10"] == pytest.approx(-Z90 * 0.02 * 5)
    assert out.loc[1].isna().all()


def test_momentum_carries_the_30_day_pace_forward():
    out = momentum(pd.DataFrame({"vol_30": [0.0], "mom_30": [0.06]}), horizon=90)
    assert out.loc[0, "p50"] == pytest.approx(0.18)
    assert out.loc[0, "p10"] == out.loc[0, "p90"] == pytest.approx(0.18)


def test_pinball_loss_punishes_each_side_by_its_weight():
    actual = pd.Series([1.0, 1.0])
    assert pinball_loss(actual, pd.Series([0.0, 0.0]), q=0.9) == pytest.approx(0.9)  # predicted too low
    assert pinball_loss(actual, pd.Series([2.0, 2.0]), q=0.9) == pytest.approx(0.1)  # predicted too high
    assert pinball_loss(actual, pd.Series([0.0, 2.0]), q=0.5) == pytest.approx(0.5)


def test_pinball_loss_ignores_missing_rows():
    assert pinball_loss(pd.Series([1.0, np.nan]), pd.Series([1.0, 5.0]), q=0.5) == 0.0
    assert math.isnan(pinball_loss(pd.Series([np.nan]), pd.Series([1.0]), q=0.5))


def test_coverage_counts_values_inside_the_band():
    actual = pd.Series([0.0, 0.5, 2.0, np.nan])
    assert coverage(actual, pd.Series([-1.0] * 4), pd.Series([1.0] * 4)) == pytest.approx(2 / 3)
