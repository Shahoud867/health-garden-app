import { supabase } from "../supabase"
import { AppError, normalizeError } from "../errors"

/**
 * Two-step login with an authenticator app (TOTP). Required for the admin who
 * approves payments (the server checks the session is aal2), and available to
 * every user who wants their health data better protected.
 */

export async function twoStepStatus(): Promise<{ enabled: boolean; factorId: string | null }> {
  const { data, error } = await supabase.auth.mfa.listFactors()
  if (error) throw normalizeError(error)
  const verified = (data?.totp ?? []).find((f) => f.status === "verified")
  return { enabled: Boolean(verified), factorId: verified?.id ?? null }
}

export async function startTwoStepSetup(): Promise<{ factorId: string; qrCode: string; secret: string }> {
  // An abandoned earlier attempt leaves an unverified factor that blocks a
  // new one with the same name; remove it first.
  const { data: factors, error: listError } = await supabase.auth.mfa.listFactors()
  if (listError) throw normalizeError(listError)
  for (const f of factors?.all ?? []) {
    if (f.factor_type === "totp" && f.status === "unverified") {
      const { error } = await supabase.auth.mfa.unenroll({ factorId: f.id })
      if (error) throw normalizeError(error)
    }
  }
  const { data, error } = await supabase.auth.mfa.enroll({
    factorType: "totp",
    friendlyName: "Health Garden",
  })
  if (error || !data) throw normalizeError(error)
  return { factorId: data.id, qrCode: data.totp.qr_code, secret: data.totp.secret }
}

export async function confirmTwoStepSetup(factorId: string, rawCode: string): Promise<void> {
  const code = rawCode.replace(/\s+/g, "")
  if (!/^\d{6}$/.test(code)) {
    throw new AppError("invalid_payload", "Enter the 6-digit code from your authenticator app.")
  }
  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code })
  if (error) throw normalizeError(error)
}

export async function turnOffTwoStep(factorId: string): Promise<void> {
  const { error } = await supabase.auth.mfa.unenroll({ factorId })
  if (error) throw normalizeError(error)
}

/** True when this account has two-step login on but this session has not
 * passed it yet (the database hides all data until it does: migration 0020). */
export async function secondStepPending(): Promise<boolean> {
  const { data, error } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel()
  if (error) throw normalizeError(error)
  return data?.currentLevel === "aal1" && data?.nextLevel === "aal2"
}

/** Completes sign-in with the code from the authenticator app. */
export async function verifySignInCode(rawCode: string): Promise<void> {
  const { factorId } = await twoStepStatus()
  if (!factorId) throw new AppError("invalid_payload", "Two-step login is not set up on this account.")
  await confirmTwoStepSetup(factorId, rawCode)
}
