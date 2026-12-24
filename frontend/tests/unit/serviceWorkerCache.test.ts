import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { describe, expect, it } from "vitest"

// Runs public/sw.js against a fake worker scope: no browser needed.
type Handler = (event: unknown) => void

function loadWorker() {
  const handlers: Record<string, Handler> = {}
  const stored: string[] = []
  const cache = {
    put: async (key: unknown) => {
      stored.push(typeof key === "string" ? key : (key as { url: string }).url)
    },
    match: async () => undefined,
  }
  const scope = {
    location: { origin: "https://app.example" },
    addEventListener: (type: string, fn: Handler) => {
      handlers[type] = fn
    },
  }
  const fetchFake = async () =>
    ({ ok: true, type: "basic", clone() { return this } }) as unknown as Response
  const source = readFileSync(resolve(__dirname, "../../public/sw.js"), "utf8")
  new Function("self", "caches", "fetch", source)(
    scope,
    { open: async () => cache, keys: async () => [], delete: async () => true },
    fetchFake,
  )
  return { handlers, stored }
}

async function navigateTo(handlers: Record<string, Handler>, url: string) {
  const waits: Promise<unknown>[] = []
  let response: Promise<unknown> = Promise.resolve()
  handlers.fetch!({
    request: { method: "GET", url, mode: "navigate" },
    respondWith: (p: Promise<unknown>) => {
      response = p
    },
    waitUntil: (p: Promise<unknown>) => waits.push(p),
  })
  await response
  await Promise.all(waits)
}

// Audit 2 F10: one-time codes in a page address must not be kept in the cache.
describe("service worker page cache", () => {
  it("stores a page without its query string", async () => {
    const { handlers, stored } = loadWorker()
    await navigateTo(handlers, "https://app.example/reset-password?code=one-time-code")
    expect(stored).toEqual(["https://app.example/reset-password"])
    expect(stored.join(" ")).not.toContain("one-time-code")
  })
})
