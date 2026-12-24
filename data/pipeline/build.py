"""Build the Health Garden food and recipe datasets from their sources.

Run from data/pipeline:  python build.py [SOURCES_DIR]
SOURCES_DIR (default data/.sources, git-ignored) holds the downloads listed
in data/SOURCES.md. Outputs go to data/out/: foods.csv, recipes.csv,
rejected.csv and REPORT.md. Nothing is fetched here except Open Food Facts
pages that are not cached yet (python build.py --fetch-off).
"""

from __future__ import annotations

import csv
import json
import re
import sys
from collections import Counter
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))

from hgdata import (  # noqa: E402
    aliases,
    fct,
    fndds_concepts,
    indb,
    merge,
    off,
    pkstudy,
    prices,
    raw_build,
    recipe_attrs,
    recipe_calc,
    recipes_pk,
    schema,
    usda,
)

ARGS = [a for a in sys.argv[1:] if not a.startswith("--")]
SOURCES = Path(ARGS[0]) if ARGS else HERE.parent / ".sources"
OUT = HERE.parent / "out"
SR = SOURCES / "sr_legacy" / "FoodData_Central_sr_legacy_food_csv_2018-04"
FNDDS = SOURCES / "fndds" / "FoodData_Central_survey_food_csv_2024-10-31"

# sugar_flag and condition tags. Thresholds are stated in DECISIONS.md.
SUGAR_HIGH_100G = 22.5  # UK FSA "high" for foods
SUGAR_HIGH_100ML = 11.25  # UK FSA "high" for drinks
SUGAR_PORTION_G = 12.0
ADDED_SUGAR_SERVING_G = 5.0
SODIUM_SERVING_MG = 700.0
FAT_SERVING_G = 30.0
RECIPE_FIELDS = [
    "source_key",
    "recipe_name",
    "urdu_name",
    "description",
    "ingredients",
    "steps",
    "calories_per_serving",
    "protein_g",
    "carbs_g",
    "fat_g",
    "sugar_flag",
    "cost_pkr_per_serving",
    "condition_tags",
    "source_recipe",
    "serving_label",
    "serving_grams",
    "licence",
    "fibre_g",
    "sodium_mg",
    "meal_slots",
    "dish_role",
    "allergens",
    "diet",
    "cook_minutes",
    "cost_basis",
    "shopping_items",
    "cuisine",
]


def food_sugar_flag(row: dict) -> str:
    sugar = schema.num(row.get("sugar_100g"))
    if sugar is None:
        return "Y" if row["kind"] == "sweet" else "N"
    limit = SUGAR_HIGH_100ML if row["kind"] == "beverage" else SUGAR_HIGH_100G
    per_portion = sugar * float(row["portion_grams"]) / 100
    return "Y" if sugar > limit or per_portion >= SUGAR_PORTION_G else "N"


def tags(kcal: float, protein: float, fat: float, sodium: float | None) -> str:
    out = []
    if sodium is not None and sodium > SODIUM_SERVING_MG:
        out.append("unsafe_hypertension")
    if fat > FAT_SERVING_G:
        out.append("unsafe_cholesterol")
    if protein >= 20:
        out.append("high_protein")
    if kcal <= 300:
        out.append("low_calorie")
    return ",".join(out)


def load_all() -> tuple[list[list[dict]], dict, list[str]]:
    notes: list[str] = []
    sr_foods = usda.load(SR)
    usda_rows, misses = raw_build.build(sr_foods)
    notes += [f"USDA SR miss: {m}" for m in misses]
    fndds_rows, misses = raw_build.build(
        usda.load(FNDDS),
        fndds_concepts.parse(),
        prefix="fndds_",
        source_name="USDA FNDDS 2021-2023 (survey foods)",
        default_kind="dish",
    )
    notes += [f"FNDDS miss: {m}" for m in misses]
    fct_rows, skipped = fct.load(SOURCES / "fct_app.py.txt")
    notes += skipped
    pk_rows = pkstudy.load(SOURCES / "pk_exchange_study.txt")
    indb_rows, indb_ingredients, skipped = indb.load(SOURCES)
    notes += skipped
    indb_bad = [{**r, "reason": why} for r in indb_rows if (why := indb.implausible(r))]
    indb_rows = [r for r in indb_rows if not indb.implausible(r)]
    off_rows, skipped = off.load(SOURCES / "off")
    notes.append(f"Open Food Facts: {len(skipped)} products skipped (no name, not food, or incomplete label)")
    ingredients = {r["key"][len("usda_") :]: r for r in usda_rows}
    # FNDDS foods SR Legacy lacks (paneer) are usable as "f_<key>".
    ingredients |= {"f_" + r["key"][len("fndds_") :]: r for r in fndds_rows}
    recipes = recipe_calc.parse(recipes_pk.RECIPES)
    computed = {rc["key"]: recipe_calc.compute(rc, ingredients) for rc in recipes}
    # A dish with laboratory values keeps those; its recipe card still ships.
    hg_rows = [
        recipe_calc.to_row(rc, computed[rc["key"]]) for rc in recipes if rc["key"] not in recipes_pk.CALIBRATION
    ]
    ctx = {
        "recipes": recipes,
        "computed": computed,
        "ingredients": ingredients,
        "indb_rows": indb_rows,
        "indb_ingredients": indb_ingredients,
        "pk_rows": pk_rows,
        "indb_bad": indb_bad,
        "prices": prices.load(SOURCES),
    }
    # Order matters only for ties inside one tier; merge ranks by tier.
    return [pk_rows, usda_rows, fct_rows, fndds_rows, indb_rows, hg_rows, off_rows], ctx, notes


def recipe_rows(ctx: dict) -> list[dict]:
    out = []
    names = {k: r["name"] for k, r in ctx["ingredients"].items()}
    for rc in ctx["recipes"]:
        res = ctx["computed"][rc["key"]]
        ps = res["per_serving"]
        ingr_names = [f"{k} {names.get(k, k)}" for k, _ in rc["ingredients"]]
        cost = prices.recipe_cost(rc["ingredients"], rc["serves"], ctx["prices"])
        out.append(
            {
                "source_key": f"hg_{rc['key']}",
                "recipe_name": rc["name"],
                "urdu_name": rc["urdu"],
                "description": f"Health Garden standard recipe. Serves {rc['serves']}.",
                "ingredients": recipe_calc.ingredient_text(rc, names),
                "steps": rc["method"],
                "calories_per_serving": round(ps["kcal_100g"]),
                "protein_g": ps["protein_100g"],
                "carbs_g": ps["carbs_100g"],
                "fat_g": ps["fat_100g"],
                "sugar_flag": "Y" if res["added_sugar_per_serving"] >= ADDED_SUGAR_SERVING_G else "N",
                "cost_pkr_per_serving": cost if cost is not None else "",
                "condition_tags": tags(ps["kcal_100g"], ps["protein_100g"], ps["fat_100g"], ps["sodium_mg_100g"]),
                "source_recipe": f"hg_{rc['key']}",
                "serving_label": rc["serving_label"],
                "serving_grams": res["serving_g"],
                "licence": recipe_calc.LICENCE,
                "fibre_g": ps["fibre_100g"],
                "sodium_mg": ps["sodium_mg_100g"],
                **planner_attrs(rc["name"], rc["category"], rc["kind"], ingr_names, rc["method"]),
                "cuisine": recipe_attrs.cuisine(rc["name"], "hg"),
                "cost_basis": prices.COST_BASIS if cost is not None else "",
                "shopping_items": json.dumps(
                    [
                        {"name": names.get(k, k), "g": round(g / rc["serves"], 1)}
                        for k, g in rc["ingredients"]
                        if k not in prices.MINOR
                    ],
                    ensure_ascii=False,
                ),
            }
        )
    for row in ctx["indb_rows"]:
        code = row["key"][len("indb_") :].upper()
        if row["portion_label"] == "100 g" or schema.problems(row) or row["kind"] in ("condiment", "beverage"):
            continue  # no trustworthy serving, failed a gate, or not a meal
        pp = schema.per_portion(row)
        free_sugar = pp["sugar_g"] or 0.0
        ingredients = ctx["indb_ingredients"].get(code, [])
        out.append(
            {
                "source_key": row["key"],
                "recipe_name": row["name"],
                "urdu_name": "",
                "description": "Standard recipe from the Indian Nutrient Databank (INDB).",
                "ingredients": "\n".join(f"{i['amount']} {i['unit']} {i['name']}" for i in ingredients),
                "steps": "",  # INDB publishes no method, and none is copied from elsewhere
                "calories_per_serving": pp["calories"],
                "protein_g": pp["protein_g"],
                "carbs_g": pp["carbs_g"],
                "fat_g": pp["fat_g"],
                "sugar_flag": "Y" if free_sugar >= ADDED_SUGAR_SERVING_G else "N",
                "cost_pkr_per_serving": "",
                "condition_tags": tags(pp["calories"], pp["protein_g"], pp["fat_g"], pp["sodium_mg"]),
                "source_recipe": row["source_ref"][:255],
                "serving_label": row["portion_label"],
                "serving_grams": row["portion_grams"],
                "licence": indb.LICENCE,
                "fibre_g": pp["fibre_g"],
                "sodium_mg": pp["sodium_mg"],
                **planner_attrs(row["name"], row["category"], row["kind"], [i["name"] for i in ingredients]),
                "cuisine": recipe_attrs.cuisine(row["name"], "indb"),
                "cost_basis": "",
                "shopping_items": json.dumps(
                    [{"name": i["name"]} for i in ingredients if not re.match(r"(water|salt)\b", i["name"], re.I)],
                    ensure_ascii=False,
                ),
            }
        )
    return out


def planner_attrs(name: str, category: str, kind: str, ingredients: list[str], method: str = "") -> dict:
    slots, role = recipe_attrs.slots_and_role(name, category, kind)
    found = recipe_attrs.allergens(ingredients)
    return {
        "meal_slots": json.dumps(slots),
        "dish_role": role,
        "allergens": "" if found is None else json.dumps(found),
        "diet": recipe_attrs.diet(ingredients) or "",
        "cook_minutes": recipe_attrs.cook_minutes(name, category, kind, method),
    }


def coverage(kept: list[dict]) -> tuple[int, int, list[str]]:
    """How many of the original non-packaged food names have a counterpart now."""
    original = HERE / "baseline_names.txt"
    if not original.exists():
        return 0, 0, []
    strip = re.compile(r"\b(raw|cooked|fresh|plain|boiled|desi|style|homemade|halal|plate|bowl|pieces?|\d+)\b", re.I)
    have = []
    for r in kept:
        base = set(merge.name_key(strip.sub(" ", r["name"])).split())
        have.append(base)
        # An alias names the same food, so "Langra" on the mango row covers
        # "Langra mango": the alias is read together with the row's own name.
        for n in (r.get("aliases") or "").split(";"):
            if n.strip():
                alias = set(merge.name_key(strip.sub(" ", n)).split())
                have.append(alias)
                have.append(alias | base)
    missing, total = [], 0
    with original.open(encoding="utf-8") as f:
        names = [ln.strip() for ln in f if ln.strip() and not ln.startswith("#")]
    for name in names:
        total += 1
        want = set(merge.name_key(strip.sub(" ", re.sub(r"\(.*?\)", " ", name))).split())
        if not want or not any(want <= h or (h and h <= want and len(h) >= 2) for h in have):
            missing.append(name)
    return total, total - len(missing), missing


def calibration(ctx: dict) -> list[str]:
    lab = {r["key"]: r for r in ctx["pk_rows"]}
    lines, errs = [], []
    for key, lab_key in recipes_pk.CALIBRATION.items():
        mine = ctx["computed"][key]["per100"]["kcal_100g"]
        ref = lab[lab_key]["kcal_100g"]
        e = (mine - ref) / ref * 100
        errs.append(abs(e))
        lines.append(f"| {lab[lab_key]['name']} | {ref:.0f} | {mine:.0f} | {e:+.0f}% |")
    lines.append(f"\nMean absolute error: {sum(errs) / len(errs):.1f}% (largest {max(errs):.0f}%).")
    return lines


def write_csv(path: Path, rows: list[dict], fields: list[str]) -> None:
    with path.open("w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=fields, extrasaction="ignore", lineterminator="\n")
        w.writeheader()
        w.writerows(rows)


def main() -> None:
    if "--fetch-off" in sys.argv:
        print("Open Food Facts products:", off.fetch(SOURCES / "off"))
        for name in off.QUERIES:
            print(f"Open Food Facts {name}: added", off.fetch_more(SOURCES / "off", name))
    OUT.mkdir(exist_ok=True)
    groups, ctx, notes = load_all()
    kept, rejected = merge.merge(groups)
    rejected += ctx["indb_bad"]
    by_key = {r["key"]: r for r in kept}
    for key, names in aliases.ALIASES.items():
        if key in by_key:
            merge.add_alias(by_key[key], *names)
        else:
            notes.append(f"Alias target not in the final data: {key}")
    kept.sort(key=lambda r: (r["category"], r["name"].lower()))
    for r in kept:
        r["sugar_flag"] = food_sugar_flag(r)
    recipes = recipe_rows(ctx)
    write_csv(OUT / "foods.csv", kept, [*schema.FIELDS, "sugar_flag"])
    write_csv(OUT / "rejected.csv", rejected, [*schema.FIELDS, "reason"])
    write_csv(OUT / "recipes.csv", recipes, RECIPE_FIELDS)

    total, covered, missing = coverage(kept)
    by_tier = Counter(r["source_tier"] for r in kept)
    by_kind = Counter(r["kind"] for r in kept)
    reasons = Counter(
        "same food as a better or reviewed row (kept as a cross-check and an alias)"
        if r["reason"].startswith("same food")
        else re.sub(r"[\d.]+", "N", r["reason"].split(";")[0])[:60]
        for r in rejected
    )
    report = [
        "# Food data build report",
        "",
        f"Foods kept: **{len(kept)}**. Recipes: **{len(recipes)}**. Rejected or merged rows: {len(rejected)}.",
        "",
        "## Foods by source tier",
        "",
        *[f"- {t}: {by_tier.get(t, 0)}" for t in schema.TIERS],
        "",
        "## Foods by kind",
        "",
        *[f"- {k}: {n}" for k, n in sorted(by_kind.items())],
        "",
        "## Why rows were rejected or merged",
        "",
        *[f"- {n} x {why}" for why, n in reasons.most_common()],
        "",
        "## Recipe method checked against laboratory values (kcal per 100 g)",
        "",
        "| Dish | Laboratory | Computed | Error |",
        "|---|---|---|---|",
        *calibration(ctx),
        "",
        "## Coverage of the previous dataset",
        "",
        f"{covered} of {total} non-packaged food names from the previous dataset (pipeline/baseline_names.txt) have a "
        "counterpart (by name tokens). Names without one are listed in coverage_missing.txt.",
        "",
        "## Source notes",
        "",
        *[f"- {n}" for n in notes[:80]],
    ]
    (OUT / "REPORT.md").write_text("\n".join(report) + "\n", encoding="utf-8", newline="\n")
    (OUT / "coverage_missing.txt").write_text("\n".join(missing) + "\n", encoding="utf-8", newline="\n")
    print(f"foods {len(kept)}, recipes {len(recipes)}, rejected/merged {len(rejected)}, coverage {covered}/{total}")


if __name__ == "__main__":
    main()
