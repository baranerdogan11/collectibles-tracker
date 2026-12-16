"""scripts/smoke.py's check of GET /fx (the rest of the script calls a live API, so it is checked live)."""
import importlib.util
from pathlib import Path

import pytest

spec = importlib.util.spec_from_file_location("smoke", Path(__file__).parent.parent / "scripts" / "smoke.py")
smoke = importlib.util.module_from_spec(spec)
spec.loader.exec_module(smoke)


def test_fx_check_passes_with_gbp_and_try():
    smoke.check_fx({"date": "2026-12-15", "base": "USD", "rates": {"USD": 1.0, "GBP": 0.7797, "TRY": 51.25}})


@pytest.mark.parametrize("rates", [{"USD": 1.0, "GBP": 0.78}, {"USD": 1.0, "GBP": 0.78, "TRY": 0},
                                   {"USD": 1.0, "GBP": None, "TRY": 51.0}])
def test_fx_check_fails_without_a_positive_gbp_and_try(rates):
    with pytest.raises(AssertionError):
        smoke.check_fx({"date": "2026-12-15", "base": "USD", "rates": rates})
