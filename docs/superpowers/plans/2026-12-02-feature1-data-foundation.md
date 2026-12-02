# Feature 1: Repo skeleton + Pokémon data foundation, Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A daily, gated pipeline that pulls every Pokémon card and sealed-product price from TCGCSV, backfills history from 2024-02-08, and keeps a clean Parquet warehouse (bronze → silver) that later features (forecasting, API) read.

**Architecture:** Player-Lab-style batch pipeline. Python modules write to a local `data/` tree; the GitHub Actions workflow syncs `data/` from and to Cloudflare R2 around each run, so code never talks to R2 directly and every test runs on the local filesystem. DuckDB builds silver Parquet from bronze JSON; SQL assertions and a drift check gate each run and write `status.json`.

**Tech Stack:** Python 3.12, requests, duckdb, pyarrow, pytest, responses, ruff; 7-Zip CLI (`7z`) for archives; GitHub Actions; AWS CLI against R2's S3 endpoint.

**Spec:** `docs/design/2026-12-02-collectibles-tracker-design.md` (§6.1) and `docs/adr/ADR-001-architecture.md`

## Global Constraints

- Python 3.12; all dependencies pinned in `requirements.txt` / `requirements-dev.txt`.
- TCGCSV base URL `https://tcgcsv.com/tcgplayer`; Pokémon is `categoryId 3`.
- Every request sends `User-Agent: collectibles-tracker/0.1 (+https://github.com/baranerdogan11/collectibles-tracker)` and sleeps 0.25 s between requests (TCGCSV FAQ).
- Archive URL `https://tcgcsv.com/archive/tcgplayer/prices-YYYY-MM-DD.ppmd.7z`; first available date **2024-02-08**; extracted layout `YYYY-MM-DD/3/<groupId>/prices`.
- Product classification: has an `extendedData` entry named `Number` → `single`; name starts with `Code Card` → excluded (digital codes); otherwise `sealed`.
- IDs: `item_id = "pokemon:tcgp:<productId>"`, `variant_id = "pokemon:tcgp:<productId>:<subtype_slug>"` where `subtype_slug` is `subTypeName` lower-cased with non-alphanumerics replaced by `-` (e.g. `reverse-holofoil`).
- Missing prices stay `NULL`, never 0. Currency is `USD`, source is `tcgcsv`.
- Data root is `data/` (git-ignored), overridable with env `CT_DATA_DIR`. No secrets in the repo; R2 credentials only as GitHub Actions secrets.
- A run is identified by its **price date**: the UTC date in TCGCSV's `last-updated.txt`.

## Review Focus

1. A group returning `success: false`, an empty `results`, or HTTP 404 (new presale sets): skip that group with a warning in the run report, don't crash. Tested in Task 2.
2. Running the daily job twice for the same price date: the second run is a no-op, with no duplicate `price_obs` rows. Tested in Tasks 4 and 7.
3. `marketPrice: null` with other prices present: stored as NULL and excluded from drift maths, not treated as a 100% drop. Tested in Tasks 3 and 9.
4. One product with several subtypes (Normal, Holofoil, Reverse Holofoil): distinct variants, each with its own history. Tested in Task 3.
5. A backfill day whose archive is missing (HTTP 404) or corrupt: recorded in `backfill_gaps.json`, and the backfill continues. Tested in Task 5.

## File Structure

```
collectibles-tracker/
  README.md  pyproject.toml  ruff.toml  requirements.txt  requirements-dev.txt  .gitignore  .python-version
  docs/adr/ADR-001-architecture.md   docs/design/2026-12-02-collectibles-tracker-design.md   docs/SCHEMA.md
  ct/__init__.py
  ct/paths.py                    data-root resolution and path helpers
  ct/sources/pokemon/tcgcsv.py   HTTP client (groups, products, prices, last_updated)
  ct/sources/pokemon/normalize.py  TCGCSV JSON → canonical item / variant / price_obs rows
  ct/pipeline/fetch.py           daily fetch → bronze
  ct/pipeline/backfill.py        archive download/extract → bronze prices
  ct/pipeline/checks.py          raw-feed gate on bronze
  ct/pipeline/warehouse.py       bronze → silver Parquet
  ct/pipeline/assertions.py      SQL invariants over silver
  ct/pipeline/drift.py           day-over-day price drift guard
  ct/pipeline/run.py             daily orchestration + status.json
  tests/fixtures/tcgcsv/         groups.json, products_23237.json, prices_23237.json, archive/2024-02-08/3/23237/prices
  tests/test_*.py
  .github/workflows/test.yml  update.yml  backfill.yml
```

---

### Task 1: Repo skeleton and CI

**Files:**
- Create: `pyproject.toml`, `ruff.toml`, `requirements.txt`, `requirements-dev.txt`, `.gitignore` (includes `data/`, `.venv/`), `.python-version` (`3.12`), `README.md`, `docs/…` (copy ADR and design), `ct/__init__.py`, `ct/paths.py`, `.github/workflows/test.yml`
- Test: `tests/test_paths.py`

**Interfaces:**
- Produces: `ct.paths.data_root() -> pathlib.Path` (env `CT_DATA_DIR`, else `<repo>/data`); `ct.paths.bronze_dir(price_date: str) -> Path` = `data_root()/bronze/pokemon/tcgcsv/<price_date>`; `ct.paths.silver_dir() -> Path` = `data_root()/silver`; `ct.paths.status_path() -> Path` = `data_root()/status.json`.

- [ ] **Step 1: Write failing tests**: `test_data_root_env_override` (monkeypatch `CT_DATA_DIR=/tmp/x` → `Path("/tmp/x")`), `test_bronze_dir_layout` (`bronze_dir("2026-12-01")` ends with `bronze/pokemon/tcgcsv/2026-12-01`).
- [ ] **Step 2: Run** `pytest tests/test_paths.py -v`. Expected: FAIL (module missing).
- [ ] **Step 3: Implement `ct/paths.py`** plus the config files. `test.yml`: on PR and push to main, set up Python 3.12, `pip install -r requirements.txt -r requirements-dev.txt`, `ruff check .`, `pytest -q`.
- [ ] **Step 4: Run** `ruff check . && pytest -q`. Expected: PASS.
- [ ] **Step 5: Commit** `chore: repo skeleton, CI, docs`.

### Task 2: TCGCSV client

**Files:** Create `ct/sources/pokemon/tcgcsv.py`, `tests/fixtures/tcgcsv/*.json`; Test `tests/test_tcgcsv.py`

**Interfaces:**
- Produces: `class TcgcsvClient(base_url: str = BASE_URL, sleep_s: float = 0.25, session: requests.Session | None = None)` with:
  - `last_updated() -> str` returns the price date `YYYY-MM-DD` parsed from `https://tcgcsv.com/last-updated.txt` (ISO timestamp → UTC date).
  - `groups() -> list[dict]` (results of `/3/groups`).
  - `products(group_id: int) -> list[dict] | None` and `prices(group_id: int) -> list[dict] | None`. `None` means skip: HTTP 404, `success: false`, or empty results.
  - Retries: 3 attempts with backoff on 5xx and connection errors, then raise `TcgcsvError`.

- [ ] **Step 1: Write failing tests** with `responses`: `test_groups_returns_results` (fixture `groups.json` → 2 groups, first `groupId` 23237); `test_products_404_returns_none`; `test_prices_success_false_returns_none`; `test_retry_then_success` (two 503s then 200 → results); `test_retry_exhausted_raises`; `test_user_agent_header_sent` (asserts the exact UA from Global Constraints); `test_last_updated_parses_date` (body `2026-12-01T20:05:31Z` → `"2026-12-01"`). Construct the client with `sleep_s=0` in tests.
- [ ] **Step 2: Run** `pytest tests/test_tcgcsv.py -v`. Expected: FAIL.
- [ ] **Step 3: Implement** the client per the interface.
- [ ] **Step 4: Run** the tests. Expected: PASS.
- [ ] **Step 5: Commit** `feat: TCGCSV client with retries and skip semantics`.

### Task 3: Normalizer (canonical rows)

**Files:** Create `ct/sources/pokemon/normalize.py`; Test `tests/test_normalize.py`

**Interfaces:**
- Produces:
  - `classify_kind(product: dict) -> str | None` returns `"single"`, `"sealed"` or `None` (excluded).
  - `to_sets(groups: list[dict]) -> list[dict]`: keys `set_id` (`"pokemon:tcgp:<groupId>"`), `name`, `code` (abbreviation), `release_date` (`publishedOn[:10]`), `is_supplemental`.
  - `to_items(products: list[dict]) -> list[dict]`: keys `item_id, category="pokemon", kind, set_id, name, number, rarity, image_url, url, source="tcgcsv", source_item_id`. Excluded products are dropped. `number` and `rarity` come from `extendedData` and are `None` for sealed.
  - `to_price_obs(prices: list[dict], price_date: str) -> list[dict]`: keys `variant_id, item_id, variant` (raw `subTypeName`), `date, source, currency, market, low, mid, high, direct_low`.
  - `subtype_slug(name: str) -> str`.

- [ ] **Step 1: Write failing tests** using the fixtures: `test_classify_single` (Charizard ex 006/165 → `"single"`); `test_classify_sealed` (501999 → `"sealed"`); `test_classify_code_card_excluded` (`{"name": "Code Card - 151 Booster Pack", "extendedData": []}` → `None`); `test_items_card_fields` (Charizard: `number == "006/165"`, `rarity == "Double Rare"`, `set_id == "pokemon:tcgp:23237"`); `test_two_subtypes_two_variants` (prices for one productId with `Normal` and `Reverse Holofoil` → two rows, variant_ids end `:normal` and `:reverse-holofoil`); `test_null_market_stays_none` (`marketPrice: None` → `market is None`, `low` kept); `test_subtype_slug` (`"1st Edition Holofoil"` → `"1st-edition-holofoil"`).
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit** `feat: normalize TCGCSV to canonical item/variant/price rows`.

### Task 4: Daily fetch → bronze

**Files:** Create `ct/pipeline/fetch.py`; Test `tests/test_fetch.py`

**Interfaces:**
- Consumes: `TcgcsvClient`, `ct.paths.bronze_dir`.
- Produces: `fetch_day(client: TcgcsvClient, force: bool = False) -> FetchReport`. `FetchReport` is a dataclass with `price_date: str, groups: int, products: int, prices: int, skipped_groups: list[int], already_done: bool`. It writes `bronze_dir(d)/groups.json.gz`, `bronze_dir(d)/<gid>/products.json.gz`, `bronze_dir(d)/<gid>/prices.json.gz` (gzip JSON of the raw `results`), then `bronze_dir(d)/_SUCCESS` last. If `_SUCCESS` exists and `force` is false, it returns `already_done=True` without network calls. CLI: `python -m ct.pipeline.fetch [--force]`.

- [ ] **Step 1: Write failing tests** with a fake client object: `test_writes_bronze_files` (2 groups → expected files exist, `_SUCCESS` present); `test_second_run_is_noop` (second call → `already_done is True`, client methods not called); `test_skipped_group_reported` (`prices()` returns None for one group → in `skipped_groups`, others written); `test_partial_run_has_no_success_marker` (client raises mid-way → no `_SUCCESS`).
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.** Write files to a temp name and rename, so a crash never leaves half a file.
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit** `feat: daily fetch to bronze with success marker`.

### Task 5: Archive backfill → bronze prices

**Files:** Create `ct/pipeline/backfill.py`, `tests/fixtures/tcgcsv/archive/2024-02-08/3/23237/prices`; Test `tests/test_backfill.py`; Create `.github/workflows/backfill.yml` (manual dispatch, inputs `start`, `end`; installs `p7zip-full`; R2 sync like Task 10).

**Interfaces:**
- Produces:
  - `extract_category(extracted_root: Path, price_date: str, category_id: int = 3) -> int`: copies `extracted_root/<date>/3/<gid>/prices` (a JSON file with `results`) to `bronze_dir(date)/<gid>/prices.json.gz`, writes `_SUCCESS` with marker content `archive`, and returns the group count.
  - `backfill(start: str, end: str, download=download_archive, extract=run_7z) -> BackfillReport` with `days_done, days_skipped_existing, gaps: list[{"date", "reason"}]`. Days with `_SUCCESS` are skipped. Gaps are appended to `data_root()/backfill_gaps.json`.
  - `download_archive(date: str, dest: Path) -> Path` (404 raises `ArchiveMissing`) and `run_7z(archive: Path, out_dir: Path) -> Path` (subprocess `7z x -y -o<out_dir> <archive>`; non-zero exit raises `ArchiveCorrupt`).
- Note: archives hold prices only. Catalogue rows (items, sets) come from the current daily fetch. Historical prices for products no longer in the catalogue are handled in Task 7.

- [ ] **Step 1: Write failing tests**: `test_extract_category_copies_prices` (fixture tree → `bronze_dir("2024-02-08")/23237/prices.json.gz` exists and its results equal the fixture's); `test_backfill_skips_existing_days`; `test_missing_archive_recorded_as_gap` (fake `download` raises `ArchiveMissing` for one date → that date in `gaps` with reason `missing`, the other dates done); `test_corrupt_archive_recorded_as_gap` (fake `extract` raises `ArchiveCorrupt` → reason `corrupt`); `test_dates_before_2024_02_08_rejected` (`backfill("2024-01-01", …)` raises `ValueError`).
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.** Delete each downloaded archive and extracted tree after copying (runner disk is limited).
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit** `feat: TCGCSV archive backfill with gap log`.

### Task 6: Raw-feed gate

**Files:** Create `ct/pipeline/checks.py`; Test `tests/test_checks.py`

**Interfaces:**
- Produces: `check_bronze(price_date: str, previous_date: str | None) -> GateResult` with `failures: list[str], warnings: list[str]`. Rules:
  - Failure: no `_SUCCESS`; `groups.json.gz` missing on a daily (non-archive) day; zero price rows overall.
  - Failure: total price rows < 90% of `previous_date`'s.
  - Warning: any group present yesterday has no prices today.

- [ ] **Step 1: Write failing tests**: `test_passes_on_normal_day`; `test_fails_without_success_marker`; `test_fails_on_big_row_drop` (100 rows yesterday, 80 today → failure mentions `90%`); `test_warns_on_missing_group`; `test_archive_day_does_not_require_groups`.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit** `feat: raw-feed gate`.

### Task 7: Silver warehouse

**Files:** Create `ct/pipeline/warehouse.py`, `docs/SCHEMA.md`; Test `tests/test_warehouse.py`

**Interfaces:**
- Consumes: `normalize.to_sets / to_items / to_price_obs`, bronze layout.
- Produces: `build_silver(dates: list[str]) -> SilverReport` with `price_rows: int, orphan_rows: int`. It writes:
  - `silver/sets.parquet` and `silver/items.parquet`: rebuilt from the **latest** daily bronze day that has `groups.json.gz`.
  - `silver/variants.parquet`: distinct `(variant_id, item_id, variant)` across all of `price_obs`.
  - `silver/price_obs/month=YYYY-MM/data.parquet`: rebuilt for each month touched by `dates`, from **all** bronze days in that month, deduplicated on `(variant_id, date)` keeping the latest file. That makes reruns idempotent.
  - **Orphans:** price rows whose `item_id` isn't in `items` are kept in `price_obs` (history is valuable) and counted in `orphan_rows`. Task 8 warns when they exceed 2% of a day.
- `docs/SCHEMA.md`: one table per Parquet file (grain, key, columns), in the Player Lab SCHEMA style.

- [ ] **Step 1: Write failing tests** with a fixture bronze tree built in `tmp_path`: `test_items_and_sets_written` (6 fixture products → 6 items; Code Card excluded when added); `test_price_obs_partitioned_by_month`; `test_rerun_same_day_no_duplicates` (build twice → same row count); `test_orphan_rows_counted` (a price row for an unknown productId → `orphan_rows == 1`, row present in `price_obs`); `test_variants_distinct`.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement** with DuckDB (`read_json_auto` over gz files, `COPY … TO … (FORMAT parquet)`).
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit** `feat: silver warehouse (sets, items, variants, price_obs)`.

### Task 8: SQL assertions

**Files:** Create `ct/pipeline/assertions.py`; Test `tests/test_assertions.py`

**Interfaces:**
- Produces: `run_assertions(price_date: str) -> AssertionResult` with `failures: list[str], warnings: list[str], checks_run: int`. Each check is a named SQL query that returns offending rows, defined as a list of `(name, severity, sql)`:
  - fail: `items_pk_unique`, `sets_pk_unique`, `variants_pk_unique`, `price_obs_pk_unique` on `(variant_id, date)`
  - fail: `items_set_exists` (every `items.set_id` is in `sets`)
  - fail: `prices_non_negative` (any of market, low, mid, high < 0)
  - fail: `today_has_prices` (rows for `price_date` > 0)
  - warn: `low_le_market_le_high` (when all three are non-null)
  - warn: `orphans_today_le_2pct`

- [ ] **Step 1: Write failing tests**: one passing silver fixture (`failures == []`, `checks_run == 9`); then one test per failure check, each injecting a single bad row (duplicate key, negative price, unknown set) and asserting the check name appears in `failures`; `test_low_gt_market_is_warning_only`.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit** `feat: warehouse SQL assertions`.

### Task 9: Drift guard

**Files:** Create `ct/pipeline/drift.py`; Test `tests/test_drift.py`

**Interfaces:**
- Produces: `check_drift(price_date: str, previous_date: str) -> DriftResult` with `share_big_moves: float, threshold: float, failed: bool`.
  - Population: variants with non-null `market` on both days and previous market ≥ $1.
  - Big move: `abs(ln(market_today / market_prev)) > ln(2)`, meaning the price doubled or halved.
  - Threshold: `max(0.05, 3 × p99 of the daily share over the trailing 90 days in silver)`. With fewer than 30 trailing days, use 0.05.
  - `failed = share_big_moves > threshold`. The result goes into `status.json`.

- [ ] **Step 1: Write failing tests**: `test_normal_day_passes` (1% big moves → not failed); `test_glitch_day_fails` (40% of variants halve → failed); `test_null_market_excluded` (nulls on either day aren't counted in the population); `test_sub_dollar_excluded`; `test_short_history_uses_floor` (threshold == 0.05).
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement** with DuckDB over `silver/price_obs`.
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit** `feat: day-over-day drift guard`.

### Task 10: Daily orchestration and workflow

**Files:** Create `ct/pipeline/run.py`, `.github/workflows/update.yml`; Test `tests/test_run.py`

**Interfaces:**
- Consumes: `fetch_day`, `check_bronze`, `build_silver`, `run_assertions`, `check_drift`.
- Produces: `run_daily(client) -> dict` (the status dict) and CLI `python -m ct.pipeline.run`. The order is fetch → gate → silver → assertions → drift. The first failing stage stops the run. It always writes `status.json` with `{"price_date", "ok", "stage_failed", "failures", "warnings", "counts", "finished_at"}` and exits 1 when not ok. On `already_done` it exits 0 with `ok: true, "noop": true`.
- `update.yml`:
  - `schedule` cron slots `45 20 * * *`, `30 21 * * *`, `30 22 * * *` (UTC) plus `workflow_dispatch`.
  - Steps: checkout, Python 3.12, install, `aws s3 sync s3://$R2_BUCKET/data data/ --endpoint-url $R2_ENDPOINT` (pull), `python -m ct.pipeline.run`, then sync `data/` back to R2 **only if the run succeeded or was a noop**. Always upload `status.json` as an artifact.
  - Secrets: `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_ENDPOINT`, `R2_BUCKET`.
  - After two consecutive failed runs (read the previous `status.json` from R2), open a GitHub issue "Data updates are failing" with `gh issue create`. The next successful run closes it.

- [ ] **Step 1: Write failing tests** with all stages stubbed: `test_happy_path_status_ok`; `test_gate_failure_stops_before_silver` (silver stub not called, `stage_failed == "gate"`); `test_noop_when_already_done`; `test_status_written_on_exception` (the silver stub raises → `status.json` has `ok: false`, `stage_failed: "silver"`).
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement** `run.py` and the workflow.
- [ ] **Step 4: Run** `ruff check . && pytest -q`. Expected: all PASS.
- [ ] **Step 5: Commit** `feat: daily pipeline orchestration and scheduled workflow`.

### Task 11: First real run (manual, needs R2 secrets)

- [ ] Baran: create an R2 bucket and API token, then add the 4 secrets in the GitHub repo settings.
- [ ] Dispatch `backfill.yml` for `2024-02-08` → yesterday (in chunks of about 120 days if the runner needs it), then dispatch `update.yml`.
- [ ] Verify: `status.json` `ok: true`; the assertions pass on the real data; record the real counts (sets, items singles/sealed, variants, price rows, gaps) in `docs/SCHEMA.md` and the README.
