/**
 * Workout plan engine (master prompt 9.4): a full weekly schedule with
 * warm-up, sets, reps or time, rest, cool-down, minutes, calories, rest days,
 * easier and harder versions, and a four-week progression.
 *
 * Exercises come only from the library in the database, filtered by the
 * safety rules stored on each row (excluded_for, built by
 * data/pipeline/exercises.py with sources), equipment, place and level. A
 * separate check (workout-check.ts) verifies the result.
 */

import { makeRng, shuffle } from './rng.ts';
import { checkWorkoutPlan } from './workout-check.ts';
import type {
  ExerciseRow,
  PlannedExercise,
  PlanResult,
  WorkoutPlan,
  WorkoutProfile,
  WorkoutSession,
} from './types.ts';

const TIER_ORDER = { none: 0, home_basic: 1, gym: 2 } as const;
const LEVEL_ORDER = { beginner: 0, intermediate: 1, advanced: 2 } as const;
const DAY_PATTERNS: Record<number, number[]> = {
  1: [2],
  2: [1, 4],
  3: [0, 2, 4],
  4: [0, 1, 3, 5],
  5: [0, 1, 2, 4, 5],
  6: [0, 1, 2, 3, 4, 5],
};
const STRENGTH_REST_S = 60;
const SECONDS_PER_REP = 3;

export function userLevel(p: WorkoutProfile): WorkoutPlan['level'] {
  if (p.activityLevel === 'active' || p.activityLevel === 'very_active') {
    return (p.age ?? 0) >= 65 ? 'intermediate' : 'advanced';
  }
  if (p.activityLevel === 'moderate') return 'intermediate';
  return 'beginner';
}

/** The rule names that apply to this person (matched against excluded_for). */
export function ruleKeys(p: WorkoutProfile): string[] {
  const keys = new Set<string>(p.conditions);
  for (const part of p.pains) keys.add(`pain_${part}`);
  if (p.pregnant) keys.add('pregnant');
  if ((p.age ?? 0) >= 65) keys.add('older');
  return [...keys];
}

export function allowedExercises(all: readonly ExerciseRow[], p: WorkoutProfile): ExerciseRow[] {
  const keys = ruleKeys(p);
  const level = LEVEL_ORDER[userLevel(p)];
  return all.filter((e) =>
    e.kind !== 'household' &&
    TIER_ORDER[e.tier] <= TIER_ORDER[p.equipment] &&
    (p.equipment === 'gym' || e.place.includes('home')) &&
    LEVEL_ORDER[e.level] <= level &&
    !e.excludedFor.some((k) => keys.includes(k))
  );
}

function minutesOf(
  e: ExerciseRow,
  sets: number | null,
  reps: number | null,
  seconds: number | null,
  minutes: number | null,
): number {
  if (minutes !== null) return minutes;
  const s = sets ?? 1;
  const work = reps !== null ? reps * SECONDS_PER_REP : seconds ?? 30;
  return (s * work + (s - 1) * (e.kind === 'cardio' ? 30 : STRENGTH_REST_S)) / 60;
}

function dose(
  e: ExerciseRow,
  level: WorkoutPlan['level'],
  minutesWanted?: number,
): { sets: number | null; reps: number | null; seconds: number | null; minutes: number | null } {
  if (e.doseUnit === 'minutes') {
    const m = Math.max(3, Math.round(minutesWanted ?? e.minutes ?? 10));
    return { sets: null, reps: null, seconds: null, minutes: m };
  }
  const baseSets = e.sets ?? 3;
  const sets = level === 'beginner'
    ? Math.max(2, baseSets - 1)
    : level === 'advanced'
    ? Math.min(5, baseSets + 1)
    : baseSets;
  return { sets, reps: e.reps, seconds: e.seconds, minutes: null };
}

/** The exercises this person may do, by key; easier and harder versions are
 * only ever suggested from this set, so a suggestion is never unsafe. */
type Safe = Map<string, ExerciseRow>;

/** Nearest same-kind exercise for the same muscles that is easier (-1) or harder (+1). */
function variant(e: ExerciseRow, safe: Safe, dir: -1 | 1): string | null {
  const explicit = dir < 0 ? e.easierKey : e.harderKey;
  if (explicit && safe.has(explicit)) return safe.get(explicit)!.name;
  const lv = LEVEL_ORDER[e.level];
  const options = [...safe.values()].filter((x) =>
    x.key !== e.key && x.kind === e.kind && x.muscles.some((m) => e.muscles.includes(m)) &&
    (dir < 0
      ? LEVEL_ORDER[x.level] < lv || (LEVEL_ORDER[x.level] === lv && x.met < e.met)
      : LEVEL_ORDER[x.level] > lv || (LEVEL_ORDER[x.level] === lv && x.met > e.met))
  );
  options.sort((a, b) =>
    Math.abs(a.met - e.met) - Math.abs(b.met - e.met) || a.key.localeCompare(b.key)
  );
  return options[0]?.name ?? null;
}

function plannedOf(
  e: ExerciseRow,
  level: WorkoutPlan['level'],
  safe: Safe,
  weightKg: number | null,
  minutesWanted?: number,
): PlannedExercise {
  const d = dose(e, level, minutesWanted);
  const total = minutesOf(e, d.sets, d.reps, d.seconds, d.minutes);
  return {
    id: e.id,
    key: e.key,
    name: e.name,
    urduName: e.urduName,
    ...d,
    restSeconds: e.doseUnit === 'minutes' ? 0 : e.kind === 'cardio' ? 30 : STRENGTH_REST_S,
    totalMinutes: Math.round(total * 10) / 10,
    // MET x kg x hours (Compendium method). No weight, no number: never invented.
    kcal: weightKg === null ? null : Math.round(e.met * weightKg * (total / 60)),
    easier: variant(e, safe, -1) ??
      (e.doseUnit === 'minutes'
        ? null
        : 'Same exercise: 2 fewer reps, a shorter hold or a lighter weight'),
    harder: variant(e, safe, 1) ??
      (e.doseUnit === 'minutes' ? null : 'Same exercise: one more set'),
    cue: e.cue,
  };
}

type Focus = 'full' | 'upper' | 'lower' | 'cardio' | 'mobility';

function focusRotation(p: WorkoutProfile): Focus[] {
  if (p.goal === 'build_muscle') return ['upper', 'lower', 'full', 'cardio'];
  if (p.goal === 'lose_weight') return ['full', 'cardio', 'full', 'cardio', 'mobility'];
  if ((p.age ?? 0) >= 65 || p.conditions.includes('heart_disease')) {
    return ['full', 'cardio', 'mobility'];
  }
  return ['full', 'cardio', 'full', 'mobility'];
}

const FOCUS_MUSCLES: Record<Exclude<Focus, 'cardio' | 'mobility'>, string[][]> = {
  full: [['legs', 'glutes'], ['chest', 'back', 'shoulders'], ['core'], ['arms', 'full_body']],
  upper: [['chest'], ['back'], ['shoulders', 'arms'], ['core']],
  lower: [['legs'], ['glutes'], ['legs', 'glutes'], ['core']],
};

export function buildWorkoutPlan(
  all: readonly ExerciseRow[],
  p: WorkoutProfile,
  seed: string,
): PlanResult<WorkoutPlan> {
  const allowed = allowedExercises(all, p);
  const warm = allowed.filter((e) =>
    e.kind === 'cardio' && e.impact !== 'high' && e.met <= 4.8 && e.doseUnit === 'minutes' &&
    e.risks.length === 0
  );
  const cool = allowed.filter((e) => e.kind === 'mobility' && e.met <= 2.5);
  const strength = allowed.filter((e) => e.kind === 'strength');
  const cardio = allowed.filter((e) => e.kind === 'cardio' || e.kind === 'sport');
  const limits: string[] = [];
  if (warm.length === 0) limits.push('a gentle warm-up');
  if (cool.length === 0) limits.push('a cool-down stretch');
  if (strength.length < 4) limits.push('strength exercises');
  if (cardio.length < 2) limits.push('cardio');
  if (limits.length > 0) {
    return {
      ok: false,
      reason:
        `Too few safe exercises fit your health, pain, equipment and level (${
          limits.join(', ')
        }). ` +
        'Please ask a doctor or physiotherapist which exercises suit you.',
      limits,
    };
  }
  for (let attempt = 0; attempt < 12; attempt++) {
    const plan = buildOnce(allowed, p, `${seed}#${attempt}`, { warm, cool, strength, cardio });
    if (checkWorkoutPlan(plan, all, p).ok) return { ok: true, plan };
  }
  return {
    ok: false,
    reason: 'We could not fit a safe session into your time.',
    limits: ['session length'],
  };
}

interface Groups {
  warm: ExerciseRow[];
  cool: ExerciseRow[];
  strength: ExerciseRow[];
  cardio: ExerciseRow[];
}

function buildOnce(
  allowed: readonly ExerciseRow[],
  p: WorkoutProfile,
  seed: string,
  g: Groups,
): WorkoutPlan {
  const rng = makeRng(seed);
  const level = userLevel(p);
  const byKey: Safe = new Map(allowed.map((e) => [e.key, e]));
  const trainingDays = DAY_PATTERNS[Math.min(p.daysPerWeek, 6)]!;
  const rotation = focusRotation(p);
  const edge = p.sessionMinutes <= 15 ? 2 : 5; // warm-up and cool-down minutes each
  const mainMinutes = p.sessionMinutes - 2 * edge;
  const sessions: WorkoutSession[] = trainingDays.map((day, i) => {
    const focus = rotation[i % rotation.length]!;
    const warmUp = [plannedOf(shuffle(g.warm, rng)[0]!, level, byKey, p.weightKg, edge)];
    const coolDown = [plannedOf(shuffle(g.cool, rng)[0]!, level, byKey, p.weightKg, edge)];
    const main = fillMain(focus, g, allowed, level, byKey, p.weightKg, mainMinutes, rng);
    const parts = [...warmUp, ...main, ...coolDown];
    const kcals = parts.map((x) => x.kcal);
    return {
      day,
      focus,
      warmUp,
      main,
      coolDown,
      totalMinutes: Math.round(parts.reduce((s, x) => s + x.totalMinutes, 0)),
      kcal: kcals.some((k) => k === null) ? null : kcals.reduce<number>((s, k) => s + (k ?? 0), 0),
    };
  });
  return {
    version: 2,
    kind: 'workout',
    seed,
    level,
    sessions,
    restDays: [0, 1, 2, 3, 4, 5, 6].filter((d) => !trainingDays.includes(d)),
    progression: progression(level),
    notices: notices(p, sessions),
    note: null,
  };
}

function fillMain(
  focus: Focus,
  g: Groups,
  allowed: readonly ExerciseRow[],
  level: WorkoutPlan['level'],
  byKey: Map<string, ExerciseRow>,
  weightKg: number | null,
  minutes: number,
  rng: () => number,
): PlannedExercise[] {
  if (focus === 'cardio' || focus === 'mobility') {
    const pool = focus === 'cardio'
      ? g.cardio.filter((e) => e.doseUnit === 'minutes')
      : allowed.filter((e) => e.kind === 'mobility' || e.kind === 'balance');
    const picks = shuffle(pool.length > 0 ? pool : g.cardio, rng).slice(0, minutes >= 30 ? 2 : 1);
    const each = minutes / picks.length;
    return picks.map((e) =>
      e.doseUnit === 'minutes'
        ? plannedOf(e, level, byKey, weightKg, each)
        : plannedOf(e, level, byKey, weightKg)
    );
  }
  const out: PlannedExercise[] = [];
  let used = 0;
  const groups = FOCUS_MUSCLES[focus];
  const taken = new Set<string>();
  for (let round = 0; round < 3 && used < minutes * 0.85; round++) {
    for (const muscles of groups) {
      if (used >= minutes * 0.85) break;
      const options = shuffle(
        g.strength.filter((e) => !taken.has(e.key) && e.muscles.some((m) => muscles.includes(m))),
        rng,
      );
      const e = options.find((x) => {
        const pe = plannedOf(x, level, byKey, weightKg);
        return used + pe.totalMinutes <= minutes * 1.05;
      });
      if (!e) continue;
      taken.add(e.key);
      const pe = plannedOf(e, level, byKey, weightKg);
      out.push(pe);
      used += pe.totalMinutes;
    }
  }
  // Top up with a timed cardio finisher if the strength block left time.
  const left = minutes - used;
  if (left >= 3) {
    const finisher = shuffle(g.cardio.filter((e) => e.doseUnit === 'minutes'), rng)[0];
    if (finisher) out.push(plannedOf(finisher, level, byKey, weightKg, left));
  }
  return out;
}

function progression(level: WorkoutPlan['level']): { week: number; change: string }[] {
  return [
    { week: 1, change: 'Learn the moves. Stop each set with two or three reps still in reserve.' },
    {
      week: 2,
      change: level === 'beginner'
        ? 'Add 2 reps (or 10 seconds) to each strength exercise.'
        : 'Add one set to each strength exercise.',
    },
    { week: 3, change: 'Add 5 minutes to cardio, or try the harder version of one exercise.' },
    {
      week: 4,
      change:
        'Easier week: one set fewer, so the body recovers. Then a new plan builds on this one.',
    },
  ];
}

function notices(p: WorkoutProfile, sessions: readonly WorkoutSession[]): string[] {
  const out: string[] = [];
  const c = p.conditions;
  if (c.includes('heart_disease')) {
    out.push(
      'Heart problem: check with your doctor before starting, and keep every session light to moderate.',
    );
  }
  if (p.pregnant || c.includes('pregnancy')) {
    out.push(
      'Pregnancy: no lying flat on your back, no contact or fall-risk activities. Stop and call your doctor if you feel dizzy, short of breath before starting, chest pain, calf pain, contractions or fluid loss.',
    );
  }
  if (c.includes('asthma')) {
    out.push('Asthma: warm up for at least 5 minutes and keep your reliever inhaler with you.');
  }
  if (c.includes('hypertension')) {
    out.push('High blood pressure: breathe out on every effort; never hold your breath.');
  }
  if (c.includes('diabetes')) {
    out.push(
      'Diabetes: carry something sweet in case of a low, and check your feet after exercise.',
    );
  }
  if (p.pains.length > 0) {
    out.push(
      `Exercises that load your ${p.pains.join(', ')} are left out until you remove the pain.`,
    );
  }
  if ((p.age ?? 0) >= 65) {
    out.push('Balance and strength twice a week lower the risk of falls (WHO 2020).');
  }
  const weekly = sessions.reduce((s, x) => s + x.totalMinutes, 0);
  if (weekly < 150) {
    out.push(
      `This plan has ${weekly} minutes a week. WHO advises at least 150 minutes of moderate activity; walking on rest days helps.`,
    );
  }
  if (p.daysPerWeek >= 7) out.push('One rest day a week is kept so the body can recover.');
  return out;
}

/** "This hurts": the pain is added to the profile, and every exercise that
 * loads that body part is replaced across the whole plan. */
export function thisHurts(
  plan: WorkoutPlan,
  all: readonly ExerciseRow[],
  p: WorkoutProfile,
  bodyPart: string,
  seed: string,
): PlanResult<WorkoutPlan> {
  const profile: WorkoutProfile = { ...p, pains: [...new Set([...p.pains, bodyPart])] };
  const allowed = allowedExercises(all, profile);
  const okKeys = new Set(allowed.map((e) => e.key));
  const byKey = new Map(all.map((e) => [e.key, e]));
  const safe: Safe = new Map(allowed.map((e) => [e.key, e]));
  const rng = makeRng(seed);
  const replace = (x: PlannedExercise): PlannedExercise | null => {
    if (okKeys.has(x.key)) return x;
    const old = byKey.get(x.key);
    if (!old) return null;
    const same = allowed.filter((e) =>
      e.kind === old.kind && e.muscles.some((m) => old.muscles.includes(m))
    );
    const fallback = allowed.filter((e) => e.kind === old.kind);
    const pick = shuffle(same.length > 0 ? same : fallback, rng)[0];
    if (!pick) return null;
    return plannedOf(
      pick,
      plan.level,
      safe,
      p.weightKg,
      old.doseUnit === 'minutes' ? x.totalMinutes : undefined,
    );
  };
  const sessions: WorkoutSession[] = [];
  for (const s of plan.sessions) {
    const parts = [s.warmUp, s.main, s.coolDown].map((list) => list.map(replace));
    if (parts.some((list) => list.some((x) => x === null))) {
      return {
        ok: false,
        reason:
          `No safe replacement was found for every exercise that loads your ${bodyPart}. Please rest it and ask a doctor or physiotherapist.`,
        limits: [`${bodyPart} pain`],
      };
    }
    const [warmUp, main, coolDown] = parts as PlannedExercise[][];
    const all3 = [...warmUp!, ...main!, ...coolDown!];
    const kcals = all3.map((x) => x.kcal);
    sessions.push({
      ...s,
      warmUp: warmUp!,
      main: main!,
      coolDown: coolDown!,
      totalMinutes: Math.round(all3.reduce((t, x) => t + x.totalMinutes, 0)),
      kcal: kcals.some((k) => k === null) ? null : kcals.reduce<number>((t, k) => t + (k ?? 0), 0),
    });
  }
  const next: WorkoutPlan = { ...plan, sessions, notices: notices(profile, sessions) };
  const check = checkWorkoutPlan(next, all, profile);
  if (!check.ok) {
    const rebuilt = buildWorkoutPlan(all, profile, seed);
    return rebuilt.ok ? { ok: true, plan: { ...rebuilt.plan, note: plan.note } } : rebuilt;
  }
  return { ok: true, plan: next };
}
