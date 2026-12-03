# Your piece: momentum and volatility

You write the body of `momentum_volatility` in `ct/model/features.py`. It adds the first four clues the
forecast model learns from. Roughly 10 to 20 lines of pandas.

## What it must do

The input is a table with one row per variant per day, already sorted by `variant_id` then `date`:

| variant_id | date | market |
| --- | --- | --- |
| a | 2026-01-01 | 10.00 |
| a | 2026-01-02 | 11.00 |
| a | ... | ... |
| b | 2026-01-01 | 500.00 |

Return a copy with four new columns:

- `mom_7`, `mom_30`, `mom_90`: how much the price moved over the last 7, 30 and 90 rows, as a log return:
  `ln(market today / market N rows earlier)`. Empty (NaN) when there aren't N earlier rows.
- `vol_30`: how jumpy the price has been. First work out each day's log return,
  `ln(market today / market the row before)`. Then take the standard deviation of the last 30 of them.
  Empty until 30 daily returns exist.

The golden rule: **never mix two variants**. Row 1 of variant `b` must not look back into variant `a`.

## How to know you're done

```bash
pytest tests/test_momentum_volatility.py -v
```

While the function still raises `NotImplementedError`, the 7 tests show as *skipped*. When you start, they
run. You're done when all 7 pass. Then run plain `pytest` to check nothing else broke, and `ruff check .`
for style.

## Hints (open one at a time, only when stuck)

<details><summary>Hint 1: the tools</summary>

You need four pandas and numpy tools: `df.copy()`, `np.log(...)`, `.groupby("variant_id")`, and on a
grouped column `.shift(n)` and `.rolling(30).std()`. Read the pandas docs page for `shift` first.
</details>

<details><summary>Hint 2: looking back N rows</summary>

`df.groupby("variant_id")["market"].shift(7)` gives, on every row, the market price 7 rows earlier in the
same variant, and NaN for a variant's first 7 rows. Divide today's price by it and take `np.log`.
</details>

<details><summary>Hint 3: the log trick</summary>

`ln(a / b) = ln(a) - ln(b)`. So you can compute `log_price = np.log(df["market"])` once, then
every momentum is `log_price - log_price shifted by N within the variant`. The daily return is the same with N = 1.
</details>

<details><summary>Hint 4: rolling within a variant</summary>

`returns.groupby(df["variant_id"]).rolling(30).std()` works, but its result has an extra index level (the
variant). Add `.reset_index(level=0, drop=True)` so it lines up with your rows again.
</details>

## Why these clues matter

Momentum says whether a price is trending. Volatility says how much to trust that trend, and it sets the
width of the simple guesses' ranges in `ct/model/baselines.py`. Read that file after you finish: you will
see `vol_30` and `mom_30` used directly.
