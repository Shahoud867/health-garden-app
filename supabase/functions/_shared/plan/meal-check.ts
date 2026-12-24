/**
 * Independent check of a finished meal plan (master prompt 9.3 step 4).
 *
 * Written separately from the engine on purpose: it does not import the
 * engine's filter, so a bug in one is caught by the other. A plan that fails
 * any check is rebuilt, and never shown.
 */

import type { MealPlan, MealProfile, PoolItem } from './types.ts';

export interface CheckResult {
  readonly ok: boolean;
  readonly problems: readonly string[];
}

const LIVER = /\b(liver|kaleji|pate|egg ?nog|raw egg)\b/i;

/** Own copy (independent of the engine): whole word or plural. */
function wholeWord(text: string, term: string): boolean {
  const esc = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|[^a-z])${esc}(e?s)?([^a-z]|$)`).test(text);
}

function banned(item: PoolItem, p: MealProfile): string | null {
  const text = `${item.name} ${item.ingredients.map((i) => i.name).join(' ')}`.toLowerCase();
  const anyAllergy = p.allergyCodes.length + p.allergyTerms.length > 0;
  if (anyAllergy && item.allergens === null) return 'unknown allergens';
  for (const code of p.allergyCodes) if (item.allergens?.includes(code)) return `allergen ${code}`;
  for (const term of p.allergyTerms) if (text.includes(term)) return `allergy term ${term}`;
  for (const term of p.dislikes) if (wholeWord(text, term)) return `disliked ${term}`;
  if (p.diet === 'vegetarian' && item.diet !== 'vegetarian') return 'not vegetarian';
  if (p.diet === 'eggetarian' && item.diet !== 'vegetarian' && item.diet !== 'eggetarian') {
    return 'has meat';
  }
  if (p.conditions.includes('diabetes') && (item.sugarFlag !== 'N' || item.role === 'sweet')) {
    return 'sugar';
  }
  const salty = item.conditionTags.includes('unsafe_hypertension');
  if (salty && (p.conditions.includes('hypertension') || p.conditions.includes('kidney_disease'))) {
    return 'salt';
  }
  if (p.conditions.includes('cholesterol') && item.conditionTags.includes('unsafe_cholesterol')) {
    return 'fat';
  }
  if (p.pregnant && LIVER.test(text)) return 'pregnancy';
  return null;
}

function expectedSlots(p: MealProfile): string[] {
  if (p.ramadan) return ['sehri', 'iftar', 'dinner', ...(p.mealsPerDay >= 4 ? ['snack'] : [])];
  const main = p.mealsPerDay <= 2 ? ['breakfast', 'dinner'] : ['breakfast', 'lunch', 'dinner'];
  return [...main, ...Array(Math.max(0, p.mealsPerDay - main.length)).fill('snack')];
}

export function checkMealPlan(
  plan: MealPlan,
  pool: readonly PoolItem[],
  p: MealProfile,
): CheckResult {
  const problems: string[] = [];
  const index = new Map(pool.map((i) => [`${i.source}:${i.id}`, i]));
  const target = p.calorieTarget;
  if (target === null) return { ok: false, problems: ['no calorie target'] };
  if (plan.days.length !== 7) problems.push(`expected 7 days, got ${plan.days.length}`);
  const dayNums = plan.days.map((d) => d.day).sort().join(',');
  if (dayNums !== '0,1,2,3,4,5,6') problems.push(`days are ${dayNums}`);

  const slots = expectedSlots(p).sort().join(',');
  const mains = new Map<string, number>();
  for (const day of plan.days) {
    const got = day.meals.map((m) => m.slot).sort().join(',');
    if (got !== slots) problems.push(`day ${day.day}: slots ${got}, expected ${slots}`);
    let total = 0;
    for (const meal of day.meals) {
      if (meal.items.length === 0) problems.push(`day ${day.day} ${meal.slot}: empty`);
      for (const it of meal.items) {
        const src = index.get(`${it.source}:${it.id}`);
        if (!src) {
          problems.push(`day ${day.day}: ${it.source} ${it.id} does not exist`);
          continue;
        }
        const why = banned(src, p);
        if (why) problems.push(`day ${day.day}: ${src.name} breaks a rule (${why})`);
        if (!(it.qty >= 0.5 && it.qty <= 3)) {
          problems.push(`day ${day.day}: ${src.name} portion ${it.qty}`);
        }
        if (Math.abs(it.kcal - src.kcal * it.qty) > 1) {
          problems.push(`day ${day.day}: ${src.name} kcal mismatch`);
        }
        if (src.role === 'main' || src.role === 'complete') {
          mains.set(src.key, (mains.get(src.key) ?? 0) + 1);
        }
        total += it.kcal;
      }
    }
    if (Math.abs(total - day.kcal) > 1) problems.push(`day ${day.day}: total does not add up`);
    if (day.eatenKcal === undefined && Math.abs(total - target) > target * 0.1) {
      problems.push(`day ${day.day}: ${total} kcal is not within 10% of ${target}`);
    }
  }
  for (const [key, n] of mains) {
    if (n > 2) problems.push(`${key} appears ${n} times as a main dish`);
  }
  return { ok: problems.length === 0, problems };
}
