"""USDA FoodData Central: SR Legacy (April 2018) and FNDDS 2021-2023 (survey). Public domain (CC0 1.0).

Loads every food with its per-100 g energy and macros, plus the household
portions USDA measured in grams (e.g. "1 cup, chopped = 160 g").
"""

from __future__ import annotations

import csv
from dataclasses import dataclass, field
from pathlib import Path

# FoodData Central nutrient ids
ENERGY_KCAL = "1008"
PROTEIN = "1003"
FAT = "1004"
CARBS = "1005"
FIBRE = "1079"
SUGARS = "2000"
SODIUM = "1093"

WANTED = {ENERGY_KCAL, PROTEIN, FAT, CARBS, FIBRE, SUGARS, SODIUM}
# FNDDS food_nutrient.csv uses the legacy nutrient numbers instead of the ids.
LEGACY_NUMBER = {"208": ENERGY_KCAL, "203": PROTEIN, "204": FAT, "205": CARBS, "291": FIBRE, "269": SUGARS, "307": SODIUM}


@dataclass
class UsdaFood:
    fdc_id: str
    description: str
    category: str
    nutrients: dict[str, float] = field(default_factory=dict)
    portions: list[tuple[str, float]] = field(default_factory=list)  # (label, grams)


def _rows(path: Path):
    with path.open(newline="", encoding="utf-8") as f:
        yield from csv.DictReader(f)


def load(root: Path) -> dict[str, UsdaFood]:
    # SR Legacy ships food_category.csv; FNDDS (survey) has none.
    cat_file = root / "food_category.csv"
    categories = {r["id"]: r["description"] for r in _rows(cat_file)} if cat_file.exists() else {}
    foods: dict[str, UsdaFood] = {}
    for r in _rows(root / "food.csv"):
        foods[r["fdc_id"]] = UsdaFood(
            fdc_id=r["fdc_id"],
            description=r["description"],
            category=categories.get(r["food_category_id"], ""),
        )
    legacy = "survey_fndds_food.csv" in {p.name for p in root.iterdir()}
    for r in _rows(root / "food_nutrient.csv"):
        nid = LEGACY_NUMBER.get(r["nutrient_id"]) if legacy else r["nutrient_id"]
        if nid in WANTED and r["fdc_id"] in foods and r["amount"] != "":
            foods[r["fdc_id"]].nutrients[nid] = float(r["amount"])
    units = {r["id"]: r["name"] for r in _rows(root / "measure_unit.csv")}
    for r in _rows(root / "food_portion.csv"):
        food = foods.get(r["fdc_id"])
        if food is None or not r["gram_weight"]:
            continue
        amount = r["amount"] or "1"
        unit = units.get(r["measure_unit_id"], "")
        unit = "" if unit == "undetermined" else unit
        described = (r.get("portion_description") or "").strip()
        if described and described.lower() != "quantity not specified":
            label = described  # FNDDS: "1 cup", "1 slice"
        elif described:
            continue
        else:
            label = " ".join(x for x in (amount, unit, r["modifier"]) if x).strip()
        food.portions.append((label, float(r["gram_weight"])))
    return foods
