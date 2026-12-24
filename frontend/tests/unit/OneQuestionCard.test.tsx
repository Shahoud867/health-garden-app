import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"

const api = vi.hoisted(() => ({ listProfileFacts: vi.fn(), updateProfile: vi.fn() }))
vi.mock("../../src/lib/api/profile", () => api)
vi.mock("../../src/hooks/useToast", () => ({ useToast: () => ({ showToast: vi.fn() }) }))

describe("OneQuestionCard", () => {
  beforeEach(() => localStorage.clear())
  afterEach(() => {
    cleanup()
    vi.resetAllMocks()
  })

  it("asks only the first thing we do not know yet", async () => {
    api.listProfileFacts.mockResolvedValue([{ field: "food_allergies" }])
    const { default: Card } = await import("../../src/components/OneQuestionCard")
    render(<Card lang="en" />)
    expect(await screen.findByText("Do you eat meat?")).toBeTruthy()
    expect(screen.queryByText(/allergic/)).toBeNull()
  })

  it("saves an answer as a profile fact and then stops asking for the day", async () => {
    api.listProfileFacts.mockResolvedValue([{ field: "food_allergies" }])
    api.updateProfile.mockResolvedValue({})
    const { default: Card } = await import("../../src/components/OneQuestionCard")
    render(<Card lang="en" />)
    fireEvent.click(await screen.findByRole("button", { name: "No meat, but eggs" }))
    await waitFor(() => expect(screen.queryByText("Do you eat meat?")).toBeNull())
    expect(api.updateProfile).toHaveBeenCalledWith("", { diet_type: "eggetarian" }, "profile")

    cleanup()
    render(<Card lang="en" />)
    await new Promise((r) => setTimeout(r, 0))
    expect(screen.queryByRole("region", { name: "One question" })).toBeNull()
  })

  it("records 'no allergies' so the question is not asked again", async () => {
    api.listProfileFacts.mockResolvedValue([])
    api.updateProfile.mockResolvedValue({})
    const { default: Card } = await import("../../src/components/OneQuestionCard")
    render(<Card lang="en" />)
    fireEvent.click(await screen.findByRole("button", { name: "Peanuts" }))
    fireEvent.click(screen.getByRole("button", { name: "No allergies" }))
    fireEvent.click(screen.getByRole("button", { name: "Save" }))
    await waitFor(() =>
      expect(api.updateProfile).toHaveBeenCalledWith("", { food_allergies: "none" }, "profile"),
    )
  })

  it("Not now hides it without saving anything", async () => {
    api.listProfileFacts.mockResolvedValue([])
    const { default: Card } = await import("../../src/components/OneQuestionCard")
    render(<Card lang="ur" />)
    fireEvent.click(await screen.findByRole("button", { name: "ابھی نہیں" }))
    expect(screen.queryByRole("region")).toBeNull()
    expect(api.updateProfile).not.toHaveBeenCalled()
  })
})
