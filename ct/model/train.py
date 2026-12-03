"""The forecast model: LightGBM quantile regression, one model per horizon and quantile (2 x 3 = 6 boosters).

Each booster learns one quantile of the log return H days ahead from the clues in features.py. One model covers
every eligible card and sealed product, so rare items borrow what similar items taught it.

Training rows: eligible rows with a known target, one day in every TRAIN_EVERY_N_DAYS per variant. Neighbouring
days of one card are almost copies of each other; thinning them makes training faster without losing much.

usage: python -m ct.model.train      fits on all history and writes data/models/<version>/ plus registry.json
"""
import json
from datetime import UTC, datetime

import lightgbm as lgb
import numpy as np
import pandas as pd

from ct import paths
from ct.io import write_text_atomic

QUANTILES = (0.1, 0.5, 0.9)
NUMERIC = ["mom_7", "mom_30", "mom_90", "vol_30", "log_price", "spread", "set_age_days", "set_mom_30"]
CATEGORICAL = ["kind", "rarity"]
FEATURES = NUMERIC + CATEGORICAL
TRAIN_EVERY_N_DAYS = 7
PARAMS = {"learning_rate": 0.05, "num_leaves": 31, "min_data_in_leaf": 200, "feature_fraction": 0.9,
          "bagging_fraction": 0.8, "bagging_freq": 1, "verbose": -1, "seed": 7}
NUM_ROUNDS = 300


def models_dir():
    return paths.data_root() / "models"


def _X(df: pd.DataFrame) -> pd.DataFrame:
    X = df[FEATURES].copy()
    for c in CATEGORICAL:
        X[c] = X[c].astype("category")
    return X


def training_rows(df: pd.DataFrame, horizon: int) -> pd.DataFrame:
    days = (df["date"] - pd.Timestamp("2024-01-01")).dt.days
    keep = df["eligible"] & df[f"target_{horizon}"].notna() & (days % TRAIN_EVERY_N_DAYS == 0)
    return df[keep]


def fit(df: pd.DataFrame, horizon: int, num_rounds: int = NUM_ROUNDS) -> dict[float, lgb.Booster]:
    """Train the three quantile boosters for one horizon on df's training rows."""
    rows = training_rows(df, horizon)
    if rows.empty:
        raise ValueError(f"no training rows for horizon {horizon}")
    data = lgb.Dataset(_X(rows), label=rows[f"target_{horizon}"], categorical_feature=CATEGORICAL,
                       free_raw_data=False)
    return {q: lgb.train({**PARAMS, "objective": "quantile", "alpha": q}, data, num_boost_round=num_rounds)
            for q in QUANTILES}


def predict(models: dict[float, lgb.Booster], df: pd.DataFrame) -> pd.DataFrame:
    """p10, p50, p90 log returns per row. Sorted across the three so p10 <= p50 <= p90 always holds
    (separately trained quantiles can cross by a little)."""
    X = _X(df)
    raw = np.column_stack([models[q].predict(X) for q in QUANTILES])
    raw.sort(axis=1)
    return pd.DataFrame(raw, columns=["p10", "p50", "p90"], index=df.index)


def save(models_by_h: dict[int, dict[float, lgb.Booster]], train_end: str) -> str:
    version = datetime.now(UTC).strftime("%Y%m%d-%H%M%S")
    out = models_dir() / version
    out.mkdir(parents=True, exist_ok=True)
    for h, models in models_by_h.items():
        for q, booster in models.items():
            booster.save_model(str(out / f"h{h}_q{int(q * 100)}.txt"))
    registry = {"live": version, "trained_at": datetime.now(UTC).isoformat(timespec="seconds"),
                "train_end": train_end, "horizons": sorted(models_by_h), "quantiles": list(QUANTILES),
                "features": FEATURES}
    write_text_atomic(models_dir() / "registry.json", json.dumps(registry, indent=1))
    return version


def load(version: str | None = None) -> dict[int, dict[float, lgb.Booster]]:
    reg = json.loads((models_dir() / "registry.json").read_text())
    d = models_dir() / (version or reg["live"])
    return {h: {q: lgb.Booster(model_file=str(d / f"h{h}_q{int(q * 100)}.txt")) for q in QUANTILES}
            for h in reg["horizons"]}


def main() -> None:
    from ct.model.features import HORIZONS, build_features
    df = build_features()
    version = save({h: fit(df, h) for h in HORIZONS}, train_end=df["date"].max().date().isoformat())
    print(json.dumps({"version": version}))


if __name__ == "__main__":
    main()
