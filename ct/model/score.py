"""Nightly scoring: forecasts and readings for the latest day, written as gold tables.

1. build the features from silver (features.py), from the last LOOKBACK_DAYS days only
2. if a model is live (data/models/registry.json): forecast every eligible variant on the latest day for 30 and
   90 days. Variants in a group the model card marked NO-GO or TOO-FEW get status "not_enough_signal", no numbers.
   Prices are given both as log returns (p10/p50/p90) and in dollars (price_p10/50/90).
3. readings for every variant (interpret.py), using the suggestion cut-offs tuned on the backtest
4. write data/gold/forecasts/day=<day>/data.parquet and data/gold/readings/day=<day>/data.parquet

Each day's forecasts are kept, never overwritten by a later day: that is the forecast diary. When 30 or 90 days
have passed, a later feature compares them with the real price for the public track record.

usage: python -m ct.model.score
"""
import json

import numpy as np
import pandas as pd

from ct import paths
from ct.model import backtest, interpret, train
from ct.model.features import HORIZONS, build_features


def gold_dir():
    return paths.data_root() / "gold"


def group_of(df: pd.DataFrame) -> pd.Series:
    return df["kind"].fillna("unknown") + " " + backtest.price_band(df["market"])


def forecast(today: pd.DataFrame, models: dict, decisions: dict) -> pd.DataFrame:
    rows = today[today["eligible"]]
    parts = []
    for h in HORIZONS:
        if h not in models or rows.empty:
            continue
        p = train.predict(models[h], rows)
        go = group_of(rows).map(lambda g, h=h: decisions.get(str(h), decisions.get(h, {})).get(g) == "GO")
        part = pd.DataFrame({"variant_id": rows["variant_id"], "date": rows["date"], "horizon": h,
                             "market": rows["market"], "status": np.where(go, "ok", "not_enough_signal")})
        for c in ("p10", "p50", "p90"):
            part[c] = p[c].where(go)
            part[f"price_{c}"] = (rows["market"] * np.exp(p[c])).where(go).round(2)
        parts.append(part)
    return pd.concat(parts, ignore_index=True) if parts else pd.DataFrame()


def _write(df: pd.DataFrame, table: str, day: str) -> None:
    out = gold_dir() / table / f"day={day}"
    out.mkdir(parents=True, exist_ok=True)
    tmp = out / "data.parquet.tmp"
    df.to_parquet(tmp, index=False)
    tmp.replace(out / "data.parquet")


# Nightly scoring only needs recent history: 90 days of momentum, 90 days of usual range, a year of big moves.
LOOKBACK_DAYS = 400


def run(panel: pd.DataFrame | None = None) -> dict:
    panel = build_features(lookback_days=LOOKBACK_DAYS) if panel is None else panel
    day = panel["date"].max()
    today = panel[panel["date"] == day]
    mdir = train.models_dir()
    forecasts = None
    cutoffs = interpret.DEFAULT_CUTOFFS
    if (mdir / "registry.json").exists():
        card = json.loads((mdir / "model_card.json").read_text()) if (mdir / "model_card.json").exists() else {}
        forecasts = forecast(today, train.load(), card.get("decisions", {}))
        if (mdir / "backtest_predictions.parquet").exists():
            cutoffs = interpret.calibrate_cutoffs(pd.read_parquet(mdir / "backtest_predictions.parquet"))
    readings = interpret.build_readings(panel, forecasts, cutoffs)
    iso = day.date().isoformat()
    if forecasts is not None and not forecasts.empty:
        _write(forecasts, "forecasts", iso)
    _write(readings.assign(big_moves=readings["big_moves"].apply(json.dumps)), "readings", iso)
    return {"date": iso, "forecasts": 0 if forecasts is None else int((forecasts["status"] == "ok").sum()),
            "readings": len(readings), "cutoffs": cutoffs,
            "suggestions": readings["suggestion"].value_counts().to_dict()}


def main() -> None:
    print(json.dumps(run(), indent=1))


if __name__ == "__main__":
    main()
