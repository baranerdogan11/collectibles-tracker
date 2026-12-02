import pytest
import responses

from ct.sources.pokemon.tcgcsv import BASE_URL, LAST_UPDATED_URL, USER_AGENT, TcgcsvClient, TcgcsvError
from tests.conftest import load_fixture


def client():
    return TcgcsvClient(sleep_s=0, backoff_s=0)


@responses.activate
def test_groups_returns_results():
    responses.get(f"{BASE_URL}/3/groups", json=load_fixture("groups.json"))
    groups = client().groups()
    assert len(groups) == 2
    assert groups[0]["groupId"] == 23237


@responses.activate
def test_products_404_returns_none():
    responses.get(f"{BASE_URL}/3/99999/products", status=404)
    assert client().products(99999) is None


@responses.activate
def test_prices_success_false_returns_none():
    responses.get(f"{BASE_URL}/3/23237/prices", json={"success": False, "errors": ["nope"], "results": []})
    assert client().prices(23237) is None


@responses.activate
def test_empty_results_returns_none():
    responses.get(f"{BASE_URL}/3/23237/prices", json={"success": True, "errors": [], "results": []})
    assert client().prices(23237) is None


@responses.activate
def test_retry_then_success():
    url = f"{BASE_URL}/3/23237/prices"
    responses.get(url, status=503)
    responses.get(url, status=503)
    responses.get(url, json=load_fixture("prices_23237.json"))
    assert len(client().prices(23237)) == 7


@responses.activate
def test_retry_exhausted_raises():
    url = f"{BASE_URL}/3/23237/prices"
    for _ in range(3):
        responses.get(url, status=503)
    with pytest.raises(TcgcsvError):
        client().prices(23237)


@responses.activate
def test_user_agent_header_sent():
    responses.get(f"{BASE_URL}/3/groups", json=load_fixture("groups.json"))
    client().groups()
    assert USER_AGENT == "collectibles-tracker/0.1 (+https://github.com/baranerdogan11/collectibles-tracker)"
    assert responses.calls[0].request.headers["User-Agent"] == USER_AGENT


@responses.activate
def test_last_updated_parses_date():
    responses.get(LAST_UPDATED_URL, body="2026-12-01T20:05:31Z\n")
    assert client().last_updated() == "2026-12-01"


@responses.activate
def test_last_updated_converts_offset_to_utc():
    responses.get(LAST_UPDATED_URL, body="2026-12-01T20:05:31-05:00")
    assert client().last_updated() == "2026-12-02"
