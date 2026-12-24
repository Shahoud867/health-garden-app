import { addWaterGlass } from "./api/logs"
import { todayLocalDate } from "./date"
import { enqueueWrite, isOfflineLikeError } from "./offlineQueue"

/**
 * Logs one glass of water: saved now, or queued on this device when there
 * is no connection (and sent later with the same id, so never twice). One
 * place for the Water screen and Home's one-tap button. A refusal from the
 * server is thrown for the caller to show.
 */
export async function logOneGlass(userId: string): Promise<"saved" | "queued"> {
  const date = todayLocalDate()
  // One id per tap, kept through offline replay (A5).
  const clientUuid = crypto.randomUUID()
  if (!navigator.onLine) {
    await enqueueWrite("water", { userId, date, clientUuid })
    return "queued"
  }
  try {
    await addWaterGlass(userId, date, clientUuid)
    return "saved"
  } catch (err) {
    if (!isOfflineLikeError(err)) throw err
    await enqueueWrite("water", { userId, date, clientUuid })
    return "queued"
  }
}
