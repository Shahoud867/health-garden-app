import { describe, expect, it } from 'vitest';
import { freshDb, createUser, migrationFiles, migrationSql } from './harness';

describe('migrations on PGlite', () => {
  it('apply cleanly and seed a new user', async () => {
    const db = await freshDb();
    const u = await createUser(db);
    const r = await db.query<{ n: number }>(
      "SELECT count(*)::int AS n FROM pg_tables WHERE schemaname = 'public'",
    );
    expect(r.rows[0].n).toBeGreaterThan(15);
    expect(u.userId).toMatch(/[0-9a-f-]{36}/);
  });

  // Audit M1: 0016 adds its value limits NOT VALID, but any later UPDATE of a
  // row rechecks them. A profile saved by the old app (age 13 was allowed,
  // height and weight had no limits) must not make 0024's UPDATE, or the
  // user's own later profile edits, fail.
  it('old out-of-range profiles do not block the later migrations', async () => {
    const db = await freshDb({ upTo: '0015' });
    const u = await createUser(db);
    await db.query(
      `UPDATE users SET age = 13, height_cm = 300, weight_kg = 5, full_name = repeat('x', 150),
         sex = 'unknown', activity_level = 'couch', daily_calorie_target = 500,
         daily_protein_target_g = 2
       WHERE id = $1`,
      [u.userId],
    );
    for (const file of migrationFiles().filter((f) => f > '0015_~')) {
      await db.exec(migrationSql(file));
    }
    const r = await db.query<Record<string, unknown>>(
      `SELECT age, height_cm, weight_kg, char_length(full_name) AS name_len, sex, activity_level
       FROM users WHERE id = $1`,
      [u.userId],
    );
    expect(r.rows[0]).toEqual({
      age: null,
      height_cm: null,
      weight_kg: null,
      name_len: 100,
      sex: null,
      activity_level: null,
    });
    // and the user can still save their profile afterwards
    await db.query('UPDATE users SET age = 30 WHERE id = $1', [u.userId]);
  });
});
