import { afterEach, describe, expect, it, vi } from "vitest"
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"

const api = vi.hoisted(() => ({ hasAiConsent: vi.fn(), setAiConsent: vi.fn() }))
vi.mock("../../src/lib/api/ai", () => api)

describe("AiConsentGate", () => {
  afterEach(() => {
    cleanup()
    vi.resetAllMocks()
  })

  it("shows the AI screen straight away when consent was already given", async () => {
    const { default: Gate } = await import("../../src/components/AiConsentGate")
    api.hasAiConsent.mockResolvedValue(true)
    render(<Gate lang="en" userId="user-test-1"><p>coach</p></Gate>)
    expect(await screen.findByText("coach")).toBeTruthy()
  })

  it("explains what is sent and only opens after the user agrees", async () => {
    const { default: Gate } = await import("../../src/components/AiConsentGate")
    api.hasAiConsent.mockResolvedValue(false)
    api.setAiConsent.mockResolvedValue(undefined)
    render(<Gate lang="en" userId="user-test-1"><p>coach</p></Gate>)
    expect(await screen.findByText(/sent to Google Gemini/)).toBeTruthy()
    expect(screen.queryByText("coach")).toBeNull()
    fireEvent.click(screen.getByRole("button", { name: "I agree" }))
    await waitFor(() => expect(screen.getByText("coach")).toBeTruthy())
    expect(api.setAiConsent).toHaveBeenCalledWith(true)
  })

  // Audit 2 F4: the coach works on rules without consent, so declining opens
  // it (it used to send a paying user back to Home) and is remembered.
  it("Rules only opens the coach without consent and is not asked again", async () => {
    const { default: Gate } = await import("../../src/components/AiConsentGate")
    api.hasAiConsent.mockResolvedValue(false)
    render(<Gate lang="en" userId="user-test-2"><p>coach</p></Gate>)
    fireEvent.click(await screen.findByRole("button", { name: "Rules only" }))
    expect(await screen.findByText("coach")).toBeTruthy()
    expect(api.setAiConsent).not.toHaveBeenCalled()
    cleanup()

    render(<Gate lang="en" userId="user-test-2"><p>coach</p></Gate>)
    expect(screen.getByText("coach")).toBeTruthy()
    expect(api.hasAiConsent).toHaveBeenCalledTimes(1)
  })

  it("the choice is per user and can be cleared", async () => {
    const { default: Gate, clearAiConsentDecline, declinedKey } = await import(
      "../../src/components/AiConsentGate"
    )
    localStorage.setItem(declinedKey("user-test-3"), "1")
    api.hasAiConsent.mockResolvedValue(false)
    render(<Gate lang="en" userId="user-test-4"><p>coach</p></Gate>)
    expect(await screen.findByRole("button", { name: "I agree" })).toBeTruthy()
    cleanup()
    clearAiConsentDecline("user-test-3")
    render(<Gate lang="en" userId="user-test-3"><p>coach</p></Gate>)
    expect(await screen.findByRole("button", { name: "I agree" })).toBeTruthy()
  })
})
