/** PAY-19: reconciliation sees every inconsistent payment state. */
import { beforeEach, describe, expect, it } from 'vitest';
import type { PGlite } from '@electric-sql/pglite';
import { createUser, freshDb, type PgUser } from './harness';

let db: PGlite;
let a: PgUser;

beforeEach(async () => {
  db = await freshDb();
  a = await createUser(db);
});

type Report = Record<string, number>;
const report = () =>
  db.query<{ r: Report }>('SELECT payment_reconciliation_report() AS r').then((r) => r.rows[0].r);

describe('payment_reconciliation_report', () => {
  it('is all zeros on a clean database', async () => {
    expect(await report()).toEqual({
      stale_pending_intents: 0,
      stuck_gateway_transactions: 0,
      completed_without_subscription: 0,
      approved_without_subscription: 0,
      verification_failed: 0,
    });
  });

  it('counts each broken state', async () => {
    await db.query(
      `INSERT INTO payment_intents (user_id, amount_pkr, method, user_submitted_reference, created_at)
       VALUES ($1, 299, 'jazzcash_manual', 'OLD-1', now() - interval '3 days')`,
      [a.userId],
    );
    await db.query(
      `INSERT INTO payment_intents (user_id, amount_pkr, method, user_submitted_reference, status)
       VALUES ($1, 299, 'jazzcash_manual', 'APP-1', 'approved')`,
      [a.userId],
    );
    await db.query(
      `INSERT INTO payment_gateway_transactions (user_id, provider, txn_ref_no, amount_pkr, created_at)
       VALUES ($1, 'jazzcash', 'STUCK', 299, now() - interval '5 hours')`,
      [a.userId],
    );
    await db.query(
      `INSERT INTO payment_gateway_transactions (user_id, provider, txn_ref_no, amount_pkr, status)
       VALUES ($1, 'jazzcash', 'DONE', 299, 'completed'), ($1, 'jazzcash', 'BAD', 299, 'verification_failed')`,
      [a.userId],
    );
    expect(await report()).toEqual({
      stale_pending_intents: 1,
      stuck_gateway_transactions: 1,
      completed_without_subscription: 1,
      approved_without_subscription: 1,
      verification_failed: 1,
    });
  });

  it('does not flag a payment that was activated properly', async () => {
    await db.query(
      `INSERT INTO payment_gateway_transactions (user_id, provider, txn_ref_no, amount_pkr) VALUES ($1, 'jazzcash', 'OK1', 299)`,
      [a.userId],
    );
    await db.query("SELECT complete_gateway_payment('OK1', 299, '000', 'ok', true)");
    expect((await report()).completed_without_subscription).toBe(0);
  });
});
