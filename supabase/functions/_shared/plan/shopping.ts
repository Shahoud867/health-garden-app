/**
 * Weekly shopping list from a meal plan. Gram amounts are added up where the
 * recipe gives them (Health Garden recipes); databank recipes list only the
 * ingredient, with how many dishes need it. Leftover meals add nothing:
 * they were cooked the day before.
 */

import type { MealPlan, PoolItem } from './types.ts';

export interface ShoppingLine {
  readonly name: string;
  /** Total grams across the week, when known. */
  readonly grams: number | null;
  /** How many planned dishes use it. */
  readonly dishes: number;
  /** The user said they already have it at home. */
  readonly haveAtHome: boolean;
}

/** Strip databank-style botanical names: "Onion, big (Allium cepa)" -> "Onion, big". */
function cleanName(name: string): string {
  return name.replace(/\s*\([^)]*\)\s*$/, '').trim();
}

export function shoppingList(
  plan: MealPlan,
  pool: readonly PoolItem[],
  haveAtHome: readonly string[] = [],
): ShoppingLine[] {
  const index = new Map(pool.map((i) => [`${i.source}:${i.id}`, i]));
  const have = haveAtHome.map((h) => h.toLowerCase().trim()).filter(Boolean);
  const lines = new Map<string, { name: string; grams: number | null; dishes: number }>();
  for (const day of plan.days) {
    for (const meal of day.meals) {
      for (const it of meal.items) {
        if (it.leftover) continue;
        const src = index.get(`${it.source}:${it.id}`);
        if (!src) continue;
        for (const ing of src.ingredients) {
          const name = cleanName(ing.name);
          const key = name.toLowerCase();
          const line = lines.get(key) ?? { name, grams: 0, dishes: 0 };
          line.dishes += 1;
          if (ing.g === undefined || line.grams === null) line.grams = null;
          else line.grams += ing.g * it.qty;
          lines.set(key, line);
        }
      }
    }
  }
  return [...lines.values()]
    .map((l) => ({
      name: l.name,
      grams: l.grams === null ? null : Math.ceil(l.grams / 10) * 10,
      dishes: l.dishes,
      haveAtHome: have.some((h) => l.name.toLowerCase().includes(h)),
    }))
    .sort((a, b) =>
      Number(a.haveAtHome) - Number(b.haveAtHome) || b.dishes - a.dishes ||
      a.name.localeCompare(b.name)
    );
}
