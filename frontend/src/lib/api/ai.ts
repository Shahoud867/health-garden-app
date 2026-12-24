import { supabase } from "../supabase"
import { normalizeError } from "../errors"
import { invokeFunction } from "./client"
import { todayLocalDate } from "../date"
import { withTimeout, QUERY_TIMEOUT_MS } from "../timeout"
import type { PlanType } from "../database.types"
import type { BodyPart, PlanResponse, PlanSlot } from "../planTypes"
import type { CoachResponse, CoachUndo } from "../coachTypes"

/**
 * Both caps live in `app_config`, which is unreadable by any client — RLS
 * enabled with zero policies, deliberately (migration 0009: "app_config:
 * deliberately zero policies... RLS-default-deny"). These mirror the Edge
 * Functions' own fallback defaults (`configNumber(..., 15)` / `(..., 2)`)
 * for a best-effort progress display only; the real limit is still enforced
 * server-side on every call regardless of what this shows, and a call that
 * hits the true cap surfaces `daily_cap_reached` from `sendCoachMessage`/
 * `planRequest` either way.
 */
export const AI_CHAT_DAILY_CAP_DEFAULT = 15
export const AI_PLAN_REGENERATION_CAP_DEFAULT = 2

export async function getTodayAiChatUsage(userId: string): Promise<number> {
  const { data, error } = await withTimeout(
    supabase
      .from("daily_ai_usage")
      .select("message_count")
      .eq("user_id", userId)
      .eq("usage_date", todayLocalDate())
      .maybeSingle(),
    QUERY_TIMEOUT_MS,
    "Could not load your AI chat usage — please check your connection and try again.",
  )
  if (error) throw normalizeError(error)
  return (data as { message_count: number } | null)?.message_count ?? 0
}

/** `/functions/v1/ai-chat`: one coach turn. See coachTypes.ts. */
export async function sendCoachMessage(
  message: string,
): Promise<CoachResponse> {
  return invokeFunction<CoachResponse>("ai-chat", { message })
}

/** Reverses what one coach message changed (its `undo`). */
export async function undoCoachChange(undo: CoachUndo): Promise<CoachResponse> {
  return invokeFunction<CoachResponse>("ai-chat", { undo })
}

// Matches supabase/functions/_shared/validation/schema.ts's regenerationReasonSchema
// exactly -- diet-plan-only, six fixed chips, never free text (ADR-0027).
export type RegenerationReason = "too_repetitive" | "too_expensive" | "no_time_to_cook" | "want_more_protein" | "too_much_dairy" | "make_it_lighter"

export type PlanAction = { action: "view", haveAtHome?: string[] } | {
  action: "generate"
  haveAtHome?: string[]
} | {
  action: "regenerate"
  reason?: RegenerationReason
  haveAtHome?: string[]
} | {
  action: "swap" | "lock" | "unlock"
  day: number
  slot: PlanSlot
  expectedVersion: number
} | {
  action: "adapt"
  day: number
  doneSlots: PlanSlot[]
  eatenKcal: number
  expectedVersion: number
} | { action: "this_hurts", bodyPart: BodyPart, expectedVersion: number }

/**
 * `/functions/v1/ai-plan-generate`: the server's engines build, check and
 * edit the plan from real dishes and exercises; the AI only writes a short
 * note. The body is snake_case, matching the function's zod schema.
 */
export async function planRequest(
  planType: PlanType,
  a: PlanAction,
): Promise<PlanResponse> {
  const body: Record<string, unknown> = {
    plan_type: planType,
    action: a.action,
  }
  if ("haveAtHome" in a && a.haveAtHome && a.haveAtHome.length > 0) {
    body.have_at_home = a.haveAtHome
  }
  if (a.action === "regenerate" && a.reason) body.regenerate_reason = a.reason
  if ("day" in a) body.day = a.day
  if ("slot" in a) body.slot = a.slot
  if (a.action === "adapt") {
    body.done_slots = a.doneSlots
    body.eaten_kcal = a.eatenKcal
  }
  if (a.action === "this_hurts") body.body_part = a.bodyPart
  if ("expectedVersion" in a) body.expected_version = a.expectedVersion
  return invokeFunction<PlanResponse>("ai-plan-generate", body)
}

/**
 * Whether the user has agreed to send their messages and profile details to
 * the AI provider (migration 0019). The AI functions refuse without it.
 */
export async function hasAiConsent(): Promise<boolean> {
  const { data, error } = await withTimeout(
    supabase.from("users").select("ai_consent_at").maybeSingle(),
    QUERY_TIMEOUT_MS,
    "Could not load your settings — please check your connection and try again.",
  )
  if (error) throw normalizeError(error)
  return Boolean(
    (data as { ai_consent_at: string | null } | null)?.ai_consent_at,
  )
}

/** Gives (or withdraws) AI consent; the server records its own clock time. */
export async function setAiConsent(given: boolean): Promise<void> {
  const { error } = await withTimeout(
    supabase.rpc("set_my_consent", { p_kind: "ai", p_given: given }),
    QUERY_TIMEOUT_MS,
    "Could not save your choice — please check your connection and try again.",
  )
  if (error) throw normalizeError(error)
}
