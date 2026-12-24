/**
 * The coach's database adapter. User data goes through `userDb`, the
 * caller's own client, so row-level security decides what it may touch;
 * the service client is used only for the premium check, app settings, the
 * AI quota and the read-only food tables, as in ai-plan-generate.
 */

import type { SupabaseClient } from '../_shared/deps.ts';
import { Errors } from '../_shared/http/errors.ts';
import { configBoolean, configNumber, readAppConfig } from '../_shared/config/app-config.ts';
import type { AppConfigClient } from '../_shared/config/app-config.ts';
import type { FoodPortion, FoodSource } from '../_shared/coach/foods.ts';
import type { CoachStore, CoachUser, PainRecord } from './handler.ts';

const USER_COLUMNS =
  'id, weight_kg, ai_consent_at, language, disliked_food_tags, food_allergies, conditions, ' +
  'goal, daily_food_budget_pkr, workout_days_per_week, workout_session_minutes';

function fail(step: string, message?: string): never {
  throw Errors.internal({ details: { step, message } });
}

function num(v: unknown): number | null {
  return v === null || v === undefined ? null : Number(v);
}

function flag(v: unknown): 'Y' | 'N' | null {
  return v === 'Y' || v === 'N' ? v : null;
}

export function createCoachStore(userDb: SupabaseClient, serviceDb: SupabaseClient): CoachStore {
  return {
    async user(): Promise<CoachUser> {
      const { data, error } = await userDb.from('users').select(USER_COLUMNS).limit(1);
      const row = data?.[0] as unknown as CoachUser | undefined;
      if (error !== null || row === undefined) fail('resolve_profile', error?.message);
      return row;
    },

    async isPremium(userId): Promise<boolean> {
      const { data, error } = await serviceDb.rpc('user_is_premium', { p_user_id: userId });
      if (error !== null) fail('check_premium', error.message);
      return data === true;
    },

    async config(): Promise<{ aiEnabled: boolean; dailyCap: number }> {
      const config = await readAppConfig(
        serviceDb as unknown as AppConfigClient,
        ['ai_chat_enabled', 'ai_daily_cap'],
      );
      // Off unless the owner turns it on (master prompt 9.6).
      return {
        aiEnabled: configBoolean(config, 'ai_chat_enabled', false),
        dailyCap: configNumber(config, 'ai_daily_cap', 15),
      };
    },

    async pains(): Promise<PainRecord[]> {
      const { data, error } = await userDb.from('user_pains').select('id, body_part, note, since');
      if (error !== null) fail('read_pains', error.message);
      return (data ?? []) as unknown as PainRecord[];
    },

    async updateProfile(patch): Promise<void> {
      const { error } = await userDb.rpc('update_my_profile', {
        p_patch: patch,
        p_source: 'chat',
      });
      if (error !== null) fail('update_profile', error.message);
    },

    async addPain(userId, part): Promise<number> {
      const { data, error } = await userDb
        .from('user_pains')
        .insert({ user_id: userId, body_part: part, severity: 2, source: 'chat', confirmed: false })
        .select('id')
        .single();
      if (error !== null || data === null) fail('add_pain', error?.message);
      return Number((data as { id: unknown }).id);
    },

    async setPainsRecovering(ids, since): Promise<void> {
      const { error } = await userDb
        .from('user_pains')
        .update({ note: 'recovering', since })
        .in('id', [...ids]);
      if (error !== null) fail('end_pain', error.message);
    },

    async resumePains(ids): Promise<void> {
      const { error } = await userDb.from('user_pains').update({ note: null }).in('id', [...ids]);
      if (error !== null) fail('resume_pain', error.message);
    },

    async removePains(ids): Promise<void> {
      const { error } = await userDb.from('user_pains').delete().in('id', [...ids]);
      if (error !== null) fail('remove_pain', error.message);
    },

    async portions(sources: readonly FoodSource[]): Promise<FoodPortion[]> {
      const foodKeys = sources.filter((s) => s.table === 'foods').map((s) => s.key);
      const recipeKeys = sources.filter((s) => s.table === 'recipes').map((s) => s.key);
      const [foods, recipes] = await Promise.all([
        foodKeys.length === 0 ? { data: [], error: null } : serviceDb
          .from('foods')
          .select(
            'id, source_key, dish_name, urdu_name, portion_unit, calories, protein_g, sugar_flag',
          )
          .eq('is_active', true)
          .in('source_key', foodKeys),
        recipeKeys.length === 0 ? { data: [], error: null } : serviceDb
          .from('recipes')
          .select(
            'id, source_key, recipe_name, urdu_name, serving_label, calories_per_serving, protein_g, sugar_flag',
          )
          .eq('is_active', true)
          .in('source_key', recipeKeys),
      ]);
      if (foods.error !== null) fail('read_foods', foods.error.message);
      if (recipes.error !== null) fail('read_recipes', recipes.error.message);
      const out: FoodPortion[] = [];
      for (const r of (foods.data ?? []) as Record<string, unknown>[]) {
        if (r.calories === null || r.calories === undefined) continue;
        out.push({
          table: 'foods',
          id: Number(r.id),
          key: String(r.source_key),
          name: String(r.dish_name),
          urduName: r.urdu_name ? String(r.urdu_name) : null,
          portion: String(r.portion_unit ?? ''),
          kcal: Number(r.calories),
          proteinG: num(r.protein_g),
          sugarFlag: flag(r.sugar_flag),
        });
      }
      for (const r of (recipes.data ?? []) as Record<string, unknown>[]) {
        if (r.calories_per_serving === null || r.calories_per_serving === undefined) continue;
        out.push({
          table: 'recipes',
          id: Number(r.id),
          key: String(r.source_key),
          name: String(r.recipe_name),
          urduName: r.urdu_name ? String(r.urdu_name) : null,
          portion: String(r.serving_label ?? '1 serving'),
          kcal: Number(r.calories_per_serving),
          proteinG: num(r.protein_g),
          sugarFlag: flag(r.sugar_flag),
        });
      }
      return out;
    },

    async exercise(sourceKey: string): Promise<{ id: number; met: number } | null> {
      const { data, error } = await serviceDb
        .from('exercises')
        .select('id, met_value')
        .eq('source_key', sourceKey)
        .limit(1);
      if (error !== null) fail('read_exercise', error.message);
      const row = (data ?? [])[0] as { id: unknown; met_value: unknown } | undefined;
      if (row === undefined || row.met_value === null) return null;
      return { id: Number(row.id), met: Number(row.met_value) };
    },

    async reserveAi(userId, cap): Promise<boolean> {
      const { data, error } = await serviceDb.rpc('reserve_ai_call', {
        p_user_id: userId,
        p_feature: 'chat',
        p_cap: cap,
      });
      if (error !== null) fail('reserve_ai_call', error.message);
      return data === true;
    },

    async refundAi(userId): Promise<void> {
      await serviceDb.rpc('refund_ai_call', { p_user_id: userId, p_feature: 'chat' });
    },

    async gardenSummary(): Promise<string> {
      const { data, error } = await userDb
        .from('garden_state')
        .select('goal_type, plant_type, current_stage');
      if (error !== null) fail('read_garden_state', error.message);
      const rows = (data ?? []) as {
        goal_type: string;
        plant_type: string;
        current_stage: number;
      }[];
      if (rows.length === 0) return 'no logs yet';
      const best = rows.reduce((a, b) => (b.current_stage > a.current_stage ? b : a));
      return `${best.goal_type}: ${best.current_stage}/3 days into their current ${best.plant_type}`;
    },
  };
}
