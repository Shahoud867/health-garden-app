import { supabase } from "../supabase"
import { normalizeError } from "../errors"
import { withTimeout, QUERY_TIMEOUT_MS } from "../timeout"
import type {
  ProfileFactRow,
  ProfileField,
  UserPainRow,
  UserProfileUpdate,
  UserRow,
} from "../database.types"
import type { TargetExplanation } from "../targets"

/**
 * Direct PostgREST access (§6.1) — no Edge Function needed. RLS (0003_users.sql)
 * already scopes every query to `auth.uid() = auth_id`; the explicit
 * `.eq('auth_id', authId)` below is belt-and-suspenders clarity, not what
 * makes this safe.
 */

export async function getProfile(authId: string): Promise<UserRow | null> {
  const { data, error } = await withTimeout(
    supabase.from("users").select("*").eq("auth_id", authId).maybeSingle(),
    QUERY_TIMEOUT_MS,
    "Could not load your profile — please check your connection and try again.",
  )

  if (error) throw normalizeError(error)
  return data as UserRow | null
}

/**
 * Saves profile fields through update_my_profile() (0024), which records
 * where each value came from and recomputes the targets. It runs as the
 * signed-in user, so RLS and column grants still apply; `authId` is kept for
 * callers but the server only ever touches the caller's own row.
 */
export async function updateProfile(
  _authId: string,
  patch: UserProfileUpdate,
  source: ProfileSource = "profile",
): Promise<UserRow> {
  const { data, error } = await withTimeout(
    supabase.rpc("update_my_profile", { p_patch: patch, p_source: source }),
    QUERY_TIMEOUT_MS,
    "Could not save your profile — please check your connection and try again.",
  )

  if (error) throw normalizeError(error)
  const rows = (data ?? []) as UserRow[]
  if (!rows[0]) throw new Error("Could not save your profile — please try again.")
  return rows[0]
}

export type ProfileSource = "onboarding" | "profile" | "chat"

/** The input compute_targets() needs, as onboarding collects it. */
export interface TargetInput {
  age: number | null
  sex: string | null
  heightCm: number | null
  weightKg: number | null
  activityLevel: string | null
  goal: string | null
  conditions: string | null
  pregnancyStatus: string | null
}

/**
 * Asks the database how it would set targets for these answers, so the
 * onboarding preview shows exactly the numbers that will be saved.
 */
export async function previewTargets(input: TargetInput): Promise<TargetExplanation> {
  const { data, error } = await withTimeout(
    supabase.rpc("compute_targets", {
      p_age: input.age,
      p_sex: input.sex,
      p_height_cm: input.heightCm,
      p_weight_kg: input.weightKg,
      p_activity: input.activityLevel,
      p_goal: input.goal,
      p_conditions: input.conditions,
      p_pregnancy: input.pregnancyStatus,
    }),
    QUERY_TIMEOUT_MS,
    "Could not work out your targets — please check your connection and try again.",
  )
  if (error) throw normalizeError(error)
  return data as TargetExplanation
}

/** Where each profile fact came from, for "What I know about you". */
export async function listProfileFacts(): Promise<ProfileFactRow[]> {
  const { data, error } = await withTimeout(
    supabase.from("profile_facts").select("*"),
    QUERY_TIMEOUT_MS,
    "Could not load your details — please check your connection and try again.",
  )
  if (error) throw normalizeError(error)
  return (data ?? []) as ProfileFactRow[]
}

export async function confirmProfileFact(field: ProfileField): Promise<void> {
  const { error } = await supabase.rpc("confirm_my_profile_fact", { p_field: field })
  if (error) throw normalizeError(error)
}

export async function listPains(): Promise<UserPainRow[]> {
  const { data, error } = await withTimeout(
    supabase.from("user_pains").select("*").order("created_at", { ascending: true }),
    QUERY_TIMEOUT_MS,
    "Could not load your details — please check your connection and try again.",
  )
  if (error) throw normalizeError(error)
  return (data ?? []) as UserPainRow[]
}

export async function addPain(
  userId: string,
  pain: Pick<UserPainRow, "body_part" | "severity"> & Partial<Pick<UserPainRow, "since" | "note">>,
): Promise<void> {
  const { error } = await supabase.from("user_pains").insert({ user_id: userId, source: "profile", ...pain })
  if (error) throw normalizeError(error)
}

export async function removePain(id: number): Promise<void> {
  const { error } = await supabase.from("user_pains").delete().eq("id", id)
  if (error) throw normalizeError(error)
}

/**
 * Records the user's agreement (given on the first onboarding screen) that
 * Health Garden may store the health details they enter. Called before any
 * of those details are saved; the server records its own clock time.
 */
export async function recordHealthDataConsent(): Promise<void> {
  const { error } = await supabase.rpc("set_my_consent", {
    p_kind: "health_data",
    p_given: true,
  })
  if (error) throw normalizeError(error)
}

export interface ReminderSetting {
  enabled: boolean
  /** "HH:MM", Karachi time, between 07:00 and 22:00. */
  time: string
}

/** The user's daily reminder: on or off, and the time they picked. */
export async function getMyReminder(userId: string): Promise<ReminderSetting> {
  const { data, error } = await withTimeout(
    supabase.from("users").select("reminder_enabled, reminder_time").eq("id", userId).single(),
    QUERY_TIMEOUT_MS,
    "Could not load your reminder — please check your connection and try again.",
  )
  if (error) throw normalizeError(error)
  const row = data as { reminder_enabled?: boolean; reminder_time?: string } | null
  return {
    enabled: row?.reminder_enabled === true,
    time: (row?.reminder_time ?? "20:00").slice(0, 5),
  }
}

/** Saves the reminder (migration 0027's set_my_reminder checks the time range). */
export async function setMyReminder(enabled: boolean, time?: string): Promise<ReminderSetting> {
  const { data, error } = await withTimeout(
    supabase.rpc("set_my_reminder", { p_enabled: enabled, p_time: time ?? null }),
    QUERY_TIMEOUT_MS,
    "Could not save your reminder — please check your connection and try again.",
  )
  if (error) throw normalizeError(error)
  const row = (data ?? {}) as { enabled?: boolean; time?: string }
  return { enabled: row.enabled === true, time: row.time ?? time ?? "20:00" }
}
