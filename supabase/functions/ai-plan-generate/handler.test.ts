import { assert, assertEquals, assertRejects } from '@std/assert';
import { AppError } from '../_shared/http/errors.ts';
import type { AiProvider, PlanNoteRequest, UserContext } from '../_shared/ai/provider.ts';
import type { PostHogClient } from '../_shared/observability/posthog.ts';
import { checkMealPlan } from '../_shared/plan/meal-check.ts';
import { checkWorkoutPlan } from '../_shared/plan/workout-check.ts';
import { exerciseFromRow } from '../_shared/plan/pool.ts';
import { toMealProfile, toWorkoutProfile } from '../_shared/plan/profile.ts';
import type { ExerciseRow, MealPlan, WorkoutPlan } from '../_shared/plan/types.ts';
import {
  loadExerciseRows,
  loadPool,
  loadRecipeRows,
  loadStapleFoodRows,
} from '../_shared/plan/_testing.ts';
import { generateAiPlan, type PlanServiceClient, type PlanUserClient } from './handler.ts';

// Invented user; no real person's data.
const USER = {
  id: 'user-1',
  age: 32,
  weight_kg: 72,
  activity_level: 'moderate',
  goal: 'lose_weight',
  conditions: null as string | null,
  daily_calorie_target: 1800,
  daily_protein_target_g: 70,
  food_allergies: null as string | null,
  disliked_food_tags: null,
  daily_food_budget_pkr: null,
  meals_per_day: 3,
  workout_days_per_week: 3,
  workout_session_minutes: 30,
  equipment_access: 'none',
  pregnancy_status: null,
  diet_type: null as string | null,
  cooking_minutes: null,
  ramadan_mode: false,
  language: 'en',
  ai_consent_at: '2026-12-01T00:00:00Z' as string | null,
};

const RECIPES = loadRecipeRows();
const FOODS = loadStapleFoodRows();
const EXERCISES = loadExerciseRows();
const POOL = loadPool();
const LIBRARY = EXERCISES.map((r) => exerciseFromRow(r)).filter((x): x is ExerciseRow =>
  x !== null
);

interface Options {
  user?: Partial<typeof USER>;
  isPremium?: boolean;
  aiEnabled?: boolean;
  cap?: number;
  existing?: {
    id: number;
    regenerations_used: number;
    content_version: number;
    plan_content: unknown;
  } | null;
  pains?: string[];
  saveReturnsRow?: boolean;
  updateReturnsRow?: boolean;
  reserve?: boolean;
}

interface Log {
  rpc: { fn: string; args: Record<string, unknown> | undefined }[];
  painInserts: Record<string, unknown>[];
  notes: PlanNoteRequest[];
  events: string[];
}

type Rows = readonly Record<string, unknown>[];

function chain(
  rows: Rows,
  inRows: Rows = rows,
): ReturnType<PlanServiceClient['from']>['select'] extends (c: string) => infer C ? C : never {
  const c = {
    eq: (_c: string, _v: unknown) => chain(rows, inRows),
    in: (_c: string, _v: readonly string[]) =>
      Promise.resolve({
        data: inRows as unknown as { key: string; value: unknown }[],
        error: null,
      }),
  };
  return Object.assign(Promise.resolve({ data: rows, error: null }), c);
}

function fakes(o: Options, log: Log): { userDb: PlanUserClient; serviceDb: PlanServiceClient } {
  const userDb: PlanUserClient = {
    from: (table: string) => ({
      select: (_c: string) =>
        Promise.resolve({
          data: table === 'users'
            ? [{ ...USER, ...o.user }]
            : (o.pains ?? []).map((body_part) => ({ body_part })),
          error: null,
        }),
      insert: (row: Record<string, unknown>) => {
        if (table === 'user_pains') log.painInserts.push(row);
        return Promise.resolve({ error: null });
      },
    }),
  };
  const serviceDb: PlanServiceClient = {
    from: (table: string) => ({
      select: (_c: string) => {
        if (table === 'app_config') {
          return chain([], [
            { key: 'ai_chat_enabled', value: o.aiEnabled ?? true },
            { key: 'ai_plan_regenerations_cap', value: o.cap ?? 2 },
          ]);
        }
        if (table === 'ai_plans') return chain(o.existing ? [o.existing] : []);
        if (table === 'recipes') return chain(RECIPES);
        if (table === 'foods') return chain(FOODS, FOODS);
        if (table === 'exercises') return chain(EXERCISES);
        throw new Error(`unexpected table ${table}`);
      },
    }),
    rpc: (fn: string, args?: Record<string, unknown>) => {
      log.rpc.push({ fn, args });
      switch (fn) {
        case 'user_is_premium':
          return Promise.resolve({ data: o.isPremium ?? true, error: null });
        case 'current_week_start':
        case 'current_month_start':
          return Promise.resolve({ data: '2026-12-21', error: null });
        case 'reserve_ai_call':
          return Promise.resolve({ data: o.reserve ?? true, error: null });
        case 'refund_ai_call':
          return Promise.resolve({ data: null, error: null });
        case 'save_plan': {
          const used = o.existing ? o.existing.regenerations_used + 1 : 0;
          return Promise.resolve({
            data: o.saveReturnsRow === false
              ? []
              : [{ plan_id: 7, regenerations_used: used, content_version: 1, is_new: !o.existing }],
            error: null,
          });
        }
        case 'update_plan_content':
          return Promise.resolve({
            data: o.updateReturnsRow === false
              ? []
              : [{ content_version: (o.existing?.content_version ?? 0) + 1 }],
            error: null,
          });
        default:
          throw new Error(`unexpected rpc ${fn}`);
      }
    },
  };
  return { userDb, serviceDb };
}

function provider(log: Log, note: string | Error = 'A balanced week of home food.'): AiProvider {
  return {
    chat: (_c: UserContext) => Promise.reject(new Error('unused')),
    writePlanNote: (request: PlanNoteRequest) => {
      log.notes.push(request);
      return note instanceof Error ? Promise.reject(note) : Promise.resolve(note);
    },
  } as unknown as AiProvider;
}

function analytics(log: Log): PostHogClient {
  return { capture: (event: string) => void log.events.push(event) } as PostHogClient;
}

function newLog(): Log {
  return { rpc: [], painInserts: [], notes: [], events: [] };
}

type Body = Parameters<typeof generateAiPlan>[0]['body'];

function run(
  body: Body,
  o: Options = {},
  log = newLog(),
  note?: string | Error,
): ReturnType<typeof generateAiPlan> {
  const { userDb, serviceDb } = fakes(o, log);
  let n = 0;
  return generateAiPlan({
    userDb,
    serviceDb,
    aiProvider: provider(log, note),
    body,
    analytics: analytics(log),
    newSeed: () => `seed-${n++}`,
  });
}

async function code(p: Promise<unknown>): Promise<string> {
  const e = await assertRejects(() => p, AppError);
  return (e as AppError).code;
}

Deno.test('diet: the engine builds a plan that passes the separate checker, and it is saved atomically', async () => {
  const log = newLog();
  const res = await run({ plan_type: 'diet' }, {}, log);
  assert(res.plan !== null);
  const plan = res.plan.content as MealPlan;
  assertEquals(plan.kind, 'diet');
  const check = checkMealPlan(plan, POOL, toMealProfile({ ...USER }));
  assert(check.ok, check.problems.join('; '));
  assertEquals(plan.note, 'A balanced week of home food.');
  assert((res.plan.shopping ?? []).length > 0);
  const save = log.rpc.find((r) => r.fn === 'save_plan');
  assertEquals(save?.args?.p_cap, 2);
  assertEquals(save?.args?.p_period_kind, 'week');
  assertEquals(log.events, ['ai_plan_generated']);
  // Only a short summary of the finished plan goes to the AI.
  assertEquals(log.notes.length, 1);
  assertEquals(log.notes[0]!.planType, 'diet');
});

Deno.test('no AI consent: the plan is still made, nothing goes to the AI, a fixed note is used', async () => {
  const log = newLog();
  const res = await run({ plan_type: 'diet' }, { user: { ai_consent_at: null } }, log);
  assert(res.plan !== null);
  assertEquals(log.notes.length, 0);
  assert(!log.rpc.some((r) => r.fn === 'reserve_ai_call'));
  assert(((res.plan.content as MealPlan).note ?? '').length > 0);
});

Deno.test('AI failure refunds the quota and falls back to the fixed note', async () => {
  const log = newLog();
  const res = await run({ plan_type: 'diet' }, {}, log, new Error('upstream down'));
  assert(res.plan !== null);
  assert(log.rpc.some((r) => r.fn === 'refund_ai_call'));
  assert(!((res.plan.content as MealPlan).note ?? '').includes('upstream'));
});

Deno.test('AI quota used up: no AI call, fixed note', async () => {
  const log = newLog();
  await run({ plan_type: 'diet' }, { reserve: false }, log);
  assertEquals(log.notes.length, 0);
});

Deno.test('not premium is refused before any work', async () => {
  const log = newLog();
  assertEquals(
    await code(run({ plan_type: 'diet' }, { isPremium: false }, log)),
    'upgrade_required',
  );
  assert(!log.rpc.some((r) => r.fn === 'save_plan'));
});

Deno.test('regeneration cap: refused up front, and when another request takes the last one first', async () => {
  const existing = { id: 7, regenerations_used: 2, content_version: 1, plan_content: {} };
  assertEquals(
    await code(run({ plan_type: 'diet', action: 'regenerate' }, { existing })),
    'plan_regeneration_cap_reached',
  );
  const log = newLog();
  const race = run({ plan_type: 'diet', action: 'regenerate' }, {
    existing: { ...existing, regenerations_used: 1 },
    saveReturnsRow: false,
  }, log);
  assertEquals(await code(race), 'plan_regeneration_cap_reached');
  assertEquals(log.events, []);
});

Deno.test('regenerate reason: no time to cook keeps every dish quick', async () => {
  const first = await run({ plan_type: 'diet' });
  const existing = {
    id: 7,
    regenerations_used: 0,
    content_version: 1,
    plan_content: first.plan!.content,
  };
  const res = await run({
    plan_type: 'diet',
    action: 'regenerate',
    regenerate_reason: 'no_time_to_cook',
  }, { existing });
  const plan = res.plan!.content as MealPlan;
  const notice = plan.notices.find((n) => n.includes('30-minute'));
  const used = notice === undefined
    ? 30
    : Number(/up to (\d+) minutes/.exec(notice)?.[1] ?? Infinity);
  assert(used <= 60, `relaxed all the way to ${used} minutes`);
  const slow = plan.days.flatMap((d) => d.meals.flatMap((m) => m.items))
    .filter((i) => !i.leftover && (i.cookMinutes ?? 0) > used);
  assertEquals(slow.map((i) => i.name), []);
});

Deno.test('a reason on a workout plan, or a diet edit on a workout, is refused', async () => {
  assertEquals(
    await code(run({ plan_type: 'workout', regenerate_reason: 'too_expensive' })),
    'invalid_payload',
  );
  assertEquals(
    await code(run({ plan_type: 'workout', action: 'swap', day: 0, slot: 'lunch' })),
    'invalid_payload',
  );
  assertEquals(
    await code(run({ plan_type: 'diet', action: 'this_hurts', body_part: 'knee' })),
    'invalid_payload',
  );
});

Deno.test('an impossible profile gets an honest reason, not a plan, and nothing is saved', async () => {
  const log = newLog();
  const res = await run({ plan_type: 'diet' }, {
    user: {
      food_allergies: 'milk, egg, wheat, peanut, tree nuts, soy, sesame, fish',
      diet_type: 'vegetarian',
    },
  }, log);
  if (res.plan === null) {
    assert(res.problem !== null && res.problem.reason.length > 0);
    assert(!log.rpc.some((r) => r.fn === 'save_plan'));
  } else {
    // If it can be done, it must still be safe.
    const check = checkMealPlan(
      res.plan.content as MealPlan,
      POOL,
      toMealProfile({
        ...USER,
        food_allergies: 'milk, egg, wheat, peanut, tree nuts, soy, sesame, fish',
        diet_type: 'vegetarian',
      }),
    );
    assert(check.ok, check.problems.join('; '));
  }
});

Deno.test('swap and lock edit the stored plan with a version check, without using a regeneration', async () => {
  const first = await run({ plan_type: 'diet' });
  const plan = first.plan!.content as MealPlan;
  const existing = { id: 7, regenerations_used: 0, content_version: 3, plan_content: plan };
  const log = newLog();
  const swapped = await run({
    plan_type: 'diet',
    action: 'swap',
    day: 1,
    slot: 'lunch',
    expected_version: 3,
  }, {
    existing,
  }, log);
  assert(swapped.plan !== null);
  assertEquals(swapped.plan.version, 4);
  const update = log.rpc.find((r) => r.fn === 'update_plan_content');
  assertEquals(update?.args?.p_expected_version, 3);
  assert(!log.rpc.some((r) => r.fn === 'save_plan'));
  assertEquals(swapped.regenerations_left, 2);

  const locked = await run({ plan_type: 'diet', action: 'lock', day: 2, slot: 'dinner' }, {
    existing,
  });
  const dinner = (locked.plan!.content as MealPlan).days[2]!.meals.find((m) => m.slot === 'dinner');
  assertEquals(dinner?.locked, true);

  // A stale version (another device changed it) is refused.
  assertEquals(
    await code(
      run({ plan_type: 'diet', action: 'swap', day: 1, slot: 'lunch', expected_version: 2 }, {
        existing,
      }),
    ),
    'invalid_payload',
  );
  assertEquals(
    await code(
      run({ plan_type: 'diet', action: 'swap', day: 1, slot: 'lunch' }, {
        existing,
        updateReturnsRow: false,
      }),
    ),
    'invalid_payload',
  );
  // Editing with no plan yet is refused.
  assertEquals(
    await code(run({ plan_type: 'diet', action: 'swap', day: 1, slot: 'lunch' })),
    'invalid_payload',
  );
});

Deno.test('workout: plan passes the checker; "this hurts" saves the pain and removes knee-loading moves', async () => {
  const first = await run({ plan_type: 'workout' });
  const plan = first.plan!.content as WorkoutPlan;
  const check = checkWorkoutPlan(plan, LIBRARY, toWorkoutProfile({ ...USER }, []));
  assert(check.ok, check.problems.join('; '));
  assertEquals(first.plan!.shopping, null);

  const log = newLog();
  const existing = { id: 9, regenerations_used: 0, content_version: 1, plan_content: plan };
  const hurt = await run({ plan_type: 'workout', action: 'this_hurts', body_part: 'knee' }, {
    existing,
  }, log);
  assertEquals(log.painInserts, [{
    user_id: 'user-1',
    body_part: 'knee',
    severity: 2,
    source: 'profile',
  }]);
  const after = hurt.plan!.content as WorkoutPlan;
  const byKey = new Map(LIBRARY.map((e) => [e.key, e]));
  for (const s of after.sessions) {
    for (const x of [...s.warmUp, ...s.main, ...s.coolDown]) {
      assert(!byKey.get(x.key)!.loads.includes('knee'), `${x.key} loads the knee`);
    }
  }
});

Deno.test('view returns the stored plan and shopping list and writes nothing', async () => {
  const first = await run({ plan_type: 'diet' });
  const existing = {
    id: 7,
    regenerations_used: 1,
    content_version: 5,
    plan_content: first.plan!.content,
  };
  const log = newLog();
  const res = await run({ plan_type: 'diet', action: 'view', have_at_home: ['onion'] }, {
    existing,
  }, log);
  assertEquals(res.plan?.version, 5);
  assertEquals(res.regenerations_left, 1);
  assert((res.plan?.shopping ?? []).length > 0);
  assert(
    !log.rpc.some((r) => ['save_plan', 'update_plan_content', 'reserve_ai_call'].includes(r.fn)),
  );
  const none = await run({ plan_type: 'workout', action: 'view' });
  assertEquals(none.plan, null);
  // An old free-text plan (version 1) is not shown as an engine plan.
  const old = await run({ plan_type: 'diet', action: 'view' }, {
    existing: { id: 1, regenerations_used: 0, content_version: 0, plan_content: { text: 'old' } },
  });
  assertEquals(old.plan, null);
});
