# Your piece: the movers query

You write `api/queries/movers.sql`, the SQL behind "today's biggest movers". The API (`GET /movers` in
`api/app.py`) runs your file and splits the rows into risers and fallers. About 15 to 25 lines.

## The table you read

`variants`: one row per printing priced in the last 30 days.

| column | meaning |
| --- | --- |
| `variant_id`, `item_id`, `variant` | the printing, its card or product, and its name (Holofoil…) |
| `market` | today's market price in USD |
| `market_7d_ago`, `market_30d_ago` | the price exactly 7 or 30 days earlier, **null** when that day had no price |

Join `items` (for `name`, `kind`, `image_url`) and `sets` (for the set's `name`) as needed.

## What it must do

Inputs arrive as `%(window)s` (7 or 30), `%(kind)s` (`'single'`, `'sealed'` or null) and `%(limit)s`.

1. Use `market_7d_ago` when the window is 7, `market_30d_ago` when it is 30. That's the **start price**.
2. Keep only variants that:
   - are worth at least $5 today;
   - have a start price;
   - match the kind, or any kind when it is null.
3. `change = market / start_price - 1` (0.25 means up 25 percent).
4. Risers: change above 0, biggest first. Fallers: change below 0, biggest drop first. Flat ones go in neither.
5. A tie goes to the higher `market` (a $400 box beats a $5 card on the same move).
6. At most `%(limit)s` rows per direction, ranked 1, 2, 3…
7. Return exactly these columns, in this order: `direction` (`'up'` or `'down'`), `rank`, `variant_id`, `item_id`,
   `name`, `set_name`, `image_url`, `variant`, `market`, `start_price`, `change`.

**One trap:** never write a single percent sign in the file, not even in a comment. psycopg (the Python library that
sends your SQL) reads it as the start of an input such as `%(window)s`. Write two if you need one.

## How to know you're done

Delete the `-- TODO(Baran)` line and the `select null`, write your query, then:

```bash
pytest tests/test_movers.py -v
```

While the TODO line is there, the 6 tests show as skipped. You're done when all 6 pass. Then run `pytest` and
`ruff check .`. The tests need a Postgres. In the Codespace, start one with:

```bash
docker run -d --name pg -e POSTGRES_PASSWORD=postgres -p 5432:5432 postgres:16
export TEST_DATABASE_URL=postgresql://postgres:postgres@localhost:5432/postgres
```

The test data is in `tests/api_seed.py`, with each variant's 7 and 30-day move written beside it. Read it first:
you can work out the right answer by hand before writing any SQL.

## Hints (open one at a time, only when stuck)

<details><summary>Hint 1: the shape</summary>

Build it in steps with `with` blocks (CTEs), like Power Query steps: one that picks the start price and filters,
one that computes `change`, one that ranks. Then a final `select` that keeps the top ranks.
</details>

<details><summary>Hint 2: choosing the column</summary>

`case when %(window)s = 7 then v.market_7d_ago else v.market_30d_ago end as start_price`. And for the optional
kind: `(%(kind)s::text is null or i.kind = %(kind)s)`. The `::text` tells Postgres what type a null is.
</details>

<details><summary>Hint 3: ranking</summary>

`row_number() over (partition by <is it up?> order by <size of the move> desc, market desc)`. Like RANKX in DAX,
but `partition by` restarts the count for each group, so risers and fallers each start at 1. `abs(change)` gives
the size of a move whatever its sign.
</details>

<details><summary>Hint 4: the end</summary>

Rank inside a CTE, then `select ... from ranked where rank <= %(limit)s`. You can't filter on a window function in
the same `select` that computes it, which is why the extra step exists.
</details>

## Later change: two clean-up rules (Feature 5)

The first live list was topped by cheap, rarely traded cards, such as Reverse Holofoils that went from $0.48 to
$10.24 on a single odd sale. Two rules now keep them out. The **start price must be at least $5** too, not only
today's price. And the card needs **a price on at least 5 days of the window**: in the last 8 days of its
`price_series` row for the 7-day list, or the last 31 for the 30-day list. Step 2 counts those days with a
`lateral` join, which runs the count only for cards that already passed the $5 rules, because each count has to
unpack the whole price row. The tests for both rules are at the bottom of `tests/test_movers.py`.
