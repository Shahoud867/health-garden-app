"""Merge rows from every source into one list: gate, de-duplicate, cross-check.

Two rows are the same food when a reviewed map says so (row["same_as"]) or
when their names reduce to the same token key ("Gosht aloo" = "Aloo gosht").
The row from the better source tier is kept; the other's energy is noted as
a cross-check and its name becomes a search alias, so nothing a user might
type is lost.
"""

from __future__ import annotations

import re

from . import schema

STOP = {"a", "an", "the", "with", "and", "of", "in", "ka", "ki", "ke", "style", "curry", "recipe", "homemade"}
SYNONYMS = {
    "chawal": "rice",
    "chaval": "rice",
    "gosht": "meat",
    "ghosht": "meat",
    "murgh": "chicken",
    "murghi": "chicken",
    "aloo": "potato",
    "alu": "potato",
    "daal": "dal",
    "dhal": "dal",
    "biriyani": "biryani",
    "pulav": "pulao",
    "chapatti": "chapati",
    "roti": "chapati",
    "kabob": "kabab",
    "kebab": "kabab",
    "keema": "qeema",
    "kheema": "qeema",
    "channa": "chana",
    "chanay": "chana",
    "chane": "chana",
    "gobhi": "gobi",
    "phoolgobhi": "gobi",
    "parantha": "paratha",
    "pakoda": "pakora",
    "pakode": "pakora",
    "laddu": "ladoo",
    "burfi": "barfi",
    "bhartha": "bharta",
}


# Reviewed pairs that are the same food although one is filed as a dish.
SAME_FOOD = {
    "indb_asc057": "usda_egg_fried",  # Fried egg
    "indb_asc058": "usda_egg_poached",  # Poached egg
}


def name_key(name: str) -> str:
    """Order-free token key: 'Gosht Aloo' and 'Aloo gosht' collide on purpose."""
    words = re.findall(r"[a-z]+", name.lower())
    words = [SYNONYMS.get(w, w) for w in words]
    words = [w[:-1] if len(w) > 4 and w.endswith("s") else w for w in words]
    return " ".join(sorted({w for w in words if w not in STOP}))


def add_alias(row: dict, *names: str) -> None:
    have = [a.strip() for a in (row.get("aliases") or "").split(";") if a.strip()]
    seen = {a.lower() for a in have} | {row["name"].lower()}
    for n in names:
        n = n.strip()
        if n and n.lower() not in seen:
            have.append(n)
            seen.add(n.lower())
    row["aliases"] = "; ".join(have)


def _absorb(better: dict, worse: dict) -> dict:
    check = (
        f"Cross-check: {worse['source_name']} gives {float(worse['kcal_100g']):.0f} kcal/100 g "
        f"({worse['source_ref'][:80]})."
    )
    out = {**better, "notes": (better["notes"] + " " + check).strip()}
    add_alias(out, worse["name"])
    return out


def _far_apart(a: dict, b: dict) -> bool:
    x, y = float(a["kcal_100g"]), float(b["kcal_100g"])
    return max(x, y) > 4 * max(min(x, y), 1.0)


def merge(groups: list[list[dict]]) -> tuple[list[dict], list[dict]]:
    """Return (kept rows, rejected rows with a 'reason' field)."""
    rank = {t: i for i, t in enumerate(schema.TIERS)}
    kept: dict[str, dict] = {}  # bucket -> row
    bucket_of: dict[str, str] = {}  # row key -> bucket
    rejected: list[dict] = []
    seen_keys: set[str] = set()
    for rows in groups:
        for row in rows:
            row.setdefault("aliases", "")
            if row["key"] in seen_keys:
                rejected.append({**row, "reason": "duplicate key"})
                continue
            seen_keys.add(row["key"])
            bad = schema.problems(row)
            if bad:
                rejected.append({**row, "reason": "; ".join(bad)})
                continue
            target = row.get("same_as") or SAME_FOOD.get(row["key"])
            if target and target in bucket_of:
                b = bucket_of[target]
                kept[b] = _absorb(kept[b], row)
                rejected.append({**row, "reason": f"same food as {target} (reviewed map)"})
                continue
            # Packaged products are distinct per barcode, so they never collapse.
            k = row["key"] if row["kind"] == "packaged" or row["brand"] else name_key(row["name"]) or row["key"]
            # A cooked dish and a raw ingredient are never the same food, even
            # when their names reduce to the same key: "Bhindi (okra curry)"
            # and "Okra (bhindi)" both become "bhindi okra" because "curry" is a
            # stop word, and merging them dropped raw okra from the data.
            first = kept.get(k)
            if first is not None and {row["kind"], first["kind"]} == {"raw", "dish"}:
                k = f"{k}|{row['kind']}"
            # Word order is ignored, so "Chocolate milk" (83 kcal) and "Milk
            # chocolate" (535 kcal) share a key. Energies more than 4-fold apart
            # are never the same food; real recipe variation stays well inside that.
            first = kept.get(k)
            if first is not None and _far_apart(row, first):
                k = f"{k}|{row['key']}"
            other = kept.get(k)
            if other is None:
                kept[k] = row
                bucket_of[row["key"]] = k
                continue
            if rank[row["source_tier"]] < rank[other["source_tier"]]:
                better, worse = row, other
            else:
                better, worse = other, row
            kept[k] = _absorb(better, worse)
            bucket_of[row["key"]] = k
            rejected.append({**worse, "reason": f"same food as {better['key']} from a higher tier"})
    return list(kept.values()), rejected
