"""The two simple guesses every model must beat. Both return log-return quantiles p10, p50, p90.

no_change   the price stays where it is (p50 = 0)
momentum    the last 30 days' trend carries on at the same daily pace (p50 = mom_30 x horizon / 30)

Both give the range from the variant's recent volatility, as if daily log returns were independent and normal:
the spread over H days is vol_30 x sqrt(H), and p10 / p90 sit 1.2816 of those spreads below / above p50.
"""
import numpy as np
import pandas as pd

Z90 = 1.2815515655446004  # the 90th percentile of a standard normal distribution


def _band(p50: pd.Series, vol_30: pd.Series, horizon: int) -> pd.DataFrame:
    spread = vol_30 * np.sqrt(horizon)
    return pd.DataFrame({"p10": p50 - Z90 * spread, "p50": p50, "p90": p50 + Z90 * spread})


def no_change(df: pd.DataFrame, horizon: int) -> pd.DataFrame:
    p50 = pd.Series(0.0, index=df.index).where(df["vol_30"].notna())
    return _band(p50, df["vol_30"], horizon)


def momentum(df: pd.DataFrame, horizon: int) -> pd.DataFrame:
    return _band(df["mom_30"] * horizon / 30, df["vol_30"], horizon)
