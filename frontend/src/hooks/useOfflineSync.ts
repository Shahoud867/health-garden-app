import { useCallback, useEffect, useRef } from "react"
import {
  getQueuedWrites,
  isDefiniteRefusal,
  isOfflineLikeError,
  queuedUserId,
  removeQueuedWrite,
  type QueuedWrite,
} from "../lib/offlineQueue"
import {
  addFoodLog,
  addWorkoutLog,
  addWaterGlass,
  upsertWeightLog,
} from "../lib/api/logs"
import type { SyncStatus } from "../types"

interface FoodPayload {
  userId: string
  entry: Parameters<typeof addFoodLog>[1]
}
interface WorkoutPayload {
  userId: string
  entry: Parameters<typeof addWorkoutLog>[1]
}
interface WaterPayload {
  userId: string
  date?: string
  /** Absent only on entries queued before A5 was fixed. */
  clientUuid?: string
}
interface WeightPayload {
  userId: string
  weightKg: number
  date?: string
}

async function replayOne(item: QueuedWrite): Promise<void> {
  switch (item.type) {
    case "food": {
      const p = item.payload as FoodPayload
      await addFoodLog(p.userId, p.entry)
      return
    }
    case "workout": {
      const p = item.payload as WorkoutPayload
      await addWorkoutLog(p.userId, p.entry)
      return
    }
    case "water": {
      const p = item.payload as WaterPayload
      await addWaterGlass(p.userId, p.date, p.clientUuid)
      return
    }
    case "weight": {
      const p = item.payload as WeightPayload
      await upsertWeightLog(p.userId, p.weightKg, p.date)
      return
    }
  }
}

/**
 * Drains the offline write queue (see lib/offlineQueue.ts) when the browser
 * comes back online, when the app comes back into view, and once on mount
 * (the app may have been closed offline and reopened online, when no
 * `online` event fires).
 *
 * Only the signed-in account's entries are replayed (A6). Another account's
 * entries on a shared device wait for that account, and never block this
 * one. A network failure stops the run and keeps the rest in order for next
 * time. A definite refusal from the server (bad data, a deleted food) will
 * never succeed on retry, so that one entry is removed and reported through
 * `onRejected`, instead of blocking every later entry forever.
 *
 * Owns `syncStatus` end to end -- "online" and "fully synced" are not the
 * same thing while a queue might still hold entries.
 */
export function useOfflineSync(
  refetch: () => Promise<void>,
  setSyncStatus: (s: SyncStatus) => void,
  currentUserId: string,
  onRejected?: (count: number, message: string) => void,
): { drain: () => Promise<void> } {
  const draining = useRef(false)

  const drain = useCallback(async () => {
    if (draining.current) return
    if (!navigator.onLine) {
      setSyncStatus("offline")
      return
    }
    if (!currentUserId) return // wait for the session to resolve
    draining.current = true
    try {
      const mine = (await getQueuedWrites()).filter(
        (item) => queuedUserId(item) === currentUserId,
      )
      if (mine.length === 0) {
        setSyncStatus("synced")
        return
      }
      setSyncStatus("pending")
      let replayedAny = false
      let rejected = 0
      let lastMessage = ""
      for (const item of mine) {
        try {
          await replayOne(item)
          await removeQueuedWrite(item.id)
          replayedAny = true
        } catch (err) {
          if (
            isOfflineLikeError(err) ||
            !navigator.onLine ||
            !isDefiniteRefusal(err)
          )
            break
          await removeQueuedWrite(item.id)
          rejected += 1
          lastMessage = err instanceof Error ? err.message : String(err)
        }
      }
      if (rejected > 0) onRejected?.(rejected, lastMessage)
      // One refetch after the whole batch, not one per item.
      if (replayedAny) await refetch()
      const remaining = (await getQueuedWrites()).filter(
        (item) => queuedUserId(item) === currentUserId,
      )
      setSyncStatus(remaining.length > 0 ? "pending" : "synced")
    } finally {
      draining.current = false
    }
  }, [refetch, setSyncStatus, currentUserId, onRejected])

  useEffect(() => {
    drain()
    const onOnline = () => drain()
    const onOffline = () => setSyncStatus("offline")
    // Mobile networks often drop and return without an `online` event.
    const onVisible = () => {
      if (document.visibilityState === "visible") drain()
    }
    window.addEventListener("online", onOnline)
    window.addEventListener("offline", onOffline)
    document.addEventListener("visibilitychange", onVisible)
    return () => {
      window.removeEventListener("online", onOnline)
      window.removeEventListener("offline", onOffline)
      document.removeEventListener("visibilitychange", onVisible)
    }
  }, [drain, setSyncStatus])

  return { drain }
}
