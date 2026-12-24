/**
 * Two-step login must protect the data, not just the screen: once a user has
 * a verified authenticator, a password-only (aal1) session sees and changes
 * nothing; users without one are unaffected.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import type { PGlite } from '@electric-sql/pglite';
import { as, createUser, expectError, freshDb, type PgUser } from './harness';

let db: PGlite;
let withMfa: PgUser;
let without: PgUser;
const today = "(now() AT TIME ZONE 'Asia/Karachi')::date";

beforeEach(async () => {
  db = await freshDb();
  withMfa = await createUser(db);
  without = await createUser(db);
  for (const u of [withMfa, without]) {
    await db.query(
      `INSERT INTO water_logs (user_id, log_date, glasses_logged, client_uuid) VALUES ($1, ${today}, 3, gen_random_uuid())`,
      [u.userId],
    );
  }
  await db.query("INSERT INTO auth.mfa_factors (user_id, status) VALUES ($1, 'verified')", [
    withMfa.authId,
  ]);
});

const countWater = (u: PgUser, aal: 'aal1' | 'aal2') =>
  as(
    db,
    'authenticated',
    u.authId,
    (tx) =>
      tx.query<{ n: number }>('SELECT count(*)::int AS n FROM water_logs').then((r) => r.rows[0].n),
    { aal },
  );

describe('two-step login enforced by the database', () => {
  it('a password-only session of an MFA user reads nothing', async () => {
    expect(await countWater(withMfa, 'aal1')).toBe(0);
    expect(await countWater(withMfa, 'aal2')).toBe(1);
  });

  it('a password-only session of an MFA user cannot write', async () => {
    const msg = await expectError(
      as(
        db,
        'authenticated',
        withMfa.authId,
        (tx) =>
          tx.query(
            `INSERT INTO weight_logs (user_id, log_date, weight_kg) VALUES ($1, ${today}, 70)`,
            [withMfa.userId],
          ),
        { aal: 'aal1' },
      ),
    );
    expect(msg).toMatch(/row-level security|violates/);
  });

  it('users who never turned it on keep working at aal1', async () => {
    expect(await countWater(without, 'aal1')).toBe(1);
  });

  it('an unverified (abandoned) setup does not lock the user out', async () => {
    await db.query("UPDATE auth.mfa_factors SET status = 'unverified' WHERE user_id = $1", [
      withMfa.authId,
    ]);
    expect(await countWater(withMfa, 'aal1')).toBe(1);
  });

  it('the profile row is guarded too, so health details stay behind the second step', async () => {
    const rows = await as(
      db,
      'authenticated',
      withMfa.authId,
      (tx) => tx.query('SELECT age FROM users'),
      { aal: 'aal1' },
    );
    expect(rows.rows).toHaveLength(0);
  });
});

// Audit M4: these SECURITY DEFINER functions skip RLS, so the restrictive
// policy above does not reach them; each must check two-step login itself.
describe('two-step login enforced in the functions that bypass RLS', () => {
  const calls: readonly [string, string][] = [
    ['my_entitlement', 'SELECT my_entitlement()'],
    ['set_my_consent', "SELECT set_my_consent('ai', true)"],
    ['confirm_my_profile_fact', "SELECT confirm_my_profile_fact('age')"],
    ['my_streak', 'SELECT my_streak()'],
    ['set_my_reminder', "SELECT set_my_reminder(true, '19:00')"],
  ];

  it.each(calls)('%s refuses a password-only session of an MFA user', async (_name, sql) => {
    const msg = await expectError(
      as(db, 'authenticated', withMfa.authId, (tx) => tx.query(sql), { aal: 'aal1' }),
    );
    expect(msg).toMatch(/two-step login/);
  });

  it.each(calls)('%s still works for aal2 and for users without MFA', async (_name, sql) => {
    await as(db, 'authenticated', withMfa.authId, (tx) => tx.query(sql), { aal: 'aal2' });
    await as(db, 'authenticated', without.authId, (tx) => tx.query(sql), { aal: 'aal1' });
  });
});
