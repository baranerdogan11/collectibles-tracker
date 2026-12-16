-- GET /fx: the rates of the latest day in the table (one row per currency)
select date, currency, per_usd
from fx_rates
where date = (select max(date) from fx_rates)
order by currency
