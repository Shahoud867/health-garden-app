/**
 * Meal plan engine (master prompt 9.3). Order:
 *   1. filter hard: allergy, dislike, condition, diet (unknown is never safe);
 *   2. choose within calorie, protein, budget and cooking-time limits, using
 *      Pakistani meal patterns (a curry with roti or rice, a complete rice
 *      dish, a paratha breakfast, chai, fruit);
 *   3. vary: no main dish more than twice a week, leftovers used sensibly;
 *   4. check with separate code (meal-check.ts), rebuild on failure;
 *   5. explain: the AI may only add a short note, afterwards.
 * If too few dishes fit, the result says so and names the limit.
 */

import { checkMealPlan } from './meal-check.ts';
import { makeRng } from './rng.ts';
import { mentions } from './profile.ts';
import type {
  DishRole,
  MealPlan,
  MealProfile,
  MealSlot,
  PlannedDay,
  PlannedItem,
  PlannedMeal,
  PlanResult,
  PlanSlot,
  PoolItem,
} from './types.ts';

export const MAX_MAIN_PER_WEEK = 2;
export const DAY_TOLERANCE = 0.1; // the checker's limit
const BUILD_TOLERANCE = 0.07; // the engine aims tighter than the checker
const ATTEMPTS = 24;
const MIN_POOL = { main: 8, staple: 1, breakfast: 3 };

// ------------------------------------------------------------------ 1. hard filter
const PREGNANCY_AVOID = /\b(liver|kaleji|pate|p[aâ]t[eé]|egg ?nog|raw egg)\b/i;

function textOf(item: PoolItem): string {
  return [item.name, ...item.ingredients.map((i) => i.name)].join(' | ').toLowerCase();
}

/** Why an item may not be planned for this person, or null if it may. */
export function exclusionReason(item: PoolItem, p: MealProfile): string | null {
  if (p.allergyCodes.length > 0 || p.allergyTerms.length > 0) {
    if (item.allergens === null) return 'allergens unknown';
    const hit = item.allergens.find((a) => p.allergyCodes.includes(a));
    if (hit) return `contains ${hit}`;
    const text = textOf(item);
    const term = p.allergyTerms.find((t) => text.includes(t));
    if (term) return `contains ${term}`;
  }
  if (p.diet !== 'everything') {
    if (item.diet === null) return 'diet unknown';
    if (item.diet === 'non_veg') return 'contains meat or fish';
    if (p.diet === 'vegetarian' && item.diet === 'eggetarian') return 'contains egg';
  }
  if (p.dislikes.length > 0) {
    const text = textOf(item);
    const d = p.dislikes.find((t) => mentions(text, t));
    if (d) return `you don't eat ${d}`;
  }
  const c = p.conditions;
  if (c.includes('diabetes') && (item.sugarFlag !== 'N' || item.role === 'sweet')) {
    return 'high in sugar';
  }
  if (
    (c.includes('hypertension') || c.includes('kidney_disease')) &&
    item.conditionTags.includes('unsafe_hypertension')
  ) {
    return 'high in salt';
  }
  if (c.includes('cholesterol') && item.conditionTags.includes('unsafe_cholesterol')) {
    return 'high in fat';
  }
  if (p.pregnant && PREGNANCY_AVOID.test(textOf(item))) return 'not advised in pregnancy';
  return null;
}

/** Pakistani meal patterns: lunch and dinner come from Pakistani or other
 * South Asian home cooking; breakfast and snacks may be anything suitable. */
function fitsPattern(item: PoolItem, slot: MealSlot): boolean {
  if (!item.slots.includes(slot)) return false;
  if (
    (slot === 'lunch' || slot === 'dinner') &&
    !(item.cuisine === 'pk' || item.cuisine === 'south_asian')
  ) {
    return false;
  }
  // Dosa, idli and sambar are not part of a Pakistani day; offered as snacks only.
  if (item.cuisine === 'south_indian' && slot !== 'snack') return false;
  return item.kcal > 0;
}

// ------------------------------------------------------------------ slot layout
interface SlotSpec {
  readonly slot: PlanSlot;
  readonly base: MealSlot; // which dishes fit it
  readonly share: number;
}

export function slotLayout(mealsPerDay: number, ramadan: boolean): SlotSpec[] {
  if (ramadan) {
    const out: SlotSpec[] = [
      { slot: 'sehri', base: 'breakfast', share: 0.35 },
      { slot: 'iftar', base: 'snack', share: 0.25 },
      { slot: 'dinner', base: 'dinner', share: 0.3 },
    ];
    if (mealsPerDay >= 4) out.push({ slot: 'snack', base: 'snack', share: 0.1 });
    return normalise(out);
  }
  const main: SlotSpec[] = mealsPerDay <= 2
    ? [
      { slot: 'breakfast', base: 'breakfast', share: 0.4 },
      { slot: 'dinner', base: 'dinner', share: 0.6 },
    ]
    : [
      { slot: 'breakfast', base: 'breakfast', share: 0.25 },
      { slot: 'lunch', base: 'lunch', share: 0.35 },
      { slot: 'dinner', base: 'dinner', share: 0.3 },
    ];
  const snacks = Math.max(0, mealsPerDay - main.length);
  for (let i = 0; i < snacks; i++) main.push({ slot: 'snack', base: 'snack', share: 0.1 });
  return normalise(main);
}

function normalise(specs: SlotSpec[]): SlotSpec[] {
  const total = specs.reduce((s, x) => s + x.share, 0);
  return specs.map((x) => ({ ...x, share: x.share / total }));
}

// ------------------------------------------------------------------ items
const STAPLE_PIECES =
  /chapati|roti|phulka|naan|paratha|parantha|puri|kulcha|sheermal|taftan|bakarkhani/i;

function quantities(item: PoolItem): number[] {
  if (item.role === 'staple' && STAPLE_PIECES.test(item.name)) return [1, 2, 3];
  if (item.role === 'staple') return [0.5, 1, 1.5];
  if (item.role === 'fruit') return [1, 2];
  if (item.role === 'drink' || item.role === 'sweet' || item.role === 'side') return [1];
  return [0.5, 1, 1.5, 2];
}

function planned(item: PoolItem, qty: number, leftover = false): PlannedItem {
  const r = (
    v: number | null,
    nd = 1,
  ) => (v === null ? null : Math.round(v * qty * 10 ** nd) / 10 ** nd);
  return {
    source: item.source,
    id: item.id,
    name: item.name,
    urduName: item.urduName,
    qty,
    portion: `${qty} × ${item.servingLabel ?? 'serving'}`,
    grams: item.servingGrams === null ? null : Math.round(item.servingGrams * qty),
    kcal: Math.round(item.kcal * qty),
    proteinG: r(item.proteinG),
    carbsG: r(item.carbsG),
    fatG: r(item.fatG),
    costPkr: item.costPkr === null ? null : Math.round(item.costPkr * qty),
    cookMinutes: leftover ? 0 : item.cookMinutes,
    role: item.role,
    ...(leftover ? { leftover: true } : {}),
  };
}

function mealOf(slot: PlanSlot, items: PlannedItem[], locked = false): PlannedMeal {
  return {
    slot,
    items,
    kcal: items.reduce((s, i) => s + i.kcal, 0),
    ...(locked ? { locked: true } : {}),
  };
}

// ------------------------------------------------------------------ choosing
interface Limits {
  readonly cookMinutes: number | null;
  readonly budgetPkr: number | null;
}

interface WeekState {
  readonly mainUses: Map<string, number>;
  readonly snackUses: Map<string, number>;
  sweets: number;
}

interface Ctx {
  readonly rng: () => number;
  readonly profile: MealProfile;
  readonly limits: Limits;
  readonly byRole: (slot: MealSlot, roles: readonly DishRole[]) => PoolItem[];
  readonly have: readonly string[];
  readonly week: WeekState;
}

function keyOf(i: PoolItem | PlannedItem): string {
  return `${i.source}:${i.id}`;
}

function withinTime(item: PoolItem, limits: Limits): boolean {
  return limits.cookMinutes === null || item.cookMinutes === null ||
    item.cookMinutes <= limits.cookMinutes;
}

function score(ctx: Ctx, item: PoolItem, kcal: number, target: number): number {
  let s = -Math.abs(kcal - target) / Math.max(target, 1);
  if (ctx.profile.proteinTargetG && item.proteinG !== null && item.kcal > 0) {
    s += Math.min(0.15, (item.proteinG / item.kcal) * 1.5); // protein per kcal
  }
  if (item.cuisine === 'pk') s += 0.08;
  if (ctx.limits.budgetPkr !== null && item.costPkr !== null) s += 0.05;
  if (ctx.have.length > 0) {
    const text = textOf(item);
    s += 0.06 * ctx.have.filter((h) => text.includes(h)).length;
  }
  return s + ctx.rng() * 0.12;
}

/** Best quantity of `item` towards `target`. */
function bestQty(item: PoolItem, target: number): number {
  let best = 1;
  let gap = Infinity;
  for (const q of quantities(item)) {
    const g = Math.abs(item.kcal * q - target);
    if (g < gap) [best, gap] = [q, g];
  }
  return best;
}

function pick(ctx: Ctx, candidates: PoolItem[], target: number): PoolItem | null {
  if (candidates.length === 0) return null;
  const ranked = candidates
    .map((c) => ({ c, s: score(ctx, c, c.kcal * bestQty(c, target), target) }))
    .sort((a, b) => b.s - a.s)
    .slice(0, 5);
  return ranked[Math.floor(ctx.rng() * ranked.length)]!.c;
}

function mainAllowed(ctx: Ctx, item: PoolItem): boolean {
  return (ctx.week.mainUses.get(keyOf(item)) ?? 0) < MAX_MAIN_PER_WEEK;
}

function useMain(ctx: Ctx, item: PoolItem | PlannedItem): void {
  ctx.week.mainUses.set(keyOf(item), (ctx.week.mainUses.get(keyOf(item)) ?? 0) + 1);
}

/** Main + staple (+ side), or a complete dish (+ side), sized to `target`. */
function buildMainMeal(
  ctx: Ctx,
  spec: SlotSpec,
  target: number,
  leftover: PoolItem | null,
): PlannedItem[] | null {
  const base = spec.base;
  const sides = ctx.byRole(base, ['side']).filter((i) => i.kcal <= target * 0.25);
  const side = sides.length > 0 && ctx.rng() < 0.6 ? pick(ctx, sides, target * 0.1) : null;
  const sideKcal = side?.kcal ?? 0;
  const useComplete = leftover === null && ctx.rng() < (base === 'breakfast' ? 0.5 : 0.35);

  if (leftover !== null || !useComplete) {
    const mains = leftover !== null
      ? [leftover]
      : ctx.byRole(base, ['main']).filter((i) => mainAllowed(ctx, i));
    const staples = ctx.byRole(base, ['staple']);
    if (mains.length > 0 && staples.length > 0) {
      const main = leftover ?? pick(ctx, mains, target * 0.55);
      const staple = pick(ctx, staples, target * 0.4);
      if (main && staple) {
        // Search the small grid of portions for the closest total.
        let best: [number, number] | null = null;
        let gap = Infinity;
        for (const mq of quantities(main)) {
          for (const sq of quantities(staple)) {
            const total = main.kcal * mq + staple.kcal * sq + sideKcal;
            // Keep the plate balanced: bread or rice must not swamp the curry.
            const unbalanced = staple.kcal * sq > total * 0.55 || main.kcal * mq < total * 0.3;
            const g = Math.abs(total - target) + (unbalanced ? target * 0.2 : 0);
            if (g < gap) [best, gap] = [[mq, sq], g];
          }
        }
        const [mq, sq] = best!;
        if (leftover === null) useMain(ctx, main);
        const items = [planned(main, mq, leftover !== null), planned(staple, sq)];
        if (side) items.push(planned(side, 1));
        return items;
      }
    }
  }
  const completes = ctx.byRole(base, ['complete']).filter((i) => mainAllowed(ctx, i));
  const dish = pick(ctx, completes, target - sideKcal);
  if (!dish) return base === 'breakfast' ? buildLightBreakfast(ctx, target) : null;
  useMain(ctx, dish);
  const items = [planned(dish, bestQty(dish, target - sideKcal))];
  if (side) items.push(planned(side, 1));
  return items;
}

/** Fruit, dahi, milk, chai or an egg: the breakfast when no paratha, roti,
 * egg dish or porridge fits the person's limits. */
function buildLightBreakfast(ctx: Ctx, target: number): PlannedItem[] | null {
  const options = ctx.byRole('breakfast', ['fruit', 'side', 'snack', 'drink']);
  const items: PlannedItem[] = [];
  let used = 0;
  const taken = new Set<string>();
  for (let n = 0; n < 4 && used < target * 0.9; n++) {
    const left = options.filter((i) => !taken.has(keyOf(i)) && i.kcal <= (target - used) * 1.3);
    const item = pick(ctx, left, target - used);
    if (!item) break;
    taken.add(keyOf(item));
    const qty = bestQty(item, target - used);
    items.push(planned(item, qty));
    used += item.kcal * qty;
  }
  return items.length > 0 ? items : null;
}

function buildSnack(ctx: Ctx, base: MealSlot, target: number): PlannedItem[] | null {
  const roles: DishRole[] = ['fruit', 'snack', 'drink', 'side'];
  if (ctx.week.sweets < 2) roles.push('sweet');
  const options = ctx.byRole(base, roles).filter((i) =>
    (ctx.week.snackUses.get(keyOf(i)) ?? 0) < 3
  );
  const item = pick(ctx, options.filter((i) => i.kcal <= target * 2.2), target);
  if (!item) return null;
  if (item.role === 'sweet') ctx.week.sweets++;
  ctx.week.snackUses.set(keyOf(item), (ctx.week.snackUses.get(keyOf(item)) ?? 0) + 1);
  return [planned(item, bestQty(item, target))];
}

/** Iftar: dates and a drink, then a snack, the way most Pakistani homes open the fast. */
function buildIftar(ctx: Ctx, target: number): PlannedItem[] | null {
  const items: PlannedItem[] = [];
  const dates = ctx.byRole('snack', ['fruit']).find((i) => /dates|khajoor|khajur/i.test(i.name));
  if (dates) items.push(planned(dates, quantitiesFor(dates, 3)));
  const drinks = ctx.byRole('snack', ['drink']);
  const drink = pick(ctx, drinks, target * 0.2);
  if (drink) items.push(planned(drink, 1));
  const used = items.reduce((s, i) => s + i.kcal, 0);
  const rest = buildSnack(ctx, 'snack', Math.max(target - used, 80));
  if (rest) items.push(...rest);
  return items.length > 0 ? items : null;
}

function quantitiesFor(item: PoolItem, want: number): number {
  return item.role === 'fruit' && /date/i.test(item.name) ? want : 1;
}

// ------------------------------------------------------------------ the week
export interface BuildOptions {
  readonly seed: string;
  /** Meals to keep as they are (locked by the user), by day and slot. */
  readonly locked?: readonly { readonly day: number; readonly meal: PlannedMeal }[];
  /** "What I have at home": ingredient words to prefer. */
  readonly haveAtHome?: readonly string[];
  /** Items ("recipe:12") not to choose again, e.g. the meal being swapped out. */
  readonly avoid?: readonly string[];
}

export function buildMealPlan(
  pool: readonly PoolItem[],
  profile: MealProfile,
  opts: BuildOptions,
): PlanResult<MealPlan> {
  if (profile.calorieTarget === null) {
    return {
      ok: false,
      reason: 'No calorie target yet. Add your age, height and weight so we can work it out.',
      limits: ['calorie target'],
    };
  }
  const avoid = new Set(opts.avoid ?? []);
  const allowed = pool.filter((i) => !avoid.has(keyOf(i)) && exclusionReason(i, profile) === null);
  const shortages = poolShortages(allowed, profile);
  if (shortages.length > 0) {
    return {
      ok: false,
      reason: `Too few dishes fit everything you told us (${shortages.join('; ')}).`,
      limits: limitNames(profile),
    };
  }

  const strict: Limits = { cookMinutes: profile.cookMinutes, budgetPkr: profile.budgetPkr };
  const tries: { limits: Limits; notices: string[] }[] = [{ limits: strict, notices: [] }];
  const asked = strict.cookMinutes;
  if (asked !== null) {
    // Relax in steps, so a 30-minute cook gets 45-minute dishes before a
    // four-hour nihari, and the notice names the limit actually used.
    for (const step of [45, 60, 90]) {
      if (step <= asked) continue;
      tries.push({
        limits: { ...strict, cookMinutes: step },
        notices: [
          `Not enough dishes fit your ${asked}-minute cooking limit, so some meals take up to ${step} minutes.`,
        ],
      });
    }
    tries.push({
      limits: { ...strict, cookMinutes: null },
      notices: [
        `Not enough dishes fit your ${asked}-minute cooking limit, so some meals take longer.`,
      ],
    });
  }
  for (const t of tries) {
    for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
      const plan = buildOnce(
        allowed,
        profile,
        t.limits,
        `${opts.seed}#${attempt}`,
        opts,
        t.notices,
      );
      if (plan === null) continue;
      const check = checkMealPlan(plan, pool, profile);
      if (check.ok) return { ok: true, plan };
    }
  }
  return {
    ok: false,
    reason:
      'We could not build a week that meets your calorie target with the dishes that fit your needs.',
    limits: limitNames(profile),
  };
}

function limitNames(p: MealProfile): string[] {
  const out: string[] = [];
  if (p.allergyCodes.length || p.allergyTerms.length) out.push('allergies');
  if (p.diet !== 'everything') out.push(`${p.diet} diet`);
  if (p.dislikes.length) out.push("foods you don't eat");
  if (p.conditions.length) out.push('health conditions');
  if (p.cookMinutes !== null) out.push('cooking time');
  if (p.budgetPkr !== null) out.push('budget');
  return out;
}

function poolShortages(allowed: readonly PoolItem[], p: MealProfile): string[] {
  const count = (slot: MealSlot, roles: DishRole[]) =>
    allowed.filter((i) => fitsPattern(i, slot) && roles.includes(i.role)).length;
  const out: string[] = [];
  if (count('lunch', ['main', 'complete']) < MIN_POOL.main) out.push('lunch and dinner dishes');
  if (
    count('lunch', ['staple']) < MIN_POOL.staple && count('lunch', ['complete']) < MIN_POOL.main
  ) {
    out.push('roti or rice');
  }
  if (
    count('breakfast', ['main', 'complete', 'staple']) < MIN_POOL.breakfast &&
    count('breakfast', ['fruit', 'side', 'snack', 'drink']) < MIN_POOL.breakfast
  ) out.push('breakfast dishes');
  if (p.ramadan && count('snack', ['fruit', 'snack', 'drink']) < 2) out.push('iftar items');
  return out;
}

function buildOnce(
  allowed: readonly PoolItem[],
  profile: MealProfile,
  limits: Limits,
  seed: string,
  opts: BuildOptions,
  notices: readonly string[],
): MealPlan | null {
  const rng = makeRng(seed);
  const target = profile.calorieTarget!;
  const layout = slotLayout(profile.mealsPerDay, profile.ramadan);
  const week: WeekState = { mainUses: new Map(), snackUses: new Map(), sweets: 0 };
  const lockedMap = new Map((opts.locked ?? []).map((l) => [`${l.day}:${l.meal.slot}`, l.meal]));
  // Locked mains count towards the weekly limit before anything else is chosen.
  for (const l of opts.locked ?? []) {
    for (const it of l.meal.items) {
      if (it.role === 'main' || it.role === 'complete') {
        week.mainUses.set(keyOf(it), (week.mainUses.get(keyOf(it)) ?? 0) + 1);
      }
    }
  }
  const cache = new Map<string, PoolItem[]>();
  const ctx: Ctx = {
    rng,
    profile,
    limits,
    have: (opts.haveAtHome ?? []).map((h) => h.toLowerCase().trim()).filter(Boolean),
    week,
    byRole: (slot, roles) => {
      const k = `${slot}|${roles.join(',')}`;
      let v = cache.get(k);
      if (!v) {
        v = allowed.filter((i) =>
          fitsPattern(i, slot) && roles.includes(i.role) && withinTime(i, limits)
        );
        cache.set(k, v);
      }
      return v;
    },
  };

  const days: PlannedDay[] = [];
  let yesterdayDinnerMain: PoolItem | null = null;
  for (let d = 0; d < 7; d++) {
    const meals: PlannedMeal[] = [];
    let used = 0;
    let shareLeft = 1;
    let todayDinnerMain: PoolItem | null = null;
    for (const spec of layout) {
      const lockedMeal = lockedMap.get(`${d}:${spec.slot}`);
      if (lockedMeal) {
        meals.push(lockedMeal);
        used += lockedMeal.kcal;
        shareLeft -= spec.share;
        continue;
      }
      // Later meals absorb what earlier ones over- or under-shot.
      const want = Math.max(80, ((target - used) * spec.share) / Math.max(shareLeft, 1e-6));
      let items: PlannedItem[] | null;
      if (spec.slot === 'iftar') items = buildIftar(ctx, want);
      else if (spec.base === 'snack') items = buildSnack(ctx, 'snack', want);
      else {
        const leftover = spec.slot === 'lunch' && yesterdayDinnerMain && rng() < 0.5 &&
            (week.mainUses.get(keyOf(yesterdayDinnerMain)) ?? 0) < MAX_MAIN_PER_WEEK
          ? yesterdayDinnerMain
          : null;
        if (leftover) useMain(ctx, leftover);
        items = buildMainMeal(ctx, spec, want, leftover);
        if (items && spec.slot === 'dinner') {
          const main = items.find((i) => i.role === 'main' && !i.leftover);
          const src = main ? allowed.find((a) => keyOf(a) === keyOf(main)) ?? null : null;
          todayDinnerMain = src && (src.cookMinutes ?? 0) >= 45 ? src : null;
        }
      }
      if (!items) return null;
      const meal = mealOf(spec.slot, items);
      meals.push(meal);
      used += meal.kcal;
      shareLeft -= spec.share;
    }
    const fixed = fitDay(meals, target, lockedMap, d);
    days.push(summariseDay(d, fixed));
    yesterdayDinnerMain = todayDinnerMain;
  }
  const extra = [...notices];
  const pt = profile.proteinTargetG;
  if (pt) {
    const avg = days.reduce((s, d) => s + d.proteinG, 0) / 7;
    if (avg < pt * 0.9) {
      extra.push(
        `Protein averages ${
          Math.round(avg)
        } g a day against your ${pt} g target. Adding dahi, eggs, daal or chicken helps.`,
      );
    }
  }
  if (profile.budgetPkr !== null) {
    const over = days.filter((d) => d.costPkr > profile.budgetPkr!).length;
    if (over > 0) {
      extra.push(
        `${over} day(s) cost more than your Rs ${profile.budgetPkr} budget at current prices.`,
      );
    }
    if (days.some((d) => d.unknownCostItems > 0)) {
      extra.push('Some dishes have no price yet, so day costs count only the priced dishes.');
    }
  }
  return {
    version: 2,
    kind: 'diet',
    seed,
    target: { kcal: target, proteinG: pt },
    days,
    notices: extra,
    note: null,
  };
}

/** Nudge portions so the day lands within the engine's tolerance. Only
 * unlocked staples and mains change, one step at a time. */
function fitDay(
  meals: PlannedMeal[],
  target: number,
  locked: Map<string, PlannedMeal>,
  day: number,
): PlannedMeal[] {
  let out = meals;
  for (let step = 0; step < 12; step++) {
    const total = out.reduce((s, m) => s + m.kcal, 0);
    const gap = target - total;
    if (Math.abs(gap) <= target * BUILD_TOLERANCE) return out;
    let changed = false;
    out = out.map((m) => {
      if (changed || locked.has(`${day}:${m.slot}`)) return m;
      const idx = m.items.findIndex((i) =>
        i.role === 'staple' || i.role === 'main' || i.role === 'complete'
      );
      if (idx < 0) return m;
      const it = m.items[idx]!;
      const steps = it.role === 'staple' && STAPLE_PIECES.test(it.name) ? 1 : 0.5;
      const nq = it.qty + (gap > 0 ? steps : -steps);
      if (nq < 0.5 || nq > 3) return m;
      const per = it.kcal / it.qty;
      if (Math.abs(target - (total + per * (nq - it.qty))) >= Math.abs(gap)) return m;
      changed = true;
      const items = [...m.items];
      items[idx] = rescale(it, nq);
      return mealOf(m.slot, items, m.locked === true);
    });
    if (!changed) return out;
  }
  return out;
}

function rescale(it: PlannedItem, qty: number): PlannedItem {
  const f = qty / it.qty;
  const r = (v: number | null) => (v === null ? null : Math.round(v * f * 10) / 10);
  const unit = it.portion.split(' × ').slice(1).join(' × ');
  return {
    ...it,
    qty,
    portion: `${qty} × ${unit}`,
    grams: it.grams === null ? null : Math.round(it.grams * f),
    kcal: Math.round(it.kcal * f),
    proteinG: r(it.proteinG),
    carbsG: r(it.carbsG),
    fatG: r(it.fatG),
    costPkr: it.costPkr === null ? null : Math.round(it.costPkr * f),
  };
}

export function summariseDay(day: number, meals: readonly PlannedMeal[]): PlannedDay {
  const items = meals.flatMap((m) => m.items);
  return {
    day,
    meals,
    kcal: items.reduce((s, i) => s + i.kcal, 0),
    proteinG: Math.round(items.reduce((s, i) => s + (i.proteinG ?? 0), 0)),
    costPkr: items.reduce((s, i) => s + (i.leftover ? 0 : i.costPkr ?? 0), 0),
    unknownCostItems: items.filter((i) => !i.leftover && i.costPkr === null).length,
  };
}

// ------------------------------------------------------------------ edits
/** Swap one meal for a different one, keeping the rest of the week. */
export function swapMeal(
  plan: MealPlan,
  pool: readonly PoolItem[],
  profile: MealProfile,
  day: number,
  slot: PlanSlot,
  seed: string,
): PlanResult<MealPlan> {
  const theDay = plan.days.find((d) => d.day === day);
  const current = theDay?.meals.find((m) => m.slot === slot);
  if (!theDay || !current) {
    return { ok: false, reason: 'That meal is not in this plan.', limits: [] };
  }
  const locked = plan.days.flatMap((d) =>
    d.meals.filter((m) => !(d.day === day && m.slot === slot)).map((meal) => ({ day: d.day, meal }))
  );
  const avoid = current.items.filter((i) => i.role !== 'staple').map((i) => keyOf(i));
  const res = buildMealPlan(pool, profile, { seed, locked, avoid });
  if (!res.ok) return res;
  return { ok: true, plan: { ...res.plan, note: plan.note } };
}

/** Mark a meal so the next rebuild keeps it. */
export function setLocked(plan: MealPlan, day: number, slot: PlanSlot, locked: boolean): MealPlan {
  return {
    ...plan,
    days: plan.days.map((d) =>
      d.day !== day ? d : {
        ...d,
        meals: d.meals.map((m) => (m.slot !== slot ? m : mealOf(m.slot, [...m.items], locked))),
      }
    ),
  };
}

/** Locked meals of a plan, to carry into a rebuild. */
export function lockedMeals(plan: MealPlan): { day: number; meal: PlannedMeal }[] {
  return plan.days.flatMap((d) =>
    d.meals.filter((m) => m.locked).map((meal) => ({ day: d.day, meal }))
  );
}

/** Re-plan the rest of one day after the user has eaten `eatenKcal`, so the
 * day still ends near the target. Meals in `doneSlots` are kept as they are. */
export function adaptDay(
  plan: MealPlan,
  day: number,
  doneSlots: readonly PlanSlot[],
  eatenKcal: number,
): PlanResult<MealPlan> {
  const theDay = plan.days.find((d) => d.day === day);
  if (!theDay) return { ok: false, reason: 'That day is not in this plan.', limits: [] };
  const remaining = theDay.meals.filter((m) => !doneSlots.includes(m.slot));
  const left = plan.target.kcal - eatenKcal;
  if (remaining.length === 0) return { ok: true, plan };
  if (left < 150) {
    return {
      ok: false,
      reason:
        "You have already reached today's calories. If you are hungry, choose salad, fruit or a cup of tea without sugar.",
      limits: ['calorie target'],
    };
  }
  const plannedLeft = remaining.reduce((s, m) => s + m.kcal, 0);
  const factor = left / Math.max(plannedLeft, 1);
  const scaled = remaining.map((m) => {
    if (m.locked) return m;
    const items = m.items.map((it) => {
      if (!(it.role === 'main' || it.role === 'complete' || it.role === 'staple')) return it;
      const steps = it.role === 'staple' && STAPLE_PIECES.test(it.name) ? 1 : 0.5;
      const nq = Math.min(3, Math.max(0.5, Math.round((it.qty * factor) / steps) * steps));
      return rescale(it, nq);
    });
    return mealOf(m.slot, items, false);
  });
  const done = theDay.meals.filter((m) => doneSlots.includes(m.slot));
  const meals = theDay.meals.map((m) =>
    done.find((x) => x.slot === m.slot) ?? scaled.find((x) => x.slot === m.slot)!
  );
  const newDay: PlannedDay = { ...summariseDay(day, meals), eatenKcal };
  return { ok: true, plan: { ...plan, days: plan.days.map((d) => (d.day === day ? newDay : d)) } };
}
