import { afterEach, describe, expect, it, vi } from "vitest"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import MealPlanView, { todayIndex } from "../../src/components/plan/MealPlanView"
import WorkoutPlanView, { doseText } from "../../src/components/plan/WorkoutPlanView"
import { logSlotFor, type MealPlan, type PlannedExercise, type WorkoutPlan } from "../../src/lib/planTypes"

// Invented plan data; no real user.
const item = (id: number, name: string, kcal: number) => ({
  source: "recipe" as const,
  id,
  name,
  urduName: null,
  qty: 1,
  portion: "1 plate",
  grams: 300,
  kcal,
  proteinG: 20,
  carbsG: 50,
  fatG: 10,
  costPkr: 150,
  cookMinutes: 30,
  role: "main",
})

const mealPlan: MealPlan = {
  version: 2,
  kind: "diet",
  seed: "s",
  target: { kcal: 1800, proteinG: 70 },
  notices: [],
  note: null,
  days: Array.from({ length: 7 }, (_, day) => ({
    day,
    kcal: 1790,
    proteinG: 72,
    costPkr: 600,
    unknownCostItems: 1,
    meals: [
      { slot: "breakfast" as const, kcal: 500, items: [item(1, "Anda paratha", 500)] },
      { slot: "lunch" as const, kcal: 700, items: [item(2, "Daal chawal", 700)], locked: day === 0 },
      { slot: "dinner" as const, kcal: 590, items: [item(3, "Chicken karahi", 590)] },
    ],
  })),
}

const ex = (key: string, over: Partial<PlannedExercise> = {}): PlannedExercise => ({
  id: 1,
  key,
  name: key,
  urduName: null,
  sets: 3,
  reps: 10,
  seconds: null,
  minutes: null,
  restSeconds: 60,
  totalMinutes: 5,
  kcal: 20,
  easier: "Wall squat",
  harder: null,
  cue: null,
  ...over,
})

const workoutPlan: WorkoutPlan = {
  version: 2,
  kind: "workout",
  seed: "s",
  level: "beginner",
  restDays: [1, 3, 5, 6],
  progression: [{ week: 2, change: "Add one set" }],
  notices: [],
  note: null,
  sessions: [
    {
      day: 0,
      focus: "full body",
      totalMinutes: 30,
      kcal: 120,
      warmUp: [ex("March in place", { sets: null, reps: null, minutes: 5 })],
      main: [ex("Chair squat")],
      coolDown: [ex("Hamstring stretch", { sets: 1, reps: null, seconds: 30 })],
    },
  ],
}

afterEach(cleanup)

describe("plan helpers", () => {
  it("maps Ramadan slots onto meals the food log can store", () => {
    expect(logSlotFor("sehri")).toBe("breakfast")
    expect(logSlotFor("iftar")).toBe("dinner")
    expect(logSlotFor("snack")).toBe("snack")
  })

  it("counts plan days from Monday", () => {
    expect(todayIndex(new Date("2026-12-21T10:00:00"))).toBe(0) // Monday
    expect(todayIndex(new Date("2026-12-27T10:00:00"))).toBe(6) // Sunday
  })

  it("writes a dose the way a person reads it", () => {
    expect(doseText(ex("a"), "en")).toBe("3 × 10 · rest 60s")
    expect(doseText(ex("b", { sets: null, reps: null, minutes: 5 }), "en")).toBe("5 min")
    expect(doseText(ex("c", { sets: 1, reps: null, seconds: 30 }), "en")).toBe("1 × 30s")
  })
})

describe("MealPlanView", () => {
  it("shows the day against its target and wires Log, Swap and Keep", () => {
    const onLog = vi.fn()
    const onSwap = vi.fn()
    const onLock = vi.fn()
    render(
      <MealPlanView
        plan={mealPlan}
        shopping={[{ name: "Onion", grams: 1500, dishes: 6, haveAtHome: true }]}
        lang="en"
        busy={null}
        onLog={onLog}
        onSwap={onSwap}
        onLock={onLock}
        onAdapt={vi.fn()}
      />,
    )
    fireEvent.click(screen.getByRole("tab", { name: "Wed" }))
    expect(screen.getByText("1790 / 1800 kcal")).toBeTruthy()
    expect(screen.getByText(/\+1 unpriced/)).toBeTruthy()
    fireEvent.click(screen.getAllByRole("button", { name: "Log" })[1]!)
    expect(onLog).toHaveBeenCalledWith(mealPlan.days[2]!.meals[1])
    fireEvent.click(screen.getAllByRole("button", { name: "Swap" })[0]!)
    expect(onSwap).toHaveBeenCalledWith(2, "breakfast")
    fireEvent.click(screen.getAllByRole("button", { name: "Keep" })[2]!)
    expect(onLock).toHaveBeenCalledWith(2, "dinner", true)
    fireEvent.click(screen.getByRole("button", { name: /Shopping list/ }))
    expect(screen.getByText("Onion (at home)")).toBeTruthy()
    expect(screen.getByText("1.5 kg")).toBeTruthy()
  })

  it("does not offer Swap on a kept meal", () => {
    render(
      <MealPlanView
        plan={mealPlan}
        shopping={null}
        lang="en"
        busy={null}
        onLog={vi.fn()}
        onSwap={vi.fn()}
        onLock={vi.fn()}
        onAdapt={vi.fn()}
      />,
    )
    fireEvent.click(screen.getByRole("tab", { name: "Mon" }))
    const swap = screen.getAllByRole("button", { name: "Swap" })[1] as HTMLButtonElement
    expect(swap.disabled).toBe(true)
    expect(screen.getByRole("button", { name: "Unlock" })).toBeTruthy()
  })

  it("re-plans the rest of a day from what was eaten", () => {
    const onAdapt = vi.fn()
    render(
      <MealPlanView
        plan={mealPlan}
        shopping={null}
        lang="en"
        busy={null}
        onLog={vi.fn()}
        onSwap={vi.fn()}
        onLock={vi.fn()}
        onAdapt={onAdapt}
      />,
    )
    fireEvent.click(screen.getByRole("tab", { name: "Tue" }))
    fireEvent.click(screen.getByRole("button", { name: /Ate something else/ }))
    fireEvent.click(screen.getByLabelText("Breakfast"))
    fireEvent.change(screen.getByLabelText(/Calories eaten/), { target: { value: "820" } })
    fireEvent.click(screen.getByRole("button", { name: "Re-plan" }))
    expect(onAdapt).toHaveBeenCalledWith(1, ["breakfast"], 820)
  })
})

describe("WorkoutPlanView", () => {
  it("shows the full session: warm-up, main, cool-down, rest days and progression", () => {
    render(<WorkoutPlanView plan={workoutPlan} lang="en" busy={null} onHurts={vi.fn()} />)
    expect(screen.getByText("Warm-up")).toBeTruthy()
    expect(screen.getByText("Cool-down")).toBeTruthy()
    expect(screen.getAllByText(/Easier: Wall squat/)).toHaveLength(3)
    expect(screen.getByText(/Rest days/).textContent).toContain("Tue, Thu, Sat, Sun")
    expect(screen.getByText(/Week 2/)).toBeTruthy()
  })

  it('"This hurts" with a warning sign gives only emergency help, never a swap', () => {
    const onHurts = vi.fn()
    render(<WorkoutPlanView plan={workoutPlan} lang="en" busy={null} onHurts={onHurts} />)
    fireEvent.click(screen.getAllByRole("button", { name: "This hurts" })[1]!)
    expect(screen.getByText("Chest pain or pressure")).toBeTruthy()
    fireEvent.click(screen.getByRole("button", { name: "Yes" }))
    const dialog = screen.getByRole("alertdialog")
    expect(dialog.textContent).toContain("Get medical help now")
    expect(dialog.querySelector('a[href="tel:1122"]')).toBeTruthy()
    expect(dialog.querySelector('a[href="tel:115"]')).toBeTruthy()
    expect(onHurts).not.toHaveBeenCalled()
  })

  it('"This hurts" without warning signs asks where, then swaps', () => {
    const onHurts = vi.fn()
    render(<WorkoutPlanView plan={workoutPlan} lang="en" busy={null} onHurts={onHurts} />)
    fireEvent.click(screen.getAllByRole("button", { name: "This hurts" })[1]!)
    fireEvent.click(screen.getByRole("button", { name: "No" }))
    fireEvent.click(screen.getByRole("button", { name: "Knee" }))
    expect(onHurts).toHaveBeenCalledWith("knee")
  })
})
