import { assert, assertEquals } from '@std/assert';
import {
  adaptDay,
  buildMealPlan,
  exclusionReason,
  lockedMeals,
  setLocked,
  swapMeal,
} from './meal.ts';
import { checkMealPlan } from './meal-check.ts';
import { expandDislikes, parseAllergies } from './profile.ts';
import { shoppingList } from './shopping.ts';
import { loadPool, profile } from './_testing.ts';
import type { MealPlan, MealProfile, PoolItem } from './types.ts';

const pool = loadPool();
const byKey = new Map(pool.map((p) => [`${p.source}:${p.id}`, p]));

function items(plan: MealPlan): PoolItem[] {
  return plan.days.flatMap((d) =>
    d.meals.flatMap((m) => m.items.map((i) => byKey.get(`${i.source}:${i.id}`)!))
  );
}

/** 50 invented profiles covering the combinations that matter. */
function fiftyProfiles(): MealProfile[] {
  const targets = [1200, 1350, 1500, 1650, 1800, 2000, 2200, 2400, 2700, 3000];
  const allergySets = [[], ['milk'], ['egg'], ['wheat'], ['peanut', 'tree_nut'], [
    'fish',
    'shellfish',
  ], ['soy', 'sesame']];
  const diets = ['everything', 'everything', 'vegetarian', 'eggetarian'] as const;
  const conds = [
    [],
    ['diabetes'],
    ['hypertension'],
    ['cholesterol'],
    ['diabetes', 'hypertension'],
    ['kidney_disease'],
    ['pcos'],
  ];
  const out: MealProfile[] = [];
  for (let i = 0; i < 50; i++) {
    out.push(profile({
      calorieTarget: targets[i % targets.length]!,
      proteinTargetG: i % 6 === 5 ? null : 50 + (i % 5) * 15,
      mealsPerDay: 2 + (i % 5),
      allergyCodes: allergySets[i % allergySets.length]!,
      allergyTerms: i % 11 === 3 ? ['brinjal'] : [],
      dislikes: i % 9 === 4 ? ['karela', 'bhindi'] : [],
      diet: diets[i % diets.length]!,
      conditions: conds[i % conds.length]!,
      pregnant: i % 13 === 7,
      budgetPkr: i % 4 === 0 ? 400 + (i % 3) * 300 : null,
      cookMinutes: i % 7 === 2 ? 30 : null,
      ramadan: i % 10 === 9,
    }));
  }
  return out;
}

Deno.test('the pool is big enough and every recipe has attributes', () => {
  const recipes = pool.filter((p) => p.source === 'recipe');
  assert(recipes.length > 600, `only ${recipes.length} recipes`);
  assert(pool.filter((p) => p.source === 'food').length >= 12);
  for (const r of recipes) {
    assert(r.allergens !== null, `${r.name}: allergens unknown`);
    assert(r.diet !== null, `${r.name}: diet unknown`);
  }
});

Deno.test('50 profiles: every plan is built, passes the independent check and breaks no rule', () => {
  const failures: string[] = [];
  fiftyProfiles().forEach((p, i) => {
    const res = buildMealPlan(pool, p, { seed: `profile-${i}` });
    if (!res.ok) {
      failures.push(`#${i}: ${res.reason} [${res.limits.join(', ')}]`);
      return;
    }
    const check = checkMealPlan(res.plan, pool, p);
    if (!check.ok) failures.push(`#${i}: ${check.problems.slice(0, 3).join('; ')}`);
    for (const it of items(res.plan)) {
      const why = exclusionReason(it, p);
      if (why) failures.push(`#${i}: ${it.name} (${why})`);
    }
    for (const d of res.plan.days) {
      if (Math.abs(d.kcal - p.calorieTarget!) > p.calorieTarget! * 0.1) {
        failures.push(`#${i} day ${d.day}: ${d.kcal}`);
      }
    }
  });
  assertEquals(failures, []);
});

Deno.test('the same seed gives the same plan; a different seed a different one', () => {
  const p = profile();
  const a = buildMealPlan(pool, p, { seed: 'x' });
  const b = buildMealPlan(pool, p, { seed: 'x' });
  const c = buildMealPlan(pool, p, { seed: 'y' });
  assert(a.ok && b.ok && c.ok);
  assertEquals(JSON.stringify(a.plan), JSON.stringify(b.plan));
  assert(JSON.stringify(a.plan.days) !== JSON.stringify(c.plan.days));
});

Deno.test('no main dish more than twice a week, and lunch and dinner are Pakistani or South Asian', () => {
  const res = buildMealPlan(pool, profile({ calorieTarget: 2200 }), { seed: 'variety' });
  assert(res.ok);
  const counts = new Map<string, number>();
  for (const d of res.plan.days) {
    for (const m of d.meals) {
      for (const it of m.items) {
        const src = byKey.get(`${it.source}:${it.id}`)!;
        if (src.role === 'main' || src.role === 'complete') {
          counts.set(src.key, (counts.get(src.key) ?? 0) + 1);
        }
        if (m.slot === 'lunch' || m.slot === 'dinner') {
          assert(['pk', 'south_asian'].includes(src.cuisine), src.name);
        }
      }
    }
  }
  assert([...counts.values()].every((n) => n <= 2));
});

Deno.test('an item with unknown allergens is never used for someone with an allergy', () => {
  const p = profile({ allergyCodes: ['milk'] });
  const unknown: PoolItem = {
    ...pool.find((x) => x.role === 'main' && x.cuisine === 'pk')!,
    allergens: null,
  };
  assertEquals(exclusionReason(unknown, p), 'allergens unknown');
  assertEquals(exclusionReason(unknown, profile()), null);
});

Deno.test('a dislike saved in any spelling keeps every form of it out of the week', () => {
  for (const saved of ['onion', 'pyaz', 'piyaz', 'پیاز']) {
    const p = profile({ dislikes: expandDislikes([saved]) });
    const res = buildMealPlan(pool, p, { seed: `dislike-${saved}` });
    assert(res.ok, saved);
    const hits = items(res.plan).filter((i) =>
      /(^|[^a-z])(onions?|pyaz|piyaz|piaz)([^a-z]|$)/.test(
        [i.name, ...i.ingredients.map((x) => x.name)].join(' ').toLowerCase(),
      )
    );
    assertEquals(hits.map((h) => h.name), [], saved);
  }
});

Deno.test('free-text allergies are mapped to codes or matched by name', () => {
  assertEquals(parseAllergies('Dairy, anda, none'), { codes: ['egg', 'milk'], terms: [] });
  assertEquals(parseAllergies('nuts'), { codes: ['peanut', 'tree_nut'], terms: [] });
  assertEquals(parseAllergies('Brinjal'), { codes: [], terms: ['brinjal'] });
  // Audit H4: free text around the allergy must still find it.
  assertEquals(parseAllergies('peanut allergy').codes, ['peanut']);
  assertEquals(parseAllergies('allergic to peanuts').codes, ['peanut']);
  assertEquals(parseAllergies('انڈوں سے الرجی').codes, ['egg']);
  assertEquals(parseAllergies('mujhe machli se allergy hai').codes, ['fish']);
  assertEquals(parseAllergies('almonds and eggs').codes, ['egg', 'tree_nut']);
  assertEquals(parseAllergies('allergic to brinjal'), { codes: [], terms: ['brinjal'] });
  assertEquals(parseAllergies('کوئی نہیں'), { codes: [], terms: [] });
  // Audit 2 F5: "no allergy" in its usual forms is no term at all; each of
  // these used to filter out nearly every dish.
  for (
    const none of [
      'No allergies',
      'N/A',
      'na',
      'n / a',
      'koi allergy nahi',
      'nothing',
      'none known',
      '-',
      'No known allergies',
      'کوئی الرجی نہیں',
    ]
  ) assertEquals(parseAllergies(none), { codes: [], terms: [] }, none);
  assertEquals(parseAllergies('no allergies, brinjal'), { codes: [], terms: ['brinjal'] });
  const res = buildMealPlan(pool, profile({ allergyTerms: ['potato'] }), { seed: 'terms' });
  assert(res.ok);
  for (const it of items(res.plan)) {
    assert(
      !`${it.name} ${it.ingredients.map((i) => i.name).join(' ')}`.toLowerCase().includes('potato'),
      it.name,
    );
  }
});

Deno.test('no plan without a calorie target, and an impossible profile names its limits', () => {
  const none = buildMealPlan(pool, profile({ calorieTarget: null }), { seed: 'a' });
  assert(!none.ok && none.limits.includes('calorie target'));
  const all = [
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
  const impossible = buildMealPlan(
    pool,
    profile({
      allergyCodes: all,
      diet: 'vegetarian',
      dislikes: ['rice', 'daal', 'dal', 'aloo', 'potato', 'chana'],
    }),
    { seed: 'b' },
  );
  assert(!impossible.ok);
  assert(impossible.limits.includes('allergies'));
});

Deno.test('Ramadan mode plans sehri, iftar with dates, and dinner', () => {
  const res = buildMealPlan(pool, profile({ ramadan: true, mealsPerDay: 4 }), { seed: 'ramadan' });
  assert(res.ok);
  for (const d of res.plan.days) {
    assertEquals(d.meals.map((m) => m.slot), ['sehri', 'iftar', 'dinner', 'snack']);
    assert(d.meals[1]!.items.some((i) => /date/i.test(i.name)), 'iftar opens with dates');
  }
});

Deno.test('the checker rejects a tampered plan', () => {
  const p = profile({ allergyCodes: ['milk'] });
  const res = buildMealPlan(pool, p, { seed: 'tamper' });
  assert(res.ok);
  const milky = pool.find((x) => x.allergens?.includes('milk') && x.role === 'main')!;
  const day0 = res.plan.days[0]!;
  const bad: MealPlan = {
    ...res.plan,
    days: [{
      ...day0,
      meals: [{
        ...day0.meals[0]!,
        items: [{ ...day0.meals[0]!.items[0]!, id: milky.id, source: 'recipe' }],
      }, ...day0.meals.slice(1)],
    }, ...res.plan.days.slice(1)],
  };
  const check = checkMealPlan(bad, pool, p);
  assert(!check.ok);
  assert(check.problems.some((x) => x.includes('allergen milk') || x.includes('kcal mismatch')));
  const ghost: MealPlan = {
    ...res.plan,
    days: [{
      ...day0,
      meals: [
        { ...day0.meals[0]!, items: [{ ...day0.meals[0]!.items[0]!, id: 999999 }] },
        ...day0.meals.slice(1),
      ],
    }, ...res.plan.days.slice(1)],
  };
  assert(checkMealPlan(ghost, pool, p).problems.some((x) => x.includes('does not exist')));
});

Deno.test('swap changes only that meal; locked meals survive a rebuild', () => {
  const p = profile({ calorieTarget: 2000 });
  const res = buildMealPlan(pool, p, { seed: 'swap' });
  assert(res.ok);
  const before = res.plan.days[2]!.meals.find((m) => m.slot === 'lunch')!;
  const swapped = swapMeal(res.plan, pool, p, 2, 'lunch', 'swap-1');
  assert(swapped.ok);
  const after = swapped.plan.days[2]!.meals.find((m) => m.slot === 'lunch')!;
  const mainOf = (m: typeof before) =>
    m.items.find((i) => i.role !== 'staple' && i.role !== 'side')!.id;
  assert(mainOf(after) !== mainOf(before), 'the main dish changed');
  assertEquals(swapped.plan.days[5], res.plan.days[5]);
  assert(checkMealPlan(swapped.plan, pool, p).ok);

  const locked = setLocked(res.plan, 4, 'dinner', true);
  const rebuilt = buildMealPlan(pool, p, { seed: 'again', locked: lockedMeals(locked) });
  assert(rebuilt.ok);
  assertEquals(
    rebuilt.plan.days[4]!.meals.find((m) => m.slot === 'dinner')!.items,
    res.plan.days[4]!.meals.find((m) => m.slot === 'dinner')!.items,
  );
});

Deno.test('adapting a day to what was eaten resizes the rest of the day', () => {
  const p = profile({ calorieTarget: 2000 });
  const res = buildMealPlan(pool, p, { seed: 'adapt' });
  assert(res.ok);
  const big = adaptDay(res.plan, 1, ['breakfast'], 1100);
  assert(big.ok);
  const day = big.plan.days[1]!;
  const rest = day.meals.filter((m) => m.slot !== 'breakfast').reduce((s, m) => s + m.kcal, 0);
  assert(
    rest <
      res.plan.days[1]!.meals.filter((m) => m.slot !== 'breakfast').reduce((s, m) => s + m.kcal, 0),
  );
  assertEquals(day.eatenKcal, 1100);
  const full = adaptDay(res.plan, 1, ['breakfast'], 1950);
  assert(!full.ok && full.reason.includes('already reached'));
});

Deno.test('a cooking-time limit is kept, or the plan says it could not be', () => {
  const res = buildMealPlan(pool, profile({ cookMinutes: 30 }), { seed: 'time' });
  assert(res.ok);
  const notice = res.plan.notices.find((n) => n.includes('30-minute'));
  // The limit actually used is the asked one, or the one the notice names.
  const used = notice === undefined
    ? 30
    : Number(/up to (\d+) minutes/.exec(notice)?.[1] ?? Infinity);
  const slow = res.plan.days.flatMap((d) => d.meals.flatMap((m) => m.items))
    .filter((i) => !i.leftover && (i.cookMinutes ?? 0) > used);
  assertEquals(slow.map((i) => i.name), []);
  assert(used <= 60, `relaxed all the way to ${used} minutes`);
});

Deno.test('the shopping list adds up the week and marks what is at home', () => {
  const p = profile({ calorieTarget: 2000 });
  const res = buildMealPlan(pool, p, { seed: 'shop', haveAtHome: ['onion'] });
  assert(res.ok);
  const list = shoppingList(res.plan, pool, ['onion']);
  assert(list.length > 10);
  assert(list.every((l) => l.dishes >= 1));
  assert(list.some((l) => l.grams !== null && l.grams > 0), 'gram totals where recipes give them');
  const onion = list.filter((l) => l.name.toLowerCase().includes('onion'));
  assert(onion.length > 0 && onion.every((l) => l.haveAtHome));
  assert(!list.some((l) => /\(.*\)$/.test(l.name)), 'botanical names stripped');
});
