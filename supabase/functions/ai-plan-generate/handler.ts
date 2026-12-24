/**
 * Meal and workout plans (master prompt 9.3, 9.4; audit A11).
 *
 * Code builds every plan: the engines in _shared/plan/ choose each dish and
 * exercise from the database, a separate checker verifies the result, and a
 * plan that fails is rebuilt and never shown. The AI only writes a short
 * note afterwards, and only with the user's consent and inside the daily
 * quota; without it, a fixed note is used and the plan is still saved.
 *
 * Actions:
 *   generate / regenerate   build this period's plan; regenerations are
 *                           capped, and the cap is claimed in the same
 *                           statement that saves the plan (save_plan, 0025),
 *                           so two requests at once cannot both pass it.
 *   swap, lock, unlock      edit one meal of the diet plan
 *   adapt                   re-size the rest of a day after what was eaten
 *   this_hurts              save the pain to the profile and swap every
 *                           exercise that loads that body part
 * Edits never use a regeneration; they are version-checked
 * (update_plan_content), so two devices cannot overwrite each other.
 */

import { defineEndpoint } from '../_shared/http/endpoint.ts';
import { z } from '../_shared/deps.ts';
import { Errors } from '../_shared/http/errors.ts';
import { createServiceRoleClient } from '../_shared/auth/context.ts';
import {
  type AppConfigClient,
  configBoolean,
  configNumber,
  readAppConfig,
} from '../_shared/config/app-config.ts';
import { planTypeSchema, regenerationReasonSchema } from '../_shared/validation/schema.ts';
import type {
  AiProvider,
  PlanNoteRequest,
  PlanType,
  RegenerationReason,
} from '../_shared/ai/provider.ts';
import { createGeminiProviderFromEnv } from '../_shared/ai/gemini-provider.ts';
import { checkAnswer } from '../_shared/coach/safety.ts';
import { createPostHogClient, type PostHogClient } from '../_shared/observability/posthog.ts';
import { adaptDay, buildMealPlan, lockedMeals, setLocked, swapMeal } from '../_shared/plan/meal.ts';
import { buildWorkoutPlan, thisHurts } from '../_shared/plan/workout.ts';
import { type ShoppingLine, shoppingList } from '../_shared/plan/shopping.ts';
import {
  EXERCISE_COLUMNS,
  exerciseFromRow,
  FOOD_COLUMNS,
  foodToPoolItem,
  RECIPE_COLUMNS,
  recipeToPoolItem,
  STAPLE_FOODS,
} from '../_shared/plan/pool.ts';
import {
  activePains,
  karachiToday,
  type PainRow,
  toMealProfile,
  toWorkoutProfile,
  type UserPlanRow,
} from '../_shared/plan/profile.ts';
import type {
  ExerciseRow,
  MealPlan,
  MealProfile,
  PlanSlot,
  PoolItem,
  WorkoutPlan,
} from '../_shared/plan/types.ts';

const slotSchema = z.enum(['breakfast', 'lunch', 'dinner', 'snack', 'sehri', 'iftar']);
const bodyPartSchema = z.enum([
  'knee',
  'back',
  'neck',
  'shoulder',
  'hip',
  'ankle',
  'wrist',
  'elbow',
  'foot',
]);

const bodySchema = z.object({
  plan_type: planTypeSchema,
  action: z
    .enum(['view', 'generate', 'regenerate', 'swap', 'lock', 'unlock', 'adapt', 'this_hurts'])
    .optional(),
  regenerate_reason: regenerationReasonSchema.optional(),
  day: z.number().int().min(0).max(6).optional(),
  slot: slotSchema.optional(),
  body_part: bodyPartSchema.optional(),
  have_at_home: z.array(z.string().trim().min(1).max(30)).max(20).optional(),
  eaten_kcal: z.number().int().min(0).max(10000).optional(),
  done_slots: z.array(slotSchema).max(6).optional(),
  expected_version: z.number().int().min(0).optional(),
});
type Body = z.infer<typeof bodySchema>;

export interface PlanGenerateResponse {
  readonly plan: {
    readonly id: number;
    readonly version: number;
    readonly content: MealPlan | WorkoutPlan;
    readonly shopping: readonly ShoppingLine[] | null;
  } | null;
  /** Set when no plan could be built: the honest reason and the limits. */
  readonly problem: { readonly reason: string; readonly limits: readonly string[] } | null;
  readonly regenerations_left: number | null;
}

type Rows = readonly Record<string, unknown>[] | null;
type Result = { data: Rows; error: { message: string } | null };

/** Generic query-builder shapes (same reasoning as the other handlers'
 * fake-injectable clients: literal overloads overwhelm `deno check`). */
interface Chain extends PromiseLike<Result> {
  eq(column: string, value: unknown): Chain;
  in(column: string, values: readonly string[]): PromiseLike<
    { data: readonly { key: string; value: unknown }[] | null; error: { message: string } | null }
  >;
}

export interface PlanUserClient {
  from(table: string): {
    select(columns: string): PromiseLike<Result>;
    insert(row: Record<string, unknown>): PromiseLike<{ error: { message: string } | null }>;
  };
}

export interface PlanServiceClient extends AppConfigClient {
  from(table: string): { select(columns: string): Chain };
  rpc(
    fn: string,
    args?: Record<string, unknown>,
  ): PromiseLike<{ data: unknown; error: { message: string } | null }>;
}

const USER_COLUMNS =
  'id, age, weight_kg, activity_level, goal, conditions, daily_calorie_target, daily_protein_target_g, ' +
  'food_allergies, disliked_food_tags, daily_food_budget_pkr, meals_per_day, workout_days_per_week, ' +
  'workout_session_minutes, equipment_access, pregnancy_status, diet_type, cooking_minutes, ramadan_mode, ' +
  'language, ai_consent_at';

interface UserRow extends UserPlanRow {
  readonly id: string;
  readonly language: string | null;
  readonly ai_consent_at: string | null;
}

interface StoredPlan {
  readonly id: number;
  readonly regenerations_used: number;
  readonly content_version: number;
  readonly plan_content: unknown;
}

const EDIT_CAP = 200;

function fail(step: string, message?: string): never {
  throw Errors.internal({ details: { step, message } });
}

/** A regeneration reason changes what the engine is asked for. */
function applyReason(p: MealProfile, reason: RegenerationReason | null): MealProfile {
  switch (reason) {
    case 'no_time_to_cook':
      return { ...p, cookMinutes: Math.min(p.cookMinutes ?? 30, 30) };
    case 'too_much_dairy':
      return {
        ...p,
        dislikes: [...p.dislikes, 'milk', 'dahi', 'yogurt', 'cream', 'cheese', 'paneer'],
      };
    case 'want_more_protein':
      return { ...p, proteinTargetG: Math.round((p.proteinTargetG ?? 60) * 1.25) };
    case 'too_expensive':
      return { ...p, budgetPkr: Math.round((p.budgetPkr ?? 800) * 0.8) };
    default:
      return p;
  }
}

function summarise(content: MealPlan | WorkoutPlan): string {
  if (content.kind === 'diet') {
    return content.days
      .slice(0, 3)
      .map((d) =>
        `Day ${d.day + 1} (${d.kcal} kcal): ` +
        d.meals.map((m) => `${m.slot} ${m.items.map((i) => i.name).join(' + ')}`).join('; ')
      )
      .join('\n');
  }
  return content.sessions
    .map((s) =>
      `Day ${s.day + 1} ${s.focus}, ${s.totalMinutes} min: ${s.main.map((x) => x.name).join(', ')}`
    )
    .join('\n');
}

const TEMPLATE_NOTE: Record<PlanType, string> = {
  diet:
    'Built from dishes that fit your targets and needs. Tap Log when you eat a meal, or swap anything you do not fancy.',
  workout:
    'Start gently and stop if anything hurts. Tap "This hurts" on any exercise and we will swap it.',
};

export async function generateAiPlan(deps: {
  readonly userDb: PlanUserClient;
  readonly serviceDb: PlanServiceClient;
  readonly aiProvider: AiProvider;
  readonly body: Body;
  readonly analytics: PostHogClient;
  readonly newSeed?: () => string;
}): Promise<PlanGenerateResponse> {
  const { userDb, serviceDb, aiProvider, body, analytics } = deps;
  const newSeed = deps.newSeed ?? (() => crypto.randomUUID());
  const planType = body.plan_type;
  const reason = body.regenerate_reason ?? null;
  const action = body.action ?? 'generate';

  if (reason !== null && planType !== 'diet') {
    throw Errors.invalidPayload({
      details: { step: 'validate_regenerate_reason' },
      userMessage: 'Adjustment reasons are only available for meal plans right now.',
    });
  }
  const dietOnly = ['swap', 'lock', 'unlock', 'adapt'];
  if (
    (dietOnly.includes(action) && planType !== 'diet') ||
    (action === 'this_hurts' && planType !== 'workout')
  ) {
    throw Errors.invalidPayload({
      details: { step: 'validate_action' },
      userMessage: 'That change does not fit this plan.',
    });
  }

  const { data: userRows, error: userError } = await userDb.from('users').select(USER_COLUMNS);
  const user = (userRows?.[0] as unknown as UserRow | undefined) ?? null;
  if (userError !== null || user === null) fail('resolve_profile', userError?.message);

  const { data: premium, error: premiumError } = await serviceDb.rpc('user_is_premium', {
    p_user_id: user.id,
  });
  if (premiumError !== null) fail('check_premium', premiumError.message);
  if (premium !== true) throw Errors.upgradeRequired();

  const config = await readAppConfig(serviceDb, [
    'ai_chat_enabled',
    'ai_plan_regenerations_cap',
    'ai_plan_daily_cap',
  ]);
  const regenerationCap = configNumber(config, 'ai_plan_regenerations_cap', 2);

  const { data: periodRaw, error: periodError } = await serviceDb.rpc(
    planType === 'diet' ? 'current_week_start' : 'current_month_start',
    {},
  );
  const periodStart = periodRaw as string | null;
  if (periodError !== null || periodStart === null) {
    fail('resolve_period_start', periodError?.message);
  }

  const { data: planRows, error: planError } = await serviceDb
    .from('ai_plans')
    .select('id, regenerations_used, content_version, plan_content')
    .eq('user_id', user.id)
    .eq('plan_type', planType)
    .eq('period_start', periodStart);
  if (planError !== null) fail('read_existing_plan', planError.message);
  const existing = (planRows?.[0] as unknown as StoredPlan | undefined) ?? null;
  const stored = existing && isEnginePlan(existing.plan_content, planType)
    ? existing.plan_content
    : null;

  // ---- data the engines need
  let pool: PoolItem[] = [];
  let library: ExerciseRow[] = [];
  if (planType === 'diet') {
    const [recipes, foods] = await Promise.all([
      serviceDb.from('recipes').select(RECIPE_COLUMNS).eq('is_active', true),
      serviceDb.from('foods').select(FOOD_COLUMNS).eq('is_active', true).in(
        'source_key',
        Object.keys(STAPLE_FOODS),
      ),
    ]);
    if (recipes.error !== null) fail('read_recipes', recipes.error.message);
    if (foods.error !== null) fail('read_foods', foods.error.message);
    pool = [
      ...(recipes.data ?? []).map((r) => recipeToPoolItem(r)),
      ...((foods.data ?? []) as unknown as Record<string, unknown>[]).map((f) => foodToPoolItem(f)),
    ].filter((x): x is PoolItem => x !== null);
  } else {
    const { data, error } = await serviceDb.from('exercises').select(EXERCISE_COLUMNS).eq(
      'is_active',
      true,
    );
    if (error !== null) fail('read_exercises', error.message);
    library = (data ?? []).map((r) => exerciseFromRow(r)).filter((x): x is ExerciseRow =>
      x !== null
    );
  }
  const pains = planType === 'workout' ? await readPains(userDb) : [];
  const mealProfile = applyReason(toMealProfile(user), reason);
  const workoutProfile = toWorkoutProfile(user, pains);

  // ---- read the stored plan (with this week's shopping list); writes nothing
  if (action === 'view') {
    return {
      plan: existing && stored
        ? {
          id: existing.id,
          version: existing.content_version,
          content: stored,
          shopping: stored.kind === 'diet'
            ? shoppingList(stored, pool, body.have_at_home ?? [])
            : null,
        }
        : null,
      problem: null,
      regenerations_left: Math.max(0, regenerationCap - (existing?.regenerations_used ?? 0)),
    };
  }

  // ---- edits of the stored plan
  if (action !== 'generate' && action !== 'regenerate') {
    if (existing === null || stored === null) {
      throw Errors.invalidPayload({
        details: { step: 'no_plan' },
        userMessage: 'There is no plan yet. Make one first.',
      });
    }
    if (body.expected_version !== undefined && body.expected_version !== existing.content_version) {
      throw Errors.invalidPayload({
        details: { step: 'stale_version' },
        userMessage: 'Your plan changed on another device. Pull down to refresh.',
      });
    }
    const edited = await edit(action, body, stored, {
      pool,
      library,
      mealProfile,
      workoutProfile,
      userDb,
      userId: user.id,
      newSeed,
    });
    if (!edited.ok) {
      return {
        plan: null,
        problem: { reason: edited.reason, limits: edited.limits },
        regenerations_left: null,
      };
    }
    const { data, error } = await serviceDb.rpc('update_plan_content', {
      p_plan_id: existing.id,
      p_user_id: user.id,
      p_expected_version: existing.content_version,
      p_content: edited.plan,
      p_edit_cap: EDIT_CAP,
    });
    if (error !== null) fail('update_plan', error.message);
    const row = (data as readonly { content_version: number }[] | null)?.[0];
    if (!row) {
      throw Errors.invalidPayload({
        details: { step: 'stale_version' },
        userMessage:
          'Your plan changed on another device, or it has had too many changes. Pull down to refresh.',
      });
    }
    return {
      plan: {
        id: existing.id,
        version: row.content_version,
        content: edited.plan,
        shopping: edited.plan.kind === 'diet'
          ? shoppingList(edited.plan, pool, body.have_at_home ?? [])
          : null,
      },
      problem: null,
      regenerations_left: Math.max(0, regenerationCap - existing.regenerations_used),
    };
  }

  // ---- generate / regenerate
  if (existing !== null && existing.regenerations_used >= regenerationCap) {
    throw Errors.planRegenerationCapReached();
  }
  if (reason !== null && existing === null) {
    throw Errors.invalidPayload({
      details: { step: 'validate_regenerate_reason' },
      userMessage: 'There is no plan yet to adjust. Make one first.',
    });
  }
  const seed = `${periodStart}:${newSeed()}`;
  const built = planType === 'diet'
    ? buildMealPlan(pool, mealProfile, {
      seed,
      locked: stored && stored.kind === 'diet' ? lockedMeals(stored) : [],
      haveAtHome: body.have_at_home ?? [],
    })
    : buildWorkoutPlan(library, workoutProfile, seed);
  if (!built.ok) {
    return {
      plan: null,
      problem: { reason: built.reason, limits: built.limits },
      regenerations_left: null,
    };
  }

  const note = await writeNote({
    aiProvider,
    serviceDb,
    user,
    planType,
    reason,
    content: built.plan,
    aiEnabled: configBoolean(config, 'ai_chat_enabled', true),
    dailyCap: configNumber(config, 'ai_plan_daily_cap', 10),
  });
  const content = { ...built.plan, note } as MealPlan | WorkoutPlan;

  const { data: saved, error: saveError } = await serviceDb.rpc('save_plan', {
    p_user_id: user.id,
    p_plan_type: planType,
    p_period_start: periodStart,
    p_period_kind: planType === 'diet' ? 'week' : 'month',
    p_content: content,
    p_cap: regenerationCap,
  });
  if (saveError !== null) fail('save_plan', saveError.message);
  const row = (saved as
    | readonly {
      plan_id: number;
      regenerations_used: number;
      content_version: number;
      is_new: boolean;
    }[]
    | null)?.[0];
  // No row: another request used the last regeneration first (A11).
  if (!row) throw Errors.planRegenerationCapReached();

  analytics.capture('ai_plan_generated', user.id, {
    plan_type: planType,
    is_regeneration: !row.is_new,
  });
  return {
    plan: {
      id: row.plan_id,
      version: row.content_version,
      content,
      shopping: content.kind === 'diet'
        ? shoppingList(content, pool, body.have_at_home ?? [])
        : null,
    },
    problem: null,
    regenerations_left: Math.max(0, regenerationCap - row.regenerations_used),
  };
}

function isEnginePlan(v: unknown, planType: PlanType): v is MealPlan | WorkoutPlan {
  return typeof v === 'object' && v !== null && (v as { version?: unknown }).version === 2 &&
    (v as { kind?: unknown }).kind === planType;
}

async function readPains(userDb: PlanUserClient): Promise<string[]> {
  const { data, error } = await userDb.from('user_pains').select('body_part, note, since');
  if (error !== null) fail('read_pains', error.message);
  return activePains((data ?? []) as unknown as PainRow[], karachiToday());
}

type EditResult =
  | { ok: true; plan: MealPlan | WorkoutPlan }
  | { ok: false; reason: string; limits: readonly string[] };

async function edit(
  action: NonNullable<Body['action']>,
  body: Body,
  stored: MealPlan | WorkoutPlan,
  ctx: {
    pool: PoolItem[];
    library: ExerciseRow[];
    mealProfile: MealProfile;
    workoutProfile: ReturnType<typeof toWorkoutProfile>;
    userDb: PlanUserClient;
    userId: string;
    newSeed: () => string;
  },
): Promise<EditResult> {
  const need = <T>(v: T | undefined, what: string): T => {
    if (v === undefined) throw Errors.invalidPayload({ details: { step: `missing_${what}` } });
    return v;
  };
  if (stored.kind === 'diet') {
    if (action === 'swap') {
      return swapMeal(
        stored,
        ctx.pool,
        ctx.mealProfile,
        need(body.day, 'day'),
        need(body.slot, 'slot') as PlanSlot,
        ctx.newSeed(),
      );
    }
    if (action === 'lock' || action === 'unlock') {
      return {
        ok: true,
        plan: setLocked(
          stored,
          need(body.day, 'day'),
          need(body.slot, 'slot') as PlanSlot,
          action === 'lock',
        ),
      };
    }
    if (action === 'adapt') {
      return adaptDay(
        stored,
        need(body.day, 'day'),
        (body.done_slots ?? []) as PlanSlot[],
        need(body.eaten_kcal, 'eaten_kcal'),
      );
    }
  } else if (action === 'this_hurts') {
    const part = need(body.body_part, 'body_part');
    // The pain goes on the profile ("What I know about you"), under RLS.
    const { error } = await ctx.userDb.from('user_pains').insert({
      user_id: ctx.userId,
      body_part: part,
      severity: 2,
      source: 'profile',
    });
    if (error !== null) fail('save_pain', error.message);
    return thisHurts(stored, ctx.library, ctx.workoutProfile, part, ctx.newSeed());
  }
  throw Errors.invalidPayload({ details: { step: 'validate_action' } });
}

async function writeNote(args: {
  aiProvider: AiProvider;
  serviceDb: PlanServiceClient;
  user: UserRow;
  planType: PlanType;
  reason: RegenerationReason | null;
  content: MealPlan | WorkoutPlan;
  aiEnabled: boolean;
  dailyCap: number;
}): Promise<string> {
  const { aiProvider, serviceDb, user, planType } = args;
  // Nothing reaches the AI provider without consent (0019), and only inside the quota (0017).
  if (!user.ai_consent_at || !args.aiEnabled) return TEMPLATE_NOTE[planType];
  const { data: reserved, error } = await serviceDb.rpc('reserve_ai_call', {
    p_user_id: user.id,
    p_feature: 'plan',
    p_cap: args.dailyCap,
  });
  if (error !== null || reserved !== true) return TEMPLATE_NOTE[planType];
  const language: PlanNoteRequest['language'] =
    user.language === 'ur' || user.language === 'roman_ur' ? user.language : 'en';
  try {
    const text = await aiProvider.writePlanNote({
      planType,
      language,
      goal: user.goal,
      summary: summarise(args.content),
      adjustmentReason: args.reason,
    });
    return checkAnswer(text).safe ? text.trim().slice(0, 600) : TEMPLATE_NOTE[planType];
  } catch {
    await serviceDb.rpc('refund_ai_call', { p_user_id: user.id, p_feature: 'plan' });
    return TEMPLATE_NOTE[planType];
  }
}

let cachedProvider: AiProvider | undefined;

export const handleAiPlanGenerate = defineEndpoint<Body, PlanGenerateResponse>({
  name: 'ai-plan-generate',
  methods: ['POST'],
  auth: 'required',
  bodySchema,
  handler: (ctx) => {
    cachedProvider ??= createGeminiProviderFromEnv();
    return generateAiPlan({
      userDb: ctx.auth!.db as unknown as PlanUserClient,
      serviceDb: createServiceRoleClient(ctx.config) as unknown as PlanServiceClient,
      aiProvider: cachedProvider,
      body: ctx.body,
      analytics: createPostHogClient(ctx.config.posthogApiKey, { host: ctx.config.posthogHost }),
    });
  },
});
