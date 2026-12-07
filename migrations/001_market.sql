-- Market data the app reads: catalogue, latest prices, chart history, readings and forecasts.
-- Rebuilt every night by ct/publish.py (load into the staging schema, check, swap in one transaction).
-- No foreign keys between these tables: they are swapped together, and publish checks the links itself.

create extension if not exists pg_trgm;

create table sets (
    set_id        text primary key,
    name          text not null,
    code          text,
    release_date  date
);

create table items (
    item_id    text primary key,
    set_id     text,
    kind       text not null,          -- single | sealed
    name       text not null,
    number     text,
    rarity     text,
    image_url  text,
    url        text
);
-- fuzzy search: "charzard" still finds Charizard
create index items_name_trgm on items using gin (name gin_trgm_ops);
create index items_set on items (set_id);

-- one row per printing priced in the last 30 days
create table variants (
    variant_id      text primary key,
    item_id         text not null,
    variant         text,
    last_date       date not null,      -- the day of the latest price
    market          real not null,      -- latest market price, USD
    low             real,
    high            real,
    market_7d_ago   real,               -- market price exactly 7 days before last_date (null when missing)
    market_30d_ago  real                -- market price exactly 30 days before last_date (null when missing)
);
create index variants_item on variants (item_id);

-- the chart: one compact row per variant, prices[1] is start_date, prices[2] the day after, null = no price
create table price_series (
    variant_id  text primary key,
    start_date  date not null,
    prices      real[] not null
);

-- the plain reading under each chart (interpret.py)
create table readings (
    variant_id       text primary key,
    date             date not null,
    market           real,
    usual_low        real,
    offer_low        real,
    typical          real,
    usual_high       real,
    position         real,
    trend            text,
    mom_30           real,
    suggestion       text,             -- paid
    line_trend       text,
    line_position    text,
    line_suggestion  text,             -- paid
    big_moves        date[]
);

-- the forecast fan (paid), latest night only; the full diary stays in R2
create table forecasts (
    variant_id  text not null,
    horizon     smallint not null,     -- 30 | 90 days
    date        date not null,
    status      text not null,         -- ok | not_enough_signal
    p10         real,
    p50         real,
    p90         real,
    price_p10   real,
    price_p50   real,
    price_p90   real,
    primary key (variant_id, horizon)
);

-- one row per successful publish (never swapped)
create table publish_log (
    published_at  timestamptz primary key default now(),
    price_date    date not null,
    counts        jsonb not null
);
