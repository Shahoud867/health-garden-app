/**
 * Rule-based understanding for the coach (master prompt 9.5, option b in
 * 9.6): English, Urdu script and Roman Urdu, with spelling slips. It turns
 * a message into one structured action from a fixed list. It never writes
 * anything; the handler runs the action after its own checks.
 *
 * Safety (safety.ts) runs before this and wins over any action here.
 */

import { editDistance, normalize, squeeze } from './normalize.ts';
import {
  BODY_PARTS,
  CONDITIONS,
  INGREDIENTS,
  type Lexicon,
  LOG_FOODS,
  MEAL_SLOTS,
  NUMBER_WORDS,
  SERVING_WORDS,
} from './lexicon.ts';
import { ALLERGY_WORDS } from '../plan/profile.ts';

export type CoachAction =
  | { type: 'add_dislike' | 'remove_dislike'; items: string[] }
  | { type: 'add_allergy' | 'remove_allergy'; items: string[] }
  | { type: 'add_condition' | 'remove_condition'; condition: string }
  | { type: 'add_pain'; part: string }
  | { type: 'end_pain'; part: string | null }
  | { type: 'set_goal'; goal: string }
  | { type: 'set_budget'; pkr: number }
  | { type: 'set_schedule'; days?: number; minutes?: number }
  | { type: 'swap_meal'; slot: string | null }
  | { type: 'swap_exercise' }
  | { type: 'log_food'; items: { food: string; qty: number }[] }
  | { type: 'log_water'; glasses: number }
  | { type: 'log_workout'; minutes: number | null; activity: string | null }
  | { type: 'log_weight'; kg: number }
  | { type: 'question' };

interface Hit {
  readonly key: string;
  readonly start: number; // token index
  readonly end: number; // exclusive
}

type Phrases = readonly string[];

/** Exact whole-word phrase matches, longest first, then one-typo single words. */
function findAll(tokens: readonly string[], lex: Lexicon, fuzzy = true): Hit[] {
  const entries: { key: string; parts: string[] }[] = [];
  for (const [key, list] of Object.entries(lex)) {
    for (const p of list) entries.push({ key, parts: p.split(' ') });
  }
  entries.sort((a, b) => b.parts.length - a.parts.length);
  const used = new Array<boolean>(tokens.length).fill(false);
  const hits: Hit[] = [];
  for (const e of entries) {
    const n = e.parts.length;
    for (let i = 0; i + n <= tokens.length; i++) {
      if (used.slice(i, i + n).some(Boolean)) continue;
      if (e.parts.every((p, k) => tokens[i + k] === p)) {
        hits.push({ key: e.key, start: i, end: i + n });
        for (let k = i; k < i + n; k++) used[k] = true;
      }
    }
  }
  if (fuzzy) {
    // One typo allowed only on longer words, and never on everyday verbs
    // that sit one letter from a food ("khaye" / "chaye", "khane" / "chane").
    const singles = entries.filter((e) => e.parts.length === 1 && e.parts[0]!.length >= 6);
    tokens.forEach((t, i) => {
      if (used[i] || t.length < 6 || /\d/.test(t) || NOT_FUZZY.has(t)) return;
      const m = singles.find((e) => editDistance(t, e.parts[0]!, 1) <= 1);
      if (m) {
        hits.push({ key: m.key, start: i, end: i + 1 });
        used[i] = true;
      }
    });
  }
  return hits.sort((a, b) => a.start - b.start);
}

const NOT_FUZZY = new Set([
  'khana',
  'khane',
  'khaye',
  'khaya',
  'khayi',
  'khaana',
  'khaane',
  'please',
  'little',
  'should',
  'without',
]);

function has(tokens: readonly string[], phrases: Phrases): boolean {
  return phrases.some((p) => {
    const parts = p.split(' ');
    for (let i = 0; i + parts.length <= tokens.length; i++) {
      if (parts.every((q, k) => tokens[i + k] === q)) return true;
    }
    return false;
  });
}

function hasFuzzy(tokens: readonly string[], words: Phrases): boolean {
  return has(tokens, words) ||
    tokens.some((t) =>
      t.length >= 6 && !NOT_FUZZY.has(t) &&
      words.some((w) => w.length >= 6 && editDistance(t, w, 1) <= 1)
    );
}

function numberAt(tokens: readonly string[], i: number, allowArticle: boolean): number | null {
  const t = tokens[i];
  if (t === undefined) return null;
  if (/^\d+(\.\d+)?$/.test(t)) return Number(t);
  if (!allowArticle && (t === 'a' || t === 'an')) return null;
  return NUMBER_WORDS[t] ?? null;
}

/** First plain number in the message (digits, or a number word that is not "a"/"do"). */
function firstNumber(tokens: readonly string[], skipAmbiguous = true): number | null {
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i]!;
    if (skipAmbiguous && ['a', 'an', 'do', 'دو', 'na', 'nau', 'نو'].includes(t)) continue;
    const n = numberAt(tokens, i, false);
    if (n !== null) return n;
  }
  return null;
}

// ------------------------------------------------------------------ word lists

const NEGATION: Phrases = [
  'dont',
  'do not',
  'doesnt',
  'never',
  'no',
  'not',
  'hate',
  'dislike',
  'remove',
  'without',
  'no more',
  'cant stand',
  'nahi',
  'nai',
  'nahin',
  'nhi',
  'na',
  'mat',
  'bilkul nahi',
  'نہیں',
  'مت',
  'نا',
  'نہ',
];
const LIKE_AGAIN: Phrases = [
  'now',
  'again',
  'actually',
  'ab',
  'dobara',
  'اب',
  'دوبارہ',
];
const EAT_PRESENT: Phrases = [
  'eat',
  'like',
  'kha',
  'khata',
  'khati',
  'kha leta',
  'kha leti',
  'kha lunga',
  'kha sakta',
  'kha sakti',
  'کھا',
  'کھاتا',
  'کھاتی',
  'کھا لیتا',
  'کھا لیتی',
  'پسند',
];
const EAT_PAST: Phrases = [
  'ate',
  'had',
  'eaten',
  'drank',
  'drunk',
  'finished',
  'khaya',
  'khayi',
  'khai',
  'khaye',
  'khaee',
  'khaa liya',
  'kha liya',
  'kha li',
  'kha liye',
  'pi',
  'piya',
  'pee',
  'peeya',
  'pia',
  'li',
  'liya',
  'کھایا',
  'کھائی',
  'کھائے',
  'کھائیں',
  'کھا لیا',
  'کھا لی',
  'پیا',
  'پی',
  'پی لی',
  'لیا',
  'لی',
];
const WATER: Phrases = ['water', 'pani', 'paani', 'panee', 'پانی'];
const DRANK: Phrases = [
  'drank',
  'drunk',
  'had',
  'pi',
  'piya',
  'pee',
  'peeya',
  'pia',
  'پیا',
  'پی',
  'پیے',
  'پئے',
];
const LITRE: Phrases = ['litre', 'liter', 'litres', 'liters', 'ltr', 'لیٹر'];
const ML: Phrases = ['ml', 'ملی لیٹر', 'ملی'];
const WEIGHT_WORDS: Phrases = [
  'weight',
  'weigh',
  'weighed',
  'weighing',
  'wazan',
  'wazn',
  'wajan',
  'وزن',
];
const KG: Phrases = ['kg', 'kgs', 'kilo', 'kilos', 'kilogram', 'kilograms', 'کلو', 'کلوگرام'];
const MONEY: Phrases = [
  'rupees',
  'rupee',
  'rupay',
  'rupaye',
  'rupe',
  'rs',
  'pkr',
  'روپے',
  'روپیہ',
  'روپ',
];
const BUDGET: Phrases = ['budget', 'bajat', 'kharcha', 'spend', 'بجٹ', 'خرچ'];
const DAYS: Phrases = ['days', 'day', 'din', 'دن', 'times'];
const WEEK: Phrases = ['week', 'weekly', 'hafte', 'hafta', 'haftay', 'ہفتے', 'ہفتہ'];
const MINUTES: Phrases = ['min', 'mins', 'minute', 'minutes', 'mint', 'منٹ'];
const HOURS: Phrases = ['hour', 'hours', 'hr', 'ghanta', 'ghante', 'ghantay', 'گھنٹہ', 'گھنٹے'];
const LIMIT: Phrases = [
  'only',
  'sirf',
  'bas',
  'per',
  'each',
  'har',
  'can',
  'could',
  'sakta',
  'sakti',
  'saktay',
  'صرف',
  'بس',
  'ہر',
  'سکتا',
  'سکتی',
];
const WALK: Phrases = [
  'walk',
  'walked',
  'walking',
  'chehal qadmi',
  'chahal qadmi',
  'واک',
  'چہل قدمی',
  'sair',
  'سیر',
];
const RUN: Phrases = [
  'run',
  'ran',
  'running',
  'jog',
  'jogged',
  'jogging',
  'daud',
  'دوڑ',
  'دوڑا',
  'دوڑی',
];
const CYCLE: Phrases = ['cycling', 'cycled', 'bike', 'cycle', 'سائیکل'];
const WORKOUT: Phrases = [
  'workout',
  'work out',
  'exercise',
  'exercises',
  'gym',
  'yoga',
  'swim',
  'swam',
  'swimming',
  'training',
  'kasrat',
  'ورزش',
  'کسرت',
  'جم',
  'یوگا',
];
const PAIN: Phrases = [
  'pain',
  'painful',
  'pains',
  'hurts',
  'hurt',
  'hurting',
  'ache',
  'aches',
  'aching',
  'injury',
  'injured',
  'sprain',
  'sprained',
  'strain',
  'dard',
  'dardh',
  'takleef',
  'moch',
  'درد',
  'تکلیف',
  'موچ',
  'چوٹ',
];
const PAIN_END: Phrases = [
  'gone',
  'fine',
  'better',
  'ok',
  'okay',
  'healed',
  'cured',
  'no more',
  'not hurting',
  'theek',
  'thik',
  'thek',
  'khatam',
  'khtm',
  'behtar',
  'ٹھیک',
  'ختم',
  'بہتر',
];
const ALLERGY: Phrases = [
  'allergy',
  'allergic',
  'alergic',
  'alergy',
  'allergies',
  'allergi',
  'الرجی',
];
const NO_LONGER: Phrases = [
  'not',
  'no longer',
  'anymore',
  'any more',
  'nahi',
  'nahin',
  'ab nahi',
  'نہیں',
  'اب نہیں',
];
const HAVE: Phrases = [
  'have',
  'has',
  'got',
  'diagnosed',
  'suffer',
  'suffering',
  'high',
  'is high',
  'am',
  'hai',
  'he',
  'hy',
  'hain',
  'masla',
  'problem',
  'issue',
  'rehta',
  'rehti',
  'barha',
  'barhi',
  'barhá',
  'ہے',
  'مسئلہ',
  'بڑھا',
  'بڑھی',
  'رہتا',
  'رہتی',
];
const FIRST_PERSON: Phrases = [
  'i',
  'im',
  'my',
  'me',
  'mujhe',
  'mujhay',
  'mujh',
  'meri',
  'mera',
  'mere',
  'main',
  'مجھے',
  'میری',
  'میرا',
  'میں',
];
const OTHERS: Phrases = [
  'mother',
  'mom',
  'mum',
  'father',
  'dad',
  'wife',
  'husband',
  'son',
  'daughter',
  'brother',
  'sister',
  'friend',
  'ammi',
  'ami',
  'abbu',
  'abu',
  'walida',
  'walid',
  'bhai',
  'behan',
  'beta',
  'beti',
  'biwi',
  'shohar',
  'dost',
  'امی',
  'ابو',
  'والدہ',
  'والد',
  'بھائی',
  'بہن',
  'بیٹا',
  'بیٹی',
  'بیوی',
  'شوہر',
  'دوست',
];
const LOSE: Phrases = [
  'lose',
  'losing',
  'loose',
  'reduce',
  'cut',
  'kam',
  'ghatana',
  'ghatani',
  'ghataana',
  'ghata',
  'کم',
  'گھٹانا',
  'weight loss',
  'slim',
  'patla',
  'پتلا',
];
const GAIN: Phrases = [
  'gain',
  'increase',
  'barhana',
  'badhana',
  'barhani',
  'barhaana',
  'بڑھانا',
  'بڑھانی',
];
const MUSCLE: Phrases = ['muscle', 'muscles', 'pathay', 'pathe', 'پٹھے', 'body banana', 'bulk'];
const BUILD: Phrases = ['build', 'gain', 'banana', 'banani', 'بنانا', 'بنانے', 'bulk'];
const WANT: Phrases = [
  'want',
  'wanna',
  'goal',
  'trying',
  'try',
  'need',
  'karna hai',
  'karni hai',
  'chahta',
  'chahti',
  'chahte',
  'hai',
  'چاہتا',
  'چاہتی',
  'ہے',
  'کرنا',
  'karna',
];
const CHANGE: Phrases = [
  'change',
  'swap',
  'replace',
  'different',
  'something else',
  'dont want',
  'do not want',
  'badal',
  'badlo',
  'badal do',
  'badaldo',
  'badlein',
  'badlen',
  'tabdeel',
  'kardo',
  'بدل',
  'بدلیں',
  'بدلو',
  'تبدیل',
];
const MEAL_WORDS: Phrases = ['meal', 'meals', 'khana', 'کھانا'];
const QUESTION_START: Phrases = [
  'how',
  'what',
  'which',
  'why',
  'when',
  'is',
  'are',
  'can',
  'should',
  'does',
  'do',
  'kya',
  'kitni',
  'kitna',
  'kitne',
  'kaise',
  'kyun',
  'kab',
  'kaun',
  'konsa',
  'konsi',
  'کیا',
  'کتنی',
  'کتنا',
  'کتنے',
  'کیسے',
  'کیوں',
  'کب',
  'کون',
];

function isQuestion(raw: string, tokens: readonly string[]): boolean {
  if (/[?؟]/.test(raw)) return true;
  return tokens.some((t) =>
    ['kya', 'kitni', 'kitna', 'kitne', 'kaise', 'کیا', 'کتنی', 'کتنا', 'کتنے', 'کیسے'].includes(t)
  ) ||
    (tokens[0] !== undefined && QUESTION_START.includes(tokens[0]) &&
      !['do', 'is'].includes(tokens[0]));
}

const ALLERGY_LEX: Lexicon = Object.fromEntries(
  Object.entries(ALLERGY_WORDS).map(([code, list]) => [code, list.map((w) => w.toLowerCase())]),
);
const INGREDIENT_TO_ALLERGY: Readonly<Record<string, string[]>> = {
  egg: ['egg'],
  milk: ['milk'],
  yogurt: ['milk'],
  cheese: ['milk'],
  fish: ['fish'],
  prawn: ['shellfish'],
  peanut: ['peanut'],
  almond: ['tree_nut'],
};

function allergyCodes(tokens: readonly string[]): string[] {
  const codes = new Set<string>();
  for (const h of findAll(tokens, ALLERGY_LEX, true)) {
    const word = tokens.slice(h.start, h.end).join(' ');
    if (word === 'nuts' || word === 'nut') {
      codes.add('peanut');
      codes.add('tree_nut');
    } else codes.add(h.key);
  }
  for (const h of findAll(tokens, INGREDIENTS, false)) {
    for (const c of INGREDIENT_TO_ALLERGY[h.key] ?? []) codes.add(c);
  }
  return [...codes].sort();
}

// ------------------------------------------------------------------ the parser

export function parseMessage(raw: string): CoachAction {
  const text = normalize(raw);
  const tokens = text.split(' ').filter(Boolean).map(squeeze);
  const question = isQuestion(raw, tokens);

  // ---- water
  if (
    hasFuzzy(tokens, WATER) &&
    (has(tokens, DRANK) || firstNumber(tokens) !== null || has(tokens, LITRE))
  ) {
    if (!question) {
      let n: number | null = null;
      for (let i = 0; i < tokens.length && n === null; i++) {
        const next = tokens[i + 1] ?? '';
        const unitNext =
          ['glass', 'glasses', 'glases', 'gilas', 'glas', 'cup', 'cups', 'گلاس', 'کپ'].includes(
            next,
          ) ||
          LITRE.includes(next) || ML.includes(next);
        n = numberAt(tokens, i, unitNext);
        if (n !== null && !unitNext && /^(a|an|do|دو)$/.test(tokens[i]!)) n = null;
      }
      const amount = n ?? 1;
      const glasses = has(tokens, LITRE)
        ? amount * 4
        : has(tokens, ML)
        ? Math.max(1, Math.round(amount / 250))
        : amount;
      return { type: 'log_water', glasses: Math.round(glasses * 10) / 10 };
    }
  }

  // ---- goal
  const weightWord = hasFuzzy(tokens, WEIGHT_WORDS) ||
    has(tokens, ['fat', 'charbi', 'motapa', 'چربی']);
  if (!question && !has(tokens, OTHERS)) {
    if (has(tokens, MUSCLE) && has(tokens, BUILD)) {
      return { type: 'set_goal', goal: 'build_muscle' };
    }
    if ((weightWord && has(tokens, LOSE)) || has(tokens, ['weight loss', 'slim', 'patla', 'پتلا'])) {
      if (has(tokens, WANT) || tokens[0] === 'goal' || tokens.length <= 4) {
        return { type: 'set_goal', goal: 'lose_weight' };
      }
    }
    if (weightWord && has(tokens, GAIN) && (has(tokens, WANT) || tokens.length <= 4)) {
      return { type: 'set_goal', goal: 'gain_weight' };
    }
  }

  // ---- weight log
  if ((weightWord || has(tokens, KG)) && !has(tokens, LOSE) && !has(tokens, GAIN)) {
    const n = firstNumber(tokens);
    if (n !== null && n >= 25 && n <= 300 && !question) return { type: 'log_weight', kg: n };
  }

  // ---- budget
  if (has(tokens, MONEY) || has(tokens, BUDGET)) {
    const n = firstNumber(tokens);
    if (n !== null && n >= 100 && n <= 20000) return { type: 'set_budget', pkr: n };
  }

  // ---- workout schedule, or a workout to log
  const minutesIdx = tokens.findIndex((t) => MINUTES.includes(t));
  const hoursIdx = tokens.findIndex((t) => HOURS.includes(t));
  let duration: number | null = null;
  if (minutesIdx > 0) duration = numberAt(tokens, minutesIdx - 1, false);
  else if (hoursIdx >= 0) {
    const n = hoursIdx > 0 ? numberAt(tokens, hoursIdx - 1, true) : null;
    duration = n === null
      ? (has(tokens, ['half an hour', 'aadha', 'adha', 'آدھا']) ? 30 : 60)
      : n * 60;
  }
  if (has(tokens, ['half an hour'])) duration = 30;
  const activity = has(tokens, WALK)
    ? 'walking'
    : has(tokens, RUN)
    ? 'running'
    : has(tokens, CYCLE)
    ? 'cycling'
    : null;
  const isWorkout = activity !== null || has(tokens, WORKOUT);
  const daysIdx = tokens.findIndex((t) => DAYS.includes(t));
  if (daysIdx > 0 && has(tokens, WEEK) && (isWorkout || has(tokens, LIMIT))) {
    const n = numberAt(tokens, daysIdx - 1, false);
    if (n !== null && n >= 1 && n <= 7) return { type: 'set_schedule', days: n };
  }
  if (
    isWorkout && duration !== null && has(tokens, LIMIT) &&
    !has(tokens, ['did', 'walked', 'kiya', 'kari'])
  ) {
    return { type: 'set_schedule', minutes: duration };
  }
  if (
    isWorkout && !question && !has(tokens, CHANGE) &&
    (duration !== null ||
      has(tokens, ['did', 'walked', 'went', 'ran', 'jogged', 'kiya', 'kari', 'ki', 'کی', 'کیا']))
  ) {
    return { type: 'log_workout', minutes: duration, activity };
  }

  // ---- food log
  const negated = has(tokens, NEGATION);
  if (has(tokens, EAT_PAST) && !negated && !question) {
    const foods = findAll(tokens, LOG_FOODS);
    if (foods.length > 0) {
      const items = foods.map((h) => {
        let qty = 1;
        for (let k = h.start - 1, steps = 0; k >= 0 && steps < 4; k--, steps++) {
          const t = tokens[k]!;
          const n = numberAt(tokens, k, true);
          if (n !== null) {
            qty = n;
            // "half plate", "aadhi plate" may follow a number ("1 and a half" is rare)
            break;
          }
          if (!SERVING_WORDS.has(t)) break;
        }
        return { food: h.key, qty };
      });
      return { type: 'log_food', items };
    }
  }

  // ---- pain
  const parts = findAll(tokens, BODY_PARTS, false);
  const partKey = parts[0]?.key ?? null;
  const painWord = has(tokens, PAIN);
  if (
    (painWord || partKey) && has(tokens, PAIN_END) && !has(tokens, ['not better', 'nahi theek'])
  ) {
    if (painWord || (partKey && partKey !== 'back')) return { type: 'end_pain', part: partKey };
  }
  if (painWord && partKey) return { type: 'add_pain', part: partKey };

  // ---- allergy
  if (hasFuzzy(tokens, ALLERGY)) {
    const items = allergyCodes(tokens);
    if (items.length > 0) {
      const removing = has(tokens, NO_LONGER) &&
        (has(tokens, ['anymore', 'any more', 'no longer', 'ab']) ||
          has(tokens, ['not allergic', 'nahi hai']));
      return { type: removing ? 'remove_allergy' : 'add_allergy', items };
    }
  }

  // ---- condition
  const conds = findAll(tokens, CONDITIONS);
  if (conds.length > 0 && !has(tokens, OTHERS)) {
    const c = conds[0]!.key;
    const sugarOnly = conds.every((h) => tokens.slice(h.start, h.end).join(' ') === 'sugar');
    const firstPerson = has(tokens, FIRST_PERSON);
    if (has(tokens, ['no longer', 'not anymore', 'cured', 'ab nahi']) && firstPerson) {
      return { type: 'remove_condition', condition: c };
    }
    if (!question && has(tokens, HAVE) && (!sugarOnly || firstPerson)) {
      return { type: 'add_condition', condition: c };
    }
  }

  // ---- swap a meal or an exercise
  if (has(tokens, CHANGE)) {
    if (has(tokens, WORKOUT)) return { type: 'swap_exercise' };
    const slot = findAll(tokens, MEAL_SLOTS, false)[0]?.key ?? null;
    if (slot !== null || has(tokens, MEAL_WORDS)) return { type: 'swap_meal', slot };
  }

  // ---- dislikes
  const ingredients = [...new Set(findAll(tokens, INGREDIENTS).map((h) => h.key))];
  if (ingredients.length > 0 && !question) {
    if (!negated && has(tokens, LIKE_AGAIN) && has(tokens, EAT_PRESENT)) {
      return { type: 'remove_dislike', items: ingredients };
    }
    if (negated || has(tokens, ['hate', 'dislike', 'remove', 'without'])) {
      return { type: 'add_dislike', items: ingredients };
    }
  }

  return { type: 'question' };
}

const CALORIE_WORDS: Phrases = [
  'calorie',
  'calories',
  'kcal',
  'cal',
  'kalori',
  'kelori',
  'کیلوری',
  'کیلوریز',
  'کیلوریاں',
];

/** The loggable foods a message names (LOG_FOODS keys, first mention order). */
export function foodsMentioned(raw: string): string[] {
  const tokens = normalize(raw).split(' ').filter(Boolean).map(squeeze);
  return [...new Set(findAll(tokens, LOG_FOODS).map((h) => h.key))];
}

/** "How many calories in a roti?", "roti mein kitni calories", "روٹی میں کتنی کیلوریز". */
export function asksCalories(raw: string): boolean {
  const tokens = normalize(raw).split(' ').filter(Boolean).map(squeeze);
  return hasFuzzy(tokens, CALORIE_WORDS);
}
