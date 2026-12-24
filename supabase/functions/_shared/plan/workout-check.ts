/**
 * Independent check of a workout plan (master prompt 9.4). Separate from the
 * engine on purpose; a plan that fails is rebuilt and never shown.
 */

import type { ExerciseRow, WorkoutPlan, WorkoutProfile } from './types.ts';

export interface WorkoutCheck {
  readonly ok: boolean;
  readonly problems: readonly string[];
}

const TIERS = ['none', 'home_basic', 'gym'];

export function checkWorkoutPlan(
  plan: WorkoutPlan,
  all: readonly ExerciseRow[],
  p: WorkoutProfile,
): WorkoutCheck {
  const problems: string[] = [];
  const byId = new Map(all.map((e) => [e.id, e]));
  const rules = new Set<string>([...p.conditions, ...p.pains.map((x) => `pain_${x}`)]);
  if (p.pregnant) rules.add('pregnant');
  if ((p.age ?? 0) >= 65) rules.add('older');

  const expected = Math.min(p.daysPerWeek, 6);
  if (plan.sessions.length !== expected) {
    problems.push(`${plan.sessions.length} sessions, expected ${expected}`);
  }
  if (plan.restDays.length < 1) problems.push('no rest day');
  const days = plan.sessions.map((s) => s.day);
  if (new Set(days).size !== days.length) problems.push('two sessions on one day');
  if (days.some((d) => plan.restDays.includes(d))) problems.push('a session on a rest day');
  if (plan.progression.length !== 4) problems.push('progression must cover four weeks');

  for (const s of plan.sessions) {
    if (s.warmUp.length === 0) problems.push(`day ${s.day}: no warm-up`);
    if (s.coolDown.length === 0) problems.push(`day ${s.day}: no cool-down`);
    if (s.main.length === 0) problems.push(`day ${s.day}: no main block`);
    const minutes = [...s.warmUp, ...s.main, ...s.coolDown].reduce((t, x) => t + x.totalMinutes, 0);
    if (minutes < p.sessionMinutes * 0.75 || minutes > p.sessionMinutes * 1.15) {
      problems.push(
        `day ${s.day}: ${Math.round(minutes)} min for a ${p.sessionMinutes}-min session`,
      );
    }
    for (const x of [...s.warmUp, ...s.main, ...s.coolDown]) {
      const e = byId.get(x.id);
      if (!e) {
        problems.push(`day ${s.day}: exercise ${x.id} does not exist`);
        continue;
      }
      if (e.kind === 'household') {
        problems.push(`day ${s.day}: ${e.name} is a chore, not a workout`);
      }
      const hit = e.excludedFor.find((r) => rules.has(r));
      if (hit) problems.push(`day ${s.day}: ${e.name} is excluded for ${hit}`);
      for (const part of p.pains) {
        if (e.loads.includes(part)) problems.push(`day ${s.day}: ${e.name} loads the ${part}`);
      }
      if (TIERS.indexOf(e.tier) > TIERS.indexOf(p.equipment)) {
        problems.push(`day ${s.day}: ${e.name} needs ${e.tier}`);
      }
      if (p.equipment !== 'gym' && !e.place.includes('home')) {
        problems.push(`day ${s.day}: ${e.name} is not doable at home`);
      }
      if (x.kcal !== null && p.weightKg === null) {
        problems.push(`day ${s.day}: calories without a weight`);
      }
    }
  }
  return { ok: problems.length === 0, problems };
}
