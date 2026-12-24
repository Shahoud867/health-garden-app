"""CI check for the committed food data. Stdlib only; needs no downloads.

  python check.py

Fails if any committed row breaks a quality gate, if a key repeats, if the
data shrank below the previous dataset, or if the committed migration
(0022_reference_data.sql) is not exactly what to_sql.py makes from the CSVs.
"""

from __future__ import annotations

import csv
import sys
import tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))

from hgdata import schema  # noqa: E402
import to_sql  # noqa: E402

MIN_FOODS = 1302
MIN_RECIPES = 619


def main() -> int:
    errors: list[str] = []
    with (to_sql.OUT / "foods.csv").open(encoding="utf-8") as f:
        foods = list(csv.DictReader(f))
    with (to_sql.OUT / "recipes.csv").open(encoding="utf-8") as f:
        recipes = list(csv.DictReader(f))

    for r in foods:
        for p in schema.problems(r):
            errors.append(f"foods {r['key']}: {p}")
        if r.get("sugar_flag") not in ("Y", "N"):
            errors.append(f"foods {r['key']}: sugar_flag {r.get('sugar_flag')!r}")
    for kind, rows, field in (("foods", foods, "key"), ("recipes", recipes, "source_key")):
        keys = [r[field] for r in rows]
        if len(keys) != len(set(keys)):
            errors.append(f"{kind}: duplicate keys")
    for r in recipes:
        if not r["recipe_name"] or not r["calories_per_serving"]:
            errors.append(f"recipes {r['source_key']}: missing name or calories")
        if r["sugar_flag"] not in ("Y", "N"):
            errors.append(f"recipes {r['source_key']}: sugar_flag {r['sugar_flag']!r}")
    if len(foods) < MIN_FOODS:
        errors.append(f"only {len(foods)} foods (previous dataset had {MIN_FOODS})")
    if len(recipes) < MIN_RECIPES:
        errors.append(f"only {len(recipes)} recipes (previous dataset had {MIN_RECIPES})")

    committed = to_sql.TARGET.read_text(encoding="utf-8")
    with tempfile.TemporaryDirectory() as d:
        to_sql.TARGET = Path(d) / "0022.sql"
        to_sql.main()
        fresh = to_sql.TARGET.read_text(encoding="utf-8")
    if fresh != committed:
        errors.append("0022_reference_data.sql is out of date: run to_sql.py after build.py")

    for e in errors[:50]:
        print("FAIL", e)
    print(f"{len(foods)} foods, {len(recipes)} recipes, {len(errors)} problems")
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main())
