import { beforeEach, describe, expect, it, vi } from "vitest"
import { createSupabaseMock } from "../helpers/mockSupabase"

const mockSupabase = vi.hoisted(() => {
  return { instance: null as ReturnType<typeof createSupabaseMock> | null }
})

vi.mock("../../../src/lib/supabase", () => ({
  get supabase() {
    return mockSupabase.instance
  },
}))

describe("lib/api/ai request shapes", () => {
  beforeEach(() => {
    mockSupabase.instance = createSupabaseMock()
  })

  it("sendCoachMessage invokes ai-chat with {message} and returns the whole coach turn", async () => {
    const { sendCoachMessage } = await import("../../../src/lib/api/ai")
    const turn = {
      reply: "Saved.",
      lang: "en",
      action: "add_dislike",
      applied: true,
    }
    mockSupabase.instance!.functions.invoke.mockResolvedValue({
      data: turn,
      error: null,
    })

    const out = await sendCoachMessage("i dont eat onions")
    expect(out).toEqual(turn)
    expect(mockSupabase.instance!.functions.invoke).toHaveBeenCalledWith(
      "ai-chat",
      {
        body: { message: "i dont eat onions" },
        method: undefined,
      },
    )
  })

  it("undoCoachChange sends only {undo}", async () => {
    const { undoCoachChange } = await import("../../../src/lib/api/ai")
    mockSupabase.instance!.functions.invoke.mockResolvedValue({
      data: { reply: "Undone." },
      error: null,
    })

    await undoCoachChange({ profile: { disliked_food_tags: null } })
    expect(mockSupabase.instance!.functions.invoke).toHaveBeenCalledWith(
      "ai-chat",
      {
        body: { undo: { profile: { disliked_food_tags: null } } },
        method: undefined,
      },
    )
  })

  it("planRequest sends the snake_case body the Edge Function schema expects", async () => {
    // ai-plan-generate's zod bodySchema is snake_case, unlike
    // payments-submit-intent's camelCase -- pinned here so it cannot
    // silently regress.
    const { planRequest } = await import("../../../src/lib/api/ai")
    const response = { plan: null, problem: null, regenerations_left: 2 }
    mockSupabase.instance!.functions.invoke.mockResolvedValue({
      data: response,
      error: null,
    })

    expect(
      await planRequest("diet", {
        action: "regenerate",
        reason: "too_expensive",
        haveAtHome: ["aloo"],
      }),
    ).toEqual(response)
    expect(mockSupabase.instance!.functions.invoke).toHaveBeenCalledWith(
      "ai-plan-generate",
      {
        body: {
          plan_type: "diet",
          action: "regenerate",
          regenerate_reason: "too_expensive",
          have_at_home: ["aloo"],
        },
        method: undefined,
      },
    )
  })

  it("planRequest sends only the fields each action needs", async () => {
    const { planRequest } = await import("../../../src/lib/api/ai")
    mockSupabase.instance!.functions.invoke.mockResolvedValue({
      data: { plan: null, problem: null, regenerations_left: 2 },
      error: null,
    })
    const bodies = async (...calls: Parameters<typeof planRequest>[]) => {
      for (const c of calls) await planRequest(...c)
      return (mockSupabase.instance!.functions.invoke.mock.calls as [string, {
        body: object
      }][]).map(([, o]) => o.body)
    }
    expect(
      await bodies(
        ["workout", { action: "generate" }],
        ["diet", { action: "swap", day: 2, slot: "lunch", expectedVersion: 4 }],
        [
          "diet",
          {
            action: "adapt",
            day: 1,
            doneSlots: ["breakfast"],
            eatenKcal: 650,
            expectedVersion: 5,
          },
        ],
        [
          "workout",
          { action: "this_hurts", bodyPart: "knee", expectedVersion: 1 },
        ],
      ),
    ).toEqual([
      { plan_type: "workout", action: "generate" },
      {
        plan_type: "diet",
        action: "swap",
        day: 2,
        slot: "lunch",
        expected_version: 4,
      },
      {
        plan_type: "diet",
        action: "adapt",
        day: 1,
        done_slots: ["breakfast"],
        eaten_kcal: 650,
        expected_version: 5,
      },
      {
        plan_type: "workout",
        action: "this_hurts",
        body_part: "knee",
        expected_version: 1,
      },
    ])
  })

  it("getTodayAiChatUsage returns 0 (not an error) for a user with no usage row yet today", async () => {
    const { getTodayAiChatUsage } = await import("../../../src/lib/api/ai")
    mockSupabase.instance!.setTableResult("daily_ai_usage", {
      data: null,
      error: null,
    })

    expect(await getTodayAiChatUsage("u1")).toBe(0)
  })
})
