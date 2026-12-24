"""30 Pakistani home dishes analysed in a laboratory (top tier).

Khan I, Yasmeen F, Ahmad J, et al. "Developing a meal-planning exchange list
for commonly consumed Pakistani dishes". Progress in Nutrition. Proximate
analysis per 100 g wet basis (Table 2) and energy (Table 3), duplicate
analysis. Values are parsed from the article's text, not typed in, so a
transcription slip cannot creep in; the names below only add the local name.
"""

from __future__ import annotations

import re
from pathlib import Path

SOURCE_NAME = "Khan et al., Progress in Nutrition: meal-planning exchange list for Pakistani dishes"
LICENCE = "Factual values cited from a peer-reviewed article"

# English name as printed -> (name shown in the app, Urdu)
NAMES = {
    "Potato meat": ("Aloo gosht", "آلو گوشت"),
    "Beef korma": ("Beef korma", "بیف قورمہ"),
    "Bringels": ("Baingan (brinjal curry)", "بینگن"),
    "Okra": ("Bhindi (okra curry)", "بھنڈی"),
    "Slit chick pea lentils": ("Chana daal", "چنے کی دال"),
    "Chapli kabab": ("Chapli kabab", "چپلی کباب"),
    "Chicken biryani": ("Chicken biryani", "چکن بریانی"),
    "Chicken karahi": ("Chicken karahi", "چکن کڑاہی"),
    "Vegetable rice": ("Vegetable pulao", "سبزی پلاؤ"),
    "Gram/ Chick pea": ("Chanay (chickpea curry)", "چنے"),
    "Slit chick pea lentil with bottle gourd": ("Daal kaddu (chana daal with bottle gourd)", "دال کدو"),
    "Mash bean": ("Daal mash", "دال ماش"),
    "Fish": ("Fish curry", "مچھلی کا سالن"),
    "Haleem": ("Haleem", "حلیم"),
    "Colocassia with minced beef": ("Arvi qeema", "اروی قیمہ"),
    "Liver": ("Kaleji (liver)", "کلیجی"),
    "Minced beef with bitter gourd": ("Karela qeema", "کریلا قیمہ"),
    "Yogurt curry with pakoras": ("Kadhi pakora", "کڑھی پکوڑا"),
    "Meat balls curry": ("Koftay (meatball curry)", "کوفتے"),
    "Kidney beans": ("Lobia (red bean curry)", "لوبیا"),
    "Macroni with minced beef": ("Macaroni qeema", "میکرونی قیمہ"),
    "Mix masoor and moong lentils": ("Peeti daal (masoor and moong)", "پیٹھی دال"),
    "Mix vegetable": ("Mix sabzi", "مکس سبزی"),
    "Mutton karahi": ("Mutton karahi", "مٹن کڑاہی"),
    "Beef nihari": ("Beef nihari", "بیف نہاری"),
    "Spinach": ("Palak (spinach curry)", "پالک"),
    "Beef pulao": ("Beef pulao (pulao gosht)", "پلاؤ گوشت"),
    "Minced beef with capsicum": ("Shimla mirch qeema", "شملہ مرچ قیمہ"),
    "Simple rice": ("Plain pulao rice (cooked with oil and onion)", "سادہ چاول"),
    "Ridge gourd": ("Tori (ridge gourd curry)", "توری"),
}
RICE = {"Chicken biryani", "Vegetable rice", "Beef pulao", "Simple rice"}
NUM = r"([\d.]+)±[\d.]+"


def _clean(text: str) -> str:
    return re.sub(r"\s+", " ", text)


def load(path: Path) -> list[dict]:
    text = path.read_text(encoding="utf-8")
    t2 = text[text.index("Table 2. Proximate") : text.index("*V alues are mean ± SD")]
    t3 = text[text.index("Table 3. Energy content") : text.index("*V alues are mean±SD")]
    t3 = _clean(t3)
    rows = []
    for name, (shown, urdu) in NAMES.items():
        m2 = re.search(rf"^{re.escape(name)} {NUM} {NUM} {NUM} {NUM} {NUM}\s*$", t2, re.M)
        if not m2:
            raise ValueError(f"Table 2 row not found: {name}")
        _moist, _ash, fat, prot, carbs = (float(x) for x in m2.groups())
        m3 = re.search(rf"{re.escape(name)} [\d. ]+? ([\d.]+)±[\d.]+", t3)
        if not m3:
            raise ValueError(f"Table 3 row not found: {name}")
        kcal = float(m3.group(1))
        rows.append(
            {
                "key": "pk_lab_" + re.sub(r"[^a-z]+", "_", name.lower()).strip("_"),
                "name": shown,
                "urdu_name": urdu,
                "category": "rice" if name in RICE else "dishes",
                "kind": "dish",
                "brand": "",
                "kcal_100g": kcal,
                "protein_100g": prot,
                "carbs_100g": carbs,
                "fat_100g": fat,
                "fibre_100g": None,
                "sugar_100g": None,
                "sugar_basis": "unknown",
                "sodium_mg_100g": None,
                "portion_label": "100 g",
                "portion_grams": 100.0,
                "source_tier": "lab_analysis_pk",
                "source_name": SOURCE_NAME,
                "source_ref": f"Tables 2 and 3: {name}",
                "licence": LICENCE,
                "confidence": "high",
                "notes": "Home-cooked in Peshawar, mean of duplicate laboratory analysis.",
            }
        )
    return rows
