import { assert, assertEquals } from '@std/assert';
import { exerciseFromRow } from './pool.ts';
import { allowedExercises, buildWorkoutPlan, thisHurts } from './workout.ts';
import { checkWorkoutPlan } from './workout-check.ts';
import type { ExerciseRow, WorkoutPlan, WorkoutProfile } from './types.ts';

const rows = JSON.parse(
  Deno.readTextFileSync(new URL('../../../../data/out/exercises.json', import.meta.url)),
) as Record<string, unknown>[];
const library = rows.map(exerciseFromRow).filter((e): e is ExerciseRow => e !== null);
const byId = new Map(library.map((e) => [e.id, e]));

function profile(over: Partial<WorkoutProfile> = {}): WorkoutProfile {
  return {
    daysPerWeek: 3,
    sessionMinutes: 30,
    equipment: 'none',
    activityLevel: 'light',
    goal: 'general_health',
    conditions: [],
    pains: [],
    pregnant: false,
    age: 35,
    weightKg: 70,
    ...over,
  };
}

function exercisesOf(plan: WorkoutPlan): ExerciseRow[] {
  return plan.sessions.flatMap((s) =>
    [...s.warmUp, ...s.main, ...s.coolDown].map((x) => byId.get(x.id)!)
  );
}

function fiftyProfiles(): WorkoutProfile[] {
  const equipment = ['none', 'home_basic', 'gym'] as const;
  const activity = ['sedentary', 'light', 'moderate', 'active', 'very_active'];
  const goals = ['lose_weight', 'maintain', 'gain_weight', 'build_muscle', 'general_health'];
  const conds = [
    [],
    ['knee_pain'],
    ['back_pain'],
    ['asthma'],
    ['hypertension'],
    ['heart_disease'],
    ['diabetes'],
    ['knee_pain', 'hypertension'],
  ];
  const pains = [[], [], ['shoulder'], ['neck'], ['knee'], ['back', 'wrist']];
  return Array.from({ length: 50 }, (_, i) =>
    profile({
      daysPerWeek: 1 + (i % 7),
      sessionMinutes: [15, 20, 30, 45, 60][i % 5]!,
      equipment: equipment[i % 3]!,
      activityLevel: activity[i % 5]!,
      goal: goals[(i * 3) % 5]!,
      conditions: conds[i % conds.length]!,
      pains: pains[i % pains.length]!,
      pregnant: i % 12 === 5,
      age: [22, 35, 48, 61, 70][i % 5]!,
      weightKg: i % 10 === 9 ? null : 55 + (i % 8) * 8,
    }));
}

Deno.test('the library has at least 80 workout exercises with Compendium METs', () => {
  const workout = library.filter((e) => e.kind !== 'household');
  assert(workout.length >= 80, `${workout.length}`);
  assert(
    workout.filter((e) => e.tier === 'none' && e.place.includes('home')).length >= 40,
    'home, no equipment',
  );
  assert(
    workout.filter((e) => e.position === 'seated' || e.kind === 'balance').length >= 6,
    'older people',
  );
});

Deno.test('50 profiles: every workout plan is built, checked and breaks no rule', () => {
  const failures: string[] = [];
  fiftyProfiles().forEach((p, i) => {
    const res = buildWorkoutPlan(library, p, `w-${i}`);
    if (!res.ok) {
      failures.push(`#${i}: ${res.reason}`);
      return;
    }
    const check = checkWorkoutPlan(res.plan, library, p);
    if (!check.ok) failures.push(`#${i}: ${check.problems.slice(0, 3).join('; ')}`);
    for (const e of exercisesOf(res.plan)) {
      if (p.pains.some((x) => e.loads.includes(x))) {
        failures.push(`#${i}: ${e.name} loads a painful part`);
      }
      if (p.conditions.includes('knee_pain') && e.impact === 'high') {
        failures.push(`#${i}: high impact on bad knees`);
      }
      if (p.pregnant && (e.position === 'supine' || e.risks.includes('contact'))) {
        failures.push(`#${i}: ${e.name} in pregnancy`);
      }
      if (p.conditions.includes('heart_disease') && e.met > 4) {
        failures.push(`#${i}: ${e.name} too hard for the heart`);
      }
    }
    if (p.weightKg === null && res.plan.sessions.some((s) => s.kcal !== null)) {
      failures.push(`#${i}: invented kcal`);
    }
    assert(res.plan.restDays.length >= 1);
  });
  assertEquals(failures, []);
});

Deno.test('a session has warm-up, main block, cool-down, doses, rest and easier/harder versions', () => {
  const res = buildWorkoutPlan(
    library,
    profile({ activityLevel: 'moderate', sessionMinutes: 40 }),
    'shape',
  );
  assert(res.ok);
  const s = res.plan.sessions[0]!;
  assert(s.warmUp.length > 0 && s.main.length > 0 && s.coolDown.length > 0);
  assert(s.totalMinutes >= 30 && s.totalMinutes <= 46, `${s.totalMinutes}`);
  assert(s.kcal !== null && s.kcal > 0);
  const strength = res.plan.sessions.flatMap((x) => x.main).find((x) => x.sets !== null);
  if (strength) assert(strength.restSeconds > 0);
  assert(
    res.plan.sessions.flatMap((x) => x.main).some((x) => x.easier !== null || x.harder !== null),
  );
  assertEquals(res.plan.progression.length, 4);
});

Deno.test('no equipment means home exercises without equipment', () => {
  const res = buildWorkoutPlan(
    library,
    profile({ equipment: 'none', activityLevel: 'very_active' }),
    'home',
  );
  assert(res.ok);
  for (const e of exercisesOf(res.plan)) {
    assertEquals(e.tier, 'none', e.name);
    assert(e.place.includes('home'), e.name);
  }
});

Deno.test('"this hurts" swaps every exercise that loads that part and keeps the plan valid', () => {
  const p = profile({
    activityLevel: 'active',
    equipment: 'home_basic',
    sessionMinutes: 45,
    daysPerWeek: 4,
  });
  const res = buildWorkoutPlan(library, p, 'hurt');
  assert(res.ok);
  assert(
    exercisesOf(res.plan).some((e) => e.loads.includes('knee')),
    'the starting plan loads the knee',
  );
  const after = thisHurts(res.plan, library, p, 'knee', 'hurt-1');
  assert(after.ok);
  for (const e of exercisesOf(after.plan)) assert(!e.loads.includes('knee'), e.name);
  assert(checkWorkoutPlan(after.plan, library, { ...p, pains: ['knee'] }).ok);
});

Deno.test('safety rules leave out the right exercises', () => {
  const keys = (p: WorkoutProfile) => new Set(allowedExercises(library, p).map((e) => e.key));
  const gym = { equipment: 'gym' as const, activityLevel: 'very_active' };
  assert(!keys(profile({ ...gym, conditions: ['knee_pain'] })).has('jumping_jacks'));
  assert(!keys(profile({ ...gym, pregnant: true })).has('crunches'));
  assert(!keys(profile({ ...gym, pregnant: true })).has('boxing_bag'));
  assert(!keys(profile({ ...gym, conditions: ['hypertension'] })).has('barbell_deadlift'));
  assert(!keys(profile({ ...gym, conditions: ['back_pain'] })).has('kettlebell_swings'));
  assert(!keys(profile({ ...gym, age: 72 })).has('burpees'));
  assert(keys(profile({ ...gym, conditions: ['knee_pain'] })).has('glute_bridges'));
});

Deno.test('the checker rejects a tampered workout plan', () => {
  const p = profile({ conditions: ['knee_pain'] });
  const res = buildWorkoutPlan(library, p, 'tamper');
  assert(res.ok);
  const jacks = library.find((e) => e.key === 'jumping_jacks')!;
  const s0 = res.plan.sessions[0]!;
  const bad: WorkoutPlan = {
    ...res.plan,
    sessions: [{
      ...s0,
      main: [{ ...s0.main[0]!, id: jacks.id, key: jacks.key }, ...s0.main.slice(1)],
    }, ...res.plan.sessions.slice(1)],
  };
  assert(
    checkWorkoutPlan(bad, library, p).problems.some((x) => x.includes('excluded for knee_pain')),
  );
});
