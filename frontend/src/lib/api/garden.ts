import { supabase } from "../supabase"
import { normalizeError } from "../errors"
import { withTimeout, QUERY_TIMEOUT_MS } from "../timeout"
import type { GardenStateRow, PermanentGardenRow } from "../database.types"

/**
 * SELECT-only (ADR-0024) — `garden_state`/`permanent_garden` are never
 * written by the client. Every log insert/delete recomputes them
 * server-side via a trigger (migration 0005); these calls just re-read the
 * result afterward.
 */

export async function getGardenState(
  userId: string,
): Promise<GardenStateRow[]> {
  const { data, error } = await withTimeout(
    supabase.from("garden_state").select("*").eq("user_id", userId),
    QUERY_TIMEOUT_MS,
    "Could not load your garden — please check your connection and try again.",
  )
  if (error) throw normalizeError(error)
  return (data ?? []) as GardenStateRow[]
}

export async function getPermanentGarden(
  userId: string,
): Promise<PermanentGardenRow[]> {
  const { data, error } = await withTimeout(
    supabase
      .from("permanent_garden")
      .select("*")
      .eq("user_id", userId)
      .order("completed_on", { ascending: true }),
    QUERY_TIMEOUT_MS,
    "Could not load your garden — please check your connection and try again.",
  )
  if (error) throw normalizeError(error)
  return (data ?? []) as PermanentGardenRow[]
}

export type StreakDayStatus = "active" | "rest" | "missed" | "open"

export interface Streak {
  /** Active days in the current streak (rest days keep it but do not add). */
  current: number
  restDays: number
  todayLogged: boolean
  /** The last 7 days, oldest first, ending today. */
  week: { date: string; status: StreakDayStatus }[]
}

/**
 * The true streak, computed by the database from the user's own logs
 * (migration 0027, docs/garden-rules.md): any log makes a day active, one
 * missed day between active days is a rest day (at most one a week), and
 * today does not break it until it is over.
 */
export async function getMyStreak(): Promise<Streak> {
  const { data, error } = await withTimeout(
    supabase.rpc("my_streak"),
    QUERY_TIMEOUT_MS,
    "Could not load your streak — please check your connection and try again.",
  )
  if (error) throw normalizeError(error)
  const row = (data ?? {}) as {
    current?: number
    rest_days?: number
    today_logged?: boolean
    week?: { date: string; status: StreakDayStatus }[]
  }
  return {
    current: row.current ?? 0,
    restDays: row.rest_days ?? 0,
    todayLogged: row.today_logged === true,
    week: row.week ?? [],
  }
}
