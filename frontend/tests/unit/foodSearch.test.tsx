import { afterEach, describe, expect, it, vi } from "vitest"
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import type { AppState } from "../../src/types"

const m = vi.hoisted(() => ({
  searchFoods: vi.fn(),
  listUsualFoods: vi.fn(),
  showToast: vi.fn(),
}))
vi.mock("../../src/lib/api/reference", () => ({
  searchFoods: m.searchFoods,
  listUsualFoods: m.listUsualFoods,
}))
vi.mock("../../src/hooks/useToast", () => ({ useToast: () => ({ showToast: m.showToast }) }))

import FoodScreen from "../../src/screens/FoodScreen"

const food = (id: number, name: string) => ({
  id,
  dish_name: name,
  urdu_name: null,
  calories: 100,
  protein_g: 3,
  portion_unit: "bowl",
  sugar_flag: "N",
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe("FoodScreen search (A25)", () => {
  it("a slow answer for older text never replaces the answer for the newer text", async () => {
    vi.useFakeTimers()
    m.listUsualFoods.mockResolvedValue([])
    const answers: Record<string, (rows: unknown[]) => void> = {}
    m.searchFoods.mockImplementation(
      (q: string) => new Promise((resolve) => (answers[q] = resolve)),
    )
    const state = { syncStatus: "synced", today: { foodEntries: [] } } as unknown as AppState
    render(
      <FoodScreen
        navigate={() => {}}
        currentScreen="food"
        lang="en"
        setLang={() => {}}
        isPremium={false}
        syncStatus="synced"
        state={state}
        setState={() => {}}
        userId="user-test-1"
        refetch={async () => {}}
      />,
    )
    const box = screen.getAllByRole("textbox")[0]
    fireEvent.change(box, { target: { value: "dal" } })
    await act(async () => void vi.advanceTimersByTime(350))
    fireEvent.change(box, { target: { value: "daal" } })
    await act(async () => void vi.advanceTimersByTime(350))

    // The newer answer arrives first, then the older one, late.
    await act(async () => answers["daal"]([food(2, "Daal tarka")]))
    await act(async () => answers["dal"]([food(1, "Dalia")]))

    expect(screen.queryByText("Daal tarka")).not.toBeNull()
    expect(screen.queryByText("Dalia")).toBeNull()
  })
})
