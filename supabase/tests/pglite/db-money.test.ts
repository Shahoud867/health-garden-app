/**
 * Phase 2: account erasure, money and premium integrity, value limits and
 * garden fairness, checked on a real Postgres engine (PGlite).
 */
import { beforeEach, describe, expect, it } from 'vitest';
import type { PGlite } from '@electric-sql/pglite';
import { as, createUser, expectError, freshDb, type PgUser } from './harness';

let db: PGlite;
let a: PgUser;
let b: PgUser;

beforeEach(async () => {
  db = await freshDb();
  a = await createUser(db);
  b = await createUser(db);
});

const today = "(now() AT TIME ZONE 'Asia/Karachi')::date";

async function grantPermanentPlant(user: PgUser) {
  await db.query(
    `INSERT INTO permanent_garden (user_id, plant_type, slot_index, completed_on)
     VALUES ($1, 'cactus', 0, current_date)`,
    [user.userId],
  );
}

describe('account erasure', () => {
  it('deletes an account that owns a permanent plant (A1)', async () => {
    await grantPermanentPlant(a);
    await db.query('DELETE FROM auth.users WHERE id = $1', [a.authId]);
    const left = await db.query('SELECT 1 FROM permanent_garden WHERE user_id = $1', [a.userId]);
    expect(left.rows).toHaveLength(0);
  });

  it('still refuses to delete or edit a plant while the account exists', async () => {
    await grantPermanentPlant(a);
    expect(
      await expectError(db.query('DELETE FROM permanent_garden WHERE user_id = $1', [a.userId])),
    ).toMatch(/insert-only/);
    expect(
      await expectError(
        db.query("UPDATE permanent_garden SET plant_type = 'mint' WHERE user_id = $1", [a.userId]),
      ),
    ).toMatch(/insert-only/);
  });
});

describe('payments cannot be forged from the client (N6)', () => {
  it('blocks a direct INSERT into payment_intents', async () => {
    const msg = await expectError(
      as(db, 'authenticated', a.authId, (tx) =>
        tx.query(
          `INSERT INTO payment_intents (user_id, amount_pkr, method, user_submitted_reference)
           VALUES ($1, 1, 'jazzcash_manual', 'x')`,
          [a.userId],
        ),
      ),
    );
    expect(msg).toMatch(/permission denied|row-level security/);
  });

  for (const table of [
    'subscriptions',
    'payment_gateway_transactions',
    'garden_state',
    'permanent_garden',
    'audit_log',
    'daily_ai_usage',
    'ai_plans',
  ]) {
    it(`blocks client INSERT into ${table}`, async () => {
      const msg = await expectError(
        as(db, 'authenticated', a.authId, (tx) =>
          tx.query(`INSERT INTO ${table} (user_id) VALUES ($1)`, [a.userId]),
        ),
      );
      expect(msg).toMatch(/permission denied|row-level security|null value/);
      expect(msg).not.toMatch(/null value/); // must be refused by privilege, not by luck
    });
  }

  it('ignores the browser amount: the intent is stored at the real price', async () => {
    const id = await db.query<{ id: string }>(
      "SELECT submit_payment_intent($1, 'jazzcash_manual', 'TX123') AS id",
      [a.userId],
    );
    const row = await db.query<{ amount_pkr: number }>(
      'SELECT amount_pkr FROM payment_intents WHERE id = $1',
      [id.rows[0].id],
    );
    expect(row.rows[0].amount_pkr).toBe(299);
  });

  it('allows at most 3 pending intents per 24 h', async () => {
    for (let i = 0; i < 3; i++)
      await db.query("SELECT submit_payment_intent($1, 'jazzcash_manual', $2)", [
        a.userId,
        `REF-00${i}`,
      ]);
    const r = await db.query<{ id: string | null }>(
      "SELECT submit_payment_intent($1, 'jazzcash_manual', 'REF-004') AS id",
      [a.userId],
    );
    expect(r.rows[0].id).toBeNull();
  });

  it('is not callable by the authenticated role', async () => {
    const msg = await expectError(
      as(db, 'authenticated', a.authId, (tx) =>
        tx.query("SELECT submit_payment_intent($1, 'jazzcash_manual', 'x')", [a.userId]),
      ),
    );
    expect(msg).toMatch(/permission denied/);
  });
});

describe('manual approval is atomic and idempotent (A3)', () => {
  async function newIntent(user: PgUser) {
    const r = await db.query<{ id: string }>(
      "SELECT submit_payment_intent($1, 'easypaisa_manual', 'EP-' || gen_random_uuid()) AS id",
      [user.userId],
    );
    return r.rows[0].id;
  }

  it('approves once: one subscription, one audit row, premium on', async () => {
    const id = await newIntent(a);
    const r1 = await db.query<{ r: { outcome: string } }>(
      "SELECT review_payment_intent($1, $2, 'approve') AS r",
      [id, b.userId],
    );
    const r2 = await db.query<{ r: { outcome: string } }>(
      "SELECT review_payment_intent($1, $2, 'approve') AS r",
      [id, b.userId],
    );
    expect(r1.rows[0].r.outcome).toBe('approved');
    expect(r2.rows[0].r.outcome).toBe('already_approved');
    const subs = await db.query('SELECT * FROM subscriptions WHERE user_id = $1', [a.userId]);
    expect(subs.rows).toHaveLength(1);
    const audit = await db.query(
      "SELECT 1 FROM audit_log WHERE event_type = 'payment_intent_approved'",
    );
    expect(audit.rows).toHaveLength(1);
    const prem = await db.query<{ p: boolean }>('SELECT user_is_premium($1) AS p', [a.userId]);
    expect(prem.rows[0].p).toBe(true);
  });

  it('a rejected intent cannot later be approved', async () => {
    const id = await newIntent(a);
    await db.query("SELECT review_payment_intent($1, $2, 'reject')", [id, b.userId]);
    const r = await db.query<{ r: { outcome: string } }>(
      "SELECT review_payment_intent($1, $2, 'approve') AS r",
      [id, b.userId],
    );
    expect(r.rows[0].r.outcome).toBe('already_rejected');
    expect(
      (await db.query('SELECT 1 FROM subscriptions WHERE user_id = $1', [a.userId])).rows,
    ).toHaveLength(0);
  });

  it('a second subscription for the same intent is impossible (unique key)', async () => {
    const id = await newIntent(a);
    await db.query("SELECT review_payment_intent($1, $2, 'approve')", [id, b.userId]);
    const msg = await expectError(
      db.query(
        `INSERT INTO subscriptions (user_id, provider, status, amount_pkr, current_period_start, current_period_end, payment_intent_id)
         VALUES ($1, 'manual_interim', 'active', 299, current_date, current_date + 30, $2)`,
        [a.userId, id],
      ),
    );
    expect(msg).toMatch(/duplicate key|unique/);
  });

  it('a renewal before expiry extends from the current end date', async () => {
    const i1 = await newIntent(a);
    await db.query("SELECT review_payment_intent($1, $2, 'approve')", [i1, b.userId]);
    const i2 = await newIntent(a);
    await db.query("SELECT review_payment_intent($1, $2, 'approve')", [i2, b.userId]);
    const r = await db.query<{ s: string; e: string }>(
      `SELECT min(current_period_start)::text s, max(current_period_end)::text e,
              max(current_period_end) - min(current_period_start) AS days
       FROM subscriptions WHERE user_id = $1`,
      [a.userId],
    );
    const days = (r.rows[0] as unknown as { days: number }).days;
    expect(days).toBe(59); // two back-to-back 30-day periods, inclusive end dates
  });
});

describe('premium is computed at request time (A4)', () => {
  it('an expired subscription is not premium even if the stored flag is stale', async () => {
    await db.exec('SET session_replication_role = replica'); // simulate a flag nobody refreshed
    await db.query(
      `INSERT INTO subscriptions (user_id, provider, status, amount_pkr, current_period_start, current_period_end)
       VALUES ($1, 'manual_interim', 'active', 299, current_date - 31, current_date - 1)`,
      [a.userId],
    );
    await db.query('UPDATE users SET is_premium = true WHERE id = $1', [a.userId]);
    await db.exec('SET session_replication_role = origin');
    const r = await db.query<{ p: boolean }>('SELECT user_is_premium($1) AS p', [a.userId]);
    expect(r.rows[0].p).toBe(false);
    await db.query('SELECT refresh_premium_flags()');
    const f = await db.query<{ is_premium: boolean }>(
      'SELECT is_premium FROM users WHERE id = $1',
      [a.userId],
    );
    expect(f.rows[0].is_premium).toBe(false);
  });

  it('my_entitlement() reports the caller only', async () => {
    const r = await as(db, 'authenticated', a.authId, (tx) =>
      tx.query<{ e: { is_premium: boolean } }>('SELECT my_entitlement() AS e'),
    );
    expect(r.rows[0].e.is_premium).toBe(false);
  });
});

describe('gateway callbacks (A2, N21)', () => {
  async function initiated(user: PgUser, ref: string, amount = 299) {
    await db.query(
      `INSERT INTO payment_gateway_transactions (user_id, provider, txn_ref_no, amount_pkr) VALUES ($1, 'jazzcash', $2, $3)`,
      [user.userId, ref, amount],
    );
  }
  const complete = (ref: string, amount: number, code: string, hashOk: boolean) =>
    db.query<{ r: { outcome: string } }>(
      'SELECT complete_gateway_payment($1, $2, $3, $4, $5) AS r',
      [ref, amount, code, 'msg', hashOk],
    );

  it('a success activates premium exactly once, even if repeated', async () => {
    await initiated(a, 'T1');
    expect((await complete('T1', 299, '000', true)).rows[0].r.outcome).toBe('activated');
    expect((await complete('T1', 299, '000', true)).rows[0].r.outcome).toBe('already_completed');
    expect(
      (await db.query('SELECT 1 FROM subscriptions WHERE user_id = $1', [a.userId])).rows,
    ).toHaveLength(1);
  });

  it('a bad hash does not poison the transaction; a later genuine callback still activates', async () => {
    await initiated(a, 'T2');
    expect((await complete('T2', 299, '000', false)).rows[0].r.outcome).toBe('rejected_bad_hash');
    expect((await complete('T2', 299, '000', true)).rows[0].r.outcome).toBe('activated');
  });

  it('an amount that differs from the stored amount never activates', async () => {
    await initiated(a, 'T3');
    expect((await complete('T3', 1, '000', true)).rows[0].r.outcome).toBe('amount_mismatch');
    expect(
      (await db.query('SELECT 1 FROM subscriptions WHERE user_id = $1', [a.userId])).rows,
    ).toHaveLength(0);
  });

  it('a failed payment code records failure without premium', async () => {
    await initiated(a, 'T4');
    expect((await complete('T4', 299, '999', true)).rows[0].r.outcome).toBe('failed');
    expect(
      (await db.query<{ p: boolean }>('SELECT user_is_premium($1) AS p', [a.userId])).rows[0].p,
    ).toBe(false);
  });

  it('an unknown reference is reported, not created', async () => {
    expect((await complete('NOPE', 299, '000', true)).rows[0].r.outcome).toBe('unknown_reference');
  });
});

describe('the database refuses nonsense (N14)', () => {
  const asA = (sql: string, params: unknown[] = []) =>
    as(db, 'authenticated', a.authId, (tx) => tx.query(sql, params));

  it.each([
    ['age -5', 'UPDATE users SET age = -5'],
    ['age 10', 'UPDATE users SET age = 10'],
    ['age 15 (policy is 16+)', 'UPDATE users SET age = 15'],
    ['height 1 cm', 'UPDATE users SET height_cm = 1'],
    ['weight 0.5 kg', 'UPDATE users SET weight_kg = 0.5'],
    ['target -300 kcal', 'UPDATE users SET daily_calorie_target = -300'],
    ['target 20000 kcal', 'UPDATE users SET daily_calorie_target = 20000'],
    ['protein 900 g', 'UPDATE users SET daily_protein_target_g = 900'],
    ['a 5,000-char name', "UPDATE users SET full_name = repeat('x', 5000)"],
  ])('rejects profile %s', async (_l, sql) => {
    await expect(asA(`${sql} WHERE auth_id = auth.uid()`)).rejects.toThrow();
  });

  it('rejects a food log of -9,999 kcal', async () => {
    await expect(
      asA(
        `INSERT INTO food_logs (user_id, client_uuid, log_date, calories_snapshot) VALUES ($1, gen_random_uuid(), ${today}, -9999)`,
        [a.userId],
      ),
    ).rejects.toThrow();
  });

  it('rejects a food log dated 400 days ahead, and one 2 years back', async () => {
    for (const d of [`${today} + 400`, `${today} - 800`]) {
      await expect(
        asA(
          `INSERT INTO food_logs (user_id, client_uuid, log_date, calories_snapshot) VALUES ($1, gen_random_uuid(), ${d}, 100)`,
          [a.userId],
        ),
      ).rejects.toThrow();
    }
  });

  it('rejects a 2,000-minute workout and a 0 kg weight', async () => {
    await expect(
      asA(
        `INSERT INTO workout_logs (user_id, client_uuid, log_date, duration_min, calories_burned) VALUES ($1, gen_random_uuid(), ${today}, 2000, 10)`,
        [a.userId],
      ),
    ).rejects.toThrow();
    await expect(
      asA(`INSERT INTO weight_logs (user_id, log_date, weight_kg) VALUES ($1, ${today}, 0.1)`, [
        a.userId,
      ]),
    ).rejects.toThrow();
  });

  it('accepts a normal adult profile and a normal day', async () => {
    // Targets are computed by the database (0024), so the profile sets only
    // body data and the target follows from it.
    await asA(
      "UPDATE users SET age = 34, sex = 'female', height_cm = 162, weight_kg = 68, activity_level = 'light', goal = 'maintain' WHERE auth_id = auth.uid()",
    );
    const t = await db.query<{ daily_calorie_target: number }>(
      'SELECT daily_calorie_target FROM users WHERE id = $1',
      [a.userId],
    );
    expect(t.rows[0]!.daily_calorie_target).toBeGreaterThan(1200);
    await expect(
      asA('UPDATE users SET daily_calorie_target = 1700 WHERE auth_id = auth.uid()'),
    ).rejects.toThrow(/permission denied/);
    await asA(
      `INSERT INTO food_logs (user_id, client_uuid, log_date, calories_snapshot, quantity) VALUES ($1, gen_random_uuid(), ${today}, 450, 1.5)`,
      [a.userId],
    );
  });

  it('a user cannot grant themselves premium or move their row to another login', async () => {
    await expect(
      asA('UPDATE users SET is_premium = true WHERE auth_id = auth.uid()'),
    ).rejects.toThrow(/permission denied/);
    await expect(
      asA('UPDATE users SET auth_id = $1 WHERE auth_id = auth.uid()', [b.authId]),
    ).rejects.toThrow(/permission denied/);
  });
});

describe('garden fairness', () => {
  async function workout(user: PgUser, minutes: number, dayOffset: number) {
    await db.query(
      `INSERT INTO workout_logs (user_id, client_uuid, log_date, duration_min, calories_burned)
       VALUES ($1, gen_random_uuid(), ${today} - $2::int, $3, 5)`,
      [user.userId, dayOffset, minutes],
    );
  }
  async function backdateCycles(user: PgUser) {
    await db.query(`UPDATE garden_state SET cycle_started_on = ${today} - 5 WHERE user_id = $1`, [
      user.userId,
    ]);
  }

  it('three 1-minute workouts do not grow a permanent plant (N15)', async () => {
    await backdateCycles(a);
    for (const d of [0, 1, 2]) await workout(a, 1, d);
    const p = await db.query(
      "SELECT 1 FROM permanent_garden WHERE user_id = $1 AND plant_type = 'sapling'",
      [a.userId],
    );
    expect(p.rows).toHaveLength(0);
  });

  it('three 20-minute workouts do grow one', async () => {
    await backdateCycles(a);
    for (const d of [0, 1, 2]) await workout(a, 20, d);
    const p = await db.query(
      "SELECT 1 FROM permanent_garden WHERE user_id = $1 AND plant_type = 'sapling'",
      [a.userId],
    );
    expect(p.rows).toHaveLength(1);
  });

  it('food of unknown sugar status never earns a sugar-free day (A19)', async () => {
    await backdateCycles(a);
    for (const d of [0, 1, 2]) {
      await db.query(
        `INSERT INTO food_logs (user_id, client_uuid, log_date, calories_snapshot, sugar_flag_snapshot)
         VALUES ($1, gen_random_uuid(), ${today} - $2::int, 400, NULL)`,
        [a.userId, d],
      );
    }
    const p = await db.query(
      "SELECT 1 FROM permanent_garden WHERE user_id = $1 AND plant_type = 'cactus'",
      [a.userId],
    );
    expect(p.rows).toHaveLength(0);
  });

  it('eating far too little never counts as meeting a weight-loss goal', async () => {
    await db.query(
      "UPDATE users SET goal = 'lose_weight', daily_calorie_target = 1600 WHERE id = $1",
      [a.userId],
    );
    const r = await db
      .query<{ ok: boolean }>(
        `INSERT INTO food_logs (user_id, client_uuid, log_date, calories_snapshot) VALUES ($1, gen_random_uuid(), ${today}, 200);
       `.trim(),
        [a.userId],
      )
      .then(() =>
        db.query<{ ok: boolean }>(
          `SELECT primary_goal_ok AS ok FROM daily_goal_success($1, ${today}, ${today})`,
          [a.userId],
        ),
      );
    expect(r.rows[0].ok).toBe(false);
  });
});
