import { supabase } from "../supabase"
import { normalizeError } from "../errors"
import { todayLocalDate } from "../date"
import { withTimeout, QUERY_TIMEOUT_MS } from "../timeout"
import type { FoodLogRow, WorkoutLogRow, WeightLogRow } from "../database.types"

/**
 * Direct PostgREST access (§6.1) for every logging table — RLS
 * ("Users manage own X logs", 0004_logs.sql) already scopes every row to
 * `user_id IN (SELECT id FROM users WHERE auth_id = auth.uid())`, so these
 * calls only ever need `user_id`, never `auth_id`.
 *
 * A DB trigger recomputes `garden_state` synchronously on every insert/
 * delete here (migration 0005) — nothing in this file touches the garden;
 * `api/garden.ts` just re-reads it after a successful write.
 *
 * Every call here is wrapped in `withTimeout` — a stalled connection would
 * otherwise leave the caller's `await` (and whatever UI is waiting on it,
 * like a disabled Save button) hanging forever with no error to show. See
 * lib/timeout.ts's doc comment for how this was found.
 */

// --- Idempotent writes (A5) ------------------------------------------------
// Every log gets its client_uuid and date once, when the user taps, and keeps
// them through retries and offline replay. A timed-out request may still have
// been saved; replaying it with the same client_uuid then hits the UNIQUE
// constraint, which here means "already saved", never a second row. The date
// is the day the user logged it, not the day the queue replays.

export interface LogIdentity {
  clientUuid: string
  logDate: string
}

/** Fixes a log's identity at the moment the user acts. Keeps any already set. */
export function stampLog<T extends object>(entry: T): T & LogIdentity {
  const given = entry as Partial<LogIdentity>
  return {
    ...entry,
    clientUuid: given.clientUuid ?? crypto.randomUUID(),
    logDate: given.logDate ?? todayLocalDate(),
  }
}

/** The insert collided with a row that has the same client_uuid: it was saved before. */
export function isAlreadySaved(error: { code?: string; message?: string } | null): boolean {
  return error?.code === "23505" && /client_uuid/.test(error.message ?? "")
}

async function existingRow<T>(table: string, clientUuid: string): Promise<T> {
  const { data, error } = await withTimeout(
    supabase.from(table).select("*").eq("client_uuid", clientUuid).single(),
    QUERY_TIMEOUT_MS,
    "Could not confirm that entry — please check your connection and try again.",
  )
  if (error) throw normalizeError(error)
  return data as T
}

// --- Food -------------------------------------------------------------

export interface FoodLogWithFood extends FoodLogRow {
  foods: {
    dish_name: string
    urdu_name: string | null
    portion_unit: string
  } | null
}

export async function listFoodLogsForDate(
  userId: string,
  date: string,
): Promise<FoodLogWithFood[]> {
  // Embedded resource (PostgREST's FK-based join, §6.1) -- one round trip
  // instead of N+1 lookups to show the real dish name in "today's log"
  // rather than a bare food_id.
  const { data, error } = await withTimeout(
    supabase
      .from("food_logs")
      .select("*, foods ( dish_name, urdu_name, portion_unit )")
      .eq("user_id", userId)
      .eq("log_date", date)
      .order("created_at", { ascending: true }),
    QUERY_TIMEOUT_MS,
    "Could not load your food log — please check your connection and try again.",
  )
  if (error) throw normalizeError(error)
  return (data ?? []) as unknown as FoodLogWithFood[]
}

export async function addFoodLog(
  userId: string,
  entry: {
    foodId?: number
    /** Set when the meal was logged from a plan (0025); never with foodId. */
    recipeId?: number
    mealSlot: FoodLogRow["meal_slot"]
    quantity: number
    caloriesSnapshot: number
    proteinGSnapshot?: number | null
    sugarFlagSnapshot?: "Y" | "N" | null
    logDate?: string
    clientUuid?: string
  },
): Promise<FoodLogRow> {
  const clientUuid = entry.clientUuid ?? crypto.randomUUID()
  const { data, error } = await withTimeout(
    supabase
      .from("food_logs")
      .insert({
        user_id: userId,
        food_id: entry.foodId ?? null,
        recipe_id: entry.recipeId ?? null,
        client_uuid: clientUuid,
        log_date: entry.logDate ?? todayLocalDate(),
        meal_slot: entry.mealSlot,
        quantity: entry.quantity,
        calories_snapshot: entry.caloriesSnapshot,
        protein_g_snapshot: entry.proteinGSnapshot ?? null,
        sugar_flag_snapshot: entry.sugarFlagSnapshot ?? null,
        source: "manual",
      })
      .select("*")
      .single(),
    QUERY_TIMEOUT_MS,
    "Could not save that food entry — please check your connection and try again.",
  )
  if (isAlreadySaved(error)) return existingRow<FoodLogRow>("food_logs", clientUuid)
  if (error) throw normalizeError(error)
  return data as FoodLogRow
}

export async function deleteFoodLog(logId: number): Promise<void> {
  const { error } = await withTimeout(
    supabase.from("food_logs").delete().eq("id", logId),
    QUERY_TIMEOUT_MS,
    "Could not delete that food entry — please check your connection and try again.",
  )
  if (error) throw normalizeError(error)
}

// --- Workout ------------------------------------------------------------

export interface WorkoutLogWithExercise extends WorkoutLogRow {
  exercises: {
    exercise_name: string
    urdu_name: string | null
    category: string | null
  } | null
}

export async function listWorkoutLogsForDate(
  userId: string,
  date: string,
): Promise<WorkoutLogWithExercise[]> {
  const { data, error } = await withTimeout(
    supabase
      .from("workout_logs")
      .select("*, exercises ( exercise_name, urdu_name, category )")
      .eq("user_id", userId)
      .eq("log_date", date)
      .order("created_at", { ascending: true }),
    QUERY_TIMEOUT_MS,
    "Could not load your workout log — please check your connection and try again.",
  )
  if (error) throw normalizeError(error)
  return (data ?? []) as unknown as WorkoutLogWithExercise[]
}

export async function addWorkoutLog(
  userId: string,
  entry: {
    exerciseId?: number
    durationMin: number
    caloriesBurned: number
    logDate?: string
    clientUuid?: string
  },
): Promise<WorkoutLogRow> {
  const clientUuid = entry.clientUuid ?? crypto.randomUUID()
  const { data, error } = await withTimeout(
    supabase
      .from("workout_logs")
      .insert({
        user_id: userId,
        exercise_id: entry.exerciseId ?? null,
        client_uuid: clientUuid,
        log_date: entry.logDate ?? todayLocalDate(),
        duration_min: entry.durationMin,
        calories_burned: entry.caloriesBurned,
        source: "manual",
      })
      .select("*")
      .single(),
    QUERY_TIMEOUT_MS,
    "Could not save that workout — please check your connection and try again.",
  )
  if (isAlreadySaved(error)) return existingRow<WorkoutLogRow>("workout_logs", clientUuid)
  if (error) throw normalizeError(error)
  return data as WorkoutLogRow
}

export async function deleteWorkoutLog(logId: number): Promise<void> {
  const { error } = await withTimeout(
    supabase.from("workout_logs").delete().eq("id", logId),
    QUERY_TIMEOUT_MS,
    "Could not delete that workout — please check your connection and try again.",
  )
  if (error) throw normalizeError(error)
}

// --- Water ----------------------------------------------------------------
// One row per "+1 glass" tap (no natural single aggregate row to upsert --
// water_logs has no UNIQUE(user_id, log_date), unlike weight_logs). "-1"
// removes the most recently logged glass for today, giving the UI's tap
// counter a natural undo without ever going negative server-side.

export async function getTodayWaterGlasses(
  userId: string,
  date: string,
): Promise<number> {
  const { data, error } = await withTimeout(
    supabase
      .from("water_logs")
      .select("glasses_logged")
      .eq("user_id", userId)
      .eq("log_date", date),
    QUERY_TIMEOUT_MS,
    "Could not load your water log — please check your connection and try again.",
  )
  if (error) throw normalizeError(error)
  return (data ?? []).reduce(
    (sum, row) => sum + (row as { glasses_logged: number }).glasses_logged,
    0,
  )
}

export async function addWaterGlass(
  userId: string,
  date?: string,
  clientUuid?: string,
): Promise<void> {
  const { error } = await withTimeout(
    supabase.from("water_logs").insert({
      user_id: userId,
      client_uuid: clientUuid ?? crypto.randomUUID(),
      log_date: date ?? todayLocalDate(),
      glasses_logged: 1,
    }),
    QUERY_TIMEOUT_MS,
    "Could not save that glass of water — please check your connection and try again.",
  )
  if (isAlreadySaved(error)) return
  if (error) throw normalizeError(error)
}

export async function removeLastWaterGlass(
  userId: string,
  date?: string,
): Promise<void> {
  const logDate = date ?? todayLocalDate()
  const { data, error } = await withTimeout(
    supabase
      .from("water_logs")
      .select("id")
      .eq("user_id", userId)
      .eq("log_date", logDate)
      .order("created_at", { ascending: false })
      .limit(1),
    QUERY_TIMEOUT_MS,
    "Could not update your water log — please check your connection and try again.",
  )
  if (error) throw normalizeError(error)
  const last = (data ?? [])[0] as { id: number } | undefined
  if (!last) return // nothing to remove -- silently a no-op, matching the UI's disabled-at-zero button
  const { error: deleteError } = await withTimeout(
    supabase.from("water_logs").delete().eq("id", last.id),
    QUERY_TIMEOUT_MS,
    "Could not update your water log — please check your connection and try again.",
  )
  if (deleteError) throw normalizeError(deleteError)
}

/** Daily glasses for the last `days` days (device-local dates), oldest first — for the weekly chart. */
export async function getWaterHistory(
  userId: string,
  dates: string[],
): Promise<Record<string, number>> {
  const { data, error } = await withTimeout(
    supabase
      .from("water_logs")
      .select("log_date, glasses_logged")
      .eq("user_id", userId)
      .in("log_date", dates),
    QUERY_TIMEOUT_MS,
    "Could not load your water history — please check your connection and try again.",
  )
  if (error) throw normalizeError(error)
  const totals: Record<string, number> = {}
  for (const row of (data ?? []) as {
    log_date: string
    glasses_logged: number
  }[]) {
    totals[row.log_date] = (totals[row.log_date] ?? 0) + row.glasses_logged
  }
  return totals
}

// --- Weight -----------------------------------------------------------------
// UNIQUE(user_id, log_date) (0004_logs.sql) makes this a true upsert: logging
// again the same day overwrites, matching WeightScreen's "today's weight"
// single-value semantics exactly.

export async function upsertWeightLog(
  userId: string,
  weightKg: number,
  date?: string,
): Promise<WeightLogRow> {
  const { data, error } = await withTimeout(
    supabase
      .from("weight_logs")
      .upsert(
        {
          user_id: userId,
          log_date: date ?? todayLocalDate(),
          weight_kg: weightKg,
          source: "manual",
        },
        { onConflict: "user_id,log_date" },
      )
      .select("*")
      .single(),
    QUERY_TIMEOUT_MS,
    "Could not save your weight — please check your connection and try again.",
  )
  if (error) throw normalizeError(error)
  return data as WeightLogRow
}

export async function listWeightHistory(
  userId: string,
  limit = 28,
): Promise<WeightLogRow[]> {
  const { data, error } = await withTimeout(
    supabase
      .from("weight_logs")
      .select("*")
      .eq("user_id", userId)
      .order("log_date", { ascending: false })
      .limit(limit),
    QUERY_TIMEOUT_MS,
    "Could not load your weight history — please check your connection and try again.",
  )
  if (error) throw normalizeError(error)
  return ((data ?? []) as WeightLogRow[]).reverse() // oldest first, for chart rendering
}

// --- Today's aggregate (HomeScreen) ----------------------------------------

export async function getTodayCalories(
  userId: string,
  date: string,
): Promise<number> {
  const { data, error } = await withTimeout(
    supabase
      .from("food_logs")
      .select("calories_snapshot")
      .eq("user_id", userId)
      .eq("log_date", date),
    QUERY_TIMEOUT_MS,
    "Could not load today's calories — please check your connection and try again.",
  )
  if (error) throw normalizeError(error)
  return (data ?? []).reduce(
    (sum, row) =>
      sum + (row as { calories_snapshot: number }).calories_snapshot,
    0,
  )
}

export async function getTodayWorkoutMinutes(
  userId: string,
  date: string,
): Promise<number> {
  const { data, error } = await withTimeout(
    supabase
      .from("workout_logs")
      .select("duration_min")
      .eq("user_id", userId)
      .eq("log_date", date),
    QUERY_TIMEOUT_MS,
    "Could not load today's workout minutes — please check your connection and try again.",
  )
  if (error) throw normalizeError(error)
  return (data ?? []).reduce(
    (sum, row) => sum + (row as { duration_min: number }).duration_min,
    0,
  )
}
