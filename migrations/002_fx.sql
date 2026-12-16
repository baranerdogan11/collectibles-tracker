-- Daily exchange rates for showing USD prices in GBP and TRY: 1 USD = per_usd units of currency.
-- From the European Central Bank via Frankfurter (ct/sources/fx.py). Swapped nightly with the market tables;
-- holds the last 30 days. The ECB publishes nothing at weekends and on its holidays, so the latest date can be
-- a few days old: GET /fx reports it.
create table fx_rates (
    date      date not null,      -- the day the ECB published the rate
    currency  text not null,      -- GBP | TRY
    per_usd   real not null,
    primary key (date, currency)
);
