/** Explicit consent for health data and for sending it to the AI provider. */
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

const consentOf = (u: PgUser) =>
  db
    .query<{ health: string | null; ai: string | null }>(
      'SELECT health_data_consent_at AS health, ai_consent_at AS ai FROM users WHERE id = $1',
      [u.userId],
    )
    .then((r) => r.rows[0]);

describe('set_my_consent', () => {
  it('records consent with the server clock, only for the caller', async () => {
    await as(db, 'authenticated', a.authId, (tx) => tx.query("SELECT set_my_consent('ai', true)"));
    expect((await consentOf(a)).ai).not.toBeNull();
    expect((await consentOf(a)).health).toBeNull();
    expect((await consentOf(b)).ai).toBeNull();
  });

  it('lets the user withdraw consent at any time', async () => {
    await as(db, 'authenticated', a.authId, (tx) =>
      tx.query("SELECT set_my_consent('health_data', true)"),
    );
    await as(db, 'authenticated', a.authId, (tx) =>
      tx.query("SELECT set_my_consent('health_data', false)"),
    );
    expect((await consentOf(a)).health).toBeNull();
  });

  it('cannot be backdated or forged by writing the column directly', async () => {
    const msg = await expectError(
      as(db, 'authenticated', a.authId, (tx) =>
        tx.query("UPDATE users SET ai_consent_at = '2020-01-01' WHERE auth_id = auth.uid()"),
      ),
    );
    expect(msg).toMatch(/permission denied/);
  });

  it('rejects unknown consent kinds and anonymous callers', async () => {
    expect(
      await expectError(
        as(db, 'authenticated', a.authId, (tx) =>
          tx.query("SELECT set_my_consent('marketing', true)"),
        ),
      ),
    ).toMatch(/unknown consent/);
    expect(
      await expectError(
        as(db, 'anon', null, (tx) => tx.query("SELECT set_my_consent('ai', true)")),
      ),
    ).toMatch(/permission denied/);
  });
});
