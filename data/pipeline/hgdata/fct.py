"""Pakistan Food Composition Table 2001, from a third-party text transcription.

The transcription (github.com/Faraz739/Food_Composition_Table, app.py) is
treated strictly as data: the file is read as text and only two literals are
parsed with ast.literal_eval, which evaluates no code. The numbers belong to
the original table (Government of Pakistan, Planning Commission Nutrition
Wing / NIH, 2001), which is what every row cites. The transcriber's own
misprint list (SUSPECT) is honoured: a row whose energy is flagged is dropped.
"""

from __future__ import annotations

import ast
import re
from pathlib import Path

SOURCE_NAME = "Food Composition Table for Pakistan (2001), Planning Commission / NIH"
LICENCE = "Factual values cited from a Government of Pakistan publication (2001)"

CATEGORY = {
    "Cereal and Cereal Products": ("grains", "raw"),
    "Legumes": ("pulses", "raw"),
    "Vegetables": ("vegetables", "raw"),
    "Roots and Tubers": ("vegetables", "raw"),
    "Spices and Condiments": ("spices", "condiment"),
    "Fruits": ("fruits", "raw"),
    "Nuts and Dry Fruits": ("nuts", "raw"),
    "Dairy Products": ("dairy", "raw"),
    "Meat and Meat Products": ("meat", "raw"),
    "Fish": ("fish", "raw"),
    "Eggs": ("eggs", "raw"),
    "Fats and Oils": ("fats", "raw"),
    "Sugars, Sweets and Beverages": ("sweets", "sweet"),
}
# FCT items that are the same raw food as a USDA concept (reviewed by hand).
# USDA is kept (it also gives sugar, sodium and household portions); the FCT
# energy becomes a cross-check note and its local name a search alias.
# Pairs that only look alike stay separate: FCT "lobster (jhenga)" (jhenga is
# prawn), flours versus whole grains, and real vermicelli versus pasta.
SAME_AS = {
    1: None, 15: "atta_wholewheat", 17: "suji", 32: "masoor_raw", 34: "moong_raw", 36: "mash_raw",
    45: "bottle_gourd", 47: "eggplant", 48: "cauliflower", 49: "cucumber", 53: "lettuce", 57: "mint_leaves",
    59: "capsicum", 63: "tomato", 65: "beetroot", 66: "carrot", 67: "arvi", 68: "garlic", 69: "ginger",
    70: "onion", 71: "potato_raw", 73: "turnip", 75: "cardamom", 76: "cinnamon", 77: "cumin",
    81: "coriander_seed", 83: "apple", 85: "banana", 87: "dates", 89: "fig", 90: "grapes", 91: "grapes",
    92: "guava", 94: "lemon", 95: "lychee", 98: "loquat", 99: "mango", 100: "melon", 101: "watermelon",
    103: "mandarin", 104: "mandarin", 105: "orange", 106: "peach", 108: "persimmon", 109: "pineapple",
    110: "plum", 112: "papaya", 118: "fennel", 121: "cashews", 126: "peanuts", 127: "sesame",
    130: "dahi", 133: "milk_buffalo", 135: "milk_goat", 142: "beef_liver", 154: "crab", 164: "egg_white",
    165: "egg_yolk", 166: "egg_whole", 167: "egg_boiled", 170: "egg_desi_duck", 172: "butter", 173: "ghee",
    185: "sugar", 188: "honey",
}
BEVERAGE_WORDS = re.compile(r"juice|beverage|tea|coffee|sharbat|squash|drink", re.I)


def _literal(text: str, start: str, end_line: str) -> object:
    i = text.index(start) + len(start) - 1  # keep the opening bracket
    j = text.index(end_line, i)
    return ast.literal_eval(text[i : j + 2].strip())  # j is the newline before the closer


def _suspect_energy_ids(text: str) -> set[int]:
    m = re.search(r"^SUSPECT = (\{.*\})$", text, re.M)
    pairs = ast.literal_eval(m.group(1)) if m else set()
    return {i for i, field in pairs if field == "energy"}


def _f(v: str) -> float | None:
    v = v.strip()
    return None if v in ("", "-") else float(v)


def load(path: Path) -> tuple[list[dict], list[str]]:
    text = path.read_text(encoding="utf-8")
    raw = _literal(text, "RAW = {", "\n}\n")
    trad = _literal(text, "TRAD = [", "\n]\n")
    bad_energy = _suspect_energy_ids(text)
    rows, skipped = [], []
    for cat, block in raw.items():
        category, kind = CATEGORY[cat]
        for line in block.strip().splitlines():
            fid, name, local, sci, prox, _micros = line.split("|")
            energy, _moist, prot, fat, carbs, fibre, _ash = (_f(x) for x in prox.split(","))
            if int(fid) in bad_energy:
                skipped.append(f"fct {fid} {name}: energy flagged as a misprint")
                continue
            row_kind = "beverage" if BEVERAGE_WORDS.search(name) and kind == "sweet" else kind
            label = f"{name} ({local.lower()})" if local and local.lower() not in name.lower() else name
            rows.append(
                {
                    "key": f"fct_{int(fid):03d}",
                    "name": label,
                    "urdu_name": "",
                    "category": "beverages" if row_kind == "beverage" else category,
                    "kind": row_kind,
                    "brand": "",
                    "kcal_100g": energy,
                    "protein_100g": prot,
                    "carbs_100g": carbs,
                    "fat_100g": fat,
                    "fibre_100g": fibre,
                    "sugar_100g": None,
                    "sugar_basis": "unknown",
                    "sodium_mg_100g": None,
                    "portion_label": "100 g",
                    "portion_grams": 100.0,
                    "source_tier": "government_database",
                    "source_name": SOURCE_NAME,
                    "source_ref": f"FCT 2001 item {fid}" + (f" ({sci})" if sci else ""),
                    "licence": LICENCE,
                    "confidence": "medium",
                    "notes": "Values per 100 g edible portion as printed in 2001.",
                }
            )
            if SAME_AS.get(int(fid)):
                rows[-1]["same_as"] = f"usda_{SAME_AS[int(fid)]}"
    for i, (name, nutrients, _recipe) in enumerate(trad, start=1):
        # Only the proximate values are used; the recipe text is not copied.
        def grab(label: str) -> float | None:
            m = re.search(rf"{label}\s+([\d.]+)", nutrients)
            return float(m.group(1)) if m else None

        kcal = float(re.match(r"\s*([\d.]+)\s*kcal", nutrients).group(1))
        rows.append(
            {
                "key": f"fct_trad_{i:02d}",
                "name": name,
                "urdu_name": "",
                "category": "dishes",
                "kind": "dish",
                "brand": "",
                "kcal_100g": kcal,
                "protein_100g": grab("protein"),
                "carbs_100g": grab("carbohydrate"),
                "fat_100g": grab("fat"),
                "fibre_100g": grab("fibre"),
                "sugar_100g": None,
                "sugar_basis": "unknown",
                "sodium_mg_100g": None,
                "portion_label": "100 g",
                "portion_grams": 100.0,
                "source_tier": "government_database",
                "source_name": SOURCE_NAME,
                "source_ref": f"FCT 2001, traditional dishes section: {name}",
                "licence": LICENCE,
                "confidence": "medium",
                "notes": "Analysed home recipe, per 100 g as served.",
            }
        )
    return rows, skipped
