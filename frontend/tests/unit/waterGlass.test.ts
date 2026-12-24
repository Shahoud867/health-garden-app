import { beforeEach, describe, expect, it, vi } from "vitest"
import { AppError } from "../../src/lib/errors"

const mocks = vi.hoisted(() => ({ addWaterGlass: vi.fn(), enqueueWrite: vi.fn() }))
vi.mock("../../src/lib/api/logs", () => ({ addWaterGlass: mocks.addWaterGlass }))
vi.mock("../../src/lib/offlineQueue", async (orig) => ({
  ...(await orig<typeof import("../../src/lib/offlineQueue")>()),
  enqueueWrite: mocks.enqueueWrite,
}))

import { logOneGlass } from "../../src/lib/waterGlass"

const setOnline = (v: boolean) => Object.defineProperty(navigator, "onLine", { value: v, configurable: true })

describe("logOneGlass (Home's one-tap water and the Water screen)", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    setOnline(true)
  })

  it("saves online", async () => {
    mocks.addWaterGlass.mockResolvedValue(undefined)
    expect(await logOneGlass("u1")).toBe("saved")
    expect(mocks.enqueueWrite).not.toHaveBeenCalled()
  })

  it("queues when the phone is offline, without trying the network", async () => {
    setOnline(false)
    expect(await logOneGlass("u1")).toBe("queued")
    expect(mocks.addWaterGlass).not.toHaveBeenCalled()
    expect(mocks.enqueueWrite).toHaveBeenCalledWith(
      "water",
      expect.objectContaining({ userId: "u1", clientUuid: expect.any(String) }),
    )
  })

  it("queues with the same id when the network fails mid-save", async () => {
    mocks.addWaterGlass.mockRejectedValue(new AppError("network_error", "offline"))
    expect(await logOneGlass("u1")).toBe("queued")
    const sentId = mocks.addWaterGlass.mock.calls[0]![2]
    expect(mocks.enqueueWrite.mock.calls[0]![1].clientUuid).toBe(sentId)
  })

  it("passes a server refusal up to the screen", async () => {
    mocks.addWaterGlass.mockRejectedValue(new AppError("23514", "too many"))
    await expect(logOneGlass("u1")).rejects.toThrow("too many")
    expect(mocks.enqueueWrite).not.toHaveBeenCalled()
  })
})
