import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react"
import type { Session } from "@supabase/supabase-js"
import { getSession, onAuthStateChange } from "../lib/api/auth"
import { secondStepPending } from "../lib/api/mfa"

interface AuthContextValue {
  /** Null until the initial session check resolves; see `loading`. */
  session: Session | null
  /** True only during the very first session resolution on app boot. */
  loading: boolean
  /** True after a password-reset link signed the user in: the app must ask
   * for a new password before anything else, or the reset never happens. */
  recoveringPassword: boolean
  finishPasswordRecovery: () => void
  /** For a signed-in session: "unknown" until checked, "needed" when two-step
   * login is on but not yet passed, "clear" otherwise. No data loads until
   * "clear" (the database would hide it anyway: migration 0020). */
  secondStep: "unknown" | "needed" | "clear"
  recheckSecondStep: () => void
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined)

/**
 * Resolves the persisted Supabase session once on boot (from `localStorage`
 * — see `lib/supabase.ts`'s `persistSession: true`) and then stays in sync
 * via `onAuthStateChange` for the lifetime of the app: every screen that
 * calls `useAuth()` re-renders automatically on sign-in/sign-out/token
 * refresh, with no manual event wiring per screen.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(true)
  const [recoveringPassword, setRecoveringPassword] = useState(false)
  const [secondStep, setSecondStep] = useState<"unknown" | "needed" | "clear">("unknown")
  const [secondStepCheck, setSecondStepCheck] = useState(0)

  // Re-evaluated when the signed-in user or the token's assurance level
  // changes (sign-in, or the token refresh after the code is verified), or a
  // screen asks for a recheck. An ordinary hourly token refresh changes
  // neither, so it must not send the app back to the loading screen and
  // reload every screen's data (audit 2 F2).
  const userId = session?.user?.id ?? null
  const aal = session ? assuranceLevel(session.access_token) : null
  const checkedUser = useRef<string | null>(null)
  useEffect(() => {
    let active = true
    if (!userId) {
      checkedUser.current = null
      setSecondStep("clear")
      return
    }
    // Keep the last answer while the same user is rechecked; only a new user
    // starts from "unknown".
    if (checkedUser.current !== userId) setSecondStep("unknown")
    checkedUser.current = userId
    secondStepPending()
      .then((pending) => active && setSecondStep(pending ? "needed" : "clear"))
      // If the check itself fails, let the app load: the database still
      // refuses data to a session that has not passed the second step.
      .catch(() => active && setSecondStep("clear"))
    return () => {
      active = false
    }
  }, [userId, aal, secondStepCheck])

  useEffect(() => {
    let active = true

    getSession()
      .then((s) => {
        if (active) {
          setSession(s)
          setLoading(false)
        }
      })
      .catch(() => {
        if (active) setLoading(false)
      })

    const unsubscribe = onAuthStateChange((s, event) => {
      if (!active) return
      setSession(s)
      if (event === "PASSWORD_RECOVERY") setRecoveringPassword(true)
      if (event === "SIGNED_OUT") setRecoveringPassword(false)
    })

    return () => {
      active = false
      unsubscribe()
    }
  }, [])

  return (
    <AuthContext.Provider
      value={{
        session,
        loading,
        recoveringPassword,
        finishPasswordRecovery: () => setRecoveringPassword(false),
        secondStep,
        recheckSecondStep: () => setSecondStepCheck((n) => n + 1),
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

/** The `aal` claim of an access token ("aal1" or "aal2"), or null when the
 * token cannot be read. Only used to notice a change; never trusted. */
export function assuranceLevel(token: string | undefined): string | null {
  try {
    const part = token?.split(".")[1]
    if (!part) return null
    const json = atob(part.replace(/-/g, "+").replace(/_/g, "/"))
    const aal = (JSON.parse(json) as { aal?: unknown }).aal
    return typeof aal === "string" ? aal : null
  } catch {
    return null
  }
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error("useAuth must be used within an AuthProvider")
  return ctx
}
