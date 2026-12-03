"""Rolling-origin backtest: would the model have beaten the simple guesses on months it never saw?

For each cut-off date (the first of a month) and each horizon H:
- train only on rows whose answer was already known on the cut-off: date + H days < cut-off. A row's target
  looks H days into the future, so using any later row would leak what happened after the cut-off;
- forecast every eligible variant on the cut-off date, with the model and both baselines;
- compare with what really happened H days later.

Scores per group (kind x price band, plus "all"): mean pinball loss over p10/p50/p90 and p10-to-p90 coverage.
A group is GO for a horizon when the model's pinball loss is below both baselines' and its coverage lies in
COVERAGE_OK; a group with fewer than MIN_GROUP_ROWS test rows is TOO-FEW (treated as no-go).
Everything lands in data/models/model_card.json, model_card.md and backtest_predictions.parquet.

usage: python -m ct.model.backtest [--cutoffs 12]
"""
import argparse
import json
from datetime import UTC, datetime

import pandas as pd

from ct.io import write_text_atomic
from ct.model import baselines, train
from ct.model.features import HORIZONS
from ct.model.metrics import coverage, pinball_loss

N_CUTOFFS = 12
COVERAGE_OK = (0.70, 0.90)
MIN_GROUP_ROWS = 200  # fewer test rows than this and a score is too noisy to decide on
PRICE_BANDS = [(5, 20, "$5-20"), (20, 100, "$20-100"), (100, float("inf"), "$100+")]
METHODS = ("model", "no_change", "momentum")


def cutoffs(df: pd.DataFrame, horizon: int, n: int = N_CUTOFFS) -> list[pd.Timestamp]:
    """The last n month starts whose H-day answers are already known in df."""
    last_answerable = df["date"].max() - pd.Timedelta(days=horizon)
    months = pd.date_range(df["date"].min() + pd.offsets.MonthBegin(1), last_answerable, freq="MS")
    return list(months[-n:])


def train_rows_before(df: pd.DataFrame, cutoff: pd.Timestamp, horizon: int) -> pd.DataFrame:
    return df[df["date"] + pd.Timedelta(days=horizon) < cutoff]


def price_band(market: pd.Series) -> pd.Series:
    out = pd.Series("other", index=market.index)
    for lo, hi, name in PRICE_BANDS:
        out[(market >= lo) & (market < hi)] = name
    return out


def run_one(df: pd.DataFrame, cutoff: pd.Timestamp, horizon: int, num_rounds: int = train.NUM_ROUNDS) -> pd.DataFrame:
    """Predictions of all three methods for every eligible variant on one cut-off date."""
    test = df[(df["date"] == cutoff) & df["eligible"] & df[f"target_{horizon}"].notna()]
    if test.empty:
        return pd.DataFrame()
    models = train.fit(train_rows_before(df, cutoff, horizon), horizon, num_rounds=num_rounds)
    preds = {"model": train.predict(models, test), "no_change": baselines.no_change(test, horizon),
             "momentum": baselines.momentum(test, horizon)}
    base = pd.DataFrame({"variant_id": test["variant_id"], "cutoff": cutoff, "horizon": horizon,
                         "kind": test["kind"].fillna("unknown"), "band": price_band(test["market"]),
                         "actual": test[f"target_{horizon}"]})
    parts = [base.assign(method=m, **{c: p[c] for c in ("p10", "p50", "p90")}) for m, p in preds.items()]
    return pd.concat(parts, ignore_index=True)


def score(preds: pd.DataFrame) -> dict:
    """{horizon: {group: {method: {pinball, coverage, n}}}} with groups 'all' and '<kind> <band>'."""
    out: dict = {}
    preds = preds.assign(group=preds["kind"] + " " + preds["band"])
    for h, ph in preds.groupby("horizon"):
        groups = {"all": ph, **dict(tuple(ph.groupby("group")))}
        out[int(h)] = {}
        for g, pg in groups.items():
            out[int(h)][g] = {}
            for m, pm in pg.groupby("method"):
                pin = sum(pinball_loss(pm["actual"], pm[c], q) for c, q in (("p10", .1), ("p50", .5), ("p90", .9))) / 3
                out[int(h)][g][m] = {"pinball": round(pin, 5), "coverage": round(coverage(pm["actual"], pm["p10"],
                                                                                           pm["p90"]), 3),
                                     "n": int(len(pm))}
    return out


def decide(scores: dict) -> dict:
    """{horizon: {group: 'GO' | 'NO-GO' | 'TOO-FEW'}}: GO when the model beats both baselines, coverage is sensible
    and there are enough test rows to trust the scores."""
    out: dict = {}
    for h, groups in scores.items():
        out[h] = {}
        for g, s in groups.items():
            m = s.get("model")
            ok = m is not None and all(m["pinball"] < s[b]["pinball"] for b in ("no_change", "momentum") if b in s)
            ok = ok and COVERAGE_OK[0] <= m["coverage"] <= COVERAGE_OK[1]
            out[h][g] = "TOO-FEW" if m is not None and m["n"] < MIN_GROUP_ROWS else ("GO" if ok else "NO-GO")
    return out


def render_card(card: dict) -> str:
    lines = ["# Model card: price forecast", "",
             f"Backtest run {card['generated_at']} with {card['n_cutoffs']} monthly cut-offs per horizon "
             f"(from {card['cutoffs'][0]} to {card['cutoffs'][-1]}). Pinball loss: lower is better. "
             f"Coverage: share of real prices inside p10-p90, aim {COVERAGE_OK[0]:.0%}-{COVERAGE_OK[1]:.0%}.", ""]
    for h, groups in card["scores"].items():
        lines += [f"## {h}-day horizon", "",
                  "| Group | Rows | Model pinball | No change | Momentum | Model coverage | Decision |",
                  "| --- | --- | --- | --- | --- | --- | --- |"]
        for g, s in sorted(groups.items(), key=lambda kv: (kv[0] != "all", kv[0])):
            m, nc, mo = s.get("model", {}), s.get("no_change", {}), s.get("momentum", {})
            lines.append(f"| {g} | {m.get('n', 0)} | {m.get('pinball', '')} | {nc.get('pinball', '')} | "
                         f"{mo.get('pinball', '')} | {m.get('coverage', '')} | {card['decisions'][h][g]} |")
        lines.append("")
    lines += [f"TOO-FEW: under {MIN_GROUP_ROWS} test rows, too few to trust. A NO-GO or TOO-FEW group shows "
              "\"not enough signal\" instead of a forecast. The free chart and reading still work.", ""]
    return "\n".join(lines)


def run(df: pd.DataFrame, n_cutoffs: int = N_CUTOFFS, num_rounds: int = train.NUM_ROUNDS) -> dict:
    parts, used = [], set()
    for h in HORIZONS:
        for c in cutoffs(df, h, n_cutoffs):
            used.add(c.date().isoformat())
            parts.append(run_one(df, c, h, num_rounds=num_rounds))
    preds = pd.concat([p for p in parts if not p.empty], ignore_index=True)
    scores = score(preds)
    card = {"generated_at": datetime.now(UTC).isoformat(timespec="seconds"), "n_cutoffs": n_cutoffs,
            "cutoffs": sorted(used),
            "features": train.FEATURES, "scores": scores, "decisions": decide(scores)}
    out = train.models_dir()
    out.mkdir(parents=True, exist_ok=True)
    preds.to_parquet(out / "backtest_predictions.parquet", index=False)
    write_text_atomic(out / "model_card.json", json.dumps(card, indent=1))
    write_text_atomic(out / "model_card.md", render_card(card))
    return card


def main() -> None:
    from ct.model.features import build_features
    ap = argparse.ArgumentParser()
    ap.add_argument("--cutoffs", type=int, default=N_CUTOFFS)
    card = run(build_features(), n_cutoffs=ap.parse_args().cutoffs)
    print(json.dumps(card["decisions"], indent=1))


if __name__ == "__main__":
    main()
