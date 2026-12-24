import "fake-indexeddb/auto"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { cleanup, renderHook, waitFor } from "@testing-library/react"
import {
  enqueueWrite,
  getQueuedWrites,
  removeQueuedWrite,
} from "../../src/lib/offlineQueue"
import { AppError } from "../../src/lib/errors"

const mocks = vi.hoisted(() => ({
  addFoodLog: vi.fn(),
  addWorkoutLog: vi.fn(),
  addWaterGlass: vi.fn(),
  upsertWeightLog: vi.fn(),
}))

vi.mock("../../src/lib/api/logs", () => mocks)

const USER = "u1"

describe("hooks/useOfflineSync", () => {
  beforeEach(async () => {
    // `resetAllMocks`, not `clearAllMocks` -- clearing only wipes call
    // history, it leaves a prior test's `mockRejectedValue`/`mockResolvedValue`
    // implementation in place. Reset guarantees each test starts from a
    // blank `vi.fn()` with no leftover behaviour from the test before it.
    vi.resetAllMocks()
    vi.stubGlobal("navigator", { onLine: true })
    // The offline queue lives in a real (if fake) IndexedDB shared across
    // this whole file, not reset per test by fake-indexeddb itself -- start
    // every test from a genuinely empty queue rather than relying on each
    // test to have fully cleaned up after itself.
    for (const item of await getQueuedWrites()) {
      await removeQueuedWrite(item.id)
    }
  })
  afterEach(() => {
    // `renderHook`'s component tree is never unmounted otherwise -- without
    // this, a hook instance (and its `window` online/offline listeners)
    // from one test stays mounted into the next, the exact class of
    // cross-test leakage that made this suite flaky (this project's
    // vitest.config.ts doesn't set `test.globals`, so @testing-library/react's
    // own implicit auto-cleanup-on-afterEach never registers).
    cleanup()
    vi.unstubAllGlobals()
  })

  it('sets "offline" and never attempts to replay when navigator.onLine is false', async () => {
    vi.stubGlobal("navigator", { onLine: false })
    const { useOfflineSync } = await import("../../src/hooks/useOfflineSync")
    const refetch = vi.fn().mockResolvedValue(undefined)
    const setSyncStatus = vi.fn()

    renderHook(() => useOfflineSync(refetch, setSyncStatus, USER))

    await waitFor(() => expect(setSyncStatus).toHaveBeenCalledWith("offline"))
    expect(mocks.upsertWeightLog).not.toHaveBeenCalled()
  })

  it('sets "synced" immediately when online with an empty queue', async () => {
    const { useOfflineSync } = await import("../../src/hooks/useOfflineSync")
    const refetch = vi.fn().mockResolvedValue(undefined)
    const setSyncStatus = vi.fn()

    renderHook(() => useOfflineSync(refetch, setSyncStatus, USER))

    await waitFor(() => expect(setSyncStatus).toHaveBeenCalledWith("synced"))
  })

  it('replays every queued write in order, removes each on success, refetches once, and ends "synced"', async () => {
    mocks.upsertWeightLog.mockResolvedValue({ id: 1, weight_kg: 71.5 })
    mocks.addWaterGlass.mockResolvedValue(undefined)
    await enqueueWrite("weight", {
      userId: "u1",
      weightKg: 71.5,
      date: "2026-08-13",
    })
    await enqueueWrite("water", { userId: "u1", date: "2026-08-13" })

    const { useOfflineSync } = await import("../../src/hooks/useOfflineSync")
    const refetch = vi.fn().mockResolvedValue(undefined)
    const setSyncStatus = vi.fn()

    renderHook(() => useOfflineSync(refetch, setSyncStatus, USER))

    await waitFor(() =>
      expect(setSyncStatus).toHaveBeenLastCalledWith("synced"),
    )
    expect(mocks.upsertWeightLog).toHaveBeenCalledWith("u1", 71.5, "2026-08-13")
    expect(mocks.addWaterGlass).toHaveBeenCalledWith("u1", "2026-08-13", undefined)
    expect(refetch).toHaveBeenCalledTimes(1)
    expect(await getQueuedWrites()).toEqual([])
  })

  // Replaces the old "stops on a real failure" test: that encoded the bug
  // the audit found (A6), where one refused entry blocked every later one
  // forever and "pending" never cleared.
  it("a definite server refusal removes and reports that one entry, the rest still replay", async () => {
    mocks.upsertWeightLog.mockRejectedValue(new AppError("23514", "weight out of range"))
    mocks.addWaterGlass.mockResolvedValue(undefined)
    await enqueueWrite("weight", { userId: USER, weightKg: 999, date: "2026-08-13" })
    await enqueueWrite("water", { userId: USER, date: "2026-08-13", clientUuid: "c-1" })

    const { useOfflineSync } = await import("../../src/hooks/useOfflineSync")
    const refetch = vi.fn().mockResolvedValue(undefined)
    const setSyncStatus = vi.fn()
    const onRejected = vi.fn()
    renderHook(() => useOfflineSync(refetch, setSyncStatus, USER, onRejected))

    await waitFor(() => expect(setSyncStatus).toHaveBeenLastCalledWith("synced"))
    expect(onRejected).toHaveBeenCalledWith(1, "weight out of range")
    expect(mocks.addWaterGlass).toHaveBeenCalledWith(USER, "2026-08-13", "c-1")
    expect(await getQueuedWrites()).toEqual([])
  })

  // Audit H1: an error we cannot classify (for example postgrest's
  // fetch-failure answer before it was mapped, or a 5xx) must never delete
  // the user's log.
  it("an unclassified failure keeps the entry queued", async () => {
    mocks.upsertWeightLog.mockRejectedValue(new AppError("unknown_error", "TypeError: Failed to fetch"))
    await enqueueWrite("weight", { userId: USER, weightKg: 71.5, date: "2026-08-13" })

    const { useOfflineSync } = await import("../../src/hooks/useOfflineSync")
    const setSyncStatus = vi.fn()
    const onRejected = vi.fn()
    renderHook(() =>
      useOfflineSync(vi.fn().mockResolvedValue(undefined), setSyncStatus, USER, onRejected),
    )

    await waitFor(() => expect(setSyncStatus).toHaveBeenLastCalledWith("pending"))
    expect(onRejected).not.toHaveBeenCalled()
    expect(await getQueuedWrites()).toHaveLength(1)
  })

  it("a network failure stops the run and keeps everything queued, in order", async () => {
    mocks.upsertWeightLog.mockRejectedValue(new AppError("network_error", "offline"))
    await enqueueWrite("weight", { userId: USER, weightKg: 71.5, date: "2026-08-13" })
    await enqueueWrite("water", { userId: USER, date: "2026-08-13", clientUuid: "c-2" })

    const { useOfflineSync } = await import("../../src/hooks/useOfflineSync")
    const setSyncStatus = vi.fn()
    const onRejected = vi.fn()
    renderHook(() =>
      useOfflineSync(vi.fn().mockResolvedValue(undefined), setSyncStatus, USER, onRejected),
    )

    await waitFor(() => expect(setSyncStatus).toHaveBeenCalledTimes(2))
    expect(mocks.addWaterGlass).not.toHaveBeenCalled()
    expect(onRejected).not.toHaveBeenCalled()
    expect((await getQueuedWrites()).map((i) => i.type)).toEqual(["weight", "water"])
  })

  it("only the signed-in account's entries replay; another account's wait and never block", async () => {
    mocks.addWaterGlass.mockResolvedValue(undefined)
    await enqueueWrite("water", { userId: "someone-else", date: "2026-08-13", clientUuid: "x" })
    await enqueueWrite("water", { userId: USER, date: "2026-08-13", clientUuid: "mine" })

    const { useOfflineSync } = await import("../../src/hooks/useOfflineSync")
    const setSyncStatus = vi.fn()
    renderHook(() => useOfflineSync(vi.fn().mockResolvedValue(undefined), setSyncStatus, USER))

    await waitFor(() => expect(setSyncStatus).toHaveBeenLastCalledWith("synced"))
    expect(mocks.addWaterGlass).toHaveBeenCalledTimes(1)
    expect(mocks.addWaterGlass).toHaveBeenCalledWith(USER, "2026-08-13", "mine")
    const left = await getQueuedWrites()
    expect(left.map((i) => (i.payload as { userId: string }).userId)).toEqual(["someone-else"])
  })

  it("does nothing until the session's user is known", async () => {
    await enqueueWrite("water", { userId: USER, date: "2026-08-13", clientUuid: "c-3" })
    const { useOfflineSync } = await import("../../src/hooks/useOfflineSync")
    const setSyncStatus = vi.fn()
    renderHook(() => useOfflineSync(vi.fn(), setSyncStatus, ""))
    await new Promise((r) => setTimeout(r, 50))
    expect(mocks.addWaterGlass).not.toHaveBeenCalled()
    expect(await getQueuedWrites()).toHaveLength(1)
  })
})
