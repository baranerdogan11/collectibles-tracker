"""Who may see the paid parts: the forecast fan and the suggestion.

Nobody yet: accounts arrive in Feature 6 and payments in Feature 8. Until then every paid field answers locked.
Keeping the rule in this one function means Feature 8 only changes who gets the key, nowhere else.
"""
from fastapi import Request


def can_see_paid(request: Request) -> bool:
    return False


LOCKED = {"locked": True}
