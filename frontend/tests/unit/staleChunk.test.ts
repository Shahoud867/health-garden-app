import { describe, expect, it, vi } from "vitest"
import { installStaleChunkReload } from "../../src/lib/staleChunk"

function fakeWindow() {
  const target = new EventTarget()
  const store = new Map<string, string>()
  const reload = vi.fn()
  const win = {
    addEventListener: target.addEventListener.bind(target),
    sessionStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
    },
    location: { reload },
  } as unknown as Window
  const fire = () => target.dispatchEvent(new Event("vite:preloadError", { cancelable: true }))
  return { win, reload, fire }
}

describe("stale code file after a deploy (audit L2)", () => {
  it("reloads once to pick up the new version", () => {
    const { win, reload, fire } = fakeWindow()
    installStaleChunkReload(win)
    fire()
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it("does not loop if the file is still missing right after the reload", () => {
    const { win, reload, fire } = fakeWindow()
    installStaleChunkReload(win)
    fire()
    fire()
    expect(reload).toHaveBeenCalledTimes(1)
  })
})
