"""Ingredient prices from the Pakistan Bureau of Statistics weekly SPI.

Source: PBS, Sensitive Price Indicator, Appendix-A "Consumer prices of
essential items", week ended 17-12-2026, column "National Average" (the
average of 17 cities). The file is kept outside the repository; its URL and
SHA-256 are in data/SOURCES.md. Read as data only.

A recipe gets a cost only when SPI prices cover at least COVERAGE_MIN of its
solid ingredients by weight (water and the small seasonings in MINOR are not
counted). Seasonings are left out of the cost, and the label says so. Below
the threshold the cost stays empty: an unknown cost is never guessed.
"""

from __future__ import annotations

import os
import sys
from pathlib import Path

FILE_NAME = "Annex_17.12.2026.xlsx"
WEEK = "week ended 17 Dec 2026"
COST_BASIS = (
    f"Home-cooked ingredient cost at PBS SPI national average prices ({WEEK}); "
    "spices and herbs not included. Prices change; treat as a guide."
)
COVERAGE_MIN = 0.9

# Edible weights used to turn "per dozen" prices into per kg.
EGG_EDIBLE_KG = 0.050  # USDA FoodData Central: egg, whole, large = 50 g edible
BANANA_EDIBLE_KG = 0.118  # USDA FoodData Central: banana, medium = 118 g edible
OIL_KG_PER_LITRE = 0.92  # vegetable oil density
MILK_KG_PER_LITRE = 1.03
# Live-to-dressed yield for broilers. SPI prices live birds only; the
# dressed share is an assumption flagged for review in MANUAL_STEPS.
BROILER_DRESSED_YIELD = 0.70

# SPI item number -> divisor that turns the printed unit price into PKR per kg.
SPI_PER_KG = {
    1: 20.0,  # wheat flour bag 20 kg
    2: 1.0,  # rice basmati broken, 1 kg
    5: 1.0,  # beef with bone, 1 kg
    6: 1.0,  # mutton, 1 kg
    7: BROILER_DRESSED_YIELD,  # chicken live, 1 kg -> dressed
    8: MILK_KG_PER_LITRE,  # milk fresh, 1 litre
    9: 1.0,  # dahi, 1 kg
    10: 0.39,  # powdered milk 390 g
    11: 12 * EGG_EDIBLE_KG,  # eggs, dozen
    12: 1.0,  # mustard oil, 1 kg
    13: 5 * OIL_KG_PER_LITRE,  # cooking oil 5 litre tin
    15: 1.0,  # vegetable ghee 1 kg pouch
    16: 12 * BANANA_EDIBLE_KG,  # bananas, dozen
    17: 1.0,  # masoor
    18: 1.0,  # moong
    19: 1.0,  # mash
    20: 1.0,  # gram (chana) dal
    21: 1.0,  # potatoes
    22: 1.0,  # onions
    23: 1.0,  # tomatoes
    24: 1.0,  # sugar
    25: 1.0,  # gur
    26: 0.8,  # salt 800 g
    27: 0.2,  # chilli powder 200 g
    28: 1.0,  # garlic
    29: 0.19,  # tea 190 g
}

# Health Garden ingredient key -> SPI item number.
KEY_TO_SPI = {
    "atta_wholewheat": 1, "maida": 1, "rice_basmati_raw": 2,
    "beef_raw": 5, "beef_mince_raw": 5, "beef_shank": 5, "beef_lean_raw": 5, "beef_trotters_tripe": 5,
    "mutton_raw": 6, "mutton_lean_raw": 6, "mutton_mince": 6, "lamb_leg": 6,
    "chicken_meat_raw": 7, "chicken_breast_raw": 7, "chicken_whole_raw": 7, "chicken_mince": 7,
    "milk_whole": 8, "dahi": 9, "milk_powder": 10, "egg_whole": 11, "egg_boiled": 11,
    "oil_mustard": 12, "oil_vegetable": 13, "ghee": 15, "banana": 16,
    "masoor_raw": 17, "moong_raw": 18, "mash_raw": 19, "chana_dal_raw": 20, "chana_raw": 20,
    "potato_raw": 21, "potato_boiled": 21, "onion": 22, "tomato": 23, "sugar": 24,
    "red_chilli_powder": 27, "salt": 26, "garlic": 28, "tea_black": 29,
}  # fmt: skip

# Not priced and not counted against coverage: water and small seasonings.
MINOR = {
    "water", "turmeric", "cumin", "coriander_seed", "curry_powder", "black_pepper", "cardamom", "cloves",
    "cinnamon", "bay_leaf", "fennel", "nutmeg", "saffron", "mustard_seed", "fenugreek_seed", "poppy_seed",
    "nigella_like_poppy", "ginger_powder", "baking_powder", "baking_soda", "yeast", "mint_leaves",
    "coriander_leaves", "green_chilli", "ginger", "lemon_juice", "vinegar", "soy_sauce", "ketchup",
    "chili_sauce", "tomato_paste", "tea_green", "salt", "red_chilli_powder", "garlic",
}  # fmt: skip


def load(src: Path) -> dict[int, float]:
    """SPI item number -> PKR per kg, or {} when the file is not present."""
    path = src / "pbs_spi" / FILE_NAME
    if not path.exists():
        return {}
    if os.environ.get("HG_PYLIB"):
        sys.path.insert(0, os.environ["HG_PYLIB"])
    import openpyxl  # noqa: PLC0415

    wb = openpyxl.load_workbook(path, read_only=True, data_only=True)
    ws = wb["Appendix-A"]
    rows = list(ws.iter_rows(values_only=True))
    # The national average sits in the last city block, in the column whose
    # header reads "National Average" (its AVG sub-column is one to the right).
    header_idx = [i for i, r in enumerate(rows) if r and r[0] == "SL." and "National Average" in r]
    if not header_idx:
        raise ValueError("SPI file: no 'National Average' header found")
    start = header_idx[-1]
    col = rows[start].index("National Average") + 1
    out: dict[int, float] = {}
    for r in rows[start + 1 :]:
        if r and isinstance(r[0], (int, float)) and isinstance(r[1], str) and int(r[0]) in SPI_PER_KG:
            v = r[col]
            if isinstance(v, (int, float)) and v > 0:
                out[int(r[0])] = float(v) / SPI_PER_KG[int(r[0])]
    return out


def recipe_cost(ingredients: list[tuple[str, float]], serves: int, per_kg: dict[int, float]) -> int | None:
    """PKR per serving, rounded to 5, or None when prices cover too little."""
    if not per_kg:
        return None
    priced_g = counted_g = cost = 0.0
    for key, grams in ingredients:
        spi = KEY_TO_SPI.get(key)
        if spi is not None and spi in per_kg:
            cost += grams / 1000 * per_kg[spi]
        if key in MINOR:
            continue
        counted_g += grams
        if spi is not None and spi in per_kg:
            priced_g += grams
    if counted_g == 0 or priced_g / counted_g < COVERAGE_MIN:
        return None
    return max(5, int(round(cost / serves / 5) * 5))
