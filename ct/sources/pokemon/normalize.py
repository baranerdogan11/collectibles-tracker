"""TCGCSV JSON to the canonical, category-agnostic rows the warehouse stores.

item       one collectible (a card or a sealed product)        item_id    = pokemon:tcgp:<productId>
variant    one priced version of an item (Holofoil, Normal…)   variant_id = <item_id>:<subtype slug>
price_obs  one price observation of a variant on one date

Classification: a product with a `Number` in extendedData is a single card; a name starting with
"Code Card" is a digital code and is excluded; anything else is sealed product.
"""
import re

CATEGORY = "pokemon"
SOURCE = "tcgcsv"
CURRENCY = "USD"


def _ext(product: dict, name: str) -> str | None:
    for e in product.get("extendedData") or []:
        if e.get("name") == name:
            return e.get("value")
    return None


def item_id(product_id: int) -> str:
    return f"{CATEGORY}:tcgp:{product_id}"


def set_id(group_id: int) -> str:
    return f"{CATEGORY}:tcgp:{group_id}"


def subtype_slug(name: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", (name or "").lower()).strip("-")


def classify_kind(product: dict) -> str | None:
    if _ext(product, "Number") is not None:
        return "single"
    if (product.get("name") or "").startswith("Code Card"):
        return None
    return "sealed"


def to_sets(groups: list[dict]) -> list[dict]:
    return [{
        "set_id": set_id(g["groupId"]),
        "name": g["name"],
        "code": g.get("abbreviation"),
        "release_date": (g.get("publishedOn") or "")[:10] or None,
        "is_supplemental": bool(g.get("isSupplemental")),
    } for g in groups]


def to_items(products: list[dict]) -> list[dict]:
    rows = []
    for p in products:
        kind = classify_kind(p)
        if kind is None:
            continue
        rows.append({
            "item_id": item_id(p["productId"]),
            "category": CATEGORY,
            "kind": kind,
            "set_id": set_id(p["groupId"]),
            "name": p["name"],
            "number": _ext(p, "Number"),
            "rarity": _ext(p, "Rarity"),
            "image_url": p.get("imageUrl"),
            "url": p.get("url"),
            "source": SOURCE,
            "source_item_id": p["productId"],
        })
    return rows


def to_price_obs(prices: list[dict], price_date: str) -> list[dict]:
    rows = []
    for p in prices:
        iid = item_id(p["productId"])
        variant = p.get("subTypeName") or "Normal"
        rows.append({
            "variant_id": f"{iid}:{subtype_slug(variant)}",
            "item_id": iid,
            "variant": variant,
            "date": price_date,
            "source": SOURCE,
            "currency": CURRENCY,
            "market": p.get("marketPrice"),
            "low": p.get("lowPrice"),
            "mid": p.get("midPrice"),
            "high": p.get("highPrice"),
            "direct_low": p.get("directLowPrice"),
        })
    return rows
