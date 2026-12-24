/**
 * Test helpers: load the real built data (data/out/*.csv) as the planner's
 * pool, so tests exercise the dishes users will actually get. Rows get their
 * line number as id, standing in for database ids. Test-only; never imported
 * by a function.
 */

import { foodToPoolItem, recipeToPoolItem, STAPLE_FOODS } from './pool.ts';
import type { MealProfile, PoolItem } from './types.ts';

/** Minimal RFC 4180 CSV reader (quoted fields, doubled quotes, newlines). */
export function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') {
      row.push(field);
      field = '';
    } else if (c === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else if (c !== '\r') field += c;
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  const [head, ...body] = rows;
  return body.map((r) => Object.fromEntries(head!.map((h, i) => [h, r[i] ?? ''])));
}

const OUT = new URL('../../../../data/out/', import.meta.url);

/** Recipe rows as the database returns them (recipes.csv plus an id). */
export function loadRecipeRows(): Record<string, unknown>[] {
  return parseCsv(Deno.readTextFileSync(new URL('recipes.csv', OUT))).map((r, i) => ({
    ...r,
    id: i + 1,
  }));
}

/** The staple foods as database rows (per-portion values from per-100 g). */
export function loadStapleFoodRows(): Record<string, unknown>[] {
  const foods = parseCsv(Deno.readTextFileSync(new URL('foods.csv', OUT)));
  const rows: Record<string, unknown>[] = [];
  foods.forEach((f, i) => {
    if (!(f.key! in STAPLE_FOODS)) return;
    const grams = Number(f.portion_grams);
    const per = (v: string | undefined): number | null => (v ? (Number(v) * grams) / 100 : null);
    rows.push({
      id: 100000 + i,
      source_key: f.key,
      dish_name: f.name,
      urdu_name: f.urdu_name,
      portion_unit: f.portion_label,
      portion_grams: grams,
      calories: Math.round(Number(f.kcal_100g) * grams / 100),
      protein_g: per(f.protein_100g),
      carbs_g: per(f.carbs_100g),
      fat_g: per(f.fat_100g),
      sugar_flag: f.sugar_flag,
    });
  });
  return rows;
}

/** Exercise rows as the database returns them (data/out/exercises.json). */
export function loadExerciseRows(): Record<string, unknown>[] {
  return JSON.parse(Deno.readTextFileSync(new URL('exercises.json', OUT)));
}

export function loadPool(): PoolItem[] {
  return [
    ...loadRecipeRows().map((r) => recipeToPoolItem(r)),
    ...loadStapleFoodRows().map((f) => foodToPoolItem(f)),
  ].filter((x): x is PoolItem => x !== null);
}

export function profile(over: Partial<MealProfile> = {}): MealProfile {
  return {
    calorieTarget: 1800,
    proteinTargetG: 70,
    mealsPerDay: 3,
    allergyCodes: [],
    allergyTerms: [],
    dislikes: [],
    diet: 'everything',
    conditions: [],
    pregnant: false,
    budgetPkr: null,
    cookMinutes: null,
    ramadan: false,
    ...over,
  };
}
