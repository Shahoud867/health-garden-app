"""Unit tests for prices, recipe attributes and the exercise library. Stdlib only."""

from __future__ import annotations

import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from hgdata import prices, recipe_attrs as ra  # noqa: E402
import exercises  # noqa: E402

# A small invented price table (PKR per kg) keyed by SPI item number.
PER_KG = {spi: 100.0 for spi in set(prices.KEY_TO_SPI.values())}


class RecipeCost(unittest.TestCase):
    def test_priced_recipe_is_rounded_to_five_per_serving(self) -> None:
        keys = [k for k in prices.KEY_TO_SPI if k not in prices.MINOR][:2]
        cost = prices.recipe_cost([(keys[0], 500), (keys[1], 500)], 4, PER_KG)
        self.assertEqual(cost, 25)  # 1 kg at Rs 100 / 4 servings = 25

    def test_unknown_when_prices_cover_too_little(self) -> None:
        key = next(k for k in prices.KEY_TO_SPI if k not in prices.MINOR)
        self.assertIsNone(prices.recipe_cost([(key, 100), ("saffron_unpriced", 900)], 2, PER_KG))

    def test_minor_items_do_not_count_against_coverage(self) -> None:
        key = next(k for k in prices.KEY_TO_SPI if k not in prices.MINOR)
        minor = next(iter(prices.MINOR))
        self.assertIsNotNone(prices.recipe_cost([(key, 500), (minor, 5000)], 2, PER_KG))

    def test_no_price_table_means_no_cost(self) -> None:
        self.assertIsNone(prices.recipe_cost([("x", 1)], 1, {}))


class Allergens(unittest.TestCase):
    def test_finds_common_allergens(self) -> None:
        got = ra.allergens(["2 eggs", "1 cup milk", "maida (wheat flour)", "roasted peanuts"])
        for code in ("egg", "milk", "wheat", "peanut"):
            self.assertIn(code, got)

    def test_plant_milks_and_rice_flour_are_not_dairy_or_wheat(self) -> None:
        got = ra.allergens(["coconut milk", "rice flour", "salt"])
        self.assertNotIn("milk", got)
        self.assertNotIn("wheat", got)

    def test_no_ingredients_is_unknown_not_safe(self) -> None:
        self.assertIsNone(ra.allergens([]))


class Diet(unittest.TestCase):
    def test_diet_from_ingredients(self) -> None:
        self.assertEqual(ra.diet(["chicken", "onion"]), "non_veg")
        self.assertEqual(ra.diet(["anda", "onion"]), "eggetarian")
        self.assertEqual(ra.diet(["chana dal", "onion"]), "vegetarian")
        self.assertIsNone(ra.diet([]))


class SlotsAndRole(unittest.TestCase):
    def test_breads(self) -> None:
        self.assertEqual(ra.slots_and_role("Aloo paratha", "breads", "bread"), (["breakfast"], "complete"))
        self.assertEqual(ra.slots_and_role("Puri", "breads", "bread"), (["breakfast"], "staple"))
        self.assertEqual(ra.slots_and_role("Chapati", "breads", "bread")[1], "staple")

    def test_curry_is_a_lunch_or_dinner_main(self) -> None:
        self.assertEqual(ra.slots_and_role("Chicken curry", "curries", "dish"), (["lunch", "dinner"], "main"))

    def test_biryani_is_complete(self) -> None:
        self.assertEqual(ra.slots_and_role("Chicken biryani", "rice", "dish")[1], "complete")

    def test_drinks_and_sweets_never_become_mains(self) -> None:
        self.assertEqual(ra.slots_and_role("Mango lassi", "drinks", "beverage")[1], "drink")
        self.assertEqual(ra.slots_and_role("Chocolate mousse", "desserts", "dish")[1], "sweet")

    def test_baked_savouries_are_snacks(self) -> None:
        self.assertEqual(ra.slots_and_role("Cheese straws", "baking", "dish"), (["snack"], "snack"))


class Cuisine(unittest.TestCase):
    def test_cuisine(self) -> None:
        self.assertEqual(ra.cuisine("Anything", "hg"), "pk")
        self.assertEqual(ra.cuisine("Masala dosa", "indb"), "south_indian")
        self.assertEqual(ra.cuisine("Chicken karahi", "indb"), "south_asian")


class ExerciseLibrary(unittest.TestCase):
    rows = exercises.parse()

    def test_at_least_80_exercises_each_with_a_met_and_code(self) -> None:
        self.assertGreaterEqual(len(self.rows), 80)
        for e in self.rows:
            self.assertGreater(e["met"], 0, e["key"])
            self.assertTrue(e["code"], e["key"])

    def test_every_rule_has_a_source(self) -> None:
        for key, _check, source in exercises.RULES:
            self.assertGreater(len(source), 20, key)

    def test_rules_exclude_what_they_should(self) -> None:
        by_key = {e["key"]: e for e in self.rows}
        for e in self.rows:
            if e["impact"] == "high":
                self.assertIn("knee_pain", e["excluded_for"], e["key"])
                self.assertIn("older", e["excluded_for"], e["key"])
            if e["position"] == "supine":
                self.assertIn("pregnancy", e["excluded_for"], e["key"])
            if e["met"] > 4.0:
                self.assertIn("heart_disease", e["excluded_for"], e["key"])
            if "knee" in e["loads"]:
                self.assertIn("pain_knee", e["excluded_for"], e["key"])
        self.assertTrue(by_key)

    def test_easier_and_harder_point_at_real_exercises(self) -> None:
        keys = {e["key"] for e in self.rows}
        for e in self.rows:
            for k in (e.get("easier"), e.get("harder")):
                if k:
                    self.assertIn(k, keys, f"{e['key']} -> {k}")


if __name__ == "__main__":
    unittest.main()


class NewCardsAgainstUsdaTest(unittest.TestCase):
    """Cards added in the 2026-12-24 gap review, each checked against an
    independent USDA FNDDS value for the same dish (kcal per 100 g). The
    method's own error against laboratory values is 15% on average, so a
    card more than 20% away from its reference is treated as wrong."""

    REFERENCES = {
        "hg_aloo_samosa": ("USDA FNDDS 2021-2023 fdc 2708730 Samosa", 310),
        "hg_daal_tarka": ("USDA FNDDS 2021-2023 fdc 2707427 Dal", 145),
    }

    def test_within_20_percent(self):
        import csv
        from pathlib import Path

        out = Path(__file__).resolve().parents[2] / "out" / "foods.csv"
        with out.open(encoding="utf-8") as f:
            rows = {r["key"]: r for r in csv.DictReader(f)}
        for key, (source, ref) in self.REFERENCES.items():
            mine = float(rows[key]["kcal_100g"])
            self.assertLessEqual(abs(mine - ref) / ref, 0.20, f"{key} {mine} vs {source} {ref}")
