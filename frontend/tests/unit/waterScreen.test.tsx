import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import type { AppState } from "../../src/types"

// Invented user; no real data.
const mocks = vi.hoisted(() => ({
  removeLastWaterGlass: vi.fn(),
  getWaterHistory: vi.fn(),
  logOneGlass: vi.fn(),
  showToast: vi.fn(),
}))
vi.mock("../../src/lib/api/logs", () => ({
  removeLastWaterGlass: mocks.removeLastWaterGlass,
  getWaterHistory: mocks.getWaterHistory,
}))
vi.mock("../../src/lib/waterGlass", () => ({ logOneGlass: mocks.logOneGlass }))
vi.mock("../../src/lib/analytics", () => ({ track: vi.fn() }))
vi.mock("../../src/hooks/useToast", () => ({ useToast: () => ({ showToast: mocks.showToast }) }))

import WaterScreen from "../../src/screens/WaterScreen"

function renderWater(syncStatus: AppState["syncStatus"]) {
  const state = {
    syncStatus,
    today: { waterGlasses: 3 },
    user: { waterTarget: 8 },
  } as unknown as AppState
  render(
    <WaterScreen
      navigate={vi.fn()}
      currentScreen="water"
      lang="en"
      setLang={() => {}}
      isPremium={false}
      syncStatus={syncStatus}
      state={state}
      setState={vi.fn()}
      userId="user-test-1"
      refetch={vi.fn(async () => {})}
    />,
  )
}

beforeEach(() => {
  for (const m of Object.values(mocks)) m.mockReset()
  mocks.getWaterHistory.mockResolvedValue({})
  mocks.removeLastWaterGlass.mockResolvedValue(undefined)
})
afterEach(cleanup)

// Audit 2 F8: while glasses wait to sync, the newest glass on screen is a
// queued one; removing would delete an older, real glass on the server.
describe("water screen remove", () => {
  it("does not remove a server glass while glasses are waiting to sync", async () => {
    renderWater("pending")
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Remove one glass" }))
    })
    expect(mocks.removeLastWaterGlass).not.toHaveBeenCalled()
    expect(mocks.showToast).toHaveBeenCalledWith(expect.stringMatching(/sync first/), "info")
  })

  it("removes the last glass when everything is synced", async () => {
    renderWater("synced")
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Remove one glass" }))
    })
    expect(mocks.removeLastWaterGlass).toHaveBeenCalledWith("user-test-1")
  })
})
