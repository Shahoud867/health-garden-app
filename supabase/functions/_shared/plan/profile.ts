/**
 * Turns a users row into the inputs the plan engines need. Nothing is
 * invented: a missing target stays null and the engine says so.
 */

import { parseConditionsTag } from '../validation/conditions.ts';
import type { MealProfile, WorkoutProfile } from './types.ts';
import { INGREDIENTS } from '../coach/lexicon.ts';

export const ALLERGY_CODES = [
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
] as const;

/** Words people type for each allergy (English, Roman Urdu, Urdu). */
export const ALLERGY_WORDS: Record<string, readonly string[]> = {
  milk: [
    'milk',
    'dairy',
    'lactose',
    'doodh',
    'dahi',
    'cheese',
    'paneer',
    'cream',
    'butter',
    'ghee',
    'دودھ',
  ],
  egg: ['egg', 'eggs', 'anda', 'anday', 'انڈا', 'انڈے'],
  fish: ['fish', 'machli', 'machhli', 'seafood', 'مچھلی'],
  shellfish: ['shellfish', 'prawn', 'prawns', 'shrimp', 'jhinga', 'crab', 'seafood', 'جھینگے'],
  peanut: ['peanut', 'peanuts', 'groundnut', 'moongphali', 'mungfali', 'nuts', 'مونگ پھلی'],
  tree_nut: [
    'nut',
    'nuts',
    'tree nut',
    'tree_nut',
    'almond',
    'cashew',
    'pistachio',
    'walnut',
    'badam',
    'kaju',
    'pista',
    'akhrot',
    'میوے',
    'بادام',
  ],
  wheat: ['wheat', 'gluten', 'gandum', 'atta', 'maida', 'celiac', 'coeliac', 'گندم'],
  soy: ['soy', 'soya', 'سویا'],
  sesame: ['sesame', 'til', 'تل'],
  mustard: ['mustard', 'sarson', 'rai', 'سرسوں'],
};

/** Words around an allergy that are not the allergy itself. */
const ALLERGY_FILLER = new Set([
  'allergy',
  'allergies',
  'allergic',
  'to',
  'i',
  'am',
  'im',
  'have',
  'an',
  'a',
  'of',
  'my',
  'severe',
  'mild',
  'intolerance',
  'intolerant',
  'mujhe',
  'mujhay',
  'se',
  'hai',
  'ki',
  'ka',
  'الرجی',
  'سے',
  'ہے',
  'مجھے',
  'کی',
  'کا',
]);

/** Urdu plural and oblique forms that point at the singular entry. */
const URDU_FORMS: Record<string, string> = {
  'انڈوں': 'انڈے',
  'مچھلیوں': 'مچھلی',
  'مچھلیاں': 'مچھلی',
  'جھینگوں': 'جھینگے',
  'جھینگا': 'جھینگے',
};

function codesInText(text: string): Set<string> {
  const found = new Set<string>();
  const padded = ` ${text} `;
  const tokens = text.split(' ').filter(Boolean).map((tok) => URDU_FORMS[tok] ?? tok);
  for (const [code, words] of Object.entries(ALLERGY_WORDS)) {
    if (tokens.includes(code)) found.add(code);
    for (const word of words) {
      // Multi-word entries ("tree nut", "مونگ پھلی") match as a phrase;
      // single words match a whole token, or the token without a plural "s".
      if (
        word.includes(' ') ? padded.includes(` ${word} `) : tokens.some(
          (tok) => tok === word || (tok.endsWith('s') && tok.slice(0, -1) === word),
        )
      ) {
        found.add(code);
      }
    }
  }
  return found;
}

/** Words that, alone, mean "no allergy". */
const NO_ALLERGY = new Set([
  'no',
  'none',
  'nil',
  'na',
  'nothing',
  'nope',
  'not',
  'any',
  'known',
  'zero',
  '0',
  'koi',
  'nahi',
  'nahin',
  'nai',
  'کوئی',
  'نہیں',
]);

/** Splits the allergies text into known codes and leftover free-text terms.
 * Each entry is read word by word, so "peanut allergy", "allergic to
 * peanuts" and "انڈوں سے الرجی" all find their allergy (audit H4). "none"
 * means no allergies. An entry naming no known allergy keeps its own words
 * (without "allergy", "allergic to" and the like) as a term, matched
 * against dish and ingredient names. */
export function parseAllergies(
  raw: string | null | undefined,
): { codes: string[]; terms: string[] } {
  const codes = new Set<string>();
  const terms: string[] = [];
  const separators = /[,،;/\n]|\band\b|\baur\b|\bor\b|(?:^|\s)اور(?=\s|$)/;
  // "N/A" must not be split at its slash into the terms "n" and "a".
  const text = (raw ?? '').toLowerCase().replace(/\bn\s*\/\s*a\b/g, 'none');
  for (const part of text.split(separators)) {
    const t = part.replace(/[.!?'’"()\-]/g, ' ').replace(/\s+/g, ' ').trim();
    if (!t) continue;
    const found = codesInText(t);
    if (found.size > 0) {
      for (const c of found) codes.add(c);
      continue;
    }
    const kept = t.split(' ').filter((w) => !ALLERGY_FILLER.has(w));
    // "No allergies", "none known", "koi allergy nahi": only negation is
    // left, so there is no allergy here (audit 2 F5).
    if (kept.every((w) => NO_ALLERGY.has(w))) continue;
    const term = kept.join(' ');
    // A one- or two-letter term would match inside most dish names.
    if (term.length >= 3) terms.push(term);
  }
  return { codes: [...codes].sort(), terms };
}

export function parseList(raw: string | null | undefined): string[] {
  return (raw ?? '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter((s) => s.length > 0 && s !== 'none');
}

/**
 * A dislike saved as "onion" (or "pyaz", "پیاز") also means every other
 * spelling: the coach stores one word, and no later plan may contain any
 * form of it (master prompt 9.5). Only Latin-script spellings are kept,
 * because ingredient lists are in English and Roman Urdu.
 */
export function expandDislikes(list: readonly string[]): string[] {
  const out = new Set<string>();
  for (const d of list) {
    out.add(d);
    const key = Object.keys(INGREDIENTS).find((k) => k === d || INGREDIENTS[k]!.includes(d));
    if (key !== undefined) {
      out.add(key.replace(/_/g, ' '));
      for (const s of INGREDIENTS[key]!) if (/^[a-z ]+$/.test(s)) out.add(s);
    }
  }
  return [...out];
}

/** Whole-word (or plural) mention of a term in lower-case text. */
export function mentions(text: string, term: string): boolean {
  const esc = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|[^a-z])${esc}(e?s)?([^a-z]|$)`).test(text);
}

export interface UserPlanRow {
  readonly age: number | null;
  readonly weight_kg: number | null;
  readonly activity_level: string | null;
  readonly goal: string | null;
  readonly conditions: string | null;
  readonly daily_calorie_target: number | null;
  readonly daily_protein_target_g: number | null;
  readonly food_allergies: string | null;
  readonly disliked_food_tags: string | null;
  readonly daily_food_budget_pkr: number | null;
  readonly meals_per_day: number | null;
  readonly workout_days_per_week: number | null;
  readonly workout_session_minutes: number | null;
  readonly equipment_access: string | null;
  readonly pregnancy_status: string | null;
  readonly diet_type: string | null;
  readonly cooking_minutes: number | null;
  readonly ramadan_mode: boolean | null;
}

export function toMealProfile(u: UserPlanRow): MealProfile {
  const allergies = parseAllergies(u.food_allergies);
  const conditions = parseConditionsTag(u.conditions).filter((c) => c !== 'none');
  const diet = u.diet_type === 'vegetarian' || u.diet_type === 'eggetarian'
    ? u.diet_type
    : 'everything';
  return {
    calorieTarget: u.daily_calorie_target,
    proteinTargetG: u.daily_protein_target_g,
    mealsPerDay: Math.min(6, Math.max(2, u.meals_per_day ?? 3)),
    allergyCodes: allergies.codes,
    allergyTerms: allergies.terms,
    dislikes: expandDislikes(parseList(u.disliked_food_tags)),
    diet,
    conditions,
    pregnant: u.pregnancy_status === 'pregnant' || conditions.includes('pregnancy'),
    budgetPkr: u.daily_food_budget_pkr,
    cookMinutes: u.cooking_minutes,
    ramadan: u.ramadan_mode === true,
  };
}

export function toWorkoutProfile(u: UserPlanRow, pains: readonly string[]): WorkoutProfile {
  const equipment = u.equipment_access === 'gym' || u.equipment_access === 'home_basic'
    ? u.equipment_access
    : 'none';
  const conditions = parseConditionsTag(u.conditions).filter((c) => c !== 'none');
  return {
    daysPerWeek: Math.min(7, Math.max(1, u.workout_days_per_week ?? 3)),
    sessionMinutes: Math.min(120, Math.max(10, u.workout_session_minutes ?? 30)),
    equipment,
    activityLevel: u.activity_level,
    goal: u.goal,
    conditions,
    pains: [...new Set(pains)],
    pregnant: u.pregnancy_status === 'pregnant',
    age: u.age,
    weightKg: u.weight_kg,
  };
}

/** Days a pain the user called better still keeps its exercises eased. */
export const PAIN_EASE_DAYS = 7;

export interface PainRow {
  readonly body_part: string;
  readonly note: string | null;
  readonly since: string | null;
}

/**
 * Pains the workout plan must respect today. A pain marked 'recovering'
 * (the user said it is better) stays respected for PAIN_EASE_DAYS from that
 * day, so the moves come back after a gentle week, not at once (9.5).
 * `today` is a YYYY-MM-DD date.
 */
export function activePains(rows: readonly PainRow[], today: string): string[] {
  const now = Date.parse(`${today}T00:00:00Z`);
  const out = new Set<string>();
  for (const r of rows) {
    if (r.body_part === 'other') continue;
    if (r.note === 'recovering' && r.since !== null) {
      const days = (now - Date.parse(`${r.since}T00:00:00Z`)) / 86_400_000;
      if (!(days < PAIN_EASE_DAYS)) continue;
    }
    out.add(r.body_part);
  }
  return [...out];
}

/** Today's date in Pakistan (UTC+5 all year, no daylight saving). */
export function karachiToday(now: number = Date.now()): string {
  return new Date(now + 5 * 3_600_000).toISOString().slice(0, 10);
}
