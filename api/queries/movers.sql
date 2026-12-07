-- TODO(Baran): your piece. See docs/learning/your-piece-movers.md
-- Inputs: %(window)s (7 or 30), %(kind)s ('single', 'sealed' or null for both), %(limit)s (rows per direction)
-- Output columns, in this order:
--   direction ('up' or 'down'), rank (1 = biggest move), variant_id, item_id, name, set_name, image_url,
--   variant, market, start_price, change (0.25 means up 25 percent)
-- Careful: a single percent sign anywhere in this file, even in a comment, breaks it (psycopg reads it as a
-- placeholder). Write it twice if you need one.
select null
