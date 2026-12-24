/**
 * Health Garden's service worker: two jobs, kept deliberately separate.
 *
 * 1. Offline app — the build's precache list (the shell, every JS/CSS chunk,
 *    icons, plant art, the default theme) is fetched at install, so the whole
 *    app opens offline; other same-origin files are cached as they are seen.
 *    Never caches cross-origin requests (Supabase's REST/Auth/Functions API,
 *    on a different origin than this app) -- that's real, live, per-user
 *    data; caching it here would mean showing stale or wrong-user data
 *    instead of the network error the app's own `withTimeout`/error-toast
 *    handling already knows how to surface correctly.
 *
 * 2. Web Push receipt -- the client half of `notify-inactive-users` (backend,
 *    already built: real VAPID push, restrained non-manipulative copy). A
 *    push subscription is useless without something to receive `push`
 *    events and turn them into a real system notification; this is that.
 */

// Both filled in by the build (vite.config.ts, precacheManifest). In dev they
// stay empty and the worker only caches what it sees.
const PRECACHE_URLS = [] // filled at build
const VERSION = "dev" // filled at build
const SHELL_CACHE = `health-garden-shell-${VERSION}`
// Hosts send `Vary: Origin`; module scripts carry an Origin header and page
// loads do not, so without this a cached file is never found offline. These
// are this app's own static files, the same for every requester.
const MATCH = { ignoreVary: true }

self.addEventListener("install", (event) => {
  // Fetch the whole app before taking over, so every screen opens offline,
  // including ones never visited online (audit 17). One file failing (a
  // flaky connection) does not abort the rest; it is fetched on first use.
  event.waitUntil(
    (async () => {
      const cache = await caches.open(SHELL_CACHE)
      await Promise.allSettled(
        PRECACHE_URLS.map(async (url) => {
          const res = await fetch(url, { cache: "reload" })
          if (res.ok) await cache.put(url, res)
        }),
      )
      await self.skipWaiting()
    })(),
  )
})

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys()
      await Promise.all(
        names
          .filter((name) => name.startsWith("health-garden-") && name !== SHELL_CACHE)
          .map((name) => caches.delete(name)),
      )
      await self.clients.claim()
    })(),
  )
})

/** Saves a copy without ever failing the response (a full disk is not an error for the user). */
async function remember(cache, request, response) {
  try {
    await cache.put(request, response)
  } catch {
    // Quota exceeded or similar: the page still works online.
  }
}

self.addEventListener("fetch", (event) => {
  const { request } = event
  if (request.method !== "GET") return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return // never touch Supabase/API calls

  event.respondWith(
    (async () => {
      const cache = await caches.open(SHELL_CACHE)

      // Hashed build files never change under the same name: cache first.
      if (url.pathname.startsWith("/assets/")) {
        const hit = await cache.match(request, MATCH)
        if (hit) return hit
        const fresh = await fetch(request)
        if (fresh.ok) event.waitUntil(remember(cache, request, fresh.clone()))
        return fresh
      }

      // Everything else: network first, so a deploy shows at once; the
      // cached copy only when offline. The cache write is tied to the event
      // (audit 28), so the browser does not stop the worker half-way.
      try {
        const fresh = await fetch(request)
        // Only real, complete responses: an error page cached here would be
        // replayed as "success" on the next offline visit.
        if (fresh.ok && fresh.type === "basic") {
          // A page is stored without its query string: password-reset and
          // payment-return links carry one-time codes that must not sit in
          // the cache (audit 2 F10). The lookup below ignores it anyway.
          const key = request.mode === "navigate" ? url.origin + url.pathname : request
          event.waitUntil(remember(cache, key, fresh.clone()))
        }
        return fresh
      } catch (err) {
        const cached = await cache.match(request, { ...MATCH, ignoreSearch: request.mode === "navigate" })
        if (cached) return cached
        // A page opened offline (any route) gets the app shell, which then
        // routes on the client.
        if (request.mode === "navigate") {
          const shell = await cache.match("/", MATCH)
          if (shell) return shell
        }
        throw err
      }
    })(),
  )
})

self.addEventListener("push", (event) => {
  /** notify-inactive-users (Edge Function) sends `{ body }` today -- no
   * title, since the restrained copy this app deliberately ships (see the
   * handler's own doc comment) is one line, not a headline. Everything else
   * here is this worker's own presentation choice, not the payload's. */
  let payload = { body: "Your garden's still waiting for today's log." }
  try {
    if (event.data) payload = { ...payload, ...event.data.json() }
  } catch {
    // Not JSON (unexpected, but shouldn't crash notification display) --
    // fall back to the default body above.
  }

  event.waitUntil(
    self.registration.showNotification("Health Garden", {
      body: payload.body,
      icon: "/icons/icon-512.png",
      badge: "/icons/icon-192.png",
      tag: "engagement-nudge", // a second nudge replaces, not stacks
      data: { url: payload.url || "/" },
    }),
  )
})

self.addEventListener("notificationclick", (event) => {
  event.notification.close()
  const targetUrl = event.notification.data?.url || "/"

  event.waitUntil(
    (async () => {
      const allClients = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      })
      const existing = allClients.find((c) => c.url.includes(self.location.origin))
      if (existing) {
        await existing.focus()
        if ("navigate" in existing) await existing.navigate(targetUrl)
        return
      }
      await self.clients.openWindow(targetUrl)
    })(),
  )
})
