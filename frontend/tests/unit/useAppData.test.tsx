import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { act, cleanup, renderHook, waitFor } from "@testing-library/react"
import type { Session } from "@supabase/supabase-js"

const m = vi.hoisted(() => ({
  getProfile: vi.fn(),
  getTodayCalories: vi.fn(),
  getTodayWorkoutMinutes: vi.fn(),
  getTodayWaterGlasses: vi.fn(),
  listWeightHistory: vi.fn(),
  listFoodLogsForDate: vi.fn(),
  listWorkoutLogsForDate: vi.fn(),
  getGardenState: vi.fn(),
  getTodayAiChatUsage: vi.fn(),
}))

vi.mock("../../src/lib/api/profile", () => ({ getProfile: m.getProfile }))
vi.mock("../../src/lib/api/logs", () => ({
  getTodayCalories: m.getTodayCalories,
  getTodayWorkoutMinutes: m.getTodayWorkoutMinutes,
  getTodayWaterGlasses: m.getTodayWaterGlasses,
  listWeightHistory: m.listWeightHistory,
  listFoodLogsForDate: m.listFoodLogsForDate,
  listWorkoutLogsForDate: m.listWorkoutLogsForDate,
}))
vi.mock("../../src/lib/api/garden", () => ({ getGardenState: m.getGardenState }))
vi.mock("../../src/lib/api/ai", () => ({
  getTodayAiChatUsage: m.getTodayAiChatUsage,
  AI_CHAT_DAILY_CAP_DEFAULT: 10,
  AI_PLAN_REGENERATION_CAP_DEFAULT: 3,
}))

const session = (id: string, token = "t1") =>
  ({ user: { id }, access_token: token }) as unknown as Session

// An invented user, not a real person.
const profile = (id: string) => ({
  id,
  full_name: `Test ${id}`,
  goal: "maintain",
  is_premium: false,
  daily_calorie_target: 2000,
  daily_protein_target_g: 60,
  daily_water_target_glasses: 8,
  weight_kg: 70,
})

function allSucceed() {
  m.getTodayCalories.mockResolvedValue(900)
  m.getTodayWorkoutMinutes.mockResolvedValue(20)
  m.getTodayWaterGlasses.mockResolvedValue(5)
  m.listWeightHistory.mockResolvedValue([])
  m.listFoodLogsForDate.mockResolvedValue([])
  m.listWorkoutLogsForDate.mockResolvedValue([])
  m.getGardenState.mockResolvedValue([])
  m.getTodayAiChatUsage.mockResolvedValue(0)
}

describe("hooks/useAppData", () => {
  beforeEach(() => {
    vi.resetAllMocks()
    allSucceed()
  })
  afterEach(() => cleanup())

  it("one failing piece no longer hides the rest (A16)", async () => {
    m.getProfile.mockResolvedValue(profile("p1"))
    m.getTodayAiChatUsage.mockRejectedValue(new Error("403"))
    const { useAppData } = await import("../../src/hooks/useAppData")
    const { result } = renderHook(() => useAppData(session("a1")))
    await waitFor(() => expect(result.current.state.isLoggedIn).toBe(true))
    expect(result.current.state.today.caloriesLogged).toBe(900)
    expect(result.current.state.today.waterGlasses).toBe(5)
    expect(result.current.loadError).toMatch(/Some of your data could not load/)
  })

  it("signing out forgets the previous user's data", async () => {
    m.getProfile.mockResolvedValue(profile("p1"))
    const { useAppData } = await import("../../src/hooks/useAppData")
    const { result, rerender } = renderHook(({ s }) => useAppData(s), {
      initialProps: { s: session("a1") as Session | null },
    })
    await waitFor(() => expect(result.current.state.today.caloriesLogged).toBe(900))
    rerender({ s: null })
    await waitFor(() => expect(result.current.state.isLoggedIn).toBe(false))
    expect(result.current.state.today.caloriesLogged).toBe(0)
    expect(result.current.state.user.name).toBe("")
    expect(result.current.profile).toBeNull()
  })

  it("a load that finishes after sign-out cannot sign the user back in", async () => {
    let release: (v: unknown) => void = () => {}
    m.getProfile.mockReturnValue(new Promise((r) => (release = r)))
    const { useAppData } = await import("../../src/hooks/useAppData")
    const { result, rerender } = renderHook(({ s }) => useAppData(s), {
      initialProps: { s: session("a1") as Session | null },
    })
    rerender({ s: null })
    await waitFor(() => expect(result.current.loading).toBe(false))
    await act(async () => {
      release(profile("p1"))
      await new Promise((r) => setTimeout(r, 20))
    })
    expect(result.current.state.isLoggedIn).toBe(false)
    expect(result.current.state.today.caloriesLogged).toBe(0)
  })

  it("a token refresh for the same user does not reload everything", async () => {
    m.getProfile.mockResolvedValue(profile("p1"))
    const { useAppData } = await import("../../src/hooks/useAppData")
    const { result, rerender } = renderHook(({ s }) => useAppData(s), {
      initialProps: { s: session("a1", "t1") },
    })
    await waitFor(() => expect(result.current.state.isLoggedIn).toBe(true))
    expect(m.getProfile).toHaveBeenCalledTimes(1)
    rerender({ s: session("a1", "t2") })
    await new Promise((r) => setTimeout(r, 20))
    expect(m.getProfile).toHaveBeenCalledTimes(1)
  })
})
