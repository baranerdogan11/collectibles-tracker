"""The chart data and the plain reading for every item, written by fixed rules from the numbers.

For each variant's latest day:
- usual range: the 10th to 90th percentile of its market price over the last USUAL_WINDOW days, and the typical
  (median) price. "Above the usual range" = more expensive than it normally is right now.
- position: where today sits in that range, 0 = bottom, 1 = top (can go below 0 or above 1).
- trend: rising, falling or steady over 30 days, judged against how jumpy the item normally is.
- big moves: days in the last year when the price moved more than BIG_MOVE in a week (chart markers).
- suggestion (paid, needs a GO forecast): good_time_to_offer, fair_price or pull_back, with a fair offer zone.
  pull_back is kept for clear warnings: above the usual range, or a forecast drop bigger than the normal wobble.
  Items without enough history get not_enough_data; items in a NO-GO group get not_enough_signal.

The suggestion cut-offs start from DEFAULT_CUTOFFS and are tuned on the backtest predictions by
calibrate_cutoffs, so "the forecast points up" means a level that really was followed by a rise most of the time.
"""
import numpy as np
import pandas as pd

USUAL_WINDOW = 90
BIG_MOVE = 0.20
BIG_MOVE_LOOKBACK = 365
LOW_POSITION = 0.35
DEFAULT_CUTOFFS = {"up": 0.03, "down": -0.03}
HIT_RATE = 0.60
GRID = [0.01, 0.02, 0.03, 0.05, 0.08, 0.12]


def usual_range(panel: pd.DataFrame) -> pd.DataFrame:
    """Per variant: usual_low, typical, usual_high, offer_low over its last USUAL_WINDOW days (by date)."""
    last = panel.groupby("variant_id")["date"].transform("max")
    recent = panel[panel["date"] > last - pd.Timedelta(days=USUAL_WINDOW)]
    g = recent.groupby("variant_id")["market"]
    return pd.DataFrame({"usual_low": g.quantile(0.10), "offer_low": g.quantile(0.25), "typical": g.median(),
                         "usual_high": g.quantile(0.90)})


def big_moves(panel: pd.DataFrame) -> pd.Series:
    """Per variant: the dates (ISO strings) in the last year where the 7-day change exceeded BIG_MOVE either way."""
    p = panel.sort_values(["variant_id", "date"])
    week = np.log(p["market"] / p.groupby("variant_id")["market"].shift(7))
    last = p.groupby("variant_id")["date"].transform("max")
    hit = p[(week.abs() > np.log1p(BIG_MOVE)) & (p["date"] > last - pd.Timedelta(days=BIG_MOVE_LOOKBACK))]
    return hit.groupby("variant_id")["date"].agg(lambda d: [x.date().isoformat() for x in d])


def wobble(vol_30: float | None) -> float:
    """Half a normal 30-day move for this item: the bar a 30-day change must clear to count as a real move."""
    return 0.0 if vol_30 is None or pd.isna(vol_30) else float(vol_30) * np.sqrt(30) / 2


def trend_label(mom_30: float, vol_30: float) -> str:
    """rising / falling when the 30-day move is bigger than half a normal 30-day wobble (and at least 3%)."""
    if pd.isna(mom_30):
        return "unknown"
    bar = max(0.03, wobble(vol_30))
    return "rising" if mom_30 > bar else "falling" if mom_30 < -bar else "steady"


def suggest(position: float, p50_30: float | None, cutoffs: dict, vol_30: float | None = None) -> str:
    """pull_back only for a clear warning: the price is above its usual range, or the forecast drop is bigger than
    the item's normal 30-day wobble (and past the calibrated 'down' level). Most cards drift down a little; that
    alone is not a reason to wait."""
    if p50_30 is None or pd.isna(p50_30):
        return "not_enough_signal"
    if position > 1 or p50_30 < min(cutoffs["down"], -wobble(vol_30)):
        return "pull_back"
    if position <= LOW_POSITION and p50_30 > cutoffs["up"]:
        return "good_time_to_offer"
    return "fair_price"


def _pct(x: float) -> str:
    return f"{np.expm1(x) * 100:+.0f}%"


def reading_lines(r: pd.Series) -> dict:
    """The three plain lines the app shows under the chart."""
    trend = {"rising": "Rising", "falling": "Falling", "steady": "Steady", "unknown": "Too new to call"}[r["trend"]]
    line1 = trend if r["trend"] == "unknown" else f"{trend}: {_pct(r['mom_30'])} in 30 days."
    if r["position"] > 1:
        where = "Above"
    elif r["position"] < 0:
        where = "Below"
    else:
        where = "Near the top of" if r["position"] >= 0.66 else "Near the bottom of" if r["position"] <= 0.33 \
            else "In the middle of"
    line2 = f"{where} its usual 3-month range (${r['usual_low']:,.0f} to ${r['usual_high']:,.0f})."
    line3 = {
        "good_time_to_offer": f"Good time to offer: a fair offer is around ${r['offer_low']:,.0f} to "
                              f"${r['typical']:,.0f}.",
        "fair_price": f"Fair price: paying around ${r['typical']:,.0f} is reasonable.",
        "pull_back": f"Pull back: wait for a price nearer ${r['typical']:,.0f}.",
        "not_enough_signal": "Not enough signal for a suggestion on this kind of item yet.",
        "not_enough_data": "Not enough history for a suggestion yet.",
    }[r["suggestion"]]
    return {"line_trend": line1, "line_position": line2, "line_suggestion": line3}


def build_readings(panel: pd.DataFrame, forecasts: pd.DataFrame | None, cutoffs: dict | None = None) -> pd.DataFrame:
    """One reading per variant on its latest day. panel = build_features output; forecasts = score.py's table
    (variant_id, horizon, p50, status) or None when no model is live yet."""
    cutoffs = cutoffs or DEFAULT_CUTOFFS
    latest = panel.sort_values("date").groupby("variant_id").tail(1).set_index("variant_id")
    out = latest[["date", "market", "mom_30", "vol_30", "eligible"]].join(usual_range(panel))
    span = (out["usual_high"] - out["usual_low"]).where(lambda s: s > 0)
    out["position"] = ((out["market"] - out["usual_low"]) / span).fillna(0.5)
    out["trend"] = [trend_label(m, v) for m, v in zip(out["mom_30"], out["vol_30"], strict=True)]
    out["big_moves"] = big_moves(panel).reindex(out.index)
    out["big_moves"] = out["big_moves"].apply(lambda v: v if isinstance(v, list) else [])
    p50 = pd.Series(np.nan, index=out.index)
    if forecasts is not None and not forecasts.empty:
        f = forecasts[(forecasts["horizon"] == 30) & (forecasts["status"] == "ok")].set_index("variant_id")
        p50 = f["p50"].reindex(out.index)
    out["suggestion"] = [suggest(pos, v, cutoffs, vol) for pos, v, vol in zip(out["position"], p50, out["vol_30"],
                                                                                strict=True)]
    out.loc[~out["eligible"].astype(bool), "suggestion"] = "not_enough_data"
    lines = pd.DataFrame([reading_lines(r) for _, r in out.iterrows()], index=out.index)
    return out.join(lines).reset_index()


def calibrate_cutoffs(backtest_preds: pd.DataFrame) -> dict:
    """Pick the smallest 'up' (and 'down') level whose 30-day model calls came true at least HIT_RATE of the time.

    Came true: p50 above up and the real 30-day return was positive (mirror for down). Falls back to
    DEFAULT_CUTOFFS for a side where no level on GRID reaches the hit rate with at least 100 calls.
    """
    m = backtest_preds[(backtest_preds["method"] == "model") & (backtest_preds["horizon"] == 30)]
    out = dict(DEFAULT_CUTOFFS)
    for side, sign in (("up", 1), ("down", -1)):
        for level in GRID:
            calls = m[sign * m["p50"] > level]
            if len(calls) >= 100 and (sign * calls["actual"] > 0).mean() >= HIT_RATE:
                out[side] = sign * level
                break
    return out
