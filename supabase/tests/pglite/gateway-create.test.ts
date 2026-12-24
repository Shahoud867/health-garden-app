/** PAY-23: gateway checkout creation is switched, priced and rate-limited in the database. */
import { beforeEach, describe, expect, it } from 'vitest';
import type { PGlite } from '@electric-sql/pglite';
import { createUser, freshDb, type PgUser } from './harness';

let db: PGlite;
let a: PgUser;

beforeEach(async () => {
  db = await freshDb();
  a = await createUser(db);
});

const create = (ref: string) =>
  db
    .query<{ r: { outcome: string; amount_pkr?: number } }>(
      'SELECT create_gateway_transaction($1, $2) AS r',
      [a.userId, ref],
    )
    .then((r) => r.rows[0].r);

const enable = () =>
  db.query("UPDATE app_config SET value = 'true'::jsonb WHERE key = 'jazzcash_enabled'");

describe('create_gateway_transaction', () => {
  it('is off until the owner enables it', async () => {
    expect((await create('T-1')).outcome).toBe('disabled');
    expect((await db.query('SELECT 1 FROM payment_gateway_transactions')).rows).toHaveLength(0);
  });

  it('records the real price', async () => {
    await enable();
    expect(await create('T-1')).toEqual({ outcome: 'created', amount_pkr: 299 });
  });

  it('allows 5 checkouts an hour, then refuses', async () => {
    await enable();
    const outcomes: string[] = [];
    for (let i = 0; i < 7; i++) outcomes.push((await create(`T-${i}`)).outcome);
    expect(outcomes.filter((o) => o === 'created')).toHaveLength(5);
    expect(outcomes.at(-1)).toBe('rate_limited');
  });
});
