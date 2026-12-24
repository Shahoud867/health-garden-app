"""Compute a dish's nutrients from its ingredient weights.

Each ingredient is a USDA raw food from raw_concepts (by key), or an FNDDS
food as "f_<key>" (paneer), weighed raw
and edible (boneless meat, peeled vegetables). Totals are summed, then
divided by the cooked weight for per-100 g values and by the number of
servings for per-serving values. The per-serving numbers depend only on the
ingredients; the per-100 g numbers also depend on the cooked weight, an
estimate stated on every row. calibrate() compares this method with the
laboratory values for dishes that have both, and the report prints the error.

Recipe format (one block per dish):
  @ key | English | Urdu | category | kind | serves=N | serving=label | cooked=grams
  ingredient grams, ingredient grams, ...
  > Method in our own words (never copied from a recipe site).
"""

from __future__ import annotations

import re

NUTRIENTS = ("kcal_100g", "protein_100g", "carbs_100g", "fat_100g", "fibre_100g", "sugar_100g", "sodium_mg_100g")
ADDED_SUGAR = {"sugar", "brown_sugar", "honey", "jam", "milk_condensed", "chocolate_milk_bar", "chocolate_dark"}
SOURCE_NAME = "Health Garden standard recipe, computed from USDA FoodData Central ingredients"
LICENCE = "Recipe: Health Garden (original). Ingredient values: USDA FoodData Central, CC0-1.0"


def parse(text: str) -> list[dict]:
    recipes, cur = [], None
    for raw in text.splitlines():
        line = raw.strip()
        if not line or line.startswith("#"):
            continue
        if line.startswith("@"):
            head = [p.strip() for p in line[1:].split("|")]
            key, name, urdu, category, kind = head[:5]
            opts = dict(p.split("=", 1) for p in head[5:])
            label, grams = opts["serving"].rsplit("=", 1) if "=" in opts["serving"] else (opts["serving"], None)
            cur = {
                "key": key,
                "name": name,
                "urdu": urdu,
                "category": category,
                "kind": kind,
                "serves": int(opts["serves"]),
                "serving_label": label.strip(),
                "cooked_g": float(opts["cooked"]),
                "ingredients": [],
                "method": "",
            }
            recipes.append(cur)
        elif line.startswith(">"):
            cur["method"] = (cur["method"] + " " + line[1:].strip()).strip()
        else:
            for part in line.split(","):
                part = part.strip()
                if not part:
                    continue
                m = re.fullmatch(r"([a-z_0-9]+)\s+([\d.]+)", part)
                if not m:
                    raise ValueError(f"{cur['key']}: bad ingredient {part!r}")
                cur["ingredients"].append((m.group(1), float(m.group(2))))
    return recipes


def compute(recipe: dict, foods: dict[str, dict]) -> dict:
    """Return totals for the whole pot plus per-100 g and per-serving values."""
    total = dict.fromkeys(NUTRIENTS, 0.0)
    raw_weight, added_sugar = 0.0, 0.0
    for key, grams in recipe["ingredients"]:
        food = foods.get(key)
        if food is None:
            raise KeyError(f"{recipe['key']}: unknown ingredient {key}")
        raw_weight += grams
        for n in NUTRIENTS:
            v = food.get(n)
            if v not in (None, ""):
                total[n] += float(v) * grams / 100
        if key in ADDED_SUGAR:
            added_sugar += float(food.get("sugar_100g") or 0) * grams / 100
    cooked = recipe["cooked_g"]
    if not 0.2 * raw_weight <= cooked <= 1.05 * raw_weight:
        raise ValueError(f"{recipe['key']}: cooked weight {cooked} g is implausible for {raw_weight:.0f} g raw")
    per100 = {n: round(total[n] * 100 / cooked, 2) for n in NUTRIENTS}
    serving_g = round(cooked / recipe["serves"], 1)
    return {
        "per100": per100,
        "serving_g": serving_g,
        "per_serving": {n: round(total[n] / recipe["serves"], 1) for n in NUTRIENTS},
        "added_sugar_per_serving": round(added_sugar / recipe["serves"], 1),
        "raw_weight": raw_weight,
    }


def to_row(recipe: dict, result: dict) -> dict:
    p = result["per100"]
    label = recipe["serving_label"]
    return {
        "key": f"hg_{recipe['key']}",
        "name": recipe["name"],
        "urdu_name": recipe["urdu"],
        "category": recipe["category"],
        "kind": recipe["kind"],
        "brand": "",
        "kcal_100g": round(p["kcal_100g"], 1),
        "protein_100g": p["protein_100g"],
        "carbs_100g": p["carbs_100g"],
        "fat_100g": p["fat_100g"],
        "fibre_100g": p["fibre_100g"],
        "sugar_100g": p["sugar_100g"],
        "sugar_basis": "total",
        "sodium_mg_100g": p["sodium_mg_100g"],
        "portion_label": f"{label} ({result['serving_g']:.0f} g)",
        "portion_grams": result["serving_g"],
        "source_tier": "computed_from_recipe",
        "source_name": SOURCE_NAME,
        "source_ref": f"Recipe card hg_{recipe['key']}: {len(recipe['ingredients'])} weighed ingredients, "
        f"{recipe['serves']} servings, cooked weight {recipe['cooked_g']:.0f} g (estimated)",
        "licence": LICENCE,
        "confidence": "medium",
        "notes": "Computed from ingredient weights; cooked weight is an estimate, so per-100 g values "
        "carry more uncertainty than per-serving values.",
    }


def ingredient_text(recipe: dict, names: dict[str, str]) -> str:
    return "\n".join(f"{grams:g} g {names.get(k, k)}" for k, grams in recipe["ingredients"] if k != "water") + (
        "\nWater as needed" if any(k == "water" for k, _ in recipe["ingredients"]) else ""
    )
