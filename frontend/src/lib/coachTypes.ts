/**
 * Mirrors supabase/functions/ai-chat/handler.ts (CoachResponse). The coach
 * never saves a log itself: it returns a proposal, and the app saves it
 * through the normal logging calls after the user taps Log.
 */

import type { MealSlot } from "./database.types"

export type CoachOffer = "update_meal_plan" | "update_workout_plan" | "swap_meal"

export type CoachUndo = {
  profile?: Record<string, string | number | null>
  remove_pain_ids?: number[]
  resume_pain_ids?: number[]
}

export type CoachFoodItem = {
  food_id: number | null
  recipe_id: number | null
  name: string
  portion: string
  qty: number
  kcal: number
  protein_g: number | null
  sugar_flag: "Y" | "N" | null
}

export type CoachLog = {
  kind: "food"
  items: CoachFoodItem[]
  missing: string[]
} | { kind: "water", glasses: number } | {
  kind: "workout"
  minutes: number
  activity: string | null
  exercise_id: number | null
  kcal: number | null
} | { kind: "weight", kg: number }

export type CoachResponse = {
  reply: string
  lang: "en" | "ur" | "roman_ur"
  action: string | null
  safety: string | null
  emergency: boolean
  applied: boolean
  undo: CoachUndo | null
  offers: CoachOffer[]
  swap_slot: string | null
  log: CoachLog | null
  ai_used: boolean
}

/** The meal a chat food log goes under, from the time of day. */
export function mealSlotForHour(hour: number): MealSlot {
  if (hour >= 4 && hour < 11) return "breakfast"
  if (hour >= 11 && hour < 16) return "lunch"
  if (hour >= 19 && hour < 24) return "dinner"
  return "snack"
}

/** Chat history kept on screen; older messages drop off. */
export const COACH_HISTORY_LIMIT = 40
