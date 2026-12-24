import { describe, expect, it } from "vitest"
import { MIN_AGE, ageProblem, bodyProblem } from "../../src/lib/profileRules"

describe("lib/profileRules age", () => {
  it("matches the Privacy Policy: nobody under 16", () => {
    expect(MIN_AGE).toBe(16)
    expect(ageProblem("15")).toBe("too_young")
    expect(ageProblem("16")).toBeNull()
    expect(ageProblem("100")).toBeNull()
  })

  it("rejects ages that cannot be real instead of guessing", () => {
    expect(ageProblem("101")).toBe("out_of_range")
    expect(ageProblem("abc")).toBe("missing")
    expect(ageProblem("")).toBe("missing")
    expect(ageProblem("25.5")).toBe("out_of_range")
  })
})

describe("bodyProblem", () => {
  it("needs a height and weight inside the database's limits, never a default", () => {
    expect(bodyProblem("height", "")).toBe(true)
    expect(bodyProblem("height", "89")).toBe(true)
    expect(bodyProblem("height", "165")).toBe(false)
    expect(bodyProblem("height", "251")).toBe(true)
    expect(bodyProblem("weight", "19.9")).toBe(true)
    expect(bodyProblem("weight", "68.5")).toBe(false)
    expect(bodyProblem("weight", "abc")).toBe(true)
  })
})
