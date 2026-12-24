import { defineConfig } from 'vitest/config';

// In-process Postgres (PGlite) suite: schema, constraints, triggers, RLS and
// grants, without Docker. The PostgREST/GoTrue-facing suite stays in
// vitest.config.ts and needs `supabase start`.
export default defineConfig({
  test: {
    include: ['supabase/tests/pglite/**/*.test.ts'],
    setupFiles: ['supabase/tests/pglite/pglite.setup.ts'],
    // One file at a time: each worker compiles its own WASM Postgres, and
    // several at once ran V8 out of memory on the dev machine.
    fileParallelism: false,
    testTimeout: 60_000,
    hookTimeout: 60_000,
  },
});
