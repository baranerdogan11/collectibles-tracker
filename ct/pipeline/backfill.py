"""Backfill bronze prices from TCGCSV's daily archives (one 7z file per day since 2024-02-08).

An archive extracts to <date>/<categoryId>/<groupId>/prices, each file the same JSON the prices endpoint
returns. Only Pokémon (category 3) is kept: bronze_dir(<date>)/<groupId>/prices.json.gz, then `_SUCCESS`
with content "archive". Archives carry prices only; the catalogue comes from the daily fetch.
Missing (404) or corrupt days are logged in data/backfill_gaps.json and the backfill moves on.

usage: python -m ct.pipeline.backfill 2024-02-08 2024-06-30
"""
import argparse
import json
import shutil
import subprocess
import tempfile
from collections.abc import Callable
from dataclasses import asdict, dataclass, field
from datetime import date, timedelta
from pathlib import Path

import requests

from ct import paths
from ct.io import write_json_gz, write_text_atomic
from ct.sources.pokemon.tcgcsv import CATEGORY_ID, USER_AGENT

ARCHIVE_URL = "https://tcgcsv.com/archive/tcgplayer/prices-{date}.ppmd.7z"
FIRST_ARCHIVE = "2024-02-08"


class ArchiveMissing(Exception):
    pass


class ArchiveCorrupt(Exception):
    pass


@dataclass
class BackfillReport:
    days_done: int = 0
    days_skipped_existing: int = 0
    gaps: list[dict] = field(default_factory=list)


def download_archive(day: str, dest: Path) -> Path:
    r = requests.get(ARCHIVE_URL.format(date=day), headers={"User-Agent": USER_AGENT}, timeout=120, stream=True)
    if r.status_code == 404:
        raise ArchiveMissing(day)
    r.raise_for_status()
    out = dest / f"prices-{day}.ppmd.7z"
    with open(out, "wb") as f:
        for chunk in r.iter_content(1 << 20):
            f.write(chunk)
    return out


def run_7z(archive: Path, out_dir: Path) -> Path:
    res = subprocess.run(["7z", "x", "-y", f"-o{out_dir}", str(archive)], capture_output=True, text=True)
    if res.returncode != 0:
        raise ArchiveCorrupt(f"{archive.name}: {res.stderr.strip()[:200]}")
    return out_dir


def extract_category(extracted_root: Path, price_date: str, category_id: int = CATEGORY_ID) -> int:
    cat = Path(extracted_root) / price_date / str(category_id)
    day = paths.bronze_dir(price_date)
    n = 0
    for f in sorted(cat.glob("*/prices")):
        body = json.loads(f.read_text())
        results = body.get("results") if isinstance(body, dict) else body
        if not results:
            continue
        write_json_gz(day / f.parent.name / "prices.json.gz", results)
        n += 1
    if n == 0:
        raise ArchiveCorrupt(f"{price_date}: no category {category_id} prices in archive")
    write_text_atomic(day / "_SUCCESS", "archive")
    return n


def _days(start: str, end: str):
    d, e = date.fromisoformat(start), date.fromisoformat(end)
    while d <= e:
        yield d.isoformat()
        d += timedelta(days=1)


def _record_gaps(gaps: list[dict]) -> None:
    path = paths.data_root() / "backfill_gaps.json"
    known = json.loads(path.read_text()) if path.exists() else []
    by_date = {g["date"]: g for g in known}
    by_date.update({g["date"]: g for g in gaps})
    write_text_atomic(path, json.dumps(sorted(by_date.values(), key=lambda g: g["date"]), indent=1))


def backfill(start: str, end: str, download: Callable = download_archive, extract: Callable = run_7z) -> BackfillReport:
    if start < FIRST_ARCHIVE:
        raise ValueError(f"archives start on {FIRST_ARCHIVE}")
    if end < start:
        raise ValueError("end is before start")
    rep = BackfillReport()
    for day in _days(start, end):
        if (paths.bronze_dir(day) / "_SUCCESS").exists():
            rep.days_skipped_existing += 1
            continue
        work = Path(tempfile.mkdtemp(prefix=f"tcgcsv-{day}-"))
        try:
            archive = download(day, work)
            extract(archive, work / "x")
            extract_category(work / "x", day)
            rep.days_done += 1
        except ArchiveMissing:
            rep.gaps.append({"date": day, "reason": "missing"})
        except ArchiveCorrupt:
            rep.gaps.append({"date": day, "reason": "corrupt"})
        finally:
            shutil.rmtree(work, ignore_errors=True)
    if rep.gaps:
        _record_gaps(rep.gaps)
    return rep


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("start")
    ap.add_argument("end")
    a = ap.parse_args()
    print(json.dumps(asdict(backfill(a.start, a.end))))


if __name__ == "__main__":
    main()
