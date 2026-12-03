"""Backfill bronze prices from TCGCSV's daily archives (one 7z file per day since 2024-02-08).

An archive extracts to <date>/<categoryId>/<groupId>/prices, each file the same JSON the prices endpoint
returns. Only Pokémon (category 3) is kept: bronze_dir(<date>)/<groupId>/prices.json.gz, then `_SUCCESS`
with content "archive". Archives carry prices only; the catalogue comes from the daily fetch.
Missing (404), corrupt, unreadable or failed (network) days are logged in data/backfill_gaps.json after each
day and the backfill moves on. The command exits 1 when more than 10% of the attempted days became gaps, so a
wrong archive-layout assumption can't end green.

usage: python -m ct.pipeline.backfill 2024-02-08 2024-06-30
"""
import argparse
import json
import shutil
import subprocess
import sys
import tempfile
import time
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
DOWNLOAD_ATTEMPTS = 3
RATE_LIMIT_RETRIES = 6  # 429s are retried separately, waiting Retry-After each time
RATE_LIMIT_WAIT_S = 60.0
RATE_LIMIT_MAX_WAIT_S = 600.0
ARCHIVE_PAUSE_S = 2.0  # pause between archive downloads, to stay under tcgcsv.com rate limits
MAX_GAP_SHARE = 0.10


class ArchiveMissing(Exception):
    pass


class ArchiveCorrupt(Exception):
    pass


class NoCategoryFiles(Exception):
    pass


@dataclass
class BackfillReport:
    days_done: int = 0
    days_skipped_existing: int = 0
    gaps: list[dict] = field(default_factory=list)


def download_archive(day: str, dest: Path, backoff_s: float = 5.0) -> Path:
    """Download one day's archive, retrying transient failures; raises ArchiveMissing on 404."""
    out = dest / f"prices-{day}.ppmd.7z"
    attempt = rate_limited = 0
    while True:
        try:
            r = requests.get(ARCHIVE_URL.format(date=day), headers={"User-Agent": USER_AGENT}, timeout=120,
                             stream=True)
            if r.status_code == 404:
                raise ArchiveMissing(day)
            if r.status_code == 429 and rate_limited < RATE_LIMIT_RETRIES:
                rate_limited += 1
                time.sleep(_retry_after(r.headers.get("Retry-After")))
                continue
            r.raise_for_status()
            with open(out, "wb") as f:
                for chunk in r.iter_content(1 << 20):
                    f.write(chunk)
            return out
        except requests.RequestException:
            attempt += 1
            if attempt >= DOWNLOAD_ATTEMPTS:
                raise
            time.sleep(backoff_s * attempt)


def _retry_after(value: str | None) -> float:
    try:
        return min(max(float(value), 1.0), RATE_LIMIT_MAX_WAIT_S)
    except (TypeError, ValueError):
        return RATE_LIMIT_WAIT_S


def run_7z(archive: Path, out_dir: Path) -> Path:
    res = subprocess.run(["7z", "x", "-y", f"-o{out_dir}", str(archive)], capture_output=True, text=True)
    if res.returncode != 0:
        raise ArchiveCorrupt(f"{archive.name}: {res.stderr.strip()[:200]}")
    return out_dir


def extract_category(extracted_root: Path, price_date: str, category_id: int = CATEGORY_ID) -> int:
    """Copy one category's price files to bronze. Accepts <root>/<date>/<cat>/<gid>/prices or, without the date
    folder, <root>/<cat>/<gid>/prices (also `prices.json`)."""
    root = Path(extracted_root)
    base = root / price_date if (root / price_date).is_dir() else root
    files = sorted(base.glob(f"{category_id}/*/prices")) + sorted(base.glob(f"{category_id}/*/prices.json"))
    if not files:
        raise NoCategoryFiles(f"{price_date}: no category {category_id} price files under {base}")
    day = paths.bronze_dir(price_date)
    parsed = []
    for f in files:
        try:
            body = json.loads(f.read_bytes())
        except (ValueError, UnicodeDecodeError) as e:
            raise ArchiveCorrupt(f"{f}: {e}") from e
        results = body.get("results") if isinstance(body, dict) else body
        if results:
            parsed.append((f.parent.name, results))
    if not parsed:
        raise ArchiveCorrupt(f"{price_date}: category {category_id} price files are all empty")
    for gid, results in parsed:
        write_json_gz(day / gid / "prices.json.gz", results)
    n = len(parsed)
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


def backfill(start: str, end: str, download: Callable = download_archive, extract: Callable = run_7z,
             force: bool = False) -> BackfillReport:
    """force=True re-downloads days that already have _SUCCESS (repairs days whose upload was cut short)."""
    if start < FIRST_ARCHIVE:
        raise ValueError(f"archives start on {FIRST_ARCHIVE}")
    if end < start:
        raise ValueError("end is before start")
    rep = BackfillReport()
    downloaded = 0
    for day in _days(start, end):
        if not force and (paths.bronze_dir(day) / "_SUCCESS").exists():
            rep.days_skipped_existing += 1
            continue
        if downloaded:
            time.sleep(ARCHIVE_PAUSE_S)
        downloaded += 1
        work = Path(tempfile.mkdtemp(prefix=f"tcgcsv-{day}-"))
        try:
            archive = download(day, work)
            extract(archive, work / "x")
            extract_category(work / "x", day)
            rep.days_done += 1
        except ArchiveMissing as e:
            _gap(rep, day, "missing", e)
        except ArchiveCorrupt as e:
            _gap(rep, day, "corrupt", e)
        except NoCategoryFiles as e:
            _gap(rep, day, "no_category_files", e)
        except (requests.RequestException, OSError) as e:
            _gap(rep, day, "error", e)
        finally:
            shutil.rmtree(work, ignore_errors=True)
    return rep


def _gap(rep: BackfillReport, day: str, reason: str, exc: BaseException | None = None) -> None:
    print(f"gap {day} {reason}: {type(exc).__name__ if exc else ''} {str(exc)[:300] if exc else ''}",
          file=sys.stderr, flush=True)
    gap = {"date": day, "reason": reason}
    rep.gaps.append(gap)
    _record_gaps([gap])  # written per day, so a crash later never loses earlier gaps


def exit_code(rep) -> int:
    attempted = rep.days_done + len(rep.gaps)
    return 1 if attempted and len(rep.gaps) > MAX_GAP_SHARE * attempted else 0


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("start")
    ap.add_argument("end")
    ap.add_argument("--force", action="store_true", help="re-download days that already have _SUCCESS")
    a = ap.parse_args()
    rep = backfill(a.start, a.end, force=a.force)
    print(json.dumps(asdict(rep)))
    sys.exit(exit_code(rep))


if __name__ == "__main__":
    main()
