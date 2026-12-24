/**
 * Turns a coach action into the exact profile change it makes, and the
 * change that undoes it. Pure: the handler does the writing, through the
 * same update_my_profile RPC the profile screen uses (source 'chat'), so
 * the database rules and the audit trail apply to chat the same way.
 */

import { parseList } from '../plan/profile.ts';
import type { CoachAction } from './parse.ts';

/** users.goal values (migration 0003 CHECK). */
export const GOALS = [
  'lose_weight',
  'maintain',
  'gain_weight',
  'build_muscle',
  'general_health',
] as const;
export type Goal = (typeof GOALS)[number];

function isGoal(v: string | null): v is Goal {
  return (GOALS as readonly (string | null)[]).includes(v);
}

/** The profile fields the coach may change. Nothing else is ever sent. */
export interface ProfilePatch {
  disliked_food_tags?: string | null;
  food_allergies?: string | null;
  conditions?: string | null;
  goal?: Goal;
  daily_food_budget_pkr?: number | null;
  workout_days_per_week?: number;
  workout_session_minutes?: number;
}

export interface ProfileNow {
  readonly disliked_food_tags: string | null;
  readonly food_allergies: string | null;
  readonly conditions: string | null;
  readonly goal: string | null;
  readonly daily_food_budget_pkr: number | null;
  readonly workout_days_per_week: number | null;
  readonly workout_session_minutes: number | null;
}

export type Offer = 'update_meal_plan' | 'update_workout_plan';

export type ProfileChange =
  | { kind: 'change'; patch: ProfilePatch; undo: ProfilePatch; offer: Offer[] }
  | { kind: 'unchanged' }
  | { kind: 'too_long' };

/** VARCHAR(255) on users (migration 0003). */
const LIST_MAX = 255;

function joinList(list: readonly string[]): string | null {
  return list.length === 0 ? null : list.join(',');
}

/** Adds or removes items in a comma list. Returns null when nothing changes. */
function editList(
  raw: string | null,
  items: readonly string[],
  add: boolean,
): { next: string | null } | null | 'too_long' {
  const now = parseList(raw);
  const next = add
    ? [...now, ...items.filter((i) => !now.includes(i))]
    : now.filter((i) => !items.includes(i));
  if (next.length === now.length) return null;
  const joined = joinList(next);
  if (joined !== null && joined.length > LIST_MAX) return 'too_long';
  return { next: joined };
}

function listChange(
  field: 'disliked_food_tags' | 'food_allergies' | 'conditions',
  raw: string | null,
  items: readonly string[],
  add: boolean,
  offer: Offer[],
): ProfileChange {
  const r = editList(raw, items, add);
  if (r === null) return { kind: 'unchanged' };
  if (r === 'too_long') return { kind: 'too_long' };
  // Undo puts back exactly what was there, including "none".
  return { kind: 'change', patch: { [field]: r.next }, undo: { [field]: raw }, offer };
}

/** The profile change for an action, or null when the action is not a profile change. */
export function profileChange(action: CoachAction, now: ProfileNow): ProfileChange | null {
  switch (action.type) {
    case 'add_dislike':
    case 'remove_dislike':
      return listChange(
        'disliked_food_tags',
        now.disliked_food_tags,
        action.items,
        action.type === 'add_dislike',
        ['update_meal_plan'],
      );
    case 'add_allergy':
    case 'remove_allergy':
      return listChange(
        'food_allergies',
        now.food_allergies,
        action.items,
        action.type === 'add_allergy',
        ['update_meal_plan'],
      );
    case 'add_condition':
    case 'remove_condition':
      return listChange(
        'conditions',
        now.conditions,
        [action.condition],
        action.type === 'add_condition',
        ['update_meal_plan', 'update_workout_plan'],
      );
    case 'set_goal':
      if (!isGoal(action.goal)) return null;
      if (now.goal === action.goal) return { kind: 'unchanged' };
      return {
        kind: 'change',
        patch: { goal: action.goal },
        undo: isGoal(now.goal) ? { goal: now.goal } : {},
        offer: ['update_meal_plan', 'update_workout_plan'],
      };
    case 'set_budget':
      if (now.daily_food_budget_pkr === action.pkr) return { kind: 'unchanged' };
      return {
        kind: 'change',
        patch: { daily_food_budget_pkr: action.pkr },
        undo: { daily_food_budget_pkr: now.daily_food_budget_pkr },
        offer: ['update_meal_plan'],
      };
    case 'set_schedule': {
      const patch: ProfilePatch = {};
      const undo: ProfilePatch = {};
      if (action.days !== undefined && action.days !== now.workout_days_per_week) {
        patch.workout_days_per_week = action.days;
        if (now.workout_days_per_week !== null) {
          undo.workout_days_per_week = now.workout_days_per_week;
        }
      }
      if (action.minutes !== undefined && action.minutes !== now.workout_session_minutes) {
        patch.workout_session_minutes = action.minutes;
        if (now.workout_session_minutes !== null) {
          undo.workout_session_minutes = now.workout_session_minutes;
        }
      }
      if (Object.keys(patch).length === 0) return { kind: 'unchanged' };
      return { kind: 'change', patch, undo, offer: ['update_workout_plan'] };
    }
    default:
      return null;
  }
}

/** Schedule values the database accepts (migration 0003 CHECKs). */
export function scheduleInRange(action: { days?: number; minutes?: number }): boolean {
  if (action.days !== undefined && !(action.days >= 1 && action.days <= 7)) return false;
  if (action.minutes !== undefined && !(action.minutes >= 10 && action.minutes <= 180)) {
    return false;
  }
  return true;
}
