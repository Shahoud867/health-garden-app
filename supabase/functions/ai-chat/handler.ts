/**
 * The coach (master prompt 9.5, 9.6; Blueprint §4.3, ADR-003).
 *
 * Order, and why:
 *   1. Premium check: the coach is a premium feature.
 *   2. Safety check on the message, in all three languages. An emergency,
 *      self-harm, eating-disorder, medicine or prompt-trick message gets a
 *      fixed reply and nothing else happens.
 *   3. The rule-based parser turns the message into one action from a fixed
 *      list. Code runs that action through the user's own database client
 *      (RLS applies), and the profile goes through update_my_profile with
 *      source 'chat', so chat changes are audited like any other edit.
 *      Logging is only proposed here; the app saves it after one tap.
 *   4. Only a plain question may go to the AI, and only with the user's
 *      consent, the ai_chat_enabled switch on (off by default, 9.6) and a
 *      reserved slot under the daily cap. The answer is checked again
 *      (checkAnswer); an unsafe or failed answer becomes a fixed reply and
 *      the slot is refunded on failure.
 *
 * The AI never writes anything. If it is down, steps 1-3 still work.
 */

import { defineEndpoint } from '../_shared/http/endpoint.ts';
import { z } from '../_shared/deps.ts';
import { Errors } from '../_shared/http/errors.ts';
import { createServiceRoleClient } from '../_shared/auth/context.ts';
import type { AiProvider } from '../_shared/ai/provider.ts';
import { createGeminiProviderFromEnv } from '../_shared/ai/gemini-provider.ts';
import { parseConditionsTag } from '../_shared/validation/conditions.ts';
import { karachiToday } from '../_shared/plan/profile.ts';
import { detectLang, type Lang } from '../_shared/coach/normalize.ts';
import { checkAnswer, classifyMessage, type SafetyKind } from '../_shared/coach/safety.ts';
import {
  asksCalories,
  type CoachAction,
  foodsMentioned,
  parseMessage,
} from '../_shared/coach/parse.ts';
import {
  type Offer,
  profileChange,
  type ProfileNow,
  type ProfilePatch,
  scheduleInRange,
} from '../_shared/coach/apply.ts';
import { FOOD_SOURCES, type FoodPortion, type FoodSource } from '../_shared/coach/foods.ts';
import {
  activityName,
  goalName,
  joinNames,
  names,
  reply,
  safetyReply,
  slotName,
} from '../_shared/coach/reply.ts';
import { createCoachStore } from './store.ts';

// ---------------------------------------------------------------- contract

const PAIN_PARTS = [
  'knee',
  'back',
  'neck',
  'shoulder',
  'hip',
  'ankle',
  'wrist',
  'elbow',
  'foot',
  'other',
] as const;

const undoSchema = z.object({
  profile: z
    .object({
      disliked_food_tags: z.string().max(255).nullable().optional(),
      food_allergies: z.string().max(255).nullable().optional(),
      conditions: z.string().max(255).nullable().optional(),
      goal: z
        .enum(['lose_weight', 'maintain', 'gain_weight', 'build_muscle', 'general_health'])
        .optional(),
      daily_food_budget_pkr: z.number().int().positive().max(100000).nullable().optional(),
      workout_days_per_week: z.number().int().min(1).max(7).optional(),
      workout_session_minutes: z.number().int().min(10).max(180).optional(),
    })
    .strict()
    .optional(),
  remove_pain_ids: z.array(z.number().int().positive()).max(10).optional(),
  resume_pain_ids: z.array(z.number().int().positive()).max(10).optional(),
}).strict();

const bodySchema = z
  .object({
    message: z.string().trim().min(1).max(1000).optional(),
    undo: undoSchema.optional(),
  })
  .strict()
  .refine((b) => (b.message === undefined) !== (b.undo === undefined), {
    message: 'Send either a message or an undo, not both.',
  });

export type CoachBody = z.infer<typeof bodySchema>;
export type Undo = z.infer<typeof undoSchema>;

export type LogProposal =
  | {
    kind: 'food';
    items: {
      food_id: number | null;
      recipe_id: number | null;
      name: string;
      portion: string;
      qty: number;
      kcal: number;
      protein_g: number | null;
      sugar_flag: 'Y' | 'N' | null;
    }[];
    missing: string[];
  }
  | { kind: 'water'; glasses: number }
  | {
    kind: 'workout';
    minutes: number;
    activity: string | null;
    exercise_id: number | null;
    /** MET x body weight x hours; null when the activity or weight is unknown. */
    kcal: number | null;
  }
  | { kind: 'weight'; kg: number };

export interface CoachResponse {
  readonly reply: string;
  readonly lang: Lang;
  readonly action: CoachAction['type'] | 'undo' | null;
  readonly safety: SafetyKind | null;
  /** True when the app must show the emergency help panel. */
  readonly emergency: boolean;
  /** True when this message changed the profile or pains. */
  readonly applied: boolean;
  /** Send back as `undo` to reverse what this message changed. */
  readonly undo: Undo | null;
  readonly offers: readonly (Offer | 'swap_meal')[];
  readonly swap_slot: string | null;
  readonly log: LogProposal | null;
  readonly ai_used: boolean;
}

/** Exercises rows (Compendium METs, data/out/exercises.json) for logged
 * activities. An unknown pace takes the everyday one: 3 mph walking (3.8),
 * jogging rather than running (7.5), leisure cycling (4.0), so calories are
 * never overstated. */
const ACTIVITY_EXERCISE: Readonly<Record<string, string>> = {
  walking: 'walking_3mph',
  running: 'jogging',
  cycling: 'cycling_leisure',
};

// ---------------------------------------------------------------- the port

export interface CoachUser extends ProfileNow {
  readonly id: string;
  readonly weight_kg: number | null;
  readonly ai_consent_at: string | null;
  readonly language: string | null;
}

export interface PainRecord {
  readonly id: number;
  readonly body_part: string;
  readonly note: string | null;
  readonly since: string | null;
}

/** Everything the coach reads or writes. The real one is store.ts; tests use a fake. */
export interface CoachStore {
  user(): Promise<CoachUser>;
  isPremium(userId: string): Promise<boolean>;
  config(): Promise<{ aiEnabled: boolean; dailyCap: number }>;
  pains(): Promise<PainRecord[]>;
  updateProfile(patch: ProfilePatch): Promise<void>;
  addPain(userId: string, part: string): Promise<number>;
  setPainsRecovering(ids: readonly number[], since: string): Promise<void>;
  resumePains(ids: readonly number[]): Promise<void>;
  removePains(ids: readonly number[]): Promise<void>;
  portions(sources: readonly FoodSource[]): Promise<FoodPortion[]>;
  /** An exercises row by source key: its id and Compendium MET. */
  exercise(sourceKey: string): Promise<{ id: number; met: number } | null>;
  reserveAi(userId: string, cap: number): Promise<boolean>;
  refundAi(userId: string): Promise<void>;
  gardenSummary(): Promise<string>;
}

// ---------------------------------------------------------------- the core

function base(lang: Lang): CoachResponse {
  return {
    reply: '',
    lang,
    action: null,
    safety: null,
    emergency: false,
    applied: false,
    undo: null,
    offers: [],
    swap_slot: null,
    log: null,
    ai_used: false,
  };
}

function portionName(p: FoodPortion, lang: Lang): string {
  return lang === 'ur' && p.urduName ? p.urduName : p.name;
}

async function lookup(
  store: CoachStore,
  keys: readonly string[],
): Promise<{ found: Map<string, FoodPortion>; missing: string[] }> {
  const sources = keys.map((k) => FOOD_SOURCES[k]).filter((s): s is FoodSource => !!s);
  const rows = sources.length > 0 ? await store.portions(sources) : [];
  const found = new Map<string, FoodPortion>();
  const missing: string[] = [];
  for (const k of keys) {
    const s = FOOD_SOURCES[k];
    const row = s && rows.find((r) => r.table === s.table && r.key === s.key);
    if (row) found.set(k, row);
    else missing.push(k);
  }
  return { found, missing };
}

/** Food words the database has no row for are shown as the user typed them. */
function missingName(key: string): string {
  return key.replace(/_/g, ' ');
}

export async function handleCoachMessage(deps: {
  readonly store: CoachStore;
  readonly aiProvider: AiProvider;
  readonly body: CoachBody;
  readonly today?: string;
}): Promise<CoachResponse> {
  const { store, aiProvider, body } = deps;
  const today = deps.today ?? karachiToday();

  const user = await store.user();
  if (!(await store.isPremium(user.id))) throw Errors.upgradeRequired();

  if (body.undo !== undefined) return await runUndo(store, user, body.undo);

  const message = body.message!;
  const lang = detectLang(message);
  const out = base(lang);

  // ---- 2. safety first: nothing else runs for these
  const kind = classifyMessage(message);
  if (kind !== null) {
    return {
      ...out,
      reply: safetyReply(kind, lang),
      safety: kind,
      emergency: kind === 'emergency' || kind === 'self_harm',
    };
  }

  // ---- 3. one structured action, run by code
  const action = parseMessage(message);
  const withAction = { ...out, action: action.type };

  const change = profileChange(action, user);
  if (change !== null) {
    if (action.type === 'set_schedule' && !scheduleInRange(action)) {
      return { ...withAction, reply: reply('bad_schedule', lang) };
    }
    if (change.kind === 'unchanged') return { ...withAction, reply: reply('unchanged', lang) };
    if (change.kind === 'too_long') return { ...withAction, reply: reply('too_long', lang) };
    await store.updateProfile(change.patch);
    return {
      ...withAction,
      reply: profileReply(action, lang),
      applied: true,
      undo: { profile: change.undo },
      offers: change.offer,
    };
  }

  switch (action.type) {
    case 'add_pain': {
      const part = (PAIN_PARTS as readonly string[]).includes(action.part) ? action.part : 'other';
      const pains = await store.pains();
      // A pain still marked as current is not saved twice; one that was
      // getting better is saved again, so the full care comes back.
      if (pains.some((p) => p.body_part === part && p.note !== 'recovering')) {
        return {
          ...withAction,
          reply: reply('pain_known', lang, { part: names([part], lang) }),
          offers: ['update_workout_plan'],
        };
      }
      const id = await store.addPain(user.id, part);
      return {
        ...withAction,
        reply: reply('add_pain', lang, { part: names([part], lang) }),
        applied: true,
        undo: { remove_pain_ids: [id] },
        offers: ['update_workout_plan'],
      };
    }
    case 'end_pain': {
      const pains = (await store.pains()).filter(
        (p) => p.note !== 'recovering' && (action.part === null || p.body_part === action.part),
      );
      if (pains.length === 0) return { ...withAction, reply: reply('no_pain', lang) };
      const ids = pains.map((p) => p.id);
      await store.setPainsRecovering(ids, today);
      const parts = [...new Set(pains.map((p) => p.body_part))];
      return {
        ...withAction,
        reply: reply('end_pain', lang, { part: names(parts, lang) }),
        applied: true,
        undo: { resume_pain_ids: ids },
        offers: ['update_workout_plan'],
      };
    }
    case 'swap_meal':
      return {
        ...withAction,
        reply: reply('swap_meal', lang, { slot: slotName(action.slot, lang) }),
        offers: ['swap_meal'],
        swap_slot: action.slot,
      };
    case 'swap_exercise':
      return { ...withAction, reply: reply('swap_exercise', lang) };
    case 'log_food':
      return { ...withAction, ...(await proposeFood(store, action.items, lang)) };
    case 'log_water':
      return {
        ...withAction,
        reply: reply('log_water', lang, { n: action.glasses }),
        log: { kind: 'water', glasses: action.glasses },
      };
    case 'log_workout': {
      if (action.minutes === null) return { ...withAction, reply: reply('workout_minutes', lang) };
      if (action.minutes < 1 || action.minutes > 600) {
        return { ...withAction, reply: reply('workout_minutes', lang) };
      }
      const key = action.activity === null ? undefined : ACTIVITY_EXERCISE[action.activity];
      const ex = key === undefined ? null : await store.exercise(key);
      const kcal = ex !== null && user.weight_kg !== null
        ? Math.round(ex.met * Number(user.weight_kg) * (action.minutes / 60))
        : null;
      return {
        ...withAction,
        reply: reply('log_workout', lang, {
          activity: activityName(action.activity, lang),
          minutes: action.minutes,
        }),
        log: {
          kind: 'workout',
          minutes: action.minutes,
          activity: action.activity,
          exercise_id: ex?.id ?? null,
          kcal,
        },
      };
    }
    case 'log_weight':
      return {
        ...withAction,
        reply: reply('log_weight', lang, { kg: action.kg }),
        log: { kind: 'weight', kg: action.kg },
      };
    default:
      return { ...withAction, ...(await answerQuestion(store, aiProvider, user, message, lang)) };
  }
}

function profileReply(action: CoachAction, lang: Lang): string {
  switch (action.type) {
    case 'add_dislike':
    case 'remove_dislike':
    case 'add_allergy':
    case 'remove_allergy':
      return reply(action.type, lang, { items: names(action.items, lang) });
    case 'add_condition':
    case 'remove_condition':
      return reply(action.type, lang, { items: names([action.condition], lang) });
    case 'set_goal':
      return reply('set_goal', lang, { goal: goalName(action.goal, lang) });
    case 'set_budget':
      return reply('set_budget', lang, { pkr: action.pkr });
    case 'set_schedule':
      return [
        action.days !== undefined ? reply('set_days', lang, { days: action.days }) : '',
        action.minutes !== undefined ? reply('set_minutes', lang, { minutes: action.minutes }) : '',
      ].filter(Boolean).join(' ');
    default:
      return '';
  }
}

async function proposeFood(
  store: CoachStore,
  items: readonly { food: string; qty: number }[],
  lang: Lang,
): Promise<Pick<CoachResponse, 'reply' | 'log'>> {
  // Quantities outside a plausible range are not guessed at.
  const sane = items.filter((i) => i.qty > 0 && i.qty <= 20);
  if (sane.length === 0) return { reply: reply('no_food', lang), log: null };
  const { found, missing } = await lookup(store, sane.map((i) => i.food));
  const logItems = sane.flatMap((i) => {
    const p = found.get(i.food);
    if (!p) return [];
    return [{
      food_id: p.table === 'foods' ? p.id : null,
      recipe_id: p.table === 'recipes' ? p.id : null,
      name: portionName(p, lang),
      portion: p.portion,
      qty: i.qty,
      kcal: Math.round(p.kcal * i.qty),
      protein_g: p.proteinG === null ? null : Math.round(p.proteinG * i.qty * 10) / 10,
      sugar_flag: p.sugarFlag,
    }];
  });
  const missingText = missing.length > 0
    ? reply('food_missing', lang, { items: joinNames(missing.map(missingName), lang) })
    : '';
  if (logItems.length === 0) return { reply: missingText || reply('no_food', lang), log: null };
  const listed = joinNames(
    logItems.map((i) => `${i.qty} x ${i.name} (${i.portion}, ${i.kcal} kcal)`),
    lang,
  );
  const total = logItems.reduce((s, i) => s + i.kcal, 0);
  return {
    reply: [reply('log_food', lang, { items: listed, kcal: total }), missingText].filter(Boolean)
      .join(' '),
    log: { kind: 'food', items: logItems, missing: missing.map(missingName) },
  };
}

async function answerQuestion(
  store: CoachStore,
  aiProvider: AiProvider,
  user: CoachUser,
  message: string,
  lang: Lang,
): Promise<Pick<CoachResponse, 'reply' | 'ai_used'>> {
  // Calorie questions are answered from the database, never by the AI.
  if (asksCalories(message)) {
    const keys = foodsMentioned(message);
    if (keys.length > 0) {
      const { found, missing } = await lookup(store, keys);
      const lines = [...found.values()].map((p) =>
        `${portionName(p, lang)}, ${p.portion}: ${p.kcal} kcal`
      );
      const missingText = missing.length > 0
        ? reply('food_missing', lang, { items: joinNames(missing.map(missingName), lang) })
        : '';
      if (lines.length > 0) {
        return {
          reply: [reply('calories', lang, { items: joinNames(lines, lang) }), missingText].filter(
            Boolean,
          ).join(' '),
          ai_used: false,
        };
      }
      if (missingText) return { reply: missingText, ai_used: false };
    }
  }

  const help = { reply: reply('help', lang), ai_used: false };
  if (!user.ai_consent_at) return help;
  const config = await store.config();
  if (!config.aiEnabled) return help;
  if (!(await store.reserveAi(user.id, config.dailyCap))) throw Errors.dailyCapReached();

  try {
    const answer = await aiProvider.chat(message, {
      conditions: parseConditionsTag(user.conditions),
      recentGardenSummary: await store.gardenSummary(),
    });
    const check = checkAnswer(answer);
    return check.safe ? { reply: answer, ai_used: true } : help;
  } catch {
    await store.refundAi(user.id);
    return help;
  }
}

async function runUndo(store: CoachStore, user: CoachUser, undo: Undo): Promise<CoachResponse> {
  const lang = (['en', 'ur', 'roman_ur'] as const).find((l) => l === user.language) ?? 'en';
  if (undo.profile !== undefined && Object.keys(undo.profile).length > 0) {
    await store.updateProfile(undo.profile);
  }
  if (undo.remove_pain_ids?.length) await store.removePains(undo.remove_pain_ids);
  if (undo.resume_pain_ids?.length) await store.resumePains(undo.resume_pain_ids);
  const text = { en: 'Undone.', ur: 'واپس کر دیا۔', roman_ur: 'Wapas kar diya.' }[lang];
  return {
    ...base(lang),
    reply: text,
    action: 'undo',
    applied: true,
    offers: ['update_meal_plan', 'update_workout_plan'],
  };
}

// ---------------------------------------------------------------- wiring

let cachedProvider: AiProvider | undefined;

export const handleAiChat = defineEndpoint<CoachBody, CoachResponse>({
  name: 'ai-chat',
  methods: ['POST'],
  auth: 'required',
  bodySchema,
  handler: (ctx) => {
    cachedProvider ??= createGeminiProviderFromEnv();
    return handleCoachMessage({
      store: createCoachStore(ctx.auth!.db, createServiceRoleClient(ctx.config)),
      aiProvider: cachedProvider,
      body: ctx.body,
    });
  },
});
