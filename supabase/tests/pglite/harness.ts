/**
 * In-process Postgres (PGlite) harness for the database layer.
 *
 * The full suite in ../database needs a running Supabase stack (Docker). This
 * harness runs every migration in supabase/migrations against PGlite, with
 * the small slice of Supabase it depends on stubbed: the anon/authenticated/
 * service_role roles, an `auth` schema with `auth.users` and `auth.uid()`,
 * and inert stand-ins for pg_cron, pg_net and Vault. It covers schema,
 * constraints, triggers, functions, grants and Row Level Security. It does
 * not cover PostgREST, GoTrue or the Edge runtime.
 */
import { PGlite, type Transaction } from '@electric-sql/pglite';
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';

const here = dirname(fileURLToPath(import.meta.url));
const MIGRATIONS_DIR = join(here, '..', '..', 'migrations');

const BOOTSTRAP = `
CREATE ROLE anon NOLOGIN NOINHERIT;
CREATE ROLE authenticated NOLOGIN NOINHERIT;
CREATE ROLE service_role NOLOGIN NOINHERIT BYPASSRLS;
CREATE SCHEMA auth;
CREATE SCHEMA extensions;
CREATE TABLE auth.users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text UNIQUE,
  email_confirmed_at timestamptz,
  raw_user_meta_data jsonb DEFAULT '{}'::jsonb,
  raw_app_meta_data jsonb DEFAULT '{}'::jsonb,
  created_at timestamptz DEFAULT now()
);
-- Same name and key columns as GoTrue's table (status: unverified|verified).
CREATE TABLE auth.mfa_factors (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  friendly_name text,
  factor_type text NOT NULL DEFAULT 'totp',
  status text NOT NULL DEFAULT 'unverified',
  created_at timestamptz DEFAULT now()
);
CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$
  SELECT coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb
$$;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT nullif(auth.jwt() ->> 'sub', '')::uuid
$$;
CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS $$
  SELECT auth.jwt() ->> 'role'
$$;
GRANT USAGE ON SCHEMA auth, extensions TO anon, authenticated, service_role;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA auth TO anon, authenticated, service_role;

-- Inert stand-ins for pg_cron / pg_net / Vault so 0011 applies.
CREATE SCHEMA cron;
CREATE TABLE cron.job (jobid bigserial PRIMARY KEY, jobname text UNIQUE, schedule text, command text, active boolean DEFAULT true);
CREATE FUNCTION cron.schedule(job_name text, schedule text, command text) RETURNS bigint LANGUAGE sql AS $$
  INSERT INTO cron.job (jobname, schedule, command) VALUES (job_name, schedule, command)
  ON CONFLICT (jobname) DO UPDATE SET schedule = EXCLUDED.schedule, command = EXCLUDED.command
  RETURNING jobid
$$;
CREATE FUNCTION cron.unschedule(job_name text) RETURNS boolean LANGUAGE sql AS $$
  WITH d AS (DELETE FROM cron.job WHERE jobname = job_name RETURNING 1) SELECT count(*) > 0 FROM d
$$;
CREATE SCHEMA net;
CREATE TABLE net.requests (id bigserial PRIMARY KEY, url text, body jsonb, headers jsonb);
CREATE FUNCTION net.http_post(url text, body jsonb DEFAULT '{}'::jsonb, params jsonb DEFAULT '{}'::jsonb,
  headers jsonb DEFAULT '{}'::jsonb, timeout_milliseconds int DEFAULT 5000) RETURNS bigint LANGUAGE sql AS $$
  INSERT INTO net.requests (url, body, headers) VALUES (url, body, headers) RETURNING id
$$;
CREATE SCHEMA vault;
CREATE TABLE vault.decrypted_secrets (name text PRIMARY KEY, decrypted_secret text);
`;

/** Migration text with the two extension statements PGlite cannot load removed. */
export function migrationSql(file: string): string {
  return readFileSync(join(MIGRATIONS_DIR, file), 'utf8')
    .replace(/CREATE EXTENSION IF NOT EXISTS pg_(cron|net)[^;]*;/gi, '')
    .replace(
      /ALTER DATABASE postgres SET timezone TO 'Asia\/Karachi';/i,
      "SET timezone TO 'Asia/Karachi';",
    );
}

export function migrationFiles(): string[] {
  return readdirSync(MIGRATIONS_DIR)
    .filter((f) => /^\d{4}_.*\.sql$/.test(f))
    .sort();
}

let template: Promise<Blob> | null = null;

/**
 * A fresh database with every migration applied. The migrated state is built
 * once per worker and cloned, so each test still starts from a clean copy.
 */
export async function freshDb(opts: { upTo?: string } = {}): Promise<PGlite> {
  // PGLITE_UPTO=0015 runs a suite against the schema before a fix, to show
  // that its tests fail on the old code.
  const upTo = opts.upTo ?? process.env.PGLITE_UPTO;
  if (upTo) return track(await buildDb({ upTo: `${upTo}_~` }));
  template ??= buildDb().then(async (db) => {
    const dump = await db.dumpDataDir('none');
    await db.close();
    return dump;
  });
  const db = new PGlite({ loadDataDir: await template });
  await db.exec("SET timezone TO 'Asia/Karachi'");
  return track(db);
}

/** Each instance holds a whole WASM Postgres, and leaking one per test ran
 * the workers out of memory. A suite uses one database at a time, so opening
 * a new one closes the earlier ones; pglite.setup.ts closes the last one
 * after the file. */
const openDbs = new Set<PGlite>();
function track(db: PGlite): PGlite {
  void closeAllDbs();
  openDbs.add(db);
  return db;
}
export async function closeAllDbs(): Promise<void> {
  const dbs = [...openDbs];
  openDbs.clear();
  await Promise.all(dbs.map((db) => (db.closed ? undefined : db.close())));
}

async function buildDb(opts: { upTo?: string } = {}): Promise<PGlite> {
  const db = new PGlite();
  await db.exec(BOOTSTRAP);
  for (const file of migrationFiles()) {
    if (opts.upTo && file > opts.upTo) break;
    try {
      await db.exec(migrationSql(file));
    } catch (e) {
      throw new Error(`migration ${file} failed: ${(e as Error).message}`);
    }
  }
  await db.exec("SET timezone TO 'Asia/Karachi'");
  return db;
}

export interface PgUser {
  authId: string;
  userId: string;
  email: string;
}

/** Creates an auth user (firing the real on_auth_user_created trigger). */
export async function createUser(db: PGlite, opts: { confirmed?: boolean } = {}): Promise<PgUser> {
  const authId = randomUUID();
  const email = `test-${authId.slice(0, 8)}@example.test`;
  await db.query('INSERT INTO auth.users (id, email, email_confirmed_at) VALUES ($1, $2, $3)', [
    authId,
    email,
    opts.confirmed === false ? null : new Date().toISOString(),
  ]);
  const res = await db.query<{ id: string }>('SELECT id FROM public.users WHERE auth_id = $1', [
    authId,
  ]);
  if (!res.rows[0]) throw new Error('on_auth_user_created did not create a public.users row');
  return { authId, userId: res.rows[0].id, email };
}

type Role = 'anon' | 'authenticated' | 'service_role';

/**
 * Runs fn inside a transaction as the given API role, with the JWT claims
 * PostgREST would set. The transaction is committed unless fn throws;
 * pass rollback: true to discard writes.
 */
export async function as<T>(
  db: PGlite,
  role: Role,
  authId: string | null,
  fn: (tx: Transaction) => Promise<T>,
  opts: { rollback?: boolean; aal?: 'aal1' | 'aal2' } = {},
): Promise<T> {
  return db.transaction(async (tx) => {
    const claims = JSON.stringify({ sub: authId ?? undefined, role, aal: opts.aal ?? 'aal1' });
    await tx.query("SELECT set_config('request.jwt.claims', $1, true)", [claims]);
    await tx.exec(`SET LOCAL ROLE ${role}`);
    const out = await fn(tx);
    if (opts.rollback) await tx.rollback();
    return out;
  });
}

/** Asserts a statement fails; returns the error message. */
export async function expectError(p: Promise<unknown>): Promise<string> {
  try {
    await p;
  } catch (e) {
    return (e as Error).message;
  }
  throw new Error('expected the statement to fail, but it succeeded');
}
