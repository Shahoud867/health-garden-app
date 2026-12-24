import type { User } from "@supabase/supabase-js"
import { invokeFunction } from "./client"
import { supabase } from "../supabase"
import { AppError, normalizeError } from "../errors"

/**
 * Signs in again with the password just typed. The server refuses export and
 * delete unless the user signed in with their password in the last 10
 * minutes, so an unlocked phone or a stolen session alone is not enough to
 * take or erase someone's health data.
 */
async function reauthenticate(password: string): Promise<void> {
  const { data, error: userError } = await supabase.auth.getUser()
  const email = data?.user?.email
  if (userError || !email) {
    throw userError ? normalizeError(userError) : new AppError("unauthenticated", "Please sign in again.")
  }
  const { error } = await supabase.auth.signInWithPassword({ email, password })
  if (error) throw normalizeError(error)
}

/** True when the account can sign in with a password. Google-only accounts
 * confirm export and delete by signing in with Google again instead. */
export function hasPassword(user: User | null | undefined): boolean {
  const providers = user?.app_metadata?.providers
  if (Array.isArray(providers)) return providers.includes("email")
  return user?.app_metadata?.provider === "email"
}

const PENDING_KEY = "hg-pending-reauth"
const PENDING_MAX_AGE_MS = 10 * 60 * 1000
export type SensitiveAction = "export" | "delete"

/** Remembers which action was waiting while the browser leaves for Google. */
export function rememberPendingAction(action: SensitiveAction): void {
  sessionStorage.setItem(PENDING_KEY, JSON.stringify({ action, at: Date.now() }))
}

/** Returns (once) the action waiting for a Google re-sign-in, if still fresh. */
export function takePendingAction(now = Date.now()): SensitiveAction | null {
  const raw = sessionStorage.getItem(PENDING_KEY)
  sessionStorage.removeItem(PENDING_KEY)
  if (!raw) return null
  try {
    const { action, at } = JSON.parse(raw) as { action?: unknown; at?: unknown }
    if ((action === "export" || action === "delete") && typeof at === "number" && now - at < PENDING_MAX_AGE_MS) {
      return action
    }
  } catch {
    // a corrupted entry is simply ignored
  }
  return null
}

/**
 * `GET /functions/v1/account-export` (§6.2, §7.9 right-to-access).
 * `password` is null for Google-only accounts that have just signed in with
 * Google again; the server still checks the sign-in is fresh either way.
 */
export async function exportAccountData(password: string | null): Promise<{
  exportedAt: string
  data: Record<string, unknown[]>
}> {
  if (password !== null) await reauthenticate(password)
  return invokeFunction("account-export", undefined, { method: "GET" })
}

/**
 * `POST /functions/v1/account-delete` (§6.2, §7.9 right-to-erasure) — cascades
 * through every owned row.
 */
export async function deleteAccount(password: string | null): Promise<void> {
  if (password !== null) await reauthenticate(password)
  await invokeFunction<{ deleted: true }>("account-delete", { confirm: true })
}
