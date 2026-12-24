"""Write the reference-data migration from data/out/foods.csv and recipes.csv.

Run from data/pipeline after build.py:  python to_sql.py
Output: supabase/migrations/0022_reference_data.sql (generated; do not edit).

The migration upserts every row by source_key and then retires (is_active =
FALSE) any row that is not in this data set, including every row loaded
before provenance existed. Nothing is deleted, because food_logs reference
foods(id). Running it twice changes nothing the second time.
"""

from __future__ import annotations

import csv
import json
from pathlib import Path

HERE = Path(__file__).resolve().parent
OUT = HERE.parent / "out"
TARGET = HERE.parents[1] / "supabase" / "migrations" / "0022_reference_data.sql"
CHUNK = 250  # rows per INSERT statement

PER_PORTION_VERIFIED_TIERS = {"lab_analysis_pk", "government_database", "national_databank"}


def q(v, limit: int | None = None) -> str:
    if v is None or v == "":
        return "NULL"
    s = str(v)
    if limit:
        s = s[:limit]
    return "'" + s.replace("'", "''") + "'"


def n(v, nd: int = 2) -> str:
    if v is None or v == "":
        return "NULL"
    return f"{float(v):.{nd}f}"


def per_portion(row: dict, field: str, nd: int = 2) -> str:
    v = row.get(field)
    if v in (None, ""):
        return "NULL"
    return f"{float(v) * float(row['portion_grams']) / 100:.{nd}f}"


FOOD_COLS = [
    "source_key", "dish_name", "urdu_name", "aliases", "category", "kind", "brand", "portion_unit",
    "portion_grams", "calories", "protein_g", "carbs_g", "fat_g", "fibre_g", "sugar_g", "sodium_mg",
    "kcal_100g", "protein_100g", "carbs_100g", "fat_100g", "sugar_flag", "source_1", "source_2",
    "source_tier", "licence", "confidence", "notes", "verified", "is_active",
]  # fmt: skip


def food_values(r: dict) -> str:
    kcal = float(r["kcal_100g"]) * float(r["portion_grams"]) / 100
    verified = "Y" if r["source_tier"] in PER_PORTION_VERIFIED_TIERS else "N"
    vals = [
        q(r["key"], 80), q(r["name"], 255), q(r["urdu_name"], 255), q(r["aliases"]), q(r["category"], 40),
        q(r["kind"]), q(r["brand"], 120), q(r["portion_label"], 120), n(r["portion_grams"]),
        str(round(kcal)), per_portion(r, "protein_100g"), per_portion(r, "carbs_100g"),
        per_portion(r, "fat_100g"), per_portion(r, "fibre_100g"), per_portion(r, "sugar_100g"),
        per_portion(r, "sodium_mg_100g", 1), n(r["kcal_100g"], 1), n(r["protein_100g"]), n(r["carbs_100g"]),
        n(r["fat_100g"]), q(r["sugar_flag"]), q(r["source_name"], 150), q(r["source_ref"]),
        q(r["source_tier"]), q(r["licence"], 150), q(r["confidence"]), q(r["notes"]), q(verified), "TRUE",
    ]  # fmt: skip
    return "(" + ", ".join(vals) + ")"


RECIPE_COLS = [
    "source_key", "recipe_name", "urdu_name", "description", "ingredients", "steps", "calories_per_serving",
    "protein_g", "carbs_g", "fat_g", "sugar_flag", "condition_tags", "source_recipe", "serving_label",
    "serving_grams", "licence", "is_active", "fibre_g", "sodium_mg", "meal_slots", "dish_role", "allergens",
    "diet", "cook_minutes", "cost_pkr_per_serving", "cost_basis", "shopping_items", "cuisine",
]  # fmt: skip


def text_array(v: str) -> str:
    """JSON list -> TEXT[]; empty string -> NULL (unknown)."""
    if v in (None, ""):
        return "NULL"
    items = json.loads(v)
    return "ARRAY[" + ", ".join(q(i) for i in items) + "]::TEXT[]" if items else "'{}'::TEXT[]"


def jsonb(v: str) -> str:
    return "NULL" if v in (None, "") else q(v) + "::JSONB"


def integer(v: str) -> str:
    return "NULL" if v in (None, "") else str(int(float(v)))


def recipe_values(r: dict) -> str:
    vals = [
        q(r["source_key"], 80), q(r["recipe_name"], 255), q(r["urdu_name"], 255), q(r["description"]),
        q(r["ingredients"] or "(not listed by the source)"), q(r["steps"]), str(int(float(r["calories_per_serving"]))),
        n(r["protein_g"]), n(r["carbs_g"]), n(r["fat_g"]), q(r["sugar_flag"]), q(r["condition_tags"], 255),
        q(r["source_recipe"]), q(r["serving_label"], 80), n(r["serving_grams"], 1), q(r["licence"], 150), "TRUE",
        n(r["fibre_g"], 1), n(r["sodium_mg"], 0), text_array(r["meal_slots"]), q(r["dish_role"]),
        text_array(r["allergens"]), q(r["diet"]), integer(r["cook_minutes"]), integer(r["cost_pkr_per_serving"]),
        q(r["cost_basis"]), jsonb(r["shopping_items"]), q(r["cuisine"]),
    ]  # fmt: skip
    return "(" + ", ".join(vals) + ")"


def upsert(table: str, cols: list[str], rows: list[str]) -> list[str]:
    updates = ", ".join(f"{c} = EXCLUDED.{c}" for c in cols if c != "source_key")
    out = []
    for i in range(0, len(rows), CHUNK):
        out.append(f"INSERT INTO {table} ({', '.join(cols)}) VALUES")
        out.append(",\n".join(rows[i : i + CHUNK]))
        out.append(f"ON CONFLICT (source_key) DO UPDATE SET {updates};")
        out.append("")
    return out


def retire(table: str, keys: list[str]) -> list[str]:
    values = ",\n".join(f"  ({q(k)})" for k in keys)
    return [
        f"UPDATE {table} SET is_active = FALSE",
        f"WHERE source_key IS NULL OR source_key NOT IN (SELECT k FROM (VALUES\n{values}\n) AS current_keys (k));",
        "",
    ]


def main() -> None:
    with (OUT / "foods.csv").open(encoding="utf-8") as f:
        foods = list(csv.DictReader(f))
    with (OUT / "recipes.csv").open(encoding="utf-8") as f:
        recipes = list(csv.DictReader(f))
    lines = [
        "-- 0022: reference food and recipe data (GENERATED by data/pipeline/to_sql.py; do not edit by hand).",
        f"-- {len(foods)} foods and {len(recipes)} recipes. Provenance per row; build report: data/out/REPORT.md.",
        "-- Licences: USDA FoodData Central (CC0), Indian Nutrient Databank (CC BY 4.0), Open Food Facts",
        "-- (ODbL 1.0), Pakistan FCT 2001 and Khan et al. (cited factual values). See data/NOTICE.md.",
        "",
        *upsert("foods", FOOD_COLS, [food_values(r) for r in foods]),
        *retire("foods", [r["key"] for r in foods]),
        *upsert("recipes", RECIPE_COLS, [recipe_values(r) for r in recipes]),
        *retire("recipes", [r["source_key"] for r in recipes]),
    ]
    TARGET.write_text("\n".join(lines), encoding="utf-8", newline="\n")
    print(f"wrote {TARGET.name}: {len(foods)} foods, {len(recipes)} recipes, {TARGET.stat().st_size // 1024} KiB")


if __name__ == "__main__":
    main()
