-- Today's biggest movers: the cards and products whose price moved most over the last 7 or 30 days.
-- Inputs: %(window)s (7 or 30), %(kind)s ('single', 'sealed' or null for both), %(limit)s (rows per direction).
-- Returns risers (direction 'up') and fallers ('down'), each ranked 1, 2, 3... by the size of the move.
-- A mover must be worth $5 or more both today and at the start, and have a price on at least 5 days of the window
-- (its last window + 1 days), so cheap, rarely traded cards don't crowd the top of the list.

with moves as (                                     -- step 1: pick the start price, keep the cards worth ranking
    select v.variant_id, v.item_id, i.name, s.name as set_name, i.image_url, v.variant, v.market,
           case when %(window)s = 7 then v.market_7d_ago else v.market_30d_ago end as start_price
    from variants v
    join items i on i.item_id = v.item_id
    left join sets s on s.set_id = i.set_id
    where v.market >= 5
      and (%(kind)s::text is null or i.kind = %(kind)s)
),
changed as (                                        -- step 2: how much each one moved (0.25 = up 25 percent)
    select m.*, m.market / m.start_price - 1 as change
    from moves m
    cross join lateral (                            -- priced days: non-null prices in the series' last window + 1
        select count(t.price) as priced_days        -- (lateral, so it runs only for rows that passed the $5 rules)
        from price_series p, unnest(p.prices[cardinality(p.prices) - %(window)s :]) as t(price)
        where p.variant_id = m.variant_id
    ) d
    where m.start_price >= 5                        -- started at $5 or more (no $0.48 -> $10 "risers")
      and d.priced_days >= 5                        -- traded often enough to trust the move
),
ranked as (                                         -- step 3: number risers and fallers separately
    select *,
           case when change > 0 then 'up' else 'down' end as direction,
           row_number() over (partition by change > 0
                              order by abs(change) desc, market desc) as rank
    from changed
    where change <> 0
)
select direction, rank, variant_id, item_id, name, set_name, image_url, variant, market, start_price, change
from ranked                                         -- step 4: keep the top of each list
where rank <= %(limit)s
order by direction desc, rank
