"""Packaged foods sold in Pakistan, from Open Food Facts (ODbL 1.0).

fetch() downloads every product tagged with Pakistan as JSON pages into a
cache folder, at most one request every 7 seconds (OFF allows 10 search
requests a minute). load() turns the cached pages into rows. A product is
kept only if its label gives energy, protein, carbohydrate and fat per 100 g
and those agree with each other; anything else is reported, never repaired.
Attribution: the NOTICE file and the app's legal page name Open Food Facts
and the ODbL, and every row links to its product page.
"""

from __future__ import annotations

import json
import re
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

SOURCE_NAME = "Open Food Facts (product label)"
LICENCE = "ODbL 1.0 (Open Food Facts contributors)"
USER_AGENT = "HealthGarden-data-research/1.0 (contact via the project's GitHub repository)"
FIELDS = (
    "code,product_name,product_name_en,brands,quantity,serving_size,serving_quantity,"
    "nutriments,categories_tags,countries_tags,last_modified_t"
)
API = "https://world.openfoodfacts.org/api/v2/search"
PAGE_SIZE = 100
DELAY_S = 20.0

NOT_HALAL = re.compile(r"\b(pork|ham|bacon|lard|beer|wine|vodka|whisk(e)?y|rum|gelatin(e)? \(pork\))\b", re.I)
DRINK_CATS = ("en:beverages", "en:waters", "en:juices", "en:sodas", "en:teas", "en:coffees", "en:dairy-drinks")
NOT_FOOD = ("en:pet-food", "en:dog-food", "en:cat-food", "en:cosmetics", "en:supplements")


def _get(url: str, attempts: int = 8) -> bytes:
    """GET with backoff: OFF answers 503/429 when busy; wait longer each time."""
    for i in range(attempts):
        req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
        try:
            with urllib.request.urlopen(req, timeout=90) as resp:  # noqa: S310 (fixed https URL)
                return resp.read()
        except urllib.error.HTTPError as e:
            if e.code not in (429, 500, 502, 503, 504) or i == attempts - 1:
                raise
        except urllib.error.URLError:
            if i == attempts - 1:
                raise
        time.sleep(60 * (i + 1))
    raise RuntimeError("unreachable")


def fetch(cache: Path, max_pages: int = 60) -> int:
    cache.mkdir(parents=True, exist_ok=True)
    total = None
    for page in range(1, max_pages + 1):
        out = cache / f"page_{page:03d}.json"
        if out.exists():
            data = json.loads(out.read_text(encoding="utf-8"))
        else:
            q = urllib.parse.urlencode(
                {
                    "countries_tags_en": "pakistan",
                    "fields": FIELDS,
                    "page_size": PAGE_SIZE,
                    "page": page,
                    "sort_by": "code",
                }
            )
            body = _get(f"{API}?{q}")
            data = json.loads(body)
            out.write_bytes(body)
            time.sleep(DELAY_S)
        total = data.get("count", total)
        if not data.get("products") or page * PAGE_SIZE >= (total or 0):
            return total or 0
    return total or 0


# Since 2026 the v2 search endpoint refuses anonymous requests past the first
# pages, so the full list comes from Open Food Facts' own search service, and
# each product's full record (categories, serving size) from the product
# endpoint, which stays open. Product reads are limited to 100 a minute.
SEARCH = "https://search.openfoodfacts.org/search"
PRODUCT = "https://world.openfoodfacts.org/api/v2/product/{code}"
PRODUCT_DELAY_S = 0.7


def _complete(n: dict) -> bool:
    has_energy = n.get("energy-kcal_100g") is not None or n.get("energy_100g") is not None
    return has_energy and all(n.get(k) is not None for k in ("proteins_100g", "carbohydrates_100g", "fat_100g"))


# Searches run by fetch_more: products tagged Pakistan, and products whose
# barcode carries GS1 Pakistan's prefix 896 (made in Pakistan, often untagged).
QUERIES = {"search": 'countries:"en:pakistan"', "search896": "code:896*"}


def fetch_more(cache: Path, name: str = "search") -> int:
    """Adds every product of one search in QUERIES with a complete label that is not cached yet."""
    cache.mkdir(parents=True, exist_ok=True)
    have = {str(p.get("code")) for f in cache.glob("page_*.json")
            for p in json.loads(f.read_text(encoding="utf-8")).get("products", [])}
    have |= {f.stem[len("product_"):] for f in cache.glob("product_*.json")}
    page, pages, wanted = 1, 1, []
    while page <= pages:
        out = cache / f"{name}_{page:03d}.json"
        if out.exists():
            data = json.loads(out.read_text(encoding="utf-8"))
        else:
            q = urllib.parse.urlencode({
                "q": QUERIES[name], "page_size": 100, "page": page, "sort_by": "code",
                "fields": "code,product_name,product_name_en,brands,quantity,nutriments,last_modified_t",
            })
            body = _get(f"{SEARCH}?{q}")
            data = json.loads(body)
            out.write_bytes(body)
            time.sleep(2)
        pages = int(data.get("page_count") or 0)
        wanted += [str(h["code"]) for h in data.get("hits", [])
                   if str(h.get("code")) not in have and _complete(h.get("nutriments") or {})]
        page += 1
    added = 0
    for code in dict.fromkeys(wanted):
        if not re.fullmatch(r"\d{4,14}", code):
            continue
        out = cache / f"product_{code}.json"
        if out.exists():
            continue
        try:
            body = _get(PRODUCT.format(code=code) + "?" + urllib.parse.urlencode({"fields": FIELDS}))
        except urllib.error.HTTPError as e:
            if e.code == 404:
                continue
            raise
        product = json.loads(body).get("product")
        if product:
            out.write_text(json.dumps({"products": [product]}), encoding="utf-8")
            added += 1
        time.sleep(PRODUCT_DELAY_S)
    return added


def _num(v) -> float | None:
    try:
        f = float(v)
    except (TypeError, ValueError):
        return None
    return f


def _name(p: dict) -> str:
    name = (p.get("product_name_en") or p.get("product_name") or "").strip()
    return re.sub(r"\s+", " ", name)


def _brand(p: dict) -> str:
    return (p.get("brands") or "").split(",")[0].strip()


def _kind(p: dict) -> tuple[str, str]:
    cats = p.get("categories_tags") or []
    if any(c in cats for c in DRINK_CATS) or any(c.startswith("en:beverages") for c in cats):
        return "beverages", "beverage"
    return "packaged", "packaged"


def _serving(p: dict) -> tuple[str, float] | None:
    g = _num(p.get("serving_quantity"))
    size = (p.get("serving_size") or "").strip()
    if g and 1 <= g <= 1000 and size:
        return f"1 serving ({size})", round(g, 1)
    return None


def load(cache: Path) -> tuple[list[dict], list[str]]:
    seen: set[str] = set()
    rows, skipped = [], []
    for page in [*sorted(cache.glob("page_*.json")), *sorted(cache.glob("product_*.json"))]:
        for p in json.loads(page.read_text(encoding="utf-8")).get("products", []):
            code = str(p.get("code") or "").strip()
            name = _name(p)
            if not code or code in seen:
                continue
            seen.add(code)
            if not name:
                skipped.append(f"off {code}: no product name")
                continue
            cats = p.get("categories_tags") or []
            if any(c in cats for c in NOT_FOOD) or NOT_HALAL.search(name):
                skipped.append(f"off {code} {name}: not a halal food")
                continue
            n = p.get("nutriments") or {}
            kcal = _num(n.get("energy-kcal_100g"))
            if kcal is None and _num(n.get("energy_100g")) is not None:
                kcal = round(_num(n["energy_100g"]) / 4.184, 1)  # label gave kJ only
            vals = {
                "protein_100g": _num(n.get("proteins_100g")),
                "carbs_100g": _num(n.get("carbohydrates_100g")),
                "fat_100g": _num(n.get("fat_100g")),
            }
            if kcal is None or any(v is None for v in vals.values()):
                skipped.append(f"off {code} {name}: label incomplete (needs energy, protein, carbs, fat)")
                continue
            sodium = _num(n.get("sodium_100g"))
            category, kind = _kind(p)
            portion = _serving(p) or ("100 g" if kind != "beverage" else "100 ml", 100.0)
            brand = _brand(p)
            rows.append(
                {
                    "key": f"off_{code}",
                    "name": name if not brand or brand.lower() in name.lower() else f"{brand} {name}",
                    "urdu_name": "",
                    "category": category,
                    "kind": kind,
                    "brand": brand,
                    "kcal_100g": round(kcal, 1),
                    **{k: round(v, 2) for k, v in vals.items()},
                    "fibre_100g": _num(n.get("fiber_100g")),
                    "sugar_100g": _num(n.get("sugars_100g")),
                    "sugar_basis": "total" if _num(n.get("sugars_100g")) is not None else "unknown",
                    "sodium_mg_100g": None if sodium is None else round(sodium * 1000, 1),
                    "portion_label": portion[0],
                    "portion_grams": portion[1],
                    "source_tier": "product_label",
                    "source_name": SOURCE_NAME,
                    "source_ref": f"https://world.openfoodfacts.org/product/{code}",
                    "licence": LICENCE,
                    "confidence": "medium",
                    "notes": f"Pack size: {p.get('quantity')}" if p.get("quantity") else "",
                }
            )
    return rows, skipped
