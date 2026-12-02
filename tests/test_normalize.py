from ct.sources.pokemon.normalize import classify_kind, subtype_slug, to_items, to_price_obs, to_sets
from tests.conftest import load_fixture

PRODUCTS = load_fixture("products_23237.json")["results"]
PRICES = load_fixture("prices_23237.json")["results"]


def product(pid):
    return next(p for p in PRODUCTS if p["productId"] == pid)


def test_classify_single():
    assert classify_kind(product(502558)) == "single"  # Charizard ex 006/165


def test_classify_sealed():
    assert classify_kind(product(501999)) == "sealed"  # Pokemon Center ETB


def test_classify_code_card_excluded():
    assert classify_kind({"name": "Code Card - 151 Booster Pack", "extendedData": []}) is None


def test_items_card_fields():
    items = {i["item_id"]: i for i in to_items(PRODUCTS)}
    c = items["pokemon:tcgp:502558"]
    assert c["number"] == "006/165"
    assert c["rarity"] == "Double Rare"
    assert c["set_id"] == "pokemon:tcgp:23237"
    assert c["kind"] == "single" and c["category"] == "pokemon" and c["source"] == "tcgcsv"
    assert c["source_item_id"] == 502558


def test_items_sealed_has_no_number_and_code_cards_dropped():
    code = {"productId": 1, "name": "Code Card - 151 Booster Pack", "groupId": 23237, "extendedData": []}
    items = {i["item_id"]: i for i in to_items(PRODUCTS + [code])}
    assert "pokemon:tcgp:1" not in items
    assert items["pokemon:tcgp:501999"]["number"] is None
    assert items["pokemon:tcgp:501999"]["rarity"] is None


def test_two_subtypes_two_variants():
    rows = [r for r in to_price_obs(PRICES, "2026-12-01") if r["item_id"] == "pokemon:tcgp:502552"]
    assert sorted(r["variant_id"] for r in rows) == [
        "pokemon:tcgp:502552:normal", "pokemon:tcgp:502552:reverse-holofoil"]
    assert {r["variant"] for r in rows} == {"Normal", "Reverse Holofoil"}
    assert all(r["date"] == "2026-12-01" and r["currency"] == "USD" and r["source"] == "tcgcsv" for r in rows)


def test_null_market_stays_none():
    row = next(r for r in to_price_obs(PRICES, "2026-12-01") if r["item_id"] == "pokemon:tcgp:516997")
    assert row["market"] is None
    assert row["low"] == 22.0


def test_subtype_slug():
    assert subtype_slug("1st Edition Holofoil") == "1st-edition-holofoil"
    assert subtype_slug("Reverse Holofoil") == "reverse-holofoil"


def test_sets():
    s = to_sets(load_fixture("groups.json")["results"])[0]
    assert s == {"set_id": "pokemon:tcgp:23237", "name": "SV: Scarlet & Violet 151", "code": "MEW",
                 "release_date": "2023-09-22", "is_supplemental": False}
