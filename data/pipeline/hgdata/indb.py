"""Indian Nutrient Databank (INDB): 1,014 standardised South Asian recipes.

Source: github.com/lindsayjaacks/Indian-Nutrient-Databank-INDB- . The paper
(Vijayakumar et al.) is CC BY 4.0 and states the databank is publicly and
freely available; every row and the NOTICE file attribute it. Values are per
100 g of the cooked dish, computed by INDB from IFCT 2017 / UK composition
data with yield factors. The serving size is INDB's own (energy per serving
divided by energy per 100 g); a serving whose implied weight is implausible
for its household unit is not trusted and the row falls back to 100 g.
"""

from __future__ import annotations

import os
import re
import sys
from pathlib import Path

SOURCE_NAME = "Indian Nutrient Databank (INDB), 2024"
LICENCE = "CC BY 4.0 (Vijayakumar et al., Indian Nutrient Databank)"

# Not halal, or alcoholic: never offered in this app.
EXCLUDE = re.compile(
    r"\b(pork|ham|bacon|lard|sausage|salami|pepperoni|beer|wine|rum|vodka|whisk(e)?y|brandy|"
    r"cocktail|liqueur|sangria|mojito|margarita|pina colada|toddy|feni)\b",
    re.I,
)

# Plausible gram ranges for INDB household units (what one serving can weigh).
# Plausible weight, in grams, of one serving of each INDB serving unit. INDB's
# own serving weights are sometimes far off for countable items (its cutlets
# imply 180-350 g each, a "cake" 700 g); a serving outside its range is shown
# per 100 g instead, with a note.
UNIT_RANGE = {
    "tea cup": (60, 250), "cup": (100, 300), "glass": (150, 350), "tall glass": (200, 400),
    "juice glass": (100, 300), "small bowl": (60, 300), "bowl": (100, 400),
    "medium bowl": (100, 400), "soup bowl": (150, 400), "curry bowl": (150, 400),
    "plate": (100, 450), "medium plate": (100, 450), "small plate": (60, 350), "dish": (100, 400),
    "tablespoon": (5, 25), "teaspoon": (2, 8),
    "piece": (5, 250), "large piece": (50, 300), "slice": (20, 200), "large slice": (50, 250),
    "triangle": (20, 120), "toasted triangle": (20, 120), "square": (15, 120),
    "biscuit": (5, 40), "cookie": (8, 60), "cookies": (8, 60),
    "cutlet": (30, 150), "tikki": (30, 150), "patty": (40, 150), "vada": (25, 120),
    "samosa": (40, 150), "kachori": (30, 120), "pakora": (10, 80), "bonda": (25, 100),
    "kabab": (25, 150), "kebab": (25, 150), "kofta": (15, 80), "chop": (40, 200), "chops": (40, 200),
    "fillet": (60, 250), "chicken breast": (100, 250), "egg": (40, 130), "omelette": (50, 200),
    "roll": (40, 200), "spring roll": (30, 150), "kaathi roll": (80, 250), "sandwich": (50, 250),
    "burger": (100, 300), "bun": (30, 120), "bread roll": (30, 120),
    "roti": (25, 90), "chapati": (25, 90), "parantha": (50, 180), "naan": (60, 200),
    "poori": (15, 80), "bhatura": (50, 160), "thepla": (25, 90), "dosa": (40, 200),
    "idli": (25, 60), "uttapam": (60, 200), "cheela": (30, 150), "pancake": (30, 150),
    "dhokla": (20, 100), "appam": (40, 150),
    "ladoo": (15, 60), "burfi": (15, 60), "gulab jamun": (20, 80), "tart": (20, 120),
    "pastry": (30, 150), "pie": (60, 250), "cake": (40, 150), "kulfi": (40, 120), "flan": (60, 200),
}
DEFAULT_RANGE = (3, 450)
# No single serving is credible above this.
MAX_SERVING_KCAL = 1200

# INDB computes fried dishes as if all the frying oil were eaten (its poori is
# 78 g fat per 100 g; a real one is about 20 g), so those rows are wrong by two
# to four times even though their macros add up. A dish above this fat level
# is rejected, unless it is a food that really is that fatty.
MAX_DISH_FAT_100G = 30
FATTY_BY_NATURE = re.compile(
    r"pickle|achar|chutney|mayonnaise|dressing|baghar|tadka|tadaka|pastry|cookie|biscuit|"
    r"burfi|barfi|chikki|\bnuts?\b|walnut|almond|cashew|peanut butter|\bghee\b|\bbutter\b",
    re.I,
)
FATTY_MAX_100G = 85


def implausible(row: dict) -> str:
    """Why an INDB row cannot be trusted, or "" if it can."""
    fat = row.get("fat_100g")
    if fat is None:
        return ""
    limit = FATTY_MAX_100G if FATTY_BY_NATURE.search(row["name"]) else MAX_DISH_FAT_100G
    if fat > limit:
        return (
            f"INDB fat {fat:g} g/100 g is not credible for this dish (limit {limit} g): INDB counts all "
            "deep-frying oil as eaten"
        )
    return ""

# Found by cross-checking every INDB row against same-named rows from other
# sources (2026-12-24). INDB weighs the cooked dish with water that is poured
# away: its boiled egg is 50 g egg + 100 g "water enough to immerse", so
# 45 kcal per 100 g instead of about 150.
DISCARDED_WATER = {"ASC056": "INDB counts the boiling water, which is poured away, as part of the food"}
# Correct values under a misleading name: these are the prepared dish, not the
# dry ingredient the name suggests.
RENAME = {
    "ASC002": "Instant coffee with milk and sugar (prepared)",
    "ASC052": "Rice flakes with milk and sugar (Chiwda/Aval, prepared)",
}

DRINK = re.compile(r"\b(tea|coffee|chai|juice|lassi|sharbat|shake|smoothie|drink|soda|lemonade|milk)\b", re.I)
SWEET = re.compile(
    r"halwa|kheer|barfi|burfi|ladoo|laddu|jalebi|gulab|rasgulla|rasmalai|payasam|kulfi|cake|cookie|biscuit|"
    r"pudding|custard|ice cream|sheera|sweet|mithai|peda|sandesh|chikki|trifle|brownie|muffin|pie|tart",
    re.I,
)
BREAD = re.compile(r"roti|chapati|paratha|naan|puri|poori|bhatura|kulcha|bread|thepla|phulka|dosa|appam", re.I)
SNACK = re.compile(r"samosa|pakora|pakoda|bhajji|bhaji|chaat|tikki|vada|cutlet|kachori|sandwich|roll|pattice|chips", re.I)
RICE = re.compile(r"biryani|pulao|pulav|rice|khichdi|khitchdi|khichri", re.I)
CONDIMENT = re.compile(r"chutney|pickle|achar|raita|sauce|dip|masala powder|podi", re.I)


def _kind(name: str) -> tuple[str, str]:
    if DRINK.search(name) and not re.search(r"milk (cake|barfi|peda)", name, re.I):
        return "beverages", "beverage"
    if CONDIMENT.search(name):
        return "condiments", "condiment"
    if SWEET.search(name):
        return "sweets", "sweet"
    if BREAD.search(name):
        return "breads", "bread"
    if SNACK.search(name):
        return "snacks", "snack"
    if RICE.search(name):
        return "rice", "dish"
    return "dishes", "dish"


def _sheet(path: Path) -> list[dict]:
    # openpyxl is a build-time dependency only; HG_PYLIB may point at a folder holding it.
    if os.environ.get("HG_PYLIB"):
        sys.path.insert(0, os.environ["HG_PYLIB"])
    import openpyxl  # noqa: PLC0415

    ws = openpyxl.load_workbook(path, read_only=True).worksheets[0]
    it = ws.iter_rows(values_only=True)
    head = [str(h) for h in next(it)]
    return [dict(zip(head, r)) for r in it]


def _num(v) -> float | None:
    if v is None or v == "" or str(v).lower() in ("nan", "none"):
        return None
    return float(v)


def load(src: Path) -> tuple[list[dict], dict[str, list[dict]], list[str]]:
    """Return (food rows, ingredients by INDB code, skipped notes)."""
    foods = _sheet(src / "indb_INDB.xlsx")
    ingredients: dict[str, list[dict]] = {}
    for r in _sheet(src / "indb_recipes.xlsx"):
        ingredients.setdefault(str(r["recipe_code"]), []).append(
            {"name": str(r["food_name"]), "amount": str(r["amount"]), "unit": str(r["unit"])}
        )
    links = {str(r["Food Code"]): str(r["Link"]) for r in _sheet(src / "indb_recipe_links.xlsx")}
    rows, skipped = [], []
    for f in foods:
        code, name = str(f["food_code"]), str(f["food_name"]).strip()
        if code in DISCARDED_WATER:
            skipped.append(f"indb {code} {name}: {DISCARDED_WATER[code]}")
            continue
        name = RENAME.get(code, name)
        if EXCLUDE.search(name) or any(EXCLUDE.search(i["name"]) for i in ingredients.get(code, [])):
            skipped.append(f"indb {code} {name}: not halal or alcoholic")
            continue
        kcal = _num(f["energy_kcal"])
        unit = str(f.get("servings_unit") or "").strip()
        per_serving = _num(f.get("unit_serving_energy_kcal"))
        label, grams, note = "100 g", 100.0, ""
        if kcal and per_serving and unit and unit.lower() != "none":
            g = per_serving / kcal * 100
            lo, hi = UNIT_RANGE.get(unit.lower(), DEFAULT_RANGE)
            if lo <= g <= hi and per_serving <= MAX_SERVING_KCAL:
                label, grams = f"1 {unit}", round(g, 1)
            else:
                note = (
                    f"INDB serving '1 {unit}' implies {g:.0f} g and {per_serving:.0f} kcal, outside "
                    f"{lo}-{hi} g or over {MAX_SERVING_KCAL} kcal; shown per 100 g. "
                )
        category, kind = _kind(name)
        ref = f"INDB {code}: {name}"
        if code in links:
            ref += f" (recipe: {links[code]})"
        rows.append(
            {
                "key": f"indb_{code.lower()}",
                "name": name,
                "urdu_name": "",
                "category": category,
                "kind": kind,
                "brand": "",
                "kcal_100g": round(kcal, 1) if kcal is not None else None,
                "protein_100g": _r(f["protein_g"]),
                "carbs_100g": _r(f["carb_g"]),
                "fat_100g": _r(f["fat_g"]),
                "fibre_100g": _r(f["fibre_g"]),
                "sugar_100g": _r(f["freesugar_g"]),
                "sugar_basis": "free",
                "sodium_mg_100g": _r(f["sodium_mg"]),
                "portion_label": label,
                "portion_grams": grams,
                "source_tier": "national_databank",
                "source_name": SOURCE_NAME,
                "source_ref": ref,
                "licence": LICENCE,
                "confidence": "medium",
                "notes": (note + "Indian standardised recipe; home versions vary.").strip(),
            }
        )
    return rows, ingredients, skipped


def _r(v) -> float | None:
    n = _num(v)
    return None if n is None else round(n, 2)
