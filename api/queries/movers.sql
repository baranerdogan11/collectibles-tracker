-- Today's biggest movers: the cards and products whose price moved most over the last 7 or 30 days.
-- Inputs: %(window)s (7 or 30), %(kind)s ('single', 'sealed' or null for both), %(limit)s (rows per direction).
-- Returns risers (direction 'up') and fallers ('down'), each ranked 1, 2, 3... by the size of the move.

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
    select *, market / start_price - 1 as change
    from moves
    where start_price > 0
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
