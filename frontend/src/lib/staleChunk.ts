/**
 * After a new version is deployed, a tab still running the old one can ask
 * for a code file that no longer exists (the new service worker cleared the
 * old cache, and the host serves only the new files). Vite reports that as
 * `vite:preloadError`. Reload once to pick up the new version; the session
 * flag stops a reload loop if the file is missing for another reason.
 */
const KEY = "hg_chunk_reload_at"

export function installStaleChunkReload(win: Window = window): void {
  win.addEventListener("vite:preloadError", (event) => {
    let last = 0
    try {
      last = Number(win.sessionStorage.getItem(KEY) ?? 0)
    } catch {
      // No storage: still reload, a loop is limited by the time check below.
    }
    if (Date.now() - last < 30_000) return
    try {
      win.sessionStorage.setItem(KEY, String(Date.now()))
    } catch {
      // ignore
    }
    event.preventDefault()
    win.location.reload()
  })
}
