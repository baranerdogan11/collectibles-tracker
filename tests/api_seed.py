"""A tiny published database for the API tests: 1 set, 4 items, 6 variants, readings and forecasts."""
from datetime import date

from ct import db

TODAY = date(2026, 12, 6)

ITEMS = [  # item_id, kind, name
    ("i-char", "single", "Charizard ex"),
    ("i-pika", "single", "Pikachu"),
    ("i-box", "sealed", "Evolving Skies Booster Box"),
    ("i-etb", "sealed", "151 Elite Trainer Box"),
]
VARIANTS = [  # variant_id, item_id, variant, market, 7 days ago, 30 days ago
    ("v-char-holo", "i-char", "Holofoil", 96.0, 80.0, 120.0),      # +20% week, -20% month
    ("v-char-rev", "i-char", "Reverse Holofoil", 12.0, 12.0, 10.0),  # flat week, +20% month
    ("v-pika", "i-pika", "Normal", 4.0, 2.0, 2.0),                  # +100% but under $5 today
    ("v-box", "i-box", "Normal", 812.0, 960.0, 700.0),              # -15% week
    ("v-etb", "i-etb", "Normal", 120.0, 100.0, None),               # +20% week (ties char-holo), no 30-day price
    ("v-new", "i-etb", "Pokemon Center", 50.0, None, None),         # too new for either window
]


def seed(conn) -> None:
    db.migrate(conn)
    conn.execute("insert into sets values ('s1', 'Base Set', 'BS', '2025-01-01')")
    for iid, kind, name in ITEMS:
        conn.execute("insert into items (item_id, set_id, kind, name, number, image_url) "
                     "values (%s, 's1', %s, %s, '1/100', %s)", (iid, kind, name, f"https://img/{iid}.jpg"))
    for vid, iid, var, m, m7, m30 in VARIANTS:
        conn.execute("insert into variants values (%s, %s, %s, %s, %s, %s, %s, %s, %s)",
                     (vid, iid, var, TODAY, m, m * 0.9, m * 1.1, m7, m30))
        conn.execute("insert into price_series values (%s, %s, %s)",
                     (vid, date(2024, 2, 8), [None] * 999 + [m / 2, None, m]))
    conn.execute("insert into readings values ('v-char-holo', %s, 96, 80, 85, 90, 110, 0.53, 'steady', 0.01, "
                 "'fair_price', %s, %s, %s, %s)",
                 (TODAY, "Steady: +1% in 30 days.", "In the middle of its usual 3-month range ($80 to $110).",
                  "Fair price: paying around $90 is reasonable.", [date(2024, 3, 1), date(2026, 11, 1)]))
    conn.execute("insert into forecasts values ('v-char-holo', 30, %s, 'ok', -0.1, 0.02, 0.12, 86.9, 97.9, 108.2), "
                 "('v-char-holo', 90, %s, 'ok', -0.2, 0.03, 0.25, 78.6, 98.9, 123.3)", (TODAY, TODAY))
    conn.execute("insert into publish_log (price_date, counts) values (%s, '{}')", (TODAY,))
