import { describe, expect, it } from "vitest"
import { authRedirect, pathForScreen, screenForPath } from "../../src/lib/router"
import type { Screen } from "../../src/types"

const ALL_SCREENS: Screen[] = [
  "landing",
  "pricing",
  "login",
  "signup",
  "forgot-password",
  "email-verify",
  "onboarding",
  "home",
  "food",
  "workout",
  "water",
  "weight",
  "garden",
  "garden-history",
  "ai-coach",
  "ai-plan",
  "premium",
  "profile",
  "privacy",
  "terms",
  "about",
]

describe("lib/router", () => {
  it("gives every screen a path", () => {
    for (const screen of ALL_SCREENS) {
      expect(typeof pathForScreen(screen)).toBe("string")
      expect(pathForScreen(screen).startsWith("/")).toBe(true)
    }
  })

  it('round-trips every screen except home (which shares "/" with landing by design)', () => {
    for (const screen of ALL_SCREENS) {
      if (screen === "home") continue
      expect(screenForPath(pathForScreen(screen))).toBe(screen)
    }
  })

  it('resolves "/" to landing, not home -- auth state promotes it from there, same as the pre-router default', () => {
    expect(screenForPath("/")).toBe("landing")
    expect(pathForScreen("home")).toBe("/")
  })

  it("falls back to landing for an unknown path instead of throwing or returning undefined", () => {
    expect(screenForPath("/this-was-never-a-real-route")).toBe("landing")
  })
})

// Audit 2 F6: the redirect decision, for every screen change (browser Back
// after sign-out included), not only when auth state changes.
describe("authRedirect", () => {
  const out = { signedIn: false, profileLoaded: false, onboardingComplete: false }
  const done = { signedIn: true, profileLoaded: true, onboardingComplete: true }

  it("sends a signed-out visitor on an app screen to the landing page", () => {
    expect(authRedirect("profile", out)).toBe("landing")
    expect(authRedirect("home", out)).toBe("landing")
  })

  it("leaves a signed-in user whose profile is still loading where they are", () => {
    expect(authRedirect("food", { ...out, signedIn: true })).toBeNull()
  })

  it("sends a signed-in user off the sign-in pages", () => {
    expect(authRedirect("landing", done)).toBe("home")
    expect(authRedirect("login", { ...done, onboardingComplete: false })).toBe("onboarding")
  })

  it("leaves other screens alone", () => {
    expect(authRedirect("landing", out)).toBeNull()
    expect(authRedirect("privacy", out)).toBeNull()
    expect(authRedirect("profile", done)).toBeNull()
  })
})
