select i.item_id, i.name, i.number, i.kind, i.rarity, i.image_url, i.url,
       s.set_id, s.name as set_name, s.release_date
from items i left join sets s using (set_id)
where i.item_id = %(item_id)s
