/**
 * The generated food and recipe data (0021 schema, 0022 data): enough rows,
 * provenance on every active row, internally consistent numbers, safe to
 * reload, and retired rows never offered.
 */
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
import type { PGlite } from '@electric-sql/pglite';
import { as, createUser, expectError, freshDb } from './harness';

const here = dirname(fileURLToPath(import.meta.url));
const DATA_SQL = readFileSync(
  join(here, '..', '..', 'migrations', '0022_reference_data.sql'),
  'utf8',
);

// The previous dataset's sizes; the rebuilt one must not be smaller.
const PREVIOUS_FOODS = 1302;
const PREVIOUS_RECIPES = 619;

let db: PGlite;

beforeAll(async () => {
  db = await freshDb();
});

const one = async <T>(sql: string, params: unknown[] = []) =>
  (await db.query<T>(sql, params)).rows[0];

describe('reference data', () => {
  it('is at least as large as the previous dataset', async () => {
    const f = await one<{ n: number }>('SELECT count(*)::int AS n FROM foods WHERE is_active');
    const r = await one<{ n: number }>('SELECT count(*)::int AS n FROM recipes WHERE is_active');
    expect(f.n).toBeGreaterThanOrEqual(PREVIOUS_FOODS);
    expect(r.n).toBeGreaterThanOrEqual(PREVIOUS_RECIPES);
  });

  it('says where every active food came from', async () => {
    const bad = await one<{ n: number }>(
      `SELECT count(*)::int AS n FROM foods WHERE is_active AND (
         source_key IS NULL OR source_tier IS NULL OR licence IS NULL OR confidence IS NULL
         OR source_1 IS NULL OR source_2 IS NULL OR kcal_100g IS NULL)`,
    );
    expect(bad.n).toBe(0);
  });

  it('keeps portion calories consistent with the per-100 g value', async () => {
    const bad = await one<{ n: number }>(
      `SELECT count(*)::int AS n FROM foods
       WHERE is_active AND abs(calories - kcal_100g * portion_grams / 100) > 1`,
    );
    expect(bad.n).toBe(0);
  });

  it('keeps portion protein, carbs and fat consistent with the per-100 g values', async () => {
    const bad = await db.query<{ source_key: string }>(
      `SELECT source_key FROM foods WHERE is_active AND (
         abs(protein_g - protein_100g * portion_grams / 100) > 0.6
         OR abs(carbs_g - carbs_100g * portion_grams / 100) > 0.6
         OR abs(fat_g - fat_100g * portion_grams / 100) > 0.6)`,
    );
    expect(bad.rows.map((r) => r.source_key)).toEqual([]);
  });

  it('gives every active recipe calories that agree with its protein, carbs and fat', async () => {
    // 4/4/9 kcal per gram, within the greater of 20 kcal and 15% (the same
    // gate the pipeline uses for foods).
    const bad = await db.query<{ source_key: string; kcal: number; atwater: number }>(
      `SELECT source_key, calories_per_serving AS kcal,
              round(4 * protein_g + 4 * carbs_g + 9 * fat_g)::int AS atwater
       FROM recipes
       WHERE is_active AND (calories_per_serving IS NULL OR calories_per_serving <= 0
         OR abs(calories_per_serving - (4 * protein_g + 4 * carbs_g + 9 * fat_g))
            > greatest(20, 0.15 * calories_per_serving))`,
    );
    expect(bad.rows).toEqual([]);
  });

  it('has the staples the old data lacked or got wrong (audit DATA-6)', async () => {
    for (const name of [
      'Chicken biryani',
      'Beef nihari',
      'Haleem',
      'Chicken karahi',
      'Paye (beef trotters)',
    ]) {
      const row = await one<{ n: number }>(
        'SELECT count(*)::int AS n FROM foods WHERE is_active AND dish_name = $1',
        [name],
      );
      expect(row.n, name).toBe(1);
    }
    const rice = await one<{ calories: number; portion_grams: string }>(
      "SELECT calories, portion_grams FROM foods WHERE source_key = 'usda_rice_white_cooked'",
    );
    expect(rice).toBeDefined(); // cooked rice exists, so nobody has to log raw rice
  });

  it('can be reloaded without duplicating rows, and retires rows it no longer contains', async () => {
    await db.query(
      `INSERT INTO foods (dish_name, portion_unit, portion_grams, calories)
       VALUES ('Old unsourced row', '1 Plate', 300, 999)`,
    );
    const before = await one<{ n: number }>('SELECT count(*)::int AS n FROM foods');
    await db.exec(DATA_SQL);
    const after = await one<{ n: number }>('SELECT count(*)::int AS n FROM foods');
    expect(after.n).toBe(before.n);
    const old = await one<{ is_active: boolean }>(
      "SELECT is_active FROM foods WHERE dish_name = 'Old unsourced row'",
    );
    expect(old.is_active).toBe(false);
  });

  it('flags sweet recipes so diabetics are not offered them', async () => {
    const zarda = await one<{ sugar_flag: string }>(
      "SELECT sugar_flag FROM recipes WHERE source_key = 'hg_zarda'",
    );
    expect(zarda.sugar_flag).toBe('Y');
    const chai = await one<{ sugar_flag: string }>(
      "SELECT sugar_flag FROM recipes WHERE source_key = 'hg_doodh_patti'",
    );
    expect(chai.sugar_flag).toBe('Y');
  });

  it('never offers a retired recipe to the plan engine', async () => {
    const u = await createUser(db);
    await db.query("UPDATE recipes SET is_active = FALSE WHERE source_key LIKE 'hg_%'");
    const offered = await db.query<{ recipe_name: string }>(
      'SELECT recipe_name FROM candidate_recipes_for_user($1, 500)',
      [u.userId],
    );
    const retired = await db.query<{ recipe_name: string }>(
      "SELECT recipe_name FROM recipes WHERE source_key LIKE 'hg_%'",
    );
    const retiredNames = new Set(retired.rows.map((r) => r.recipe_name));
    expect(offered.rows.some((r) => retiredNames.has(r.recipe_name))).toBe(false);
    await db.query("UPDATE recipes SET is_active = TRUE WHERE source_key LIKE 'hg_%'");
  });

  it('is readable by anyone, writable by no client', async () => {
    const read = await as(db, 'anon', null, (tx) =>
      tx.query<{ n: number }>('SELECT count(*)::int AS n FROM foods WHERE is_active'),
    );
    expect(read.rows[0].n).toBeGreaterThan(0);
    const u = await createUser(db);
    const message = await expectError(
      as(db, 'authenticated', u.authId, (tx) =>
        tx.query("UPDATE foods SET calories = 1 WHERE source_key = 'usda_mango'"),
      ),
    );
    expect(message).toMatch(/permission denied/);
  });
});
