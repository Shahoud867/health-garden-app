/**
 * The coach screen's quick actions. Both open the plan screen, which builds
 * plans from the app's own checked foods and exercises and does not spend a
 * chat message. (The old canned "suggest foods" reply and its prompt text
 * were never reached by the screen and are gone; the coach itself answers
 * food questions.)
 */
export type QuickActionId = "diet_plan" | "workout_plan"

export interface QuickAction {
  id: QuickActionId
  en: string
  ur: string
}

export const QUICK_ACTIONS: QuickAction[] = [
  {
    id: "diet_plan",
    en: "Get my diet plan",
    ur: "میرا کھانے کا پلان",
  },
  {
    id: "workout_plan",
    en: "Get my workout plan",
    ur: "میری ورزش کا پلان",
  },
]
