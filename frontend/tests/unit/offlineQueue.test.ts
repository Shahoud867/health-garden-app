import "fake-indexeddb/auto"
import { describe, expect, it } from "vitest"
import {
  enqueueWrite,
  getQueuedWrites,
  removeQueuedWrite,
  isDefiniteRefusal,
  isOfflineLikeError,
} from "../../src/lib/offlineQueue"
import { AppError } from "../../src/lib/errors"

// A fresh fake-indexeddb database per test would need re-importing the
// module or tearing down IDBFactory -- simpler and just as real: use a
// distinct payload/type per test so queues never collide, and always clean
// up what a test adds. The persistence mechanism under test doesn't care
// which test added what, only that add/get/remove round-trip correctly.

describe("lib/offlineQueue", () => {
  it("enqueueWrite + getQueuedWrites round-trips a real write with an id and timestamp", async () => {
    const item = await enqueueWrite("weight", {
      userId: "u1",
      weightKg: 71.5,
      date: "2026-08-13",
    })
    expect(item.id).toBeTruthy()
    expect(item.type).toBe("weight")
    expect(item.createdAt).toBeTruthy()

    const all = await getQueuedWrites()
    const found = all.find((i) => i.id === item.id)
    expect(found).toBeDefined()
    expect(found?.payload).toEqual({
      userId: "u1",
      weightKg: 71.5,
      date: "2026-08-13",
    })

    await removeQueuedWrite(item.id) // cleanup
  })

  it("removeQueuedWrite actually removes the item, not just marks it", async () => {
    const item = await enqueueWrite("water", {
      userId: "u2",
      date: "2026-08-13",
    })
    await removeQueuedWrite(item.id)

    const all = await getQueuedWrites()
    expect(all.find((i) => i.id === item.id)).toBeUndefined()
  })

  it("getQueuedWrites returns items oldest-first", async () => {
    const first = await enqueueWrite("food", {
      userId: "u3",
      entry: { seq: 1 },
    })
    await new Promise((r) => setTimeout(r, 5)) // ensure a distinct createdAt
    const second = await enqueueWrite("food", {
      userId: "u3",
      entry: { seq: 2 },
    })

    const all = await getQueuedWrites()
    const firstIdx = all.findIndex((i) => i.id === first.id)
    const secondIdx = all.findIndex((i) => i.id === second.id)
    expect(firstIdx).toBeLessThan(secondIdx)

    await removeQueuedWrite(first.id)
    await removeQueuedWrite(second.id)
  })

  it("keeps order across a reload: a new entry always follows older ones (A7)", async () => {
    // An entry from an earlier page session with a high seq, written straight
    // to IndexedDB the way the old per-page counter would have left it.
    const legacy = { id: "legacy-1", type: "weight", payload: { userId: "u9" }, createdAt: "2026-01-01T00:00:00.000Z", seq: 41 }
    await new Promise<void>((resolve, reject) => {
      const req = indexedDB.open("health-garden-offline", 1)
      req.onsuccess = () => {
        const tx = req.result.transaction("pending_writes", "readwrite")
        tx.objectStore("pending_writes").add(legacy)
        tx.oncomplete = () => {
          req.result.close()
          resolve()
        }
        tx.onerror = () => reject(tx.error)
      }
      req.onerror = () => reject(req.error)
    })
    const fresh = await enqueueWrite("weight", { userId: "u9" })
    expect(fresh.seq).toBeGreaterThan(41)
    const ids = (await getQueuedWrites()).filter((i) => (i.payload as { userId: string }).userId === "u9").map((i) => i.id)
    expect(ids).toEqual(["legacy-1", fresh.id])
    await removeQueuedWrite("legacy-1")
    await removeQueuedWrite(fresh.id)
  })

  it("entries added at the same moment get distinct, increasing seq", async () => {
    const items = await Promise.all([1, 2, 3, 4].map(() => enqueueWrite("water", { userId: "u8" })))
    const seqs = items.map((i) => i.seq)
    expect(new Set(seqs).size).toBe(4)
    const sorted = (await getQueuedWrites()).filter((i) => (i.payload as { userId: string }).userId === "u8")
    expect(sorted.map((i) => i.seq)).toEqual([...seqs].sort((x, y) => x - y))
    for (const i of items) await removeQueuedWrite(i.id)
  })
})

describe("lib/offlineQueue isOfflineLikeError", () => {
  it('is true for an AppError with code "network_error"', () => {
    expect(isOfflineLikeError(new AppError("network_error", "offline"))).toBe(
      true,
    )
  })

  it('is true for an AppError with code "timeout"', () => {
    expect(isOfflineLikeError(new AppError("timeout", "too slow"))).toBe(true)
  })

  it("is false for a real, definitive server error (e.g. a validation failure) -- must not be queued and silently retried", () => {
    expect(isOfflineLikeError(new AppError("23514", "Invalid value"))).toBe(
      false,
    )
  })

  it("is false for a plain Error or a non-Error value", () => {
    expect(isOfflineLikeError(new Error("boom"))).toBe(false)
    expect(isOfflineLikeError("a string")).toBe(false)
    expect(isOfflineLikeError(null)).toBe(false)
  })
})

// Audit 2 F7: only a refusal of the data itself may drop a queued log. A
// permission or PostgREST error also comes from a failed token refresh or a
// deploy, and the same log succeeds later.
describe("lib/offlineQueue isDefiniteRefusal", () => {
  it("drops bad data, broken rules and raised exceptions", () => {
    for (const code of ["22P02", "23514", "23505", "P0001"]) {
      expect(isDefiniteRefusal(new AppError(code, "no")), code).toBe(true)
    }
  })

  it("keeps permission, PostgREST and unknown errors for the next try", () => {
    for (const code of ["42501", "PGRST301", "PGRST204", "PGRST202", "unknown_error", "network_error"]) {
      expect(isDefiniteRefusal(new AppError(code, "no")), code).toBe(false)
    }
    expect(isDefiniteRefusal(new Error("boom"))).toBe(false)
  })
})
