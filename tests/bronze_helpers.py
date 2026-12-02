"""Build small bronze trees for tests."""
from ct import paths
from ct.io import write_json_gz, write_text_atomic
from tests.conftest import load_fixture


def make_day(price_date: str, prices_by_group: dict[int, list[dict]], kind: str = "daily",
             products_by_group: dict[int, list[dict]] | None = None, groups: list[dict] | None = None) -> None:
    d = paths.bronze_dir(price_date)
    if kind == "daily":
        write_json_gz(d / "groups.json.gz", groups if groups is not None else load_fixture("groups.json")["results"])
        for gid, prods in (products_by_group or {}).items():
            write_json_gz(d / str(gid) / "products.json.gz", prods)
    for gid, rows in prices_by_group.items():
        write_json_gz(d / str(gid) / "prices.json.gz", rows)
    write_text_atomic(d / "_SUCCESS", kind)


def price_rows(n: int, start_pid: int = 1000, market: float = 10.0) -> list[dict]:
    return [{"productId": start_pid + i, "lowPrice": market * 0.9, "midPrice": market, "highPrice": market * 2,
             "marketPrice": market, "directLowPrice": None, "subTypeName": "Normal"} for i in range(n)]
