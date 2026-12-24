import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { act, cleanup, renderHook, waitFor } from "@testing-library/react"
import type { ReactNode } from "react"

type Listener = (session: unknown, event: string) => void

const auth = vi.hoisted(() => ({
  listener: null as Listener | null,
}))

vi.mock("../../src/lib/api/auth", () => ({
  getSession: vi.fn(() => Promise.resolve(null)),
  onAuthStateChange: vi.fn((cb: Listener) => {
    auth.listener = cb
    return () => {}
  }),
}))

const mfa = vi.hoisted(() => ({ secondStepPending: vi.fn(() => Promise.resolve(false)) }))
vi.mock("../../src/lib/api/mfa", () => mfa)

// An unsigned test token carrying only the claim the hook reads.
function token(aal: string): string {
  const body = btoa(JSON.stringify({ aal })).replace(/=+$/, "")
  return `x.${body}.y`
}

describe("hooks/useAuth password recovery", () => {
  beforeEach(() => {
    auth.listener = null
  })
  afterEach(() => cleanup())

  it("flags recovery when the reset link signs the user in, so a new password is asked for", async () => {
    const { AuthProvider, useAuth } = await import("../../src/hooks/useAuth")
    const wrapper = ({ children }: { children: ReactNode }) => (
      <AuthProvider>{children}</AuthProvider>
    )
    const { result } = renderHook(() => useAuth(), { wrapper })
    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(result.current.recoveringPassword).toBe(false)

    act(() => auth.listener!({ user: { id: "u1" } }, "PASSWORD_RECOVERY"))
    expect(result.current.recoveringPassword).toBe(true)

    act(() => result.current.finishPasswordRecovery())
    expect(result.current.recoveringPassword).toBe(false)
  })

  it("an ordinary sign-in does not ask for a new password", async () => {
    const { AuthProvider, useAuth } = await import("../../src/hooks/useAuth")
    const wrapper = ({ children }: { children: ReactNode }) => (
      <AuthProvider>{children}</AuthProvider>
    )
    const { result } = renderHook(() => useAuth(), { wrapper })
    await waitFor(() => expect(result.current.loading).toBe(false))
    act(() => auth.listener!({ user: { id: "u1" } }, "SIGNED_IN"))
    expect(result.current.recoveringPassword).toBe(false)
  })
})

// Audit 2 F2: the hourly token refresh hands over a new session object for the
// same user. It must not reset the second-step answer (which shows the loading
// screen and reloads all data).
describe("hooks/useAuth token refresh", () => {
  afterEach(() => cleanup())

  it("a refresh for the same user keeps the answer and does not recheck", async () => {
    const { AuthProvider, useAuth } = await import("../../src/hooks/useAuth")
    const wrapper = ({ children }: { children: ReactNode }) => (
      <AuthProvider>{children}</AuthProvider>
    )
    const { result } = renderHook(() => useAuth(), { wrapper })
    await waitFor(() => expect(result.current.loading).toBe(false))
    act(() => auth.listener!({ user: { id: "u1" }, access_token: token("aal1") }, "SIGNED_IN"))
    await waitFor(() => expect(result.current.secondStep).toBe("clear"))
    const checks = mfa.secondStepPending.mock.calls.length

    act(() => auth.listener!({ user: { id: "u1" }, access_token: token("aal1") }, "TOKEN_REFRESHED"))
    expect(result.current.secondStep).toBe("clear")
    expect(mfa.secondStepPending.mock.calls.length).toBe(checks)
  })

  it("a new assurance level is checked again without a loading flash", async () => {
    const { AuthProvider, useAuth } = await import("../../src/hooks/useAuth")
    const wrapper = ({ children }: { children: ReactNode }) => (
      <AuthProvider>{children}</AuthProvider>
    )
    const { result } = renderHook(() => useAuth(), { wrapper })
    await waitFor(() => expect(result.current.loading).toBe(false))
    mfa.secondStepPending.mockResolvedValueOnce(true)
    act(() => auth.listener!({ user: { id: "u1" }, access_token: token("aal1") }, "SIGNED_IN"))
    await waitFor(() => expect(result.current.secondStep).toBe("needed"))
    const checks = mfa.secondStepPending.mock.calls.length

    act(() => auth.listener!({ user: { id: "u1" }, access_token: token("aal2") }, "TOKEN_REFRESHED"))
    expect(result.current.secondStep).toBe("needed")
    await waitFor(() => expect(result.current.secondStep).toBe("clear"))
    expect(mfa.secondStepPending.mock.calls.length).toBe(checks + 1)
  })

  it("reads the assurance level from a token and tolerates junk", async () => {
    const { assuranceLevel } = await import("../../src/hooks/useAuth")
    expect(assuranceLevel(token("aal2"))).toBe("aal2")
    expect(assuranceLevel("not-a-token")).toBeNull()
    expect(assuranceLevel(undefined)).toBeNull()
  })
})
