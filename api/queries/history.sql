select p.start_date, p.prices, r.usual_low, r.typical, r.usual_high, r.big_moves
from price_series p left join readings r using (variant_id)
where p.variant_id = %(variant_id)s
