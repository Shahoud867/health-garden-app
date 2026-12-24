/** 0025: plans saved with the regeneration cap claimed atomically (A11),
 * version-checked edits, and food logs that name the recipe they came from. */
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

interface Saved {
  plan_id: string;
  regenerations_used: number;
  content_version: number;
  is_new: boolean;
}

const save = (user: PgUser, cap: number, n = 1) =>
  db
    .query<Saved>("SELECT * FROM save_plan($1, 'diet', DATE '2026-12-21', 'week', $2::jsonb, $3)", [
      user.userId,
      JSON.stringify({ version: 2, kind: 'diet', n }),
      cap,
    ])
    .then((r) => r.rows[0]);

const edit = (planId: string, user: PgUser, expected: number, cap = 200) =>
  db
    .query<{ content_version: number; edits_used: number }>(
      'SELECT * FROM update_plan_content($1, $2, $3, $4::jsonb, $5)',
      [planId, user.userId, expected, JSON.stringify({ edited: expected }), cap],
    )
    .then((r) => r.rows[0]);

describe('save_plan', () => {
  it('creates the plan, then counts each regeneration until the cap, then refuses', async () => {
    const first = await save(a, 2);
    expect(first).toMatchObject({ regenerations_used: 0, content_version: 0, is_new: true });
    expect(await save(a, 2, 2)).toMatchObject({ regenerations_used: 1, is_new: false });
    expect(await save(a, 2, 3)).toMatchObject({ regenerations_used: 2, content_version: 2 });
    // Cap used: no row comes back and the stored plan is unchanged.
    expect(await save(a, 2, 4)).toBeUndefined();
    const r = await db.query<{ n: number; used: number }>(
      "SELECT (plan_content->>'n')::int AS n, regenerations_used AS used FROM ai_plans WHERE user_id = $1",
      [a.userId],
    );
    expect(r.rows).toEqual([{ n: 3, used: 2 }]);
  });

  it('two regenerations at once cannot both pass a cap of one', async () => {
    await save(a, 1);
    const results = await Promise.all([save(a, 1, 2), save(a, 1, 3), save(a, 1, 4)]);
    expect(results.filter((x) => x !== undefined)).toHaveLength(1);
    const r = await db.query<{ used: number }>(
      'SELECT regenerations_used AS used FROM ai_plans WHERE user_id = $1',
      [a.userId],
    );
    expect(r.rows[0].used).toBe(1);
  });

  it('keeps users apart', async () => {
    await save(a, 0);
    expect(await save(b, 0)).toMatchObject({ is_new: true });
  });

  it('is not callable by clients', async () => {
    for (const fn of [
      "SELECT save_plan($1, 'diet', DATE '2026-12-21', 'week', '{}'::jsonb, 99)",
      "SELECT update_plan_content(1, $1, 0, '{}'::jsonb, 99)",
    ]) {
      const msg = await expectError(
        as(db, 'authenticated', a.authId, (tx) => tx.query(fn, [a.userId])),
      );
      expect(msg).toMatch(/permission denied/);
    }
  });
});

describe('update_plan_content', () => {
  it('applies an edit only on the version it was based on', async () => {
    const p = await save(a, 2);
    expect(await edit(p.plan_id, a, 0)).toEqual({ content_version: 1, edits_used: 1 });
    // A second device still holding version 0 is refused.
    expect(await edit(p.plan_id, a, 0)).toBeUndefined();
    expect(await edit(p.plan_id, a, 1)).toEqual({ content_version: 2, edits_used: 2 });
  });

  it('does not use a regeneration, and a regeneration resets the edit count', async () => {
    const p = await save(a, 2);
    await edit(p.plan_id, a, 0);
    const again = await save(a, 2, 2);
    expect(again).toMatchObject({ regenerations_used: 1, content_version: 2 });
    const r = await db.query<{ edits_used: number }>(
      'SELECT edits_used FROM ai_plans WHERE id = $1',
      [p.plan_id],
    );
    expect(r.rows[0].edits_used).toBe(0);
  });

  it("stops at the edit cap and never edits another user's plan", async () => {
    const p = await save(a, 2);
    expect(await edit(p.plan_id, a, 0, 1)).toBeDefined();
    expect(await edit(p.plan_id, a, 1, 1)).toBeUndefined();
    expect(await edit(p.plan_id, b, 1)).toBeUndefined();
  });
});

describe('food_logs.recipe_id', () => {
  const recipeId = () =>
    db
      .query<{ id: string }>('SELECT id FROM recipes ORDER BY id LIMIT 1')
      .then((r) => r.rows[0]?.id);

  it('a log names a recipe or a food, never both', async () => {
    let rid = await recipeId();
    if (rid === undefined) {
      const r = await db.query<{ id: string }>(
        "INSERT INTO recipes (source_key, recipe_name, calories_per_serving) VALUES ('test_daal', 'Test daal', 300) RETURNING id",
      );
      rid = r.rows[0].id;
    }
    await as(db, 'authenticated', a.authId, (tx) =>
      tx.query(
        `INSERT INTO food_logs (user_id, recipe_id, client_uuid, log_date, meal_slot, calories_snapshot)
         VALUES ($1, $2, gen_random_uuid(), DATE '2026-12-22', 'lunch', 300)`,
        [a.userId, rid],
      ),
    );
    const f = await db.query<{ id: string }>('SELECT id FROM foods ORDER BY id LIMIT 1');
    if (f.rows[0]) {
      const msg = await expectError(
        db.query(
          `INSERT INTO food_logs (user_id, food_id, recipe_id, client_uuid, log_date, calories_snapshot)
           VALUES ($1, $2, $3, gen_random_uuid(), DATE '2026-12-22', 1)`,
          [a.userId, f.rows[0].id, rid],
        ),
      );
      expect(msg).toMatch(/food_logs_one_item/);
    }
    const msg = await expectError(
      db.query(
        `INSERT INTO food_logs (user_id, recipe_id, client_uuid, log_date, calories_snapshot)
         VALUES ($1, 999999999, gen_random_uuid(), DATE '2026-12-22', 1)`,
        [a.userId],
      ),
    );
    expect(msg).toMatch(/foreign key/);
  });
});
