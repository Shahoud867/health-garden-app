/**
 * The plan shapes ai-plan-generate returns. They mirror
 * supabase/functions/_shared/plan/types.ts (version 2), which is the source
 * of truth: the server's engines build and check every plan, and the app
 * only shows and edits them.
 */

export type MealSlot = "breakfast" | "lunch" | "dinner" | "snack"
export type PlanSlot = MealSlot | "sehri" | "iftar"

export interface PlannedItem {
  source: "recipe" | "food"
  id: number
  name: string
  urduName: string | null
  qty: number
  portion: string
  grams: number | null
  kcal: number
  proteinG: number | null
  carbsG: number | null
  fatG: number | null
  costPkr: number | null
  cookMinutes: number | null
  role: string
  leftover?: boolean
}

export interface PlannedMeal {
  slot: PlanSlot
  items: PlannedItem[]
  kcal: number
  locked?: boolean
}

export interface PlannedDay {
  day: number
  meals: PlannedMeal[]
  kcal: number
  proteinG: number
  costPkr: number
  unknownCostItems: number
  eatenKcal?: number
}

export interface MealPlan {
  version: 2
  kind: "diet"
  seed: string
  target: { kcal: number, proteinG: number | null }
  days: PlannedDay[]
  notices: string[]
  note: string | null
}

export interface PlannedExercise {
  id: number
  key: string
  name: string
  urduName: string | null
  sets: number | null
  reps: number | null
  seconds: number | null
  minutes: number | null
  restSeconds: number
  totalMinutes: number
  kcal: number | null
  easier: string | null
  harder: string | null
  cue: string | null
}

export interface WorkoutSession {
  day: number
  focus: string
  warmUp: PlannedExercise[]
  main: PlannedExercise[]
  coolDown: PlannedExercise[]
  totalMinutes: number
  kcal: number | null
}

export interface WorkoutPlan {
  version: 2
  kind: "workout"
  seed: string
  level: "beginner" | "intermediate" | "advanced"
  sessions: WorkoutSession[]
  restDays: number[]
  progression: { week: number, change: string }[]
  notices: string[]
  note: string | null
}

export interface ShoppingLine {
  name: string
  grams: number | null
  dishes: number
  haveAtHome: boolean
}

export interface PlanResponse {
  plan: {
    id: number
    version: number
    content: MealPlan | WorkoutPlan
    shopping: ShoppingLine[] | null
  } | null
  /** Set when no plan could be built: the honest reason and the limits. */
  problem: { reason: string, limits: string[] } | null
  regenerations_left: number | null
}

export type BodyPart = "knee" | "back" | "neck" | "shoulder" | "hip" | "ankle" | "wrist" | "elbow" | "foot"

/** Plan slots the food log can store: Ramadan meals map to the day's meals. */
export function logSlotFor(slot: PlanSlot): MealSlot {
  if (slot === "sehri") return "breakfast"
  if (slot === "iftar") return "dinner"
  return slot
}
