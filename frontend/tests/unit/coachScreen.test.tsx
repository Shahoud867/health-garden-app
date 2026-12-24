import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { useState } from "react"
import type { AppState } from "../../src/types"
import type { CoachResponse } from "../../src/lib/coachTypes"
import { mealSlotForHour } from "../../src/lib/coachTypes"

// Invented user and replies; no real data.
const mocks = vi.hoisted(() => ({
  sendCoachMessage: vi.fn(),
  undoCoachChange: vi.fn(),
  planRequest: vi.fn(),
  addFoodLog: vi.fn(),
  addWaterGlass: vi.fn(),
  addWorkoutLog: vi.fn(),
  upsertWeightLog: vi.fn(),
  showToast: vi.fn(),
}))
vi.mock("../../src/lib/api/ai", () => ({
  sendCoachMessage: mocks.sendCoachMessage,
  undoCoachChange: mocks.undoCoachChange,
  planRequest: mocks.planRequest,
}))
vi.mock("../../src/lib/api/logs", () => ({
  addFoodLog: mocks.addFoodLog,
  addWaterGlass: mocks.addWaterGlass,
  addWorkoutLog: mocks.addWorkoutLog,
  upsertWeightLog: mocks.upsertWeightLog,
  // The real helper's behaviour: a fixed id and date, kept if already set.
  stampLog: <T extends object>(e: T) => ({ clientUuid: "test-uuid", logDate: "2026-01-01", ...e }),
}))
vi.mock("../../src/hooks/useToast", () => ({ useToast: () => ({ showToast: mocks.showToast }) }))

import AICoachScreen from "../../src/screens/AICoachScreen"

const base: CoachResponse = {
  reply: "",
  lang: "en",
  action: null,
  safety: null,
  emergency: false,
  applied: false,
  undo: null,
  offers: [],
  swap_slot: null,
  log: null,
  ai_used: false,
}

const navigate = vi.fn()

function Harness() {
  const [state, setStateRaw] = useState({
    aiChat: { messages: [], usedToday: 0, dailyCap: 15, enabled: true },
  } as unknown as AppState)
  const setState = (p: Partial<AppState>) => setStateRaw((s) => ({ ...s, ...p }))
  return (
    <AICoachScreen
      navigate={navigate}
      currentScreen="ai-coach"
      lang="en"
      setLang={() => {}}
      isPremium
      syncStatus="synced"
      state={state}
      setState={setState}
      userId="user-test-1"
    />
  )
}

async function say(text: string) {
  fireEvent.change(screen.getByLabelText("Message"), { target: { value: text } })
  await act(async () => {
    fireEvent.click(screen.getByLabelText("Send"))
  })
}

beforeEach(() => {
  for (const m of Object.values(mocks)) m.mockReset()
  navigate.mockReset()
})
afterEach(cleanup)

describe("coach screen", () => {
  it("shows the food found and logs it only after Log is tapped", async () => {
    mocks.sendCoachMessage.mockResolvedValue({
      ...base,
      reply: "I found: 2 x Chapati. Tap Log to save it.",
      action: "log_food",
      log: {
        kind: "food",
        missing: [],
        items: [
          { food_id: 11, recipe_id: null, name: "Chapati (phulka)", portion: "1 chapati (42 g)", qty: 2, kcal: 204, protein_g: 6.6, sugar_flag: "N" },
          { food_id: null, recipe_id: 21, name: "Chicken biryani", portion: "1 plate", qty: 1, kcal: 777, protein_g: 35, sugar_flag: "N" },
        ],
      },
    } satisfies CoachResponse)
    mocks.addFoodLog.mockResolvedValue({})
    render(<Harness />)
    await say("I ate 2 roti and biryani")

    expect(await screen.findByText("981 kcal")).toBeTruthy()
    expect(mocks.addFoodLog).not.toHaveBeenCalled()

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Log" }))
    })
    expect(mocks.addFoodLog).toHaveBeenCalledTimes(2)
    expect(mocks.addFoodLog.mock.calls[0]).toEqual([
      "user-test-1",
      expect.objectContaining({ foodId: 11, recipeId: undefined, quantity: 2, caloriesSnapshot: 204 }),
    ])
    expect(mocks.addFoodLog.mock.calls[1]![1]).toEqual(
      expect.objectContaining({ foodId: undefined, recipeId: 21, quantity: 1, caloriesSnapshot: 777 }),
    )
    // Logged once: the button is spent.
    expect((screen.getByRole("button", { name: "Done" }) as HTMLButtonElement).disabled).toBe(true)
  })

  // Audit M3: item 1 saved, item 2 failed; the retry must send item 1 with
  // the same id (so the server sees it was saved) and not as a new log.
  it("a retry after a part-failed log reuses each item's id", async () => {
    mocks.sendCoachMessage.mockResolvedValue({
      ...base,
      reply: "I found: 2 x Chapati and Chicken biryani. Tap Log to save it.",
      action: "log_food",
      log: {
        kind: "food",
        missing: [],
        items: [
          { food_id: 11, recipe_id: null, name: "Chapati (phulka)", portion: "1 chapati (42 g)", qty: 2, kcal: 204, protein_g: 6.6, sugar_flag: "N" },
          { food_id: null, recipe_id: 21, name: "Chicken biryani", portion: "1 plate", qty: 1, kcal: 777, protein_g: 35, sugar_flag: "N" },
        ],
      },
    } satisfies CoachResponse)
    mocks.addFoodLog
      .mockResolvedValueOnce({})
      .mockRejectedValueOnce(new Error("server said no"))
      .mockResolvedValue({})
    render(<Harness />)
    await say("I ate 2 roti and biryani")
    await screen.findByText("981 kcal")

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Log" }))
    })
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Log" }))
    })
    const ids = mocks.addFoodLog.mock.calls.map((c) => (c[1] as { clientUuid: string }).clientUuid)
    expect(ids).toHaveLength(4)
    expect(ids[2]).toBe(ids[0])
    expect(ids[3]).toBe(ids[1])
    expect(ids[0]).not.toBe(ids[1])
  })

  // Audit 2 F1: a later card at the same list position (after Clear, or once
  // the history is trimmed) must get new ids, or the server treats it as the
  // earlier log and nothing new is saved.
  it("a new card at a reused position gets new ids", async () => {
    // Each reply is a fresh object, as a parsed network response is.
    mocks.sendCoachMessage.mockImplementation(async () => ({
      ...base,
      reply: "1 glass of water. Tap Log to save it.",
      action: "log_water",
      log: { kind: "water", glasses: 1 },
    }))
    mocks.addWaterGlass.mockResolvedValue({})
    render(<Harness />)
    await say("1 glass water")
    await act(async () => {
      fireEvent.click(await screen.findByRole("button", { name: "Log" }))
    })
    fireEvent.click(screen.getByRole("button", { name: "Clear" }))
    await say("1 glass water")
    await act(async () => {
      fireEvent.click(await screen.findByRole("button", { name: "Log" }))
    })
    const ids = mocks.addWaterGlass.mock.calls.map((c) => c[2] as string)
    expect(ids).toHaveLength(2)
    expect(ids[1]).not.toBe(ids[0])
  })

  it("opens the emergency help panel on an emergency reply", async () => {
    mocks.sendCoachMessage.mockResolvedValue({
      ...base,
      reply: "This could be serious. Call 1122 (Rescue) or 115 (Edhi) now.",
      safety: "emergency",
      emergency: true,
    })
    render(<Harness />)
    await say("seene mein dard")
    expect(await screen.findByRole("alertdialog")).toBeTruthy()
  })

  it("undo sends the change back and is spent after use", async () => {
    mocks.sendCoachMessage.mockResolvedValue({
      ...base,
      reply: "Saved: you do not eat onion.",
      action: "add_dislike",
      applied: true,
      undo: { profile: { disliked_food_tags: null } },
      offers: ["update_meal_plan"],
    })
    mocks.undoCoachChange.mockResolvedValue({ ...base, reply: "Undone.", action: "undo" })
    render(<Harness />)
    await say("i dont eat onions")
    await act(async () => {
      fireEvent.click(await screen.findByRole("button", { name: "Undo" }))
    })
    expect(mocks.undoCoachChange).toHaveBeenCalledWith({ profile: { disliked_food_tags: null } })
    expect(await screen.findByText("Undone.")).toBeTruthy()
    expect((screen.getByRole("button", { name: "Undo" }) as HTMLButtonElement).disabled).toBe(true)
  })

  it("the plan button rebuilds that plan, then opens it", async () => {
    mocks.sendCoachMessage.mockResolvedValue({
      ...base,
      reply: "Saved.",
      offers: ["update_workout_plan"],
    })
    mocks.planRequest.mockResolvedValue({ plan: null, problem: null, regenerations_left: 1 })
    render(<Harness />)
    await say("back pain")
    await act(async () => {
      fireEvent.click(await screen.findByRole("button", { name: "Update workout plan" }))
    })
    expect(mocks.planRequest).toHaveBeenCalledWith("workout", { action: "regenerate" })
    expect(navigate).toHaveBeenCalledWith("ai-plan")
  })

  it("Clear empties the conversation", async () => {
    mocks.sendCoachMessage.mockResolvedValue({ ...base, reply: "Hello there." })
    render(<Harness />)
    await say("hi")
    expect(await screen.findByText("Hello there.")).toBeTruthy()
    fireEvent.click(screen.getByRole("button", { name: "Clear" }))
    await waitFor(() => expect(screen.queryByText("Hello there.")).toBeNull())
  })

  it("a failed send is rolled back, not left looking answered", async () => {
    mocks.sendCoachMessage.mockRejectedValue(new Error("offline"))
    render(<Harness />)
    await say("how is my week going")
    expect(screen.queryByText("how is my week going")).toBeNull()
    expect(mocks.showToast).toHaveBeenCalledWith("offline", "error")
  })
})

describe("mealSlotForHour", () => {
  it("files a chat meal under the meal of the hour", () => {
    expect(mealSlotForHour(8)).toBe("breakfast")
    expect(mealSlotForHour(13)).toBe("lunch")
    expect(mealSlotForHour(17)).toBe("snack")
    expect(mealSlotForHour(21)).toBe("dinner")
    expect(mealSlotForHour(2)).toBe("snack")
  })
})
