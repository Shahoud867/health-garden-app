"""One row shape for every food, whatever its source, plus the quality gates.

Every row says where its numbers came from (source_tier, source_name,
source_ref), under which licence, and how far to trust them (confidence).
Nothing here invents a value: a gate either passes a row or reports why not.
"""

from __future__ import annotations

FIELDS = [
    "key",
    "name",
    "urdu_name",
    "aliases",
    "category",
    "kind",
    "brand",
    "kcal_100g",
    "protein_100g",
    "carbs_100g",
    "fat_100g",
    "fibre_100g",
    "sugar_100g",
    "sugar_basis",
    "sodium_mg_100g",
    "portion_label",
    "portion_grams",
    "source_tier",
    "source_name",
    "source_ref",
    "licence",
    "confidence",
    "notes",
]

# Ordered best first; merge keeps the best tier when two rows describe one food.
TIERS = [
    "lab_analysis_pk",  # Pakistani dishes analysed in a laboratory (peer reviewed)
    "government_database",  # USDA FoodData Central, Pakistan FCT 2001
    "national_databank",  # Indian Nutrient Databank (standardised recipes)
    "computed_from_recipe",  # summed from a published ingredient list
    "product_label",  # Open Food Facts, copied from the pack
]
KINDS = {"raw", "dish", "bread", "sweet", "snack", "beverage", "packaged", "condiment"}
CONFIDENCE = {"high", "medium", "low"}
SUGAR_BASIS = {"total", "free", "unknown"}

# Atwater general factors. Alcohol and polyols are not modelled, so rows whose
# energy relies on them fail the check and must carry a note.
ATWATER_TOLERANCE_PCT = 0.15
ATWATER_TOLERANCE_KCAL = 20.0


def num(v) -> float | None:
    if v is None or v == "":
        return None
    return float(v)


def atwater(row: dict) -> float | None:
    p, c, f = num(row.get("protein_100g")), num(row.get("carbs_100g")), num(row.get("fat_100g"))
    if p is None or c is None or f is None:
        return None
    return 4 * p + 4 * c + 9 * f


def energy_consistent(row: dict) -> bool:
    """True when the stated energy matches the macros under either carb basis.

    Sources differ: USDA and FCT carbohydrate "by difference" includes fibre
    (worth about 2 kcal/g, not 4), INDB's excludes it. Accept either reading;
    a row that matches neither has an internal error. Rows without macros
    cannot be checked here and are caught by the missing-field rules.
    """
    a = atwater(row)
    kcal = num(row.get("kcal_100g"))
    if a is None or kcal is None or kcal == 0:
        return True
    fibre = num(row.get("fibre_100g")) or 0.0
    candidates = [a, a - 2 * fibre]
    tol = max(ATWATER_TOLERANCE_KCAL, ATWATER_TOLERANCE_PCT * kcal)
    return any(abs(c - kcal) <= tol for c in candidates)


def problems(row: dict) -> list[str]:
    """Return every reason the row is not fit to ship (empty list = fit)."""
    out = []
    for field in ("key", "name", "category", "kind", "source_tier", "source_name", "source_ref", "licence"):
        if not str(row.get(field) or "").strip():
            out.append(f"missing {field}")
    if row.get("source_tier") not in TIERS:
        out.append(f"unknown tier {row.get('source_tier')!r}")
    if row.get("kind") not in KINDS:
        out.append(f"unknown kind {row.get('kind')!r}")
    if row.get("confidence") not in CONFIDENCE:
        out.append(f"unknown confidence {row.get('confidence')!r}")
    if row.get("sugar_basis") not in SUGAR_BASIS:
        out.append(f"unknown sugar_basis {row.get('sugar_basis')!r}")
    kcal = num(row.get("kcal_100g"))
    if kcal is None:
        out.append("missing kcal_100g")
        return out
    if not 0 <= kcal <= 902:  # pure fat is the physical ceiling (~900 kcal/100 g)
        out.append(f"kcal_100g out of range: {kcal}")
    grams_total = 0.0
    for field in ("protein_100g", "carbs_100g", "fat_100g", "fibre_100g"):
        v = num(row.get(field))
        if v is None:
            if field != "fibre_100g":
                out.append(f"missing {field}")
            continue
        if v < 0 or v > 100:
            out.append(f"{field} out of range: {v}")
        if field != "fibre_100g":
            grams_total += v
    if grams_total > 101:  # rounding slack of 1 g
        out.append(f"protein+carbs+fat = {grams_total:.1f} g per 100 g")
    sugar, carbs = num(row.get("sugar_100g")), num(row.get("carbs_100g"))
    if sugar is not None and carbs is not None and sugar > carbs + 1:
        out.append(f"sugar {sugar} > carbs {carbs}")
    if not energy_consistent(row) and "atwater-exempt" not in (row.get("notes") or ""):
        out.append(f"energy {kcal:.0f} vs macros {atwater(row):.0f} kcal")
    grams = num(row.get("portion_grams"))
    if grams is None or not row.get("portion_label"):
        out.append("missing portion")
    elif not 0.5 <= grams <= 1500:
        out.append(f"portion_grams out of range: {grams}")
    return out


def per_portion(row: dict) -> dict:
    """Nutrients for the row's portion, rounded the way the app shows them."""
    g = num(row["portion_grams"]) / 100.0

    def r(field, nd=1):
        v = num(row.get(field))
        return None if v is None else round(v * g, nd)

    return {
        "calories": round(num(row["kcal_100g"]) * g),
        "protein_g": r("protein_100g"),
        "carbs_g": r("carbs_100g"),
        "fat_g": r("fat_100g"),
        "fibre_g": r("fibre_100g"),
        "sugar_g": r("sugar_100g"),
        "sodium_mg": r("sodium_mg_100g", 0),
    }
