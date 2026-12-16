"""The read-only API the app's screens call. Every answer is JSON.

GET /health                          is it up, and which price date is live
GET /search?q=charizard              items matching the words (typos allowed)
GET /items/{item_id}                 one item, its variants, latest prices and the free part of each reading
GET /variants/{id}/history?range=1y  the chart: daily prices as one compact list, plus the usual range band
GET /movers?window=7&kind=sealed     biggest risers and fallers (Baran's query, api/queries/movers.sql)
GET /variants/{id}/forecast          the forecast fan: paid, so {"locked": true} for now
GET /fx                              today's exchange rates: how many GBP and TRY one US dollar buys

Paid fields (the suggestion and the forecast) go through api/entitlements.py, the only place that decides.
Every request writes one JSON log line: method, path, status, milliseconds.
"""
import json
import logging
import time
from datetime import timedelta
from typing import Annotated, Literal

import psycopg
from fastapi import Depends, FastAPI, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware

from api.db import get_conn, query
from api.entitlements import LOCKED, can_see_paid

app = FastAPI(title="Collectibles tracker API", version="0.1.0")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["GET"], allow_headers=["*"])
log = logging.getLogger("api")

RANGES = {"3m": 92, "1y": 366, "all": None}
PAID_READING = ("suggestion", "offer_low", "line_suggestion")
MOVERS_TODO = "TODO(Baran)"


@app.middleware("http")
async def json_log(request: Request, call_next):
    t = time.perf_counter()
    response = await call_next(request)
    log.warning(json.dumps({"method": request.method, "path": request.url.path, "status": response.status_code,
                            "ms": round((time.perf_counter() - t) * 1000, 1)}))
    return response


# the request's database connection, opened and closed by api/db.py
Conn = Annotated[psycopg.Connection, Depends(get_conn)]


@app.get("/health")
def health(conn: Conn):
    row = conn.execute("select price_date, published_at from publish_log order by published_at desc limit 1"
                       ).fetchone()
    return {"ok": True, "price_date": row["price_date"] if row else None,
            "published_at": row["published_at"] if row else None}


@app.get("/search")
def search(conn: Conn, q: str = Query(min_length=2, max_length=80), limit: int = Query(20, ge=1, le=50)):
    return {"query": q, "results": conn.execute(query("search"), {"q": q.strip(), "limit": limit}).fetchall()}


@app.get("/items/{item_id}")
def item(conn: Conn, item_id: str, request: Request):
    row = conn.execute(query("item"), {"item_id": item_id}).fetchone()
    if row is None:
        raise HTTPException(404, "item not found")
    paid = can_see_paid(request)
    variants = []
    for v in conn.execute(query("item_variants"), {"item_id": item_id}).fetchall():
        reading = {k: v.pop(k) for k in ("usual_low", "typical", "usual_high", "position", "trend", "line_trend",
                                         "line_position", *PAID_READING)}
        suggestion = {k: reading.pop(k) for k in PAID_READING}
        v["reading"] = None if reading["trend"] is None else {**reading,
                                                             "suggestion": suggestion if paid else LOCKED}
        variants.append(v)
    return {**row, "variants": variants}


@app.get("/variants/{variant_id}/history")
def history(conn: Conn, variant_id: str, span: Literal["3m", "1y", "all"] = Query("1y", alias="range")):
    row = conn.execute(query("history"), {"variant_id": variant_id}).fetchone()
    if row is None:
        raise HTTPException(404, "variant not found")
    start, prices = row["start_date"], row["prices"]
    keep = RANGES[span]
    if keep is not None and len(prices) > keep:
        start, prices = start + timedelta(days=len(prices) - keep), prices[-keep:]
    big = [d for d in (row["big_moves"] or []) if d >= start]
    return {"variant_id": variant_id, "range": span, "start_date": start, "prices": prices,
            "usual_range": None if row["typical"] is None else
            {"low": row["usual_low"], "typical": row["typical"], "high": row["usual_high"]},
            "big_moves": big}


@app.get("/movers")
def movers(conn: Conn, window: int = Query(7, description="7 or 30 days"),
           kind: Literal["single", "sealed"] | None = None,
           limit: int = Query(20, ge=1, le=50)):
    if window not in (7, 30):
        raise HTTPException(422, "window must be 7 or 30")
    sql = query("movers")
    if MOVERS_TODO in sql:
        raise HTTPException(501, "movers query not written yet (docs/learning/your-piece-movers.md)")
    rows = conn.execute(sql, {"window": window, "kind": kind, "limit": limit}).fetchall()
    return {"window": window, "kind": kind,
            "risers": [r for r in rows if r["direction"] == "up"],
            "fallers": [r for r in rows if r["direction"] == "down"]}


@app.get("/variants/{variant_id}/forecast")
def forecast(conn: Conn, variant_id: str, request: Request):
    if not can_see_paid(request):
        return {"variant_id": variant_id, **LOCKED}
    rows = conn.execute(query("forecast"), {"variant_id": variant_id}).fetchall()
    if not rows:
        raise HTTPException(404, "no forecast for this variant")
    return {"variant_id": variant_id, "locked": False, "horizons": rows}


@app.get("/fx")
def fx_rates(conn: Conn):
    """The latest day's rates. On a weekend or ECB holiday that day is the last working day, and `date` says so."""
    try:
        rows = conn.execute(query("fx")).fetchall()
    except psycopg.errors.UndefinedTable:   # the API deploys at merge; the table arrives with the next publish
        rows = []
    if not rows:
        raise HTTPException(503, "no exchange rates yet")
    return {"date": rows[0]["date"], "base": "USD",
            "rates": {"USD": 1.0, **{r["currency"]: r["per_usd"] for r in rows}}}
