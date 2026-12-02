"""HTTP client for TCGCSV (https://tcgcsv.com), a free daily mirror of TCGplayer's catalogue and market prices.

Pokémon is TCGplayer category 3. Each category has groups (sets), each group has products (cards and sealed
items) and a parallel prices collection joined on productId. Per the TCGCSV FAQ the client identifies itself
with a User-Agent and pauses between requests.

`products()` and `prices()` return None when a group should be skipped (HTTP 404, success=false or no results,
typical for presale sets); transient failures (5xx, connection errors) are retried, then raise TcgcsvError.
"""
import time
from datetime import UTC, datetime

import requests

BASE_URL = "https://tcgcsv.com/tcgplayer"
LAST_UPDATED_URL = "https://tcgcsv.com/last-updated.txt"
CATEGORY_ID = 3
USER_AGENT = "collectibles-tracker/0.1 (+https://github.com/baranerdogan11/collectibles-tracker)"
ATTEMPTS = 3


class TcgcsvError(RuntimeError):
    pass


class TcgcsvClient:
    def __init__(self, base_url: str = BASE_URL, sleep_s: float = 0.25, session: requests.Session | None = None,
                 backoff_s: float = 2.0):
        self.base_url = base_url.rstrip("/")
        self.sleep_s = sleep_s
        self.backoff_s = backoff_s
        self.session = session or requests.Session()
        self.session.headers["User-Agent"] = USER_AGENT

    def _get(self, url: str) -> requests.Response | None:
        """GET with retries. Returns None on 404; raises TcgcsvError when retries run out."""
        last = None
        for attempt in range(ATTEMPTS):
            if self.sleep_s:
                time.sleep(self.sleep_s)
            try:
                r = self.session.get(url, timeout=30)
            except requests.RequestException as e:
                last = e
            else:
                if r.status_code == 404:
                    return None
                if r.status_code < 500:
                    r.raise_for_status()
                    return r
                last = f"HTTP {r.status_code}"
            if attempt < ATTEMPTS - 1 and self.backoff_s:
                time.sleep(self.backoff_s * (attempt + 1))
        raise TcgcsvError(f"{url}: {last}")

    def _results(self, path: str) -> list[dict] | None:
        r = self._get(f"{self.base_url}/{path}")
        if r is None:
            return None
        body = r.json()
        if not body.get("success", False) or not body.get("results"):
            return None
        return body["results"]

    def last_updated(self) -> str:
        """The price date: the UTC calendar date of TCGCSV's last update."""
        r = self._get(LAST_UPDATED_URL)
        if r is None:
            raise TcgcsvError("last-updated.txt not found")
        ts = datetime.fromisoformat(r.text.strip().replace("Z", "+00:00"))
        if ts.tzinfo is None:
            ts = ts.replace(tzinfo=UTC)
        return ts.astimezone(UTC).date().isoformat()

    def groups(self) -> list[dict]:
        res = self._results(f"{CATEGORY_ID}/groups")
        if not res:
            raise TcgcsvError("no Pokémon groups returned")
        return res

    def products(self, group_id: int) -> list[dict] | None:
        return self._results(f"{CATEGORY_ID}/{group_id}/products")

    def prices(self, group_id: int) -> list[dict] | None:
        return self._results(f"{CATEGORY_ID}/{group_id}/prices")
