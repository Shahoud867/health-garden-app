# Health Garden web app

React 19 + Vite + Tailwind CSS 4 progressive web app. Backend: Supabase
(Postgres with RLS, Auth, Edge Functions) in `../supabase`.

## Run locally

```bash
cp .env.example .env.local   # fill in VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY
npm ci
npm run dev                  # http://localhost:8443
```

For a local backend, run `npm run db:start` in the repository root (needs
Docker) and copy the URL and anon key from `npx supabase status -o env`.

## Checks

```bash
npx tsc --noEmit   # types
npm test           # unit tests (Vitest + jsdom)
npm run build      # production build into dist/
npm run test:e2e   # Playwright, needs the local Supabase stack
```

## Layout

- `src/screens/` one file per screen, loaded lazily from `App.tsx`
- `src/components/` shared UI pieces
- `src/hooks/` app data, auth, offline sync, routing
- `src/lib/api/` typed calls to Supabase tables and Edge Functions
- `src/lib/offlineQueue.ts` IndexedDB queue for logs written offline
- `public/` service worker, manifest, plant and theme art
- `tests/unit/`, `tests/e2e/`

Never put a secret in a `VITE_` variable: everything with that prefix ships
to the browser.
