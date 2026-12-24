/**
 * Profile limits shared by onboarding and profile editing. The database
 * enforces the same ranges (migration 0016), so the screen can explain a
 * problem kindly before the server has to refuse it.
 */

/** The Privacy Policy says Health Garden is not for anyone under 16. */
export const MIN_AGE = 16
export const MAX_AGE = 100

export type AgeProblem = "missing" | "too_young" | "out_of_range"

export function ageProblem(input: string): AgeProblem | null {
  const trimmed = input.trim()
  if (trimmed === "" || Number.isNaN(Number(trimmed))) return "missing"
  const age = Number(trimmed)
  if (!Number.isInteger(age) || age > MAX_AGE || age < 1) return "out_of_range"
  if (age < MIN_AGE) return "too_young"
  return null
}

/** Height and weight limits, the same as the database's (0016). */
export const BODY_LIMITS = {
  height: { min: 90, max: 250 },
  weight: { min: 20, max: 350 },
} as const

/** True when a height or weight is missing or outside the allowed range. */
export function bodyProblem(kind: keyof typeof BODY_LIMITS, input: string): boolean {
  const trimmed = input.trim()
  if (trimmed === "") return true
  const n = Number(trimmed)
  const { min, max } = BODY_LIMITS[kind]
  return !Number.isFinite(n) || n < min || n > max
}
