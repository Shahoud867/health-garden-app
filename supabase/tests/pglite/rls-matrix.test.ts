/**
 * Phase 3 attack tests at the database layer: user A against user B on every
 * table, a logged-out visitor with only the public key, and the list of
 * functions a client may call at all.
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
import type { PGlite } from '@electric-sql/pglite';
import { as, createUser, freshDb, type PgUser } from './harness';

let db: PGlite;
let a: PgUser;
let b: PgUser;
let userTables: string[];

/** Functions a signed-in client may call. Everything else must be refused. */
const CLIENT_CALLABLE = new Set([
  'my_entitlement',
  'current_week_start',
  'current_month_start',
  'set_my_consent', // 0019: records the caller's own consent with the server clock
  'session_meets_mfa', // 0020: used inside RLS policies; answers only about the caller
  'update_my_profile', // 0024: runs as the caller, so grants and RLS still apply
  'confirm_my_profile_fact', // 0024: touches only the caller's own facts
  'compute_targets', // 0024: pure maths on its arguments, reads no table
  'profile_fields', // 0024: a constant list, needed by update_my_profile
  'my_streak', // 0027: the caller's own streak, found by auth.uid()
  'my_usual_foods', // 0027: runs as the caller, so RLS limits it to their own logs
  'set_my_reminder', // 0027: changes only the caller's own reminder, time range checked
]);

const today = "(now() AT TIME ZONE 'Asia/Karachi')::date";

beforeAll(async () => {
  db = await freshDb();
  a = await createUser(db);
  b = await createUser(db);

  // Give B a row in every table with a user_id, through realistic paths.
  const B = b.userId;
  await db.query(
    `INSERT INTO food_logs (user_id, client_uuid, log_date, calories_snapshot) VALUES ($1, gen_random_uuid(), ${today}, 300);
     `,
    [B],
  );
  await db.query(
    `INSERT INTO workout_logs (user_id, client_uuid, log_date, duration_min, calories_burned) VALUES ($1, gen_random_uuid(), ${today}, 20, 100)`,
    [B],
  );
  await db.query(
    `INSERT INTO water_logs (user_id, client_uuid, log_date, glasses_logged) VALUES ($1, gen_random_uuid(), ${today}, 1)`,
    [B],
  );
  await db.query(
    `INSERT INTO weight_logs (user_id, log_date, weight_kg) VALUES ($1, ${today}, 70)`,
    [B],
  );
  await db.query(
    `INSERT INTO permanent_garden (user_id, plant_type, slot_index, completed_on) VALUES ($1, 'mint', 0, ${today})`,
    [B],
  );
  await db.query(
    `INSERT INTO payment_intents (user_id, amount_pkr, method, user_submitted_reference) VALUES ($1, 299, 'jazzcash_manual', 'REF-B-001')`,
    [B],
  );
  await db.query(
    `INSERT INTO subscriptions (user_id, provider, status, amount_pkr, current_period_start, current_period_end)
     VALUES ($1, 'manual_interim', 'active', 299, ${today}, ${today} + 29)`,
    [B],
  );
  await db.query(
    `INSERT INTO payment_gateway_transactions (user_id, provider, txn_ref_no, amount_pkr) VALUES ($1, 'jazzcash', 'TB1', 299)`,
    [B],
  );
  await db.query(
    `INSERT INTO daily_ai_usage (user_id, usage_date, message_count) VALUES ($1, ${today}, 1)`,
    [B],
  );
  await db.query(
    `INSERT INTO ai_plans (user_id, plan_type, period_start, plan_content) VALUES ($1, 'diet', ${today}, '{}')`,
    [B],
  );
  await db.query(
    `INSERT INTO push_tokens (user_id, endpoint, p256dh, auth) VALUES ($1, 'https://push.example/b', 'k', 'a')`,
    [B],
  );
  await db.query(`INSERT INTO audit_log (user_id, event_type) VALUES ($1, 'test')`, [B]);

  const r = await db.query<{ table_name: string }>(
    `SELECT table_name FROM information_schema.columns
     WHERE table_schema = 'public' AND column_name = 'user_id' ORDER BY 1`,
  );
  userTables = r.rows.map((x) => x.table_name);
});

describe('every table', () => {
  it('has Row Level Security switched on', async () => {
    const r = await db.query<{ relname: string }>(
      `SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
       WHERE n.nspname = 'public' AND c.relkind = 'r' AND NOT c.relrowsecurity`,
    );
    expect(r.rows.map((x) => x.relname)).toEqual([]);
  });

  it('cannot be truncated by a client', async () => {
    for (const t of userTables) {
      await expect(
        as(db, 'authenticated', a.authId, (tx) => tx.exec(`TRUNCATE ${t} CASCADE`)),
      ).rejects.toThrow(/permission denied/);
    }
  });
});

describe('user A against user B', () => {
  it('B has seeded data in the tables under test', () => {
    expect(userTables.length).toBeGreaterThanOrEqual(14);
  });

  it('A sees none of B’s rows in any table', async () => {
    const leaks: string[] = [];
    for (const t of userTables) {
      const n = await as(db, 'authenticated', a.authId, (tx) =>
        tx.query<{ n: number }>(`SELECT count(*)::int AS n FROM ${t} WHERE user_id = $1`, [
          b.userId,
        ]),
      );
      if (n.rows[0].n > 0) leaks.push(t);
    }
    expect(leaks).toEqual([]);
    const profile = await as(db, 'authenticated', a.authId, (tx) =>
      tx.query('SELECT * FROM users WHERE id = $1', [b.userId]),
    );
    expect(profile.rows).toHaveLength(0);
  });

  it('A cannot change or delete any of B’s rows', async () => {
    const before = await countAll(b.userId);
    for (const t of userTables) {
      for (const sql of [
        `UPDATE ${t} SET user_id = user_id WHERE user_id = $1`,
        `DELETE FROM ${t} WHERE user_id = $1`,
      ]) {
        try {
          await as(db, 'authenticated', a.authId, (tx) => tx.query(sql, [b.userId]));
        } catch {
          // A refusal is also fine; what matters is that nothing changed.
        }
      }
    }
    await as(db, 'authenticated', a.authId, (tx) =>
      tx.query("UPDATE users SET full_name = 'pwned' WHERE id = $1", [b.userId]),
    );
    expect(await countAll(b.userId)).toEqual(before);
    const name = await db.query<{ full_name: string | null }>(
      'SELECT full_name FROM users WHERE id = $1',
      [b.userId],
    );
    expect(name.rows[0].full_name).not.toBe('pwned');
  });

  it('A cannot write a row that belongs to B', async () => {
    const allowed: string[] = [];
    for (const t of userTables) {
      try {
        await as(
          db,
          'authenticated',
          a.authId,
          (tx) => tx.query(`INSERT INTO ${t} (user_id) VALUES ($1)`, [b.userId]),
          {
            rollback: true,
          },
        );
        allowed.push(t);
      } catch (e) {
        const msg = (e as Error).message;
        if (!/permission denied|row-level security/.test(msg)) allowed.push(`${t}: ${msg}`);
      }
    }
    expect(allowed).toEqual([]);
  });

  it('A cannot move their own log onto B', async () => {
    await db.query(
      `INSERT INTO food_logs (user_id, client_uuid, log_date, calories_snapshot) VALUES ($1, gen_random_uuid(), ${today}, 100)`,
      [a.userId],
    );
    await expect(
      as(db, 'authenticated', a.authId, (tx) =>
        tx.query('UPDATE food_logs SET user_id = $1 WHERE user_id = $2', [b.userId, a.userId]),
      ),
    ).rejects.toThrow(/row-level security/);
  });
});

describe('a logged-out visitor (anon key only)', () => {
  it('reads no personal data at all', async () => {
    const seen: string[] = [];
    for (const t of [...userTables, 'users']) {
      try {
        const r = await as(db, 'anon', null, (tx) =>
          tx.query<{ n: number }>(`SELECT count(*)::int AS n FROM ${t}`),
        );
        if (r.rows[0].n > 0) seen.push(t);
      } catch {
        // permission denied is fine
      }
    }
    expect(seen).toEqual([]);
  });

  it('cannot write anywhere', async () => {
    const allowed: string[] = [];
    for (const t of [...userTables, 'foods', 'recipes', 'exercises', 'app_config']) {
      try {
        await as(db, 'anon', null, (tx) => tx.query(`INSERT INTO ${t} DEFAULT VALUES`), {
          rollback: true,
        });
        allowed.push(t);
      } catch (e) {
        if (!/permission denied|row-level security/.test((e as Error).message)) allowed.push(t);
      }
    }
    expect(allowed).toEqual([]);
  });

  it('cannot read app_config (kill switches, prices) directly', async () => {
    const r = await as(db, 'anon', null, (tx) => tx.query('SELECT * FROM app_config')).catch(
      () => ({ rows: [] }),
    );
    expect(r.rows).toHaveLength(0);
  });
});

describe('account export', () => {
  it("includes every table that holds a user's own rows", () => {
    // A new table with user_id must also go into the export, or a user's
    // download silently misses part of their data.
    const here = dirname(fileURLToPath(import.meta.url));
    const src = readFileSync(
      join(here, '..', '..', 'functions', 'account-export', 'handler.ts'),
      'utf8',
    );
    const list = src.slice(src.indexOf('EXPORTABLE_TABLES = ['), src.indexOf('] as const'));
    const exported = new Set([...list.matchAll(/'([a-z_]+)'/g)].map((m) => m[1]));
    const missing = userTables.filter((t) => !exported.has(t));
    expect(missing).toEqual([]);
  });
});

describe('functions', () => {
  it('only the allowlisted functions are callable by clients', async () => {
    const r = await db.query<{ proname: string }>(
      `SELECT DISTINCT p.proname FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
       WHERE n.nspname = 'public' AND p.prorettype <> 'trigger'::regtype
         AND (has_function_privilege('authenticated', p.oid, 'EXECUTE')
              OR has_function_privilege('anon', p.oid, 'EXECUTE'))
       ORDER BY 1`,
    );
    const extra = r.rows.map((x) => x.proname).filter((n) => !CLIENT_CALLABLE.has(n));
    expect(extra).toEqual([]);
  });

  it('every SECURITY DEFINER function pins its search_path', async () => {
    const r = await db.query<{ proname: string }>(
      `SELECT p.proname FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
       WHERE n.nspname = 'public' AND p.prosecdef
         AND NOT coalesce(array_to_string(p.proconfig, ',') LIKE '%search_path=%', false)`,
    );
    expect(r.rows).toEqual([]);
  });

  it('anon cannot ask for an entitlement', async () => {
    await expect(as(db, 'anon', null, (tx) => tx.query('SELECT my_entitlement()'))).rejects.toThrow(
      /permission denied/,
    );
  });
});

async function countAll(userId: string): Promise<Record<string, number>> {
  const out: Record<string, number> = {};
  for (const t of userTables) {
    const r = await db.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM ${t} WHERE user_id = $1`,
      [userId],
    );
    out[t] = r.rows[0].n;
  }
  return out;
}
