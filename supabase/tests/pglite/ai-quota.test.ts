/** A12 / AI-1: AI call accounting that cannot be inflated past the cap. */
import { beforeEach, describe, expect, it } from 'vitest';
import type { PGlite } from '@electric-sql/pglite';
import { as, createUser, expectError, freshDb, type PgUser } from './harness';

let db: PGlite;
let a: PgUser;

beforeEach(async () => {
  db = await freshDb();
  a = await createUser(db);
});

const reserve = (feature: string, cap: number) =>
  db
    .query<{ ok: boolean }>('SELECT reserve_ai_call($1, $2, $3) AS ok', [a.userId, feature, cap])
    .then((r) => r.rows[0].ok);

const counts = () =>
  db
    .query<{ message_count: number; plan_count: number }>(
      'SELECT message_count, plan_count FROM daily_ai_usage WHERE user_id = $1',
      [a.userId],
    )
    .then((r) => r.rows[0]);

describe('reserve_ai_call', () => {
  it('allows exactly cap calls and never counts the refused ones', async () => {
    const results: boolean[] = [];
    for (let i = 0; i < 20; i++) results.push(await reserve('chat', 3));
    expect(results.filter(Boolean)).toHaveLength(3);
    expect((await counts()).message_count).toBe(3);
  });

  it('keeps chat and plan counts apart', async () => {
    await reserve('chat', 5);
    await reserve('plan', 5);
    await reserve('plan', 5);
    expect(await counts()).toEqual({ message_count: 1, plan_count: 2 });
  });

  it('refunds a call whose provider request failed, never below zero', async () => {
    await reserve('chat', 5);
    await db.query("SELECT refund_ai_call($1, 'chat')", [a.userId]);
    await db.query("SELECT refund_ai_call($1, 'chat')", [a.userId]);
    expect((await counts()).message_count).toBe(0);
  });

  it('the global total includes plan calls', async () => {
    await reserve('chat', 5);
    await reserve('plan', 5);
    const r = await db.query<{ n: number }>('SELECT sum_todays_ai_usage() AS n');
    expect(Number(r.rows[0].n)).toBe(2);
  });

  it('rejects an unknown feature', async () => {
    expect(await expectError(reserve('image', 5))).toMatch(/feature/);
  });

  it('is not callable by clients', async () => {
    const msg = await expectError(
      as(db, 'authenticated', a.authId, (tx) =>
        tx.query("SELECT reserve_ai_call($1, 'chat', 100)", [a.userId]),
      ),
    );
    expect(msg).toMatch(/permission denied/);
  });
});
