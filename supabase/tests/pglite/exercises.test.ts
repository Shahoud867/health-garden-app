/**
 * Exercises (0023): Compendium values and codes on every active row, an
 * upgrade that updates the old seeded rows in place (logs keep pointing at
 * them), and plan candidates that skip retired rows and household chores.
 */
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import type { PGlite } from '@electric-sql/pglite';
import { as, createUser, expectError, freshDb } from './harness';

const here = dirname(fileURLToPath(import.meta.url));
const SQL_0023 = readFileSync(
  join(here, '..', '..', 'migrations', '0023_exercises_compendium.sql'),
  'utf8',
);

const one = async <T>(db: PGlite, sql: string, params: unknown[] = []) =>
  (await db.query<T>(sql, params)).rows[0];

describe('exercises (Compendium 2024)', () => {
  it('gives every active row a Compendium code, source and sane MET', async () => {
    const db = await freshDb();
    const n = await one<{ n: number }>(
      db,
      'SELECT count(*)::int AS n FROM exercises WHERE is_active',
    );
    expect(n.n).toBeGreaterThanOrEqual(37);
    const bad = await one<{ n: number }>(
      db,
      `SELECT count(*)::int AS n FROM exercises WHERE is_active AND (
         source_key IS NULL OR compendium_code !~ '^[0-9]{5}$'
         OR source NOT LIKE 'Adult Compendium of Physical Activities%'
         OR met_value < 1 OR met_value > 15)`,
    );
    expect(bad.n).toBe(0);
    const acsm = await one<{ n: number }>(
      db,
      "SELECT count(*)::int AS n FROM exercises WHERE source ILIKE '%ACSM%'",
    );
    expect(acsm.n).toBe(0);
    const walk = await one<{ met_value: string; compendium_code: string }>(
      db,
      "SELECT met_value, compendium_code FROM exercises WHERE source_key = 'walking_brisk_3_5mph'",
    );
    expect(Number(walk.met_value)).toBe(4.8);
    expect(walk.compendium_code).toBe('17200');
  });

  it('updates the old seeded rows in place, keeps their logs, and retires unknown rows', async () => {
    const db = await freshDb({ upTo: '0022' });
    // The state an existing database is in: the old seed rows.
    await db.exec(`
      INSERT INTO exercises (exercise_name, urdu_name, category, intensity_level, met_value,
        exclude_conditions, duration_assumption_min, source) VALUES
      ('Walking, 4.5 mph', 'چلنا (تیز)', 'Cardio', 'Moderate', 4.0, '', 1, 'ACSM Compendium'),
      ('Wall sit', 'وال سٹ', 'Legs', 'Moderate', 4.0, 'knee_pain', 1, 'ACSM Compendium'),
      ('Something custom', NULL, 'Cardio', 'Light', 2.0, '', 1, 'ACSM Compendium');`);
    const old = await one<{ id: string }>(
      db,
      "SELECT id FROM exercises WHERE exercise_name = 'Walking, 4.5 mph'",
    );
    const u = await createUser(db);
    await db.query(
      `INSERT INTO workout_logs (user_id, exercise_id, client_uuid, log_date, duration_min, calories_burned)
       VALUES ($1, $2, $3, '2026-12-01', 30, 140)`,
      [u.userId, old.id, randomUUID()],
    );

    await db.exec(SQL_0023);
    await db.exec(SQL_0023); // a second run changes nothing

    const walk = await one<{
      id: string;
      met_value: string;
      source_key: string;
      is_active: boolean;
    }>(
      db,
      "SELECT id, met_value, source_key, is_active FROM exercises WHERE source_key = 'walking_4_5mph'",
    );
    expect(walk.id).toBe(old.id);
    expect(Number(walk.met_value)).toBe(7);
    expect(walk.is_active).toBe(true);
    const dupes = await one<{ n: number }>(
      db,
      "SELECT count(*)::int AS n FROM exercises WHERE exercise_name IN ('Walking, 4.5 mph', 'Wall sit')",
    );
    expect(dupes.n).toBe(2);
    const custom = await one<{ is_active: boolean }>(
      db,
      "SELECT is_active FROM exercises WHERE exercise_name = 'Something custom'",
    );
    expect(custom.is_active).toBe(false);
    const log = await one<{ calories_burned: string; exercise_id: string }>(
      db,
      'SELECT calories_burned, exercise_id FROM workout_logs WHERE user_id = $1',
      [u.userId],
    );
    expect(log.exercise_id).toBe(old.id);
    expect(Number(log.calories_burned)).toBe(140);
  });

  it('never offers retired rows or household chores in plans, and respects knee pain', async () => {
    const db = await freshDb();
    await db.query("UPDATE exercises SET is_active = FALSE WHERE source_key = 'pushups'");
    const u = await createUser(db);
    await db.query(
      "UPDATE users SET conditions = 'knee_pain', equipment_access = 'none' WHERE id = $1",
      [u.userId],
    );
    const rows = (
      await db.query<{ exercise_name: string; category: string }>(
        `SELECT e.exercise_name, e.category, x.exclude_conditions, x.source_key
         FROM candidate_exercises_for_user($1, 500) e JOIN exercises x ON x.id = e.id`,
        [u.userId],
      )
    ).rows as unknown as { category: string; exclude_conditions: string; source_key: string }[];
    expect(rows.length).toBeGreaterThan(5);
    for (const r of rows) {
      expect(r.category).not.toBe('Household');
      expect(['Gym', 'Equipment']).not.toContain(r.category);
      expect(r.exclude_conditions ?? '').not.toContain('knee_pain');
      expect(r.source_key).not.toBe('pushups');
    }
  });

  it('is readable by anyone and writable by no app client', async () => {
    const db = await freshDb();
    const u = await createUser(db);
    const seen = await as(db, 'anon', null, (tx) =>
      tx.query<{ n: number }>('SELECT count(*)::int AS n FROM exercises WHERE is_active'),
    );
    expect(seen.rows[0]!.n).toBeGreaterThan(0);
    const msg = await expectError(
      as(db, 'authenticated', u.authId, (tx) => tx.query('UPDATE exercises SET met_value = 1')),
    );
    expect(msg).toMatch(/permission denied/);
  });
});
