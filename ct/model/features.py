"""Forecast features: one row per variant per day, each built only from data up to that day.

Steps, in order (build_features runs them all):
1. load_prices           silver price_obs + item/set attributes, for variants that ever reached MIN_PRICE
2. daily_panel           a complete daily calendar per variant; gaps of up to MAX_FILL_DAYS carry the last price
3. momentum_volatility   momentum over 7/30/90 days and 30-day volatility (Baran's piece)
4. add_market_features   price level, listing spread, set age
5. add_set_momentum      how the variant's whole set moved over 30 days
6. add_targets           what the model learns to predict: the log return 30 and 90 days later
7. mark_eligible         at least MIN_HISTORY_DAYS of history and a price of at least MIN_PRICE

Log returns: ln(later / earlier). +10% and -10% moves come out almost symmetric (0.095 and -0.105), and a
$5 card and a $500 box land on the same scale.
"""
import duckdb
import numpy as np
import pandas as pd

from ct import paths

HORIZONS = (30, 90)
MOMENTUM_WINDOWS = (7, 30, 90)
VOL_WINDOW = 30
MAX_FILL_DAYS = 7
MIN_HISTORY_DAYS = 120
MIN_PRICE = 5.0
SET_MOMENTUM_WINDOW = 30


def load_prices() -> pd.DataFrame:
    """Daily market, low and high per variant, with kind, rarity, set and release date.

    Variants that never reached MIN_PRICE are left out: they can never be eligible and they are most of the rows.
    Orphans (items no longer in the catalogue) keep their prices; their attributes are null.
    """
    s = paths.silver_dir()
    con = duckdb.connect()
    df = con.execute(f"""
        with p as (select variant_id, item_id, cast(date as date) date, market, low, high
                   from read_parquet('{(s / "price_obs/*/*.parquet").as_posix()}')),
             keep as (select variant_id from p group by 1 having max(market) >= {MIN_PRICE})
        select p.*, i.kind, i.rarity, i.set_id, cast(nullif(st.release_date, '') as date) release_date
        from p join keep using (variant_id)
        left join read_parquet('{(s / "items.parquet").as_posix()}') i using (item_id)
        left join read_parquet('{(s / "sets.parquet").as_posix()}') st using (set_id)
        order by variant_id, date""").df()
    df["date"] = pd.to_datetime(df["date"])
    df["release_date"] = pd.to_datetime(df["release_date"])
    return df


def daily_panel(prices: pd.DataFrame) -> pd.DataFrame:
    """One row per variant per calendar day, from its first to its last price.

    A missing day takes the previous day's prices, for at most MAX_FILL_DAYS days in a row; longer gaps stay empty
    and those days are dropped. After this, "N rows back" means "N days back" wherever the series is unbroken.
    Static columns (item_id, kind, rarity, set_id, release_date) are copied onto every day.
    """
    p = prices.sort_values(["variant_id", "date"])
    span = p.groupby("variant_id")["date"].agg(["min", "max"])
    days = (span["max"] - span["min"]).dt.days + 1
    idx = pd.DataFrame({
        "variant_id": np.repeat(span.index.to_numpy(), days.to_numpy()),
        "date": np.concatenate([pd.date_range(a, b, freq="D").to_numpy() for a, b in zip(span["min"], span["max"],
                                                                                         strict=True)]),
    })
    out = idx.merge(p, on=["variant_id", "date"], how="left")
    moving = [c for c in ("market", "low", "high") if c in out]
    out[moving] = out.groupby("variant_id")[moving].ffill(limit=MAX_FILL_DAYS)
    static = [c for c in ("item_id", "kind", "rarity", "set_id", "release_date") if c in out]
    out[static] = out.groupby("variant_id")[static].ffill().astype(out[static].dtypes.to_dict())
    return out.dropna(subset=["market"]).reset_index(drop=True)


def momentum_volatility(panel: pd.DataFrame) -> pd.DataFrame:
    """BARAN'S PIECE: add momentum and volatility columns. See docs/learning/your-piece-momentum-volatility.md.

    Input: a DataFrame with at least `variant_id`, `date` and `market`, one row per variant per day, sorted by
    variant_id then date (daily_panel guarantees this).

    Return a copy of it with four new columns, each computed within one variant only (never mixing two variants):
    - mom_7, mom_30, mom_90: ln(market today / market N rows earlier), for N = 7, 30, 90.
      NaN when the variant has fewer than N earlier rows.
    - vol_30: the standard deviation (pandas default, ddof=1) of the last 30 daily log returns, where a daily log
      return is ln(market today / market the row before). NaN until 30 daily returns exist (row 31 of a variant).

    Do not change any existing column or the row order.
    """
    out = panel.copy()
    log_price = np.log(out["market"].where(out["market"] > 0))
    by_variant = log_price.groupby(out["variant_id"])
    for n in MOMENTUM_WINDOWS:
        out[f"mom_{n}"] = log_price - by_variant.shift(n)
    daily_return = log_price - by_variant.shift(1)
    out[f"vol_{VOL_WINDOW}"] = (daily_return.groupby(out["variant_id"]).rolling(VOL_WINDOW).std()
                                .reset_index(level=0, drop=True))
    return out


def add_market_features(panel: pd.DataFrame) -> pd.DataFrame:
    """log_price, spread (listing low-to-high gap as a share of market) and set_age_days."""
    out = panel.copy()
    out["log_price"] = np.log(out["market"].where(out["market"] > 0))
    out["spread"] = (out["high"] - out["low"]) / out["market"].where(out["market"] > 0)
    out["set_age_days"] = (out["date"] - out["release_date"]).dt.days
    return out


def add_set_momentum(panel: pd.DataFrame) -> pd.DataFrame:
    """set_mom_30: the median mom_30 of every variant in the same set on the same day (needs mom_30)."""
    out = panel.copy()
    out["set_mom_30"] = out.groupby(["set_id", "date"])["mom_30"].transform("median")
    return out


def add_targets(panel: pd.DataFrame) -> pd.DataFrame:
    """target_30, target_90: ln(market H rows later / market today), within the variant. NaN near the end.

    Rows are days only where the series is unbroken, so a target whose window crosses a long gap is dropped:
    the row H rows later must be exactly H days later.
    """
    out = panel.copy()
    g = out.groupby("variant_id")
    for h in HORIZONS:
        later = g["market"].shift(-h)
        exact = (g["date"].shift(-h) - out["date"]).dt.days == h
        out[f"target_{h}"] = np.log(later / out["market"]).where(exact)
    return out


def mark_eligible(panel: pd.DataFrame) -> pd.DataFrame:
    """eligible: the variant has at least MIN_HISTORY_DAYS of history up to this day, and market >= MIN_PRICE."""
    out = panel.copy()
    history = out.groupby("variant_id").cumcount() + 1
    out["eligible"] = (history >= MIN_HISTORY_DAYS) & (out["market"] >= MIN_PRICE)
    return out


def build_features(prices: pd.DataFrame | None = None) -> pd.DataFrame:
    df = daily_panel(load_prices() if prices is None else prices)
    df = momentum_volatility(df)
    df = add_market_features(df)
    df = add_set_momentum(df)
    df = add_targets(df)
    return mark_eligible(df)
