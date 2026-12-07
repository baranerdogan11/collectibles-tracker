-- Each live variant of one item with its latest prices and the free part of its reading.
select v.variant_id, v.variant, v.last_date, v.market, v.low, v.high,
       v.market / nullif(v.market_7d_ago, 0) - 1 as change_7d,
       v.market / nullif(v.market_30d_ago, 0) - 1 as change_30d,
       r.usual_low, r.typical, r.usual_high, r.position, r.trend, r.line_trend, r.line_position,
       r.suggestion, r.offer_low, r.line_suggestion
from variants v left join readings r using (variant_id)
where v.item_id = %(item_id)s
order by v.market desc
