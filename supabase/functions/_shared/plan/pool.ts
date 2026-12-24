/**
 * Builds the planner's pool from database rows: every active recipe, plus a
 * short curated list of whole foods (fruit, dates, boiled egg, dahi, nuts,
 * milk) that Pakistani meals and iftar use as they are.
 */

import type { DishRole, ExerciseRow, MealSlot, PoolItem } from './types.ts';

export const RECIPE_COLUMNS =
  'id, source_key, recipe_name, urdu_name, calories_per_serving, protein_g, carbs_g, fat_g, sugar_flag, ' +
  'condition_tags, serving_label, serving_grams, meal_slots, dish_role, allergens, diet, cook_minutes, ' +
  'cost_pkr_per_serving, cuisine, shopping_items';

export const FOOD_COLUMNS =
  'id, source_key, dish_name, urdu_name, portion_unit, portion_grams, calories, protein_g, carbs_g, fat_g, sugar_flag';

export const EXERCISE_COLUMNS =
  'id, source_key, exercise_name, urdu_name, met_value, kind, muscles, equipment_tier, place, level, loads, ' +
  'impact, position, risks, excluded_for, dose_unit, default_sets, default_reps, default_seconds, ' +
  'default_minutes, easier_key, harder_key, cue';

/** Whole foods the planner may use, with the attributes a single food has. */
export const STAPLE_FOODS: Readonly<
  Record<string, { slots: MealSlot[]; role: DishRole; allergens: string[]; diet: PoolItem['diet'] }>
> = {
  usda_banana: { slots: ['breakfast', 'snack'], role: 'fruit', allergens: [], diet: 'vegetarian' },
  usda_apple: { slots: ['breakfast', 'snack'], role: 'fruit', allergens: [], diet: 'vegetarian' },
  usda_guava: { slots: ['snack'], role: 'fruit', allergens: [], diet: 'vegetarian' },
  usda_orange: { slots: ['breakfast', 'snack'], role: 'fruit', allergens: [], diet: 'vegetarian' },
  usda_papaya: { slots: ['breakfast', 'snack'], role: 'fruit', allergens: [], diet: 'vegetarian' },
  usda_melon: { slots: ['snack'], role: 'fruit', allergens: [], diet: 'vegetarian' },
  usda_watermelon: { slots: ['snack'], role: 'fruit', allergens: [], diet: 'vegetarian' },
  usda_pomegranate: { slots: ['snack'], role: 'fruit', allergens: [], diet: 'vegetarian' },
  usda_dates: { slots: ['snack'], role: 'fruit', allergens: [], diet: 'vegetarian' },
  usda_egg_boiled: {
    slots: ['breakfast', 'snack'],
    role: 'snack',
    allergens: ['egg'],
    diet: 'eggetarian',
  },
  usda_dahi: {
    slots: ['breakfast', 'lunch', 'dinner', 'snack'],
    role: 'side',
    allergens: ['milk'],
    diet: 'vegetarian',
  },
  usda_almonds: { slots: ['snack'], role: 'snack', allergens: ['tree_nut'], diet: 'vegetarian' },
  usda_peanuts_roasted: {
    slots: ['snack'],
    role: 'snack',
    allergens: ['peanut'],
    diet: 'vegetarian',
  },
  usda_milk_whole: {
    slots: ['breakfast', 'snack'],
    role: 'drink',
    allergens: ['milk'],
    diet: 'vegetarian',
  },
};

const ROLES: readonly DishRole[] = [
  'main',
  'complete',
  'staple',
  'side',
  'snack',
  'sweet',
  'drink',
  'fruit',
];
const SLOTS: readonly MealSlot[] = ['breakfast', 'lunch', 'dinner', 'snack'];

type Row = Record<string, unknown>;

function num(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null;
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : null;
}

function str(v: unknown): string | null {
  return typeof v === 'string' && v.length > 0 ? v : null;
}

/** Postgres TEXT[] arrives as an array; CSV test data as JSON text. */
function list(v: unknown): string[] | null {
  if (v === null || v === undefined || v === '') return null;
  if (Array.isArray(v)) return v.map(String);
  if (typeof v === 'string') {
    try {
      const parsed = JSON.parse(v);
      return Array.isArray(parsed) ? parsed.map(String) : null;
    } catch {
      return null;
    }
  }
  return null;
}

function jsonList(v: unknown): { name: string; g?: number }[] {
  const raw = typeof v === 'string'
    ? (() => {
      try {
        return JSON.parse(v);
      } catch {
        return [];
      }
    })()
    : v;
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((x): x is { name: unknown; g?: unknown } =>
      typeof x === 'object' && x !== null && 'name' in x
    )
    .map((x) => {
      const g = num(x.g);
      return g === null ? { name: String(x.name) } : { name: String(x.name), g };
    });
}

export function recipeToPoolItem(r: Row): PoolItem | null {
  const id = num(r.id);
  const kcal = num(r.calories_per_serving);
  const role = str(r.dish_role) as DishRole | null;
  const slots = (list(r.meal_slots) ?? []).filter((s): s is MealSlot =>
    (SLOTS as string[]).includes(s)
  );
  if (
    id === null || kcal === null || role === null || !ROLES.includes(role) || slots.length === 0
  ) return null;
  const diet = str(r.diet);
  const cuisine = str(r.cuisine);
  return {
    source: 'recipe',
    id,
    key: str(r.source_key) ?? `recipe_${id}`,
    name: String(r.recipe_name ?? ''),
    urduName: str(r.urdu_name),
    kcal,
    proteinG: num(r.protein_g),
    carbsG: num(r.carbs_g),
    fatG: num(r.fat_g),
    sugarFlag: r.sugar_flag === 'Y' || r.sugar_flag === 'N' ? r.sugar_flag : null,
    conditionTags: String(r.condition_tags ?? '').split(',').map((t) => t.trim()).filter(Boolean),
    servingLabel: str(r.serving_label),
    servingGrams: num(r.serving_grams),
    slots,
    role,
    allergens: list(r.allergens),
    diet: diet === 'vegetarian' || diet === 'eggetarian' || diet === 'non_veg' ? diet : null,
    cookMinutes: num(r.cook_minutes),
    costPkr: num(r.cost_pkr_per_serving),
    cuisine: cuisine === 'pk' || cuisine === 'south_asian' || cuisine === 'south_indian'
      ? cuisine
      : 'other',
    ingredients: jsonList(r.shopping_items),
  };
}

export function foodToPoolItem(r: Row): PoolItem | null {
  const key = str(r.source_key);
  const meta = key ? STAPLE_FOODS[key] : undefined;
  const id = num(r.id);
  const kcal = num(r.calories);
  if (!key || !meta || id === null || kcal === null) return null;
  const name = String(r.dish_name ?? '');
  return {
    source: 'food',
    id,
    key,
    name,
    urduName: str(r.urdu_name),
    kcal,
    proteinG: num(r.protein_g),
    carbsG: num(r.carbs_g),
    fatG: num(r.fat_g),
    sugarFlag: r.sugar_flag === 'Y' || r.sugar_flag === 'N' ? r.sugar_flag : null,
    conditionTags: [],
    servingLabel: str(r.portion_unit),
    servingGrams: num(r.portion_grams),
    slots: meta.slots,
    role: meta.role,
    allergens: meta.allergens,
    diet: meta.diet,
    cookMinutes: 0,
    costPkr: null,
    cuisine: 'pk',
    ingredients: [{ name }],
  };
}

export function exerciseFromRow(r: Row): ExerciseRow | null {
  const id = num(r.id);
  const met = num(r.met_value);
  if (id === null || met === null || !str(r.kind)) return null;
  return {
    id,
    key: String(r.source_key ?? id),
    name: String(r.exercise_name ?? ''),
    urduName: str(r.urdu_name),
    met,
    kind: r.kind as ExerciseRow['kind'],
    muscles: list(r.muscles) ?? [],
    tier: (str(r.equipment_tier) ?? 'gym') as ExerciseRow['tier'],
    place: list(r.place) ?? [],
    level: (str(r.level) ?? 'advanced') as ExerciseRow['level'],
    loads: list(r.loads) ?? [],
    impact: (str(r.impact) ?? 'high') as ExerciseRow['impact'],
    position: String(r.position ?? ''),
    risks: list(r.risks) ?? [],
    excludedFor: list(r.excluded_for) ?? [],
    doseUnit: (str(r.dose_unit) ?? 'minutes') as ExerciseRow['doseUnit'],
    sets: num(r.default_sets),
    reps: num(r.default_reps),
    seconds: num(r.default_seconds),
    minutes: num(r.default_minutes),
    easierKey: str(r.easier_key),
    harderKey: str(r.harder_key),
    cue: str(r.cue),
  };
}
