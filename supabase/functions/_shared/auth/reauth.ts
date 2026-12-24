/**
 * "Did this person type their password a moment ago?" — the gate in front of
 * actions that cannot be undone or that hand over all of someone's data
 * (account delete, data export). A stolen but still-valid session token is
 * not enough: `auth.users.last_sign_in_at` only moves on a real sign-in,
 * never on a token refresh.
 */

export const REAUTH_WINDOW_MS = 10 * 60 * 1000;

export function signedInRecently(lastSignInAt: string | null | undefined, now: Date): boolean {
  if (!lastSignInAt) return false;
  const t = Date.parse(lastSignInAt);
  return Number.isFinite(t) && now.getTime() - t <= REAUTH_WINDOW_MS && t <= now.getTime() + 60_000;
}
