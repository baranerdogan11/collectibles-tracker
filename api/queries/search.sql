-- Items whose name looks like the search words, best match first, each with its most valuable live variant.
-- The trigram operator (written double below, because psycopg reads a single one as a placeholder) means
-- "similar to", so typos still match; the ilike catches short words such as "151".
select i.item_id, i.name, s.name as set_name, i.number, i.kind, i.rarity, i.image_url,
       v.variant_id, v.variant, v.market
from items i
left join sets s using (set_id)
join lateral (select variant_id, variant, market from variants
              where variants.item_id = i.item_id order by market desc limit 1) v on true
where i.name %% %(q)s or i.name ilike '%%' || %(q)s || '%%'
order by similarity(i.name, %(q)s) desc, v.market desc
limit %(limit)s
