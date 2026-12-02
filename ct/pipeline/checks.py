"""Raw-feed gate: is a bronze day complete and plausible before anything is built from it?

Failures stop the run: no `_SUCCESS`; a daily day without groups.json.gz; zero price rows; or fewer than 90%
of the previous day's price rows (a partial feed); on two consecutive daily days, fewer than 90% of the previous
day's products (a gutted catalogue would otherwise replace the good one).
Warning: a group that had prices yesterday has none today.
"""
from dataclasses import dataclass, field

from ct import paths
from ct.io import read_json_gz

MIN_ROW_RATIO = 0.90


@dataclass
class GateResult:
    failures: list[str] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)


def _price_counts(price_date: str) -> dict[str, int]:
    day = paths.bronze_dir(price_date)
    return {f.parent.name: len(read_json_gz(f)) for f in day.glob("*/prices.json.gz")}


def _product_count(price_date: str) -> int:
    return sum(len(read_json_gz(f)) for f in paths.bronze_dir(price_date).glob("*/products.json.gz"))


def day_kind(price_date: str) -> str | None:
    marker = paths.bronze_dir(price_date) / "_SUCCESS"
    return marker.read_text().strip() if marker.exists() else None


def check_bronze(price_date: str, previous_date: str | None) -> GateResult:
    res = GateResult()
    day = paths.bronze_dir(price_date)
    kind = day_kind(price_date)
    if kind is None:
        res.failures.append(f"{price_date}: no _SUCCESS marker (fetch incomplete)")
        return res
    if kind == "daily" and not (day / "groups.json.gz").exists():
        res.failures.append(f"{price_date}: groups.json.gz missing")
    counts = _price_counts(price_date)
    total = sum(counts.values())
    if total == 0:
        res.failures.append(f"{price_date}: no price rows")
        return res
    if previous_date and day_kind(previous_date):
        prev = _price_counts(previous_date)
        prev_total = sum(prev.values())
        if prev_total and total < MIN_ROW_RATIO * prev_total:
            res.failures.append(
                f"{price_date}: {total} price rows is below 90% of {previous_date}'s {prev_total}")
        if kind == "daily" and day_kind(previous_date) == "daily":
            n_prod, prev_prod = _product_count(price_date), _product_count(previous_date)
            if prev_prod and n_prod < MIN_ROW_RATIO * prev_prod:
                res.failures.append(
                    f"{price_date}: {n_prod} products is below 90% of {previous_date}'s {prev_prod}")
        for gid in sorted(set(prev) - set(counts), key=int):
            res.warnings.append(f"{price_date}: group {gid} had prices on {previous_date} but no prices today")
    return res
