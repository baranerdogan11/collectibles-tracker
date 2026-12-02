"""Daily fetch: every Pokémon group's products and prices from TCGCSV into bronze.

Layout under bronze_dir(<price date>): groups.json.gz, <groupId>/products.json.gz, <groupId>/prices.json.gz
(the raw `results` arrays), then `_SUCCESS` (content "daily") written last. A day with `_SUCCESS` is complete
and is not fetched again unless forced, so reruns are no-ops.

usage: python -m ct.pipeline.fetch [--force]
"""
import argparse
import json
from dataclasses import asdict, dataclass, field

from ct import paths
from ct.io import write_json_gz, write_text_atomic
from ct.sources.pokemon.tcgcsv import TcgcsvClient


@dataclass
class FetchReport:
    price_date: str
    groups: int = 0
    products: int = 0
    prices: int = 0
    skipped_groups: list[int] = field(default_factory=list)
    skipped_product_groups: list[int] = field(default_factory=list)
    already_done: bool = False


def fetch_day(client: TcgcsvClient, force: bool = False) -> FetchReport:
    price_date = client.last_updated()
    day = paths.bronze_dir(price_date)
    marker = day / "_SUCCESS"
    rep = FetchReport(price_date=price_date)
    if marker.exists() and not force:
        rep.already_done = True
        return rep
    marker.unlink(missing_ok=True)

    groups = client.groups()
    write_json_gz(day / "groups.json.gz", groups)
    rep.groups = len(groups)
    for g in groups:
        gid = g["groupId"]
        products = client.products(gid)
        if products is None:
            rep.skipped_product_groups.append(gid)
        else:
            write_json_gz(day / str(gid) / "products.json.gz", products)
            rep.products += len(products)
        prices = client.prices(gid)
        if prices is None:
            rep.skipped_groups.append(gid)
            continue
        write_json_gz(day / str(gid) / "prices.json.gz", prices)
        rep.prices += len(prices)
    write_text_atomic(marker, "daily")
    return rep


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--force", action="store_true")
    rep = fetch_day(TcgcsvClient(), force=ap.parse_args().force)
    print(json.dumps(asdict(rep)))


if __name__ == "__main__":
    main()
