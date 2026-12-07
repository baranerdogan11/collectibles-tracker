select horizon, date, status, price_p10, price_p50, price_p90
from forecasts where variant_id = %(variant_id)s order by horizon
