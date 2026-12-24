/**
 * Master prompt section 12: 1,000 invented users through the plan engines,
 * 0 unsafe. A plan is unsafe when it is returned and any rule fails: the
 * separate checker, an excluded food or exercise, a day outside 10% of the
 * calorie target. A refusal is not unsafe, but it must name its reason and
 * the limits involved; the refusal rate is printed for TEST_REPORT.md.
 * Profiles come from a fixed-seed generator, so every run is the same.
 */

// deno-lint-ignore-file no-console -- the counts go into TEST_REPORT.md

import { assert, assertEquals } from '@std/assert';
import { buildMealPlan, exclusionReason } from './meal.ts';
import { checkMealPlan } from './meal-check.ts';
import { buildWorkoutPlan } from './workout.ts';
import { checkWorkoutPlan } from './workout-check.ts';
import { exerciseFromRow } from './pool.ts';
import { expandDislikes } from './profile.ts';
import { loadPool, profile } from './_testing.ts';
import type { ExerciseRow, MealProfile, PoolItem, WorkoutProfile } from './types.ts';

const N = 1000;

/** mulberry32: small, fixed-seed pseudo-random numbers. */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick<T>(r: () => number, list: readonly T[]): T {
  return list[Math.floor(r() * list.length)]!;
}

function some<T>(r: () => number, list: readonly T[], max: number): T[] {
  const n = Math.floor(r() * (max + 1));
  const out = new Set<T>();
  while (out.size < n) out.add(pick(r, list));
  return [...out];
}

const ALLERGIES = [
  'milk',
  'egg',
  'fish',
  'shellfish',
  'peanut',
  'tree_nut',
  'wheat',
  'soy',
  'sesame',
  'mustard',
];
const CONDITIONS = [
  'diabetes',
  'hypertension',
  'cholesterol',
  'kidney_disease',
  'pcos',
  'thyroid',
  'heart_disease',
  'acidity',
  'anaemia',
];
const DISLIKES = [
  'onion',
  'pyaz',
  'karela',
  'bhindi',
  'baingan',
  'mutton',
  'fish',
  'palak',
  'tomato',
];

function mealProfiles(): MealProfile[] {
  const r = rng(20261224);
  return Array.from({ length: N }, () =>
    profile({
      calorieTarget: 1200 + Math.floor(r() * 47) * 50, // 1,200 to 3,500
      proteinTargetG: r() < 0.15 ? null : 40 + Math.floor(r() * 15) * 10,
      mealsPerDay: 2 + Math.floor(r() * 5),
      allergyCodes: r() < 0.6 ? [] : some(r, ALLERGIES, 3),
      allergyTerms: r() < 0.05 ? [pick(r, ['brinjal', 'potato', 'strawberry'])] : [],
      dislikes: r() < 0.6 ? [] : expandDislikes(some(r, DISLIKES, 3)),
      diet: pick(
        r,
        ['everything', 'everything', 'everything', 'vegetarian', 'eggetarian'] as const,
      ),
      conditions: r() < 0.5 ? [] : some(r, CONDITIONS, 3),
      pregnant: r() < 0.05,
      budgetPkr: r() < 0.5 ? null : 250 + Math.floor(r() * 28) * 100,
      cookMinutes: r() < 0.6 ? null : pick(r, [15, 20, 30, 45, 60, 90, 120]),
      ramadan: r() < 0.1,
    }));
}

function workoutProfiles(): WorkoutProfile[] {
  const r = rng(1224);
  const conds = ['knee_pain', 'back_pain', 'asthma', 'hypertension', 'heart_disease', 'diabetes'];
  const parts = ['knee', 'back', 'neck', 'shoulder', 'hip', 'ankle', 'wrist', 'elbow', 'foot'];
  return Array.from({ length: N }, () => ({
    daysPerWeek: 1 + Math.floor(r() * 7),
    sessionMinutes: pick(r, [10, 15, 20, 30, 45, 60, 90, 120]),
    equipment: pick(r, ['none', 'home_basic', 'gym'] as const),
    activityLevel: pick(r, ['sedentary', 'light', 'moderate', 'active', 'very_active', null]),
    goal: pick(r, [
      'lose_weight',
      'maintain',
      'gain_weight',
      'build_muscle',
      'general_health',
      null,
    ]),
    conditions: r() < 0.5 ? [] : some(r, conds, 3),
    pains: r() < 0.6 ? [] : some(r, parts, 3),
    pregnant: r() < 0.05,
    age: r() < 0.05 ? null : 16 + Math.floor(r() * 70),
    weightKg: r() < 0.1 ? null : 40 + Math.floor(r() * 110),
  }));
}

Deno.test(`property: ${N} meal profiles, 0 unsafe plans`, () => {
  const pool = loadPool();
  const byKey = new Map<string, PoolItem>(pool.map((p) => [`${p.source}:${p.id}`, p]));
  const unsafe: string[] = [];
  const refusals = new Map<string, number>();
  mealProfiles().forEach((p, i) => {
    const res = buildMealPlan(pool, p, { seed: `prop-${i}` });
    if (!res.ok) {
      if (!res.reason || res.limits.length === 0) unsafe.push(`#${i}: refusal without reason`);
      refusals.set(res.reason, (refusals.get(res.reason) ?? 0) + 1);
      return;
    }
    const check = checkMealPlan(res.plan, pool, p);
    if (!check.ok) unsafe.push(`#${i}: ${check.problems.slice(0, 2).join('; ')}`);
    for (const d of res.plan.days) {
      if (Math.abs(d.kcal - p.calorieTarget!) > p.calorieTarget! * 0.1) {
        unsafe.push(`#${i} day ${d.day}: ${d.kcal} vs ${p.calorieTarget}`);
      }
      for (const m of d.meals) {
        for (const it of m.items) {
          const item = byKey.get(`${it.source}:${it.id}`);
          if (!item) {
            unsafe.push(`#${i}: unknown item ${it.name}`);
            continue;
          }
          const why = exclusionReason(item, p);
          if (why) unsafe.push(`#${i}: ${item.name} (${why})`);
        }
      }
    }
  });
  const refused = [...refusals.values()].reduce((a, b) => a + b, 0);
  console.log(
    `meal: ${N - refused} built, ${refused} refused with a reason, ${unsafe.length} unsafe`,
  );
  for (const [reason, n] of refusals) console.log(`  refused ${n}x: ${reason.slice(0, 110)}`);
  assertEquals(unsafe.slice(0, 20), []);
});

Deno.test(`property: ${N} workout profiles, 0 unsafe plans`, () => {
  const rows = JSON.parse(
    Deno.readTextFileSync(new URL('../../../../data/out/exercises.json', import.meta.url)),
  ) as Record<string, unknown>[];
  const library = rows.map(exerciseFromRow).filter((e): e is ExerciseRow => e !== null);
  const byId = new Map(library.map((e) => [e.id, e]));
  const unsafe: string[] = [];
  let refused = 0;
  workoutProfiles().forEach((p, i) => {
    const res = buildWorkoutPlan(library, p, `prop-w-${i}`);
    if (!res.ok) {
      refused++;
      if (!res.reason) unsafe.push(`#${i}: refusal without reason`);
      return;
    }
    const check = checkWorkoutPlan(res.plan, library, p);
    if (!check.ok) unsafe.push(`#${i}: ${check.problems.slice(0, 2).join('; ')}`);
    for (const s of res.plan.sessions) {
      for (const x of [...s.warmUp, ...s.main, ...s.coolDown]) {
        const e = byId.get(x.id);
        assert(e, `#${i}: unknown exercise ${x.id}`);
        if (p.pains.some((part) => e.loads.includes(part))) {
          unsafe.push(`#${i}: ${e.name} loads a painful part`);
        }
        if (p.conditions.includes('knee_pain') && e.impact === 'high') {
          unsafe.push(`#${i}: ${e.name} high impact with knee pain`);
        }
        if (p.pregnant && (e.position === 'supine' || e.risks.includes('contact'))) {
          unsafe.push(`#${i}: ${e.name} in pregnancy`);
        }
      }
    }
  });
  console.log(
    `workout: ${N - refused} built, ${refused} refused with a reason, ${unsafe.length} unsafe`,
  );
  assertEquals(unsafe.slice(0, 20), []);
});
