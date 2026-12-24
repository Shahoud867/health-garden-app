import { supabase } from "../supabase"
import { normalizeError } from "../errors"
import { withTimeout, QUERY_TIMEOUT_MS } from "../timeout"
import type { ExerciseRow, FoodRow } from "../database.types"

/**
 * `foods`/`exercises` are public reference data — RLS grants read access to
 * everyone, auth or not (0002_reference_tables.sql), so these calls need no
 * user context at all.
 */

/**
 * Makes typed text safe to put inside a PostgREST `or=(...)` filter.
 * Commas, brackets, dots and quotes are filter syntax there, and `%`, `_`
 * and `*` are wildcards, so a search like "chai, doodh" or "(karahi)"
 * would otherwise change the filter instead of being searched for.
 */
export function searchTerm(query: string): string {
  return query
    .replace(/[,()."'\\%_*:]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 60)
}

export async function searchFoods(
  query: string,
  limit = 20,
): Promise<FoodRow[]> {
  const term = searchTerm(query)
  if (term.length === 0) return []
  const pattern = `%${term}%`
  const { data, error } = await withTimeout(
    supabase
      .from("foods")
      .select("*")
      .eq("is_active", true)
      .or(
        `dish_name.ilike.${pattern},urdu_name.ilike.${pattern},aliases.ilike.${pattern}`,
      )
      .order("dish_name", { ascending: true })
      .limit(limit),
    QUERY_TIMEOUT_MS,
    "Could not search foods — please check your connection and try again.",
  )
  if (error) throw normalizeError(error)
  return (data ?? []) as FoodRow[]
}

export async function listUsualFoods(limit = 6): Promise<FoodRow[]> {
  // The user's own most-logged foods of the last 60 days, then common
  // staples for someone new (migration 0027, my_usual_foods).
  const { data, error } = await withTimeout(
    supabase.rpc("my_usual_foods", { p_limit: limit }),
    QUERY_TIMEOUT_MS,
    "Could not load foods — please check your connection and try again.",
  )
  if (error) throw normalizeError(error)
  return (data ?? []) as FoodRow[]
}

export async function searchExercises(
  query: string,
  limit = 20,
): Promise<ExerciseRow[]> {
  const term = searchTerm(query)
  const q = supabase
    .from("exercises")
    .select("*")
    .eq("is_active", true)
    .order("exercise_name", { ascending: true })
    .limit(limit)
  const { data, error } = await withTimeout(
    term.length > 0
      ? q.or(`exercise_name.ilike.%${term}%,urdu_name.ilike.%${term}%`)
      : q,
    QUERY_TIMEOUT_MS,
    "Could not search exercises — please check your connection and try again.",
  )
  if (error) throw normalizeError(error)
  return (data ?? []) as ExerciseRow[]
}
