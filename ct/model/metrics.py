"""Forecast scores. Rows where the actual value or the prediction is missing are ignored.

pinball_loss   how far a quantile prediction is from what happened, weighted so that a p10 is punished more for
               being too high and a p90 more for being too low. Lower is better. For q = 0.5 it is half the
               mean absolute error.
coverage       the share of actual values that landed inside [low, high]. For a p10 to p90 band, about 0.8 is right.
"""
import numpy as np
import pandas as pd


def pinball_loss(actual: pd.Series, predicted: pd.Series, q: float) -> float:
    ok = actual.notna() & predicted.notna()
    diff = actual[ok] - predicted[ok]
    return float(np.maximum(q * diff, (q - 1) * diff).mean()) if ok.any() else float("nan")


def coverage(actual: pd.Series, low: pd.Series, high: pd.Series) -> float:
    ok = actual.notna() & low.notna() & high.notna()
    inside = (actual[ok] >= low[ok]) & (actual[ok] <= high[ok])
    return float(inside.mean()) if ok.any() else float("nan")
