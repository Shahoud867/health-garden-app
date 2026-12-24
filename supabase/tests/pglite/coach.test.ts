/** The database side of the coach (phase 7): what ai-chat/store.ts does,
 * run as the signed-in user so row-level security is what decides. */
import { beforeEach, describe, expect, it } from 'vitest';
import type { PGlite } from '@electric-sql/pglite';
import { as, createUser, freshDb, type PgUser } from './harness';

let db: PGlite;
let a: PgUser;
let b: PgUser;

beforeEach(async () => {
  db = await freshDb();
  a = await createUser(db);
  b = await createUser(db);
});

describe('coach database rules', () => {
  it('ships with the outside AI switched off (0026, 9.6)', async () => {
    const r = await db.query<{ value: unknown }>(
      "SELECT value FROM app_config WHERE key = 'ai_chat_enabled'",
    );
    expect(r.rows[0]?.value).toBe(false);
  });

  it('a chat profile change is saved but marked as not yet confirmed', async () => {
    await as(db, 'authenticated', a.authId, (tx) =>
      tx.query('SELECT update_my_profile(\'{"disliked_food_tags": "onion"}\'::jsonb, \'chat\')'),
    );
    const u = await db.query<{ tags: string }>(
      'SELECT disliked_food_tags AS tags FROM users WHERE id = $1',
      [a.userId],
    );
    expect(u.rows[0]?.tags).toBe('onion');
    const f = await db.query<{ source: string; confirmed: boolean }>(
      "SELECT source, confirmed FROM profile_facts WHERE user_id = $1 AND field = 'disliked_food_tags'",
      [a.userId],
    );
    expect(f.rows[0]).toEqual({ source: 'chat', confirmed: false });
  });

  it('a chat pain can be added, eased and removed only by its owner', async () => {
    const id = await as(db, 'authenticated', a.authId, async (tx) => {
      const r = await tx.query<{ id: number }>(
        "INSERT INTO user_pains (user_id, body_part, severity, source, confirmed) VALUES ($1, 'back', 2, 'chat', false) RETURNING id",
        [a.userId],
      );
      return r.rows[0]!.id;
    });

    // Someone else cannot ease, read or delete it.
    const other = await as(db, 'authenticated', b.authId, async (tx) => {
      const up = await tx.query("UPDATE user_pains SET note = 'recovering' WHERE id = $1", [id]);
      const del = await tx.query('DELETE FROM user_pains WHERE id = $1', [id]);
      const sel = await tx.query('SELECT id FROM user_pains WHERE id = $1', [id]);
      return [up.affectedRows, del.affectedRows, sel.rows.length];
    });
    expect(other).toEqual([0, 0, 0]);

    await as(db, 'authenticated', a.authId, (tx) =>
      tx.query("UPDATE user_pains SET note = 'recovering', since = '2026-12-24' WHERE id = $1", [
        id,
      ]),
    );
    const eased = await db.query<{ note: string; since: string }>(
      'SELECT note, since::text AS since FROM user_pains WHERE id = $1',
      [id],
    );
    expect(eased.rows[0]).toEqual({ note: 'recovering', since: '2026-12-24' });

    await as(db, 'authenticated', a.authId, (tx) =>
      tx.query('DELETE FROM user_pains WHERE id = $1', [id]),
    );
    const left = await db.query('SELECT id FROM user_pains WHERE id = $1', [id]);
    expect(left.rows.length).toBe(0);
  });
});
