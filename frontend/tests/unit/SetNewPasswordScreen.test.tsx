import { afterEach, describe, expect, it, vi } from "vitest"
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"

const mocks = vi.hoisted(() => ({
  updatePassword: vi.fn(),
  showToast: vi.fn(),
}))

vi.mock("../../src/lib/api/auth", () => ({ updatePassword: mocks.updatePassword }))
vi.mock("../../src/hooks/useToast", () => ({ useToast: () => ({ showToast: mocks.showToast }) }))

describe("SetNewPasswordScreen", () => {
  afterEach(() => {
    cleanup()
    vi.resetAllMocks()
  })

  it("saves the new password and finishes recovery", async () => {
    const { default: SetNewPasswordScreen } = await import("../../src/screens/SetNewPasswordScreen")
    mocks.updatePassword.mockResolvedValue(undefined)
    const onDone = vi.fn()
    render(<SetNewPasswordScreen lang="en" onDone={onDone} />)

    fireEvent.change(screen.getByLabelText("New password"), { target: { value: "garden-2026" } })
    fireEvent.change(screen.getByLabelText("Type it again"), { target: { value: "garden-2026" } })
    fireEvent.click(screen.getByRole("button", { name: "Save password" }))

    await waitFor(() => expect(onDone).toHaveBeenCalledOnce())
    expect(mocks.updatePassword).toHaveBeenCalledWith("garden-2026")
  })

  it("will not save a short or mismatched password", async () => {
    const { default: SetNewPasswordScreen } = await import("../../src/screens/SetNewPasswordScreen")
    render(<SetNewPasswordScreen lang="en" onDone={vi.fn()} />)

    fireEvent.change(screen.getByLabelText("New password"), { target: { value: "short" } })
    expect(screen.getByRole("alert").textContent).toContain("at least 8")
    fireEvent.change(screen.getByLabelText("New password"), { target: { value: "garden-2026" } })
    fireEvent.change(screen.getByLabelText("Type it again"), { target: { value: "garden-2027" } })
    expect(screen.getByRole("alert").textContent).toContain("don't match")
    expect((screen.getByRole("button", { name: "Save password" }) as HTMLButtonElement).disabled).toBe(true)
    expect(mocks.updatePassword).not.toHaveBeenCalled()
  })

  it("keeps the user on the screen when saving fails", async () => {
    const { default: SetNewPasswordScreen } = await import("../../src/screens/SetNewPasswordScreen")
    mocks.updatePassword.mockRejectedValue(new Error("Network down"))
    const onDone = vi.fn()
    render(<SetNewPasswordScreen lang="en" onDone={onDone} />)
    fireEvent.change(screen.getByLabelText("New password"), { target: { value: "garden-2026" } })
    fireEvent.change(screen.getByLabelText("Type it again"), { target: { value: "garden-2026" } })
    fireEvent.click(screen.getByRole("button", { name: "Save password" }))
    await waitFor(() => expect(mocks.showToast).toHaveBeenCalledWith("Network down", "error"))
    expect(onDone).not.toHaveBeenCalled()
  })
})
