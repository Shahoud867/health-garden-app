"""Unit tests for the food-data pipeline. Stdlib only: python -m unittest discover -s tests"""

from __future__ import annotations

import json
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from hgdata import fct, indb, merge, off, pkstudy, raw_build, recipe_calc, schema, usda  # noqa: E402
import to_sql  # noqa: E402


def row(**over) -> dict:
    base = {
        "key": "t_1",
        "name": "Test food",
        "urdu_name": "",
        "aliases": "",
        "category": "dishes",
        "kind": "dish",
        "brand": "",
        "kcal_100g": 200.0,
        "protein_100g": 10.0,
        "carbs_100g": 20.0,
        "fat_100g": 8.9,
        "fibre_100g": 1.0,
        "sugar_100g": 2.0,
        "sugar_basis": "total",
        "sodium_mg_100g": 300.0,
        "portion_label": "1 bowl",
        "portion_grams": 250.0,
        "source_tier": "government_database",
        "source_name": "Test source",
        "source_ref": "ref 1",
        "licence": "CC0",
        "confidence": "high",
        "notes": "",
    }
    base.update(over)
    return base


class GateTests(unittest.TestCase):
    def test_consistent_row_passes(self):
        self.assertEqual(schema.problems(row()), [])

    def test_energy_that_disagrees_with_macros_is_rejected(self):
        self.assertTrue(any("energy" in p for p in schema.problems(row(kcal_100g=31.0))))

    def test_fibre_inclusive_carbs_are_accepted(self):
        # 4*5 + 4*60 + 9*2 = 278, but 20 g of the carbs is fibre at ~2 kcal/g: 238.
        r = row(kcal_100g=238.0, protein_100g=5.0, carbs_100g=60.0, fat_100g=2.0, fibre_100g=20.0)
        self.assertEqual(schema.problems(r), [])

    def test_exempt_note_skips_only_the_energy_check(self):
        r = row(kcal_100g=31.0, notes="atwater-exempt: test")
        self.assertEqual(schema.problems(r), [])

    def test_impossible_values_are_rejected(self):
        self.assertTrue(schema.problems(row(sugar_100g=30.0)))  # more sugar than carbs
        self.assertTrue(schema.problems(row(protein_100g=60.0, carbs_100g=40.0, fat_100g=10.0, kcal_100g=490)))
        self.assertTrue(schema.problems(row(kcal_100g=950.0)))
        self.assertTrue(schema.problems(row(portion_grams=None)))
        self.assertTrue(schema.problems(row(source_ref="")))
        self.assertTrue(schema.problems(row(source_tier="blog")))

    def test_per_portion_scales_and_rounds(self):
        pp = schema.per_portion(row())
        self.assertEqual(pp["calories"], 500)
        self.assertEqual(pp["protein_g"], 25.0)


class MergeTests(unittest.TestCase):
    def test_better_tier_wins_and_the_other_name_becomes_an_alias(self):
        lab = row(key="pk_1", name="Aloo gosht", source_tier="lab_analysis_pk")
        computed = row(key="hg_1", name="Gosht aloo", source_tier="computed_from_recipe", kcal_100g=210.0,
                       fat_100g=10.0)  # fmt: skip
        kept, rejected = merge.merge([[computed], [lab]])
        self.assertEqual([r["key"] for r in kept], ["pk_1"])
        self.assertIn("Gosht aloo", kept[0]["aliases"])
        self.assertIn("Cross-check", kept[0]["notes"])
        self.assertEqual(rejected[0]["key"], "hg_1")

    def test_reviewed_same_as_map_folds_rows_together(self):
        a = row(key="usda_mango", name="Mango (aam)")
        b = row(key="fct_099", name="Mango ripe", same_as="usda_mango")
        kept, rejected = merge.merge([[a], [b]])
        self.assertEqual(len(kept), 1)
        self.assertIn("Mango ripe", kept[0]["aliases"])
        self.assertIn("reviewed map", rejected[0]["reason"])

    def test_a_cooked_dish_never_swallows_the_raw_ingredient(self):
        # "curry" is a stop word, so both names reduce to "bhindi okra";
        # before this rule, raw okra vanished from the data.
        curry = row(key="pk_lab_okra", name="Bhindi (okra curry)", source_tier="lab_analysis_pk",
                    kcal_100g=158.0, protein_100g=2.0, carbs_100g=8.0, fat_100g=13.0)  # fmt: skip
        raw = row(key="usda_okra", name="Okra (bhindi)", kind="raw", kcal_100g=33.0,
                  protein_100g=1.9, carbs_100g=7.5, fat_100g=0.2, fibre_100g=3.2, sugar_100g=1.5)  # fmt: skip
        kept, rejected = merge.merge([[curry], [raw]])
        self.assertEqual(sorted(r["key"] for r in kept), ["pk_lab_okra", "usda_okra"])
        self.assertEqual(rejected, [])
        self.assertNotIn("Cross-check", kept[0]["notes"] + kept[1]["notes"])

    def test_names_with_swapped_words_but_far_apart_energy_stay_separate(self):
        # "Chocolate milk" and "Milk chocolate" share a name key; before this
        # rule the drink was folded into the 535 kcal sweet.
        bar = row(key="usda_milk_choc_bar", name="Milk chocolate", kind="sweet", kcal_100g=535.0,
                  protein_100g=7.7, carbs_100g=59.4, fat_100g=29.7)  # fmt: skip
        drink = row(key="usda_choc_milk", name="Chocolate milk", kind="beverage", kcal_100g=83.0,
                    protein_100g=3.2, carbs_100g=10.3, fat_100g=3.4)  # fmt: skip
        kept, rejected = merge.merge([[bar], [drink]])
        self.assertEqual(sorted(r["key"] for r in kept), ["usda_choc_milk", "usda_milk_choc_bar"])
        self.assertEqual(rejected, [])

    def test_packaged_products_never_collapse(self):
        a = row(key="off_1", name="Biscuit", kind="packaged", brand="A", source_tier="product_label")
        b = row(key="off_2", name="Biscuit", kind="packaged", brand="B", source_tier="product_label")
        kept, _ = merge.merge([[a, b]])
        self.assertEqual(len(kept), 2)

    def test_rows_failing_a_gate_are_rejected_with_the_reason(self):
        kept, rejected = merge.merge([[row(kcal_100g=31.0)]])
        self.assertEqual(kept, [])
        self.assertIn("energy", rejected[0]["reason"])


FOODS = {
    "flour": {"kcal_100g": 360, "protein_100g": 10, "carbs_100g": 75, "fat_100g": 1, "fibre_100g": 3,
              "sugar_100g": 0, "sodium_mg_100g": 2},
    "sugar": {"kcal_100g": 387, "protein_100g": 0, "carbs_100g": 100, "fat_100g": 0, "fibre_100g": 0,
              "sugar_100g": 100, "sodium_mg_100g": 1},
    "water": {"kcal_100g": 0, "protein_100g": 0, "carbs_100g": 0, "fat_100g": 0},
}  # fmt: skip
RECIPE = """
@ test_halwa | Test halwa | حلوہ | sweets | sweet | serves=4 | serving=1 bowl | cooked=400
flour 100, sugar 100, water 300
> Cook it.
"""


class RecipeTests(unittest.TestCase):
    def test_per_serving_values_are_the_pot_divided_by_servings(self):
        rc = recipe_calc.parse(RECIPE)[0]
        res = recipe_calc.compute(rc, FOODS)
        self.assertEqual(res["per_serving"]["kcal_100g"], round((360 + 387) / 4, 1))
        self.assertEqual(res["serving_g"], 100.0)
        self.assertEqual(res["added_sugar_per_serving"], 25.0)
        self.assertAlmostEqual(res["per100"]["kcal_100g"], (360 + 387) / 4, places=1)

    def test_an_implausible_cooked_weight_is_refused(self):
        rc = recipe_calc.parse(RECIPE.replace("cooked=400", "cooked=60"))[0]
        with self.assertRaises(ValueError):
            recipe_calc.compute(rc, FOODS)

    def test_unknown_ingredients_are_refused(self):
        rc = recipe_calc.parse(RECIPE.replace("flour 100", "unicorn 100"))[0]
        with self.assertRaises(KeyError):
            recipe_calc.compute(rc, FOODS)

    def test_water_is_not_listed_as_an_ingredient_amount(self):
        rc = recipe_calc.parse(RECIPE)[0]
        text = recipe_calc.ingredient_text(rc, {"flour": "Flour"})
        self.assertIn("100 g Flour", text)
        self.assertTrue(text.endswith("Water as needed"))


class PortionTests(unittest.TestCase):
    def food(self, portions):
        return usda.UsdaFood("1", "Test", "", {}, portions)

    def test_typical_natural_unit_beats_mini_and_whole(self):
        f = self.food([("1 miniature/slider", 70), ("1 frozen pizza", 800), ("1 regular sandwich", 140)])
        self.assertEqual(raw_build._auto_portion(f, "fast_food"), ("1 regular sandwich", 140))

    def test_drinks_get_a_cup_derived_from_fl_oz(self):
        f = self.food([("1 fl oz (with ice)", 23), ("1 fl oz (no ice)", 31)])
        self.assertEqual(raw_build._auto_portion(f, "beverages"), ("1 cup (8 fl oz)", 248.0))

    def test_falls_back_to_100_g(self):
        self.assertEqual(raw_build._auto_portion(self.food([("1 cubic inch", 17)]), "sweets"), ("100 g", 100.0))


FCT_TEXT = '''
RAW = {
"Fruits": """
99|Mango ripe|Aam||64,82.0,0.6,0.4,15.9,0.7,0.4|10,20,0.3,0.1,-,0.03,0.05,0.4,30,1000,170,0
""",
"Fats and Oils": """
43|Sunflower seed|||236,5.0,20.0,50.0,20.0,3.0,2.0|0,0,0,0,-,0,0,0,0,0,0,0
""",
}
SUSPECT = {(43, "energy")}
TRAD = [
 ("Test dish", "120 kcal; moisture 70.0 g; protein 7.0 g; fat 4.0 g; carbohydrate 14.0 g; fibre 2.0 g", "Ingredients: x."),
]
'''


class FctTests(unittest.TestCase):
    def test_parses_without_running_code_and_drops_flagged_energy(self):
        with tempfile.TemporaryDirectory() as d:
            p = Path(d) / "fct.txt"
            p.write_text(FCT_TEXT, encoding="utf-8")
            rows, skipped = fct.load(p)
        keys = {r["key"] for r in rows}
        self.assertIn("fct_099", keys)
        self.assertIn("fct_trad_01", keys)
        self.assertNotIn("fct_043", keys)
        self.assertTrue(any("misprint" in s for s in skipped))
        mango = next(r for r in rows if r["key"] == "fct_099")
        self.assertEqual(mango["same_as"], "usda_mango")
        self.assertEqual(mango["kcal_100g"], 64.0)


PK_TEXT = """Table 2. Proximate analysis of the dishes (g per 100 g wet basis)*
Dish name Moisture Ash Fat Protein Carbohydrate
Haleem 73±1.41 1.65±0.05 5.38±0.19 5.38±0.36 14.60±0.82
*V alues are mean ± SD of duplicate analysis
Table 3. Energy content of the dishes (per 100 g wet basis)
Haleem 21.49 16.75 48.48 37.77 58.37 45.48 128.34±6.40
*V alues are mean±SD of duplicate analysis.
"""


class PkStudyTests(unittest.TestCase):
    def test_reads_values_from_the_article_text(self):
        names = pkstudy.NAMES
        try:
            pkstudy.NAMES = {"Haleem": ("Haleem", "حلیم")}
            with tempfile.TemporaryDirectory() as d:
                p = Path(d) / "study.txt"
                p.write_text(PK_TEXT, encoding="utf-8")
                rows = pkstudy.load(p)
        finally:
            pkstudy.NAMES = names
        self.assertEqual(rows[0]["kcal_100g"], 128.34)
        self.assertEqual(rows[0]["fat_100g"], 5.38)
        self.assertEqual(rows[0]["carbs_100g"], 14.60)
        self.assertEqual(rows[0]["source_tier"], "lab_analysis_pk")


class OffTests(unittest.TestCase):
    def page(self, products):
        d = tempfile.mkdtemp()
        Path(d, "page_001.json").write_text(json.dumps({"count": len(products), "products": products}), "utf-8")
        return Path(d)

    def test_keeps_complete_labels_and_reports_the_rest(self):
        good = {"code": "1", "product_name": "Biscuit", "brands": "Brand", "nutriments": {
            "energy-kcal_100g": 480, "proteins_100g": 6, "carbohydrates_100g": 65, "fat_100g": 22,
            "sugars_100g": 25, "sodium_100g": 0.3}}  # fmt: skip
        kj_only = {"code": "2", "product_name": "Juice", "nutriments": {
            "energy_100g": 209, "proteins_100g": 0, "carbohydrates_100g": 12, "fat_100g": 0}}  # fmt: skip
        no_fat = {"code": "3", "product_name": "Chips", "nutriments": {"energy-kcal_100g": 530}}
        pet = {"code": "4", "product_name": "Kibble", "categories_tags": ["en:pet-food"], "nutriments": {}}
        rows, skipped = off.load(self.page([good, kj_only, no_fat, pet, good]))
        self.assertEqual([r["key"] for r in rows], ["off_1", "off_2"])
        self.assertEqual(rows[0]["name"], "Brand Biscuit")
        self.assertEqual(rows[0]["sodium_mg_100g"], 300.0)
        self.assertEqual(rows[1]["kcal_100g"], 50.0)  # 209 kJ
        self.assertEqual(len(skipped), 2)


class IndbTests(unittest.TestCase):
    def test_rejects_fried_dishes_that_count_all_the_frying_oil(self):
        self.assertIn("deep-frying", indb.implausible({"name": "Poori", "fat_100g": 77.6}))
        self.assertIn("deep-frying", indb.implausible({"name": "Potato kofta curry", "fat_100g": 42.0}))
        self.assertEqual(indb.implausible({"name": "Plain paratha", "fat_100g": 14.0}), "")

    def test_keeps_foods_that_really_are_fatty(self):
        self.assertEqual(indb.implausible({"name": "Garlic pickle (Lahasun ka achaar)", "fat_100g": 35.0}), "")
        self.assertEqual(indb.implausible({"name": "Mustard seeds baghar", "fat_100g": 55.0}), "")
        # "doughnut" must not pass as a nut.
        self.assertIn("deep-frying", indb.implausible({"name": "Doughnut", "fat_100g": 45.0}))

    def test_countable_units_have_realistic_weights(self):
        lo, hi = indb.UNIT_RANGE["cutlet"]
        self.assertLess(hi, 180)  # INDB's cutlets imply 180-350 g each
        self.assertLessEqual(indb.UNIT_RANGE["poori"][1], 80)


class SqlTests(unittest.TestCase):
    def test_quotes_are_escaped(self):
        self.assertEqual(to_sql.q("Lay's"), "'Lay''s'")
        self.assertEqual(to_sql.q(""), "NULL")
        self.assertEqual(to_sql.n("1.234"), "1.23")


class AliasFileTests(unittest.TestCase):
    def test_no_food_key_is_listed_twice(self):
        # A repeated key in the ALIASES literal silently drops the first list.
        import ast

        src = (Path(__file__).resolve().parent.parent / "hgdata" / "aliases.py").read_text(encoding="utf-8")
        table = next(n for n in ast.walk(ast.parse(src)) if isinstance(n, ast.Dict))
        keys = [k.value for k in table.keys]
        self.assertEqual(sorted({k for k in keys if keys.count(k) > 1}), [])


class CrossSourceTests(unittest.TestCase):
    """The same food named the same way by two sources must not disagree
    wildly. This caught INDB's boiled egg weighed with its boiling water."""

    @staticmethod
    def _key(name: str) -> str:
        import re

        n = re.sub(r"[^a-z ]", " ", re.sub(r"\(.*?\)", "", name.lower()))
        stop = {"with", "and", "of", "the", "plain", "homemade", "home", "made"}
        return " ".join(sorted(w for w in n.split() if w not in stop))

    def test_indb_rows_agree_with_other_sources(self):
        import csv

        out = Path(__file__).resolve().parents[2] / "out" / "foods.csv"
        with out.open(encoding="utf-8") as f:
            rows = list(csv.DictReader(f))
        others: dict[str, list[dict]] = {}
        for r in rows:
            if not r["key"].startswith("indb_"):
                others.setdefault(self._key(r["name"]), []).append(r)
        far = []
        for r in rows:
            if not r["key"].startswith("indb_"):
                continue
            for o in others.get(self._key(r["name"]), []):
                a, b = float(r["kcal_100g"]), float(o["kcal_100g"])
                if max(a, b) > 1.6 * min(a, b):
                    far.append(f"{r['key']} {a} vs {o['key']} {b}")
        self.assertEqual(far, [])

    def test_discarded_water_rows_are_skipped(self):
        self.assertIn("ASC056", indb.DISCARDED_WATER)


if __name__ == "__main__":
    unittest.main()
