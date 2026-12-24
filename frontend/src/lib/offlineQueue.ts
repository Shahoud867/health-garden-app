/**
 * IndexedDB-backed queue for writes made while offline. Matches this app's
 * own "offline-aware" design goal (App.tsx's own prior comment: "'pending'
 * never applies here" -- see useOfflineSync.ts, which is what actually
 * makes it apply now) and the target market's real connectivity reality
 * (Pakistan-based users, called out elsewhere in this codebase as a real,
 * not hypothetical, consideration).
 *
 * No library -- raw IndexedDB, matching this codebase's established "no
 * dependency for a simple thing" posture (Web Push and the observability
 * clients are equally dependency-free). A single object store, no indexes:
 * this only ever needs "all pending items, oldest first" and "remove one by
 * id," which `getAll()` plus a client-side sort covers without one.
 */

import { AppError } from "./errors"

/**
 * A write is worth queuing only when the request never actually reached (or
 * completed with) the server -- a real network failure or a `withTimeout`
 * timeout (lib/timeout.ts). Any other AppError (validation, RLS, auth) means
 * the server gave a real, definitive answer; queuing and silently retrying
 * that later wouldn't fix anything, it would just hide a real error the
 * user needs to see and act on now.
 */
export function isOfflineLikeError(err: unknown): boolean {
  return (
    err instanceof AppError &&
    (err.code === "network_error" || err.code === "timeout")
  )
}

/**
 * True only when the database refused the data itself: bad data (SQLSTATE
 * class 22), a broken rule (23) or a raised exception (P0001). Only these
 * drop a queued item. A permission refusal (42501) or a PostgREST error
 * (PGRST...) is kept: it also happens when the session could not be
 * refreshed (the write then goes out without a user) or while a deploy
 * reloads the schema, and the same log would succeed later (audit 2 F7).
 * Anything we cannot classify is kept too: losing a log is worse than
 * retrying it.
 */
export function isDefiniteRefusal(err: unknown): boolean {
  return (
    err instanceof AppError &&
    /^(?:2[23][0-9A-Z]{3}|P0001)$/.test(err.code)
  )
}

const DB_NAME = "health-garden-offline"
const DB_VERSION = 1
const STORE_NAME = "pending_writes"

export type QueuedWriteType = "food" | "workout" | "water" | "weight"

export interface QueuedWrite {
  id: string
  type: QueuedWriteType
  payload: unknown
  createdAt: string
  /** Replay order. Assigned inside the same IndexedDB transaction as the
   * insert, as one more than the highest seq already stored, so it keeps
   * increasing across reloads and between tabs (IndexedDB runs overlapping
   * read-write transactions on a store one after another). The old
   * per-page counter restarted at 1 on every reload (A7). */
  seq: number
}

/** The account a queued write belongs to (users.id), or "" if unknown. */
export function queuedUserId(item: QueuedWrite): string {
  const p = item.payload as { userId?: unknown } | null
  return typeof p?.userId === "string" ? p.userId : ""
}

/** seq, then time, then id: a total order, the same on every device. */
export function compareQueued(a: QueuedWrite, b: QueuedWrite): number {
  return (
    (a.seq ?? 0) - (b.seq ?? 0) ||
    a.createdAt.localeCompare(b.createdAt) ||
    a.id.localeCompare(b.id)
  )
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "id" })
      }
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

export async function enqueueWrite(
  type: QueuedWriteType,
  payload: unknown,
): Promise<QueuedWrite> {
  const db = await openDb()
  try {
    return await new Promise<QueuedWrite>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite")
      const store = tx.objectStore(STORE_NAME)
      let item: QueuedWrite | null = null
      const all = store.getAll()
      all.onsuccess = () => {
        const maxSeq = (all.result as QueuedWrite[]).reduce(
          (m, w) => Math.max(m, typeof w.seq === "number" ? w.seq : 0),
          0,
        )
        item = {
          id: crypto.randomUUID(),
          type,
          payload,
          createdAt: new Date().toISOString(),
          seq: maxSeq + 1,
        }
        store.add(item)
      }
      tx.oncomplete = () => (item ? resolve(item) : reject(new Error("Could not queue that entry.")))
      tx.onerror = () => reject(tx.error)
      tx.onabort = () => reject(tx.error)
    })
  } finally {
    db.close()
  }
}

/** Oldest first -- replay order matters (e.g. two weight logs for the same
 * day should apply in the order they were actually made). */
export async function getQueuedWrites(): Promise<QueuedWrite[]> {
  const db = await openDb()
  const items = await new Promise<QueuedWrite[]>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readonly")
    const req = tx.objectStore(STORE_NAME).getAll()
    req.onsuccess = () => resolve(req.result as QueuedWrite[])
    req.onerror = () => reject(req.error)
  })
  db.close()
  return items.sort(compareQueued)
}

export async function removeQueuedWrite(id: string): Promise<void> {
  const db = await openDb()
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite")
    tx.objectStore(STORE_NAME).delete(id)
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
  })
  db.close()
}
