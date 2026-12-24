"""Builds raw-food rows from the concept list and USDA SR Legacy."""

from __future__ import annotations

import re

from . import schema, usda
from .raw_concepts import parse

USDA_LICENCE = "CC0-1.0 (USDA FoodData Central, public domain)"


MEASURE = re.compile(
    r"\b(cup|oz|ounce|tablespoon|tbsp|teaspoon|tsp|fl|pan|package|container|yields|lb|pound|can|bottle|recipe|pot)\b",
    re.I,
)
WHOLE = re.compile(r"\b(pizza|cake|pie|loaf|baguette|bread|bagel)\b", re.I)
# Odd or branded units nobody in Pakistan would log by.
ODD = re.compile(
    r"mini|slider|bite|kids|child|senior|silver dollar|cubic inch|surface inch|straight cut|shoestring|"
    r"crinkle|McDonald|Subway|Pepperidge|Nabisco|Texas|New Trail|calorie package|drummette",
    re.I,
)
TYPICAL = re.compile(r"\b(regular|medium|any size)\b", re.I)


def _auto_portion(food: usda.UsdaFood, category: str) -> tuple[str, float]:
    """Pick the household portion a person would actually log.

    A natural unit ("1 regular sandwich", "1 piece/slice, any size") of
    10-600 g wins, typical sizes first; whole pizzas, pies and pans, mini
    sizes and branded units never do. Drinks use a cup (a cup derived from
    USDA's own fl oz weight if needed), dressings a tablespoon, anything else
    a cup, and 100 g as the last resort.
    """
    ps = [(label, g) for label, g in food.portions if 0 < g <= 800 and not ODD.search(label)]
    natural = [
        (label, g)
        for label, g in ps
        if label.startswith("1 ") and not MEASURE.search(label) and not WHOLE.search(label) and 10 <= g <= 600
    ]
    if category != "beverages" and natural:
        typical = [p for p in natural if TYPICAL.search(p[0])]
        return (typical or natural)[0]
    if category == "condiments":
        for label, g in ps:
            if re.match(r"1 tablespoon\b", label, re.I):
                return label, g
    for label, g in ps:
        if re.match(r"1 cup\b", label, re.I) and g <= 400:
            return label, g
    if category == "beverages":
        for label, g in ps:
            if re.match(r"1 fl oz\b", label, re.I) and "with ice" not in label:
                return "1 cup (8 fl oz)", round(8 * g, 1)
    return "100 g", 100.0


def _portion(spec: str, food: usda.UsdaFood, category: str = "") -> tuple[str, float]:
    if spec == "auto":
        return _auto_portion(food, category)
    if spec.startswith("usda:"):
        want = spec[5:].lower()
        for label, grams in food.portions:
            if want in label.lower():
                return label, grams
        raise ValueError(f"no USDA portion containing {want!r} for {food.description}")
    label, grams = spec.rsplit("=", 1)
    return label.strip(), float(grams)


# Restaurant chains: USDA analysed the US menu item, so the row says so.
CHAINS = {
    "mcd": "McDonald's", "kfc": "KFC", "popeyes": "Popeyes", "bk": "Burger King", "wendys": "Wendy's",
    "pizzahut": "Pizza Hut", "dominos": "Domino's", "papajohns": "Papa John's", "subway": "Subway",
    "tacobell": "Taco Bell",
}
CHAIN_NOTE = "USDA lab analysis of the US menu item; the Pakistani outlet's recipe and size may differ."

KIND = {"beverages": "beverage", "sweets": "sweet", "snacks": "snack", "breads": "bread", "condiments": "condiment"}


def build(
    foods: dict[str, usda.UsdaFood],
    concepts: list[dict] | None = None,
    prefix: str = "usda_",
    source_name: str = "USDA FoodData Central SR Legacy (2018)",
    default_kind: str = "raw",
    confidence: str = "high",
) -> tuple[list[dict], list[str]]:
    rows, misses = [], []
    for c in concepts if concepts is not None else parse():
        if c["pattern"].startswith("="):  # exact USDA description, no regex escaping needed
            want = c["pattern"][1:].lower()
            matches = [f for f in foods.values() if f.description.lower() == want]
        else:
            rx = re.compile(c["pattern"], re.I)
            matches = [f for f in foods.values() if rx.search(f.description)]
        if not matches:
            misses.append(f"{c['key']}: no USDA match for {c['pattern']}")
            continue
        food = min(matches, key=lambda f: (len(f.description), f.fdc_id))
        n = food.nutrients
        if usda.ENERGY_KCAL not in n:
            misses.append(f"{c['key']}: {food.description} has no energy value")
            continue
        label, grams = _portion(c["portion"], food, c["category"])
        rows.append(
            {
                "key": f"{prefix}{c['key']}",
                "name": c["name"],
                "urdu_name": c["urdu"],
                "category": c["category"],
                "kind": KIND.get(c["category"], default_kind),
                "brand": "",
                "kcal_100g": n.get(usda.ENERGY_KCAL),
                "protein_100g": n.get(usda.PROTEIN),
                "carbs_100g": n.get(usda.CARBS),
                "fat_100g": n.get(usda.FAT),
                "fibre_100g": n.get(usda.FIBRE),
                "sugar_100g": n.get(usda.SUGARS),
                "sugar_basis": "total" if usda.SUGARS in n else "unknown",
                "sodium_mg_100g": n.get(usda.SODIUM),
                "portion_label": label,
                "portion_grams": grams,
                "source_tier": "government_database",
                "source_name": source_name,
                "source_ref": f"fdc_id {food.fdc_id}: {food.description}",
                "licence": USDA_LICENCE,
                "confidence": confidence,
                "notes": "",
            }
        )
        if c["key"].startswith("ff_"):
            rows[-1].update(brand=CHAINS[c["key"].split("_")[1]], notes=CHAIN_NOTE, confidence="medium")
        if not schema.energy_consistent(rows[-1]):
            rows[-1]["notes"] = (rows[-1]["notes"] + " " if rows[-1]["notes"] else "") + (
                "atwater-exempt: USDA derives this energy with food-specific Atwater factors, "
                "so the general 4/4/9 check does not apply."
            )
    return rows, misses
