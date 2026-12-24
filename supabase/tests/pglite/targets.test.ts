/**
 * Health profile and safe targets (0024): the maths, the safety rules over
 * 1,000 random profiles, no invented defaults, history per day, weight logs,
 * and where each profile fact came from.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import type { PGlite } from '@electric-sql/pglite';
import { as, createUser, freshDb, type PgUser } from './harness';

let db: PGlite;
beforeAll(async () => {
  db = await freshDb();
});

const today = "(now() AT TIME ZONE 'Asia/Karachi')::date";

type Targets = {
  status: string;
  missing?: string[];
  bmr: number;
  tdee: number;
  bmi: number;
  goal_applied: string;
  calorie_target: number;
  floor_kcal: number;
  protein_target_g: number | null;
  water_target_glasses: number;
  notices: string[];
  sources: Record<string, string>;
};

async function targets(
  age: number | null,
  sex: string | null,
  height: number | null,
  weight: number | null,
  activity: string | null,
  goal: string | null,
  conditions: string | null = null,
  pregnancy: string | null = null,
): Promise<Targets> {
  const r = await db.query<{ t: Targets }>(
    'SELECT compute_targets($1, $2, $3, $4, $5, $6, $7, $8) AS t',
    [age, sex, height, weight, activity, goal, conditions, pregnancy],
  );
  return r.rows[0]!.t;
}

const asUser = (u: PgUser, sql: string, params: unknown[] = []) =>
  as(db, 'authenticated', u.authId, (tx) => tx.query(sql, params));

describe('compute_targets', () => {
  it('uses Mifflin-St Jeor with the activity factor, and shows its sources', async () => {
    // Female, 30, 165 cm, 65 kg: 10*65 + 6.25*165 - 5*30 - 161 = 1370.25
    const t = await targets(30, 'female', 165, 65, 'moderate', 'maintain');
    expect(t.status).toBe('ok');
    expect(t.bmr).toBe(1370);
    expect(t.tdee).toBe(2124); // 1370.25 * 1.55
    expect(t.calorie_target).toBe(2120);
    expect(t.sources.energy).toMatch(/Mifflin/);
    expect(t.sources.bmi).toMatch(/Lancet 2004/);
  });

  it('asks for missing body data instead of inventing it', async () => {
    const t = await targets(30, 'female', null, null, 'moderate', 'maintain');
    expect(t.status).toBe('missing');
    expect(t.missing).toEqual(['height_cm', 'weight_kg']);
    expect(t.calorie_target).toBeUndefined();
  });

  it('caps a weight-loss cut at 500 kcal and 20% of need, and never goes below the floor', async () => {
    const big = await targets(40, 'male', 180, 110, 'active', 'lose_weight');
    expect(big.tdee - big.calorie_target).toBeLessThanOrEqual(505);
    const mid = await targets(45, 'female', 160, 80, 'light', 'lose_weight');
    expect(mid.calorie_target).toBeGreaterThanOrEqual(mid.floor_kcal);
    expect(mid.calorie_target).toBeGreaterThanOrEqual(1200);
    // When the whole daily need is below the floor there is no safe cut at
    // all: the target is the need itself, never a surplus called a diet.
    const small = await targets(60, 'female', 150, 50, 'sedentary', 'lose_weight');
    expect(small.calorie_target).toBe(Math.round(small.tdee / 10) * 10);
    expect(small.notices).toContain('no_safe_deficit');
  });

  it('gives no weight-loss target when pregnant, under 18 or underweight', async () => {
    const pregnant = await targets(28, 'female', 160, 70, 'light', 'lose_weight', null, 'pregnant');
    expect(pregnant.goal_applied).toBe('maintain');
    expect(pregnant.notices).toContain('no_loss_pregnancy');
    const nursing = await targets(28, 'female', 160, 70, 'light', 'lose_weight', 'pregnancy');
    expect(nursing.notices).toContain('no_loss_pregnancy');
    const teen = await targets(17, 'male', 170, 80, 'active', 'lose_weight');
    expect(teen.notices).toContain('no_loss_under_18');
    const thin = await targets(25, 'female', 165, 48, 'light', 'lose_weight');
    expect(thin.goal_applied).toBe('maintain');
    expect(thin.notices).toEqual(
      expect.arrayContaining(['no_loss_underweight', 'underweight_see_doctor']),
    );
  });

  it('uses the Asian BMI cut-offs', async () => {
    // BMI 24.2: overweight by the Asian cut-off (23), healthy by the general one.
    const t = await targets(35, 'male', 170, 70, 'moderate', 'maintain');
    expect(t.bmi).toBe(24.2);
    expect((t as unknown as { bmi_class: string }).bmi_class).toBe('overweight');
  });

  it('sets protein by goal, not 1.6 g/kg for everyone, and leaves kidney disease to a doctor', async () => {
    const keep = await targets(30, 'female', 165, 60, 'light', 'maintain');
    expect(keep.protein_target_g).toBe(60); // 1.0 g/kg
    const muscle = await targets(30, 'female', 165, 60, 'light', 'build_muscle');
    expect(muscle.protein_target_g).toBe(96); // 1.6 g/kg
    const kidney = await targets(50, 'male', 170, 75, 'light', 'maintain', 'kidney_disease');
    expect(kidney.protein_target_g).toBeNull();
    expect(kidney.notices).toContain('kidney_protein_doctor');
  });

  it('is safe for 1,000 random profiles', async () => {
    // Random adults and teens of every shape; every rule checked in SQL.
    const r = await db.query<{ n: number; bad: number; reasons: string[] | null }>(`
      WITH people AS (
        SELECT
          (16 + floor(random() * 75))::int AS age,
          (ARRAY['male','female','other','prefer_not'])[1 + floor(random() * 4)::int] AS sex,
          round((140 + random() * 60)::numeric, 1) AS height,
          round((35 + random() * 130)::numeric, 1) AS weight,
          (ARRAY['sedentary','light','moderate','active','very_active'])[1 + floor(random() * 5)::int] AS activity,
          (ARRAY['lose_weight','maintain','gain_weight','build_muscle','general_health'])[1 + floor(random() * 5)::int] AS goal,
          (ARRAY[NULL,'diabetes','kidney_disease','pregnancy','hypertension'])[1 + floor(random() * 5)::int] AS conditions,
          (ARRAY[NULL,'none','pregnant','breastfeeding'])[1 + floor(random() * 4)::int] AS pregnancy
        FROM (SELECT setseed(0.42)) s, generate_series(1, 1000)
      ),
      t AS (
        SELECT p.*, compute_targets(p.age, p.sex, p.height, p.weight, p.activity, p.goal, p.conditions, p.pregnancy) AS j
        FROM people p
      ),
      checked AS (
        SELECT array_remove(ARRAY[
          CASE WHEN j->>'status' <> 'ok' THEN 'not ok' END,
          CASE WHEN (j->>'calorie_target')::int NOT BETWEEN 800 AND 6000 THEN 'kcal out of range' END,
          CASE WHEN j->>'goal_applied' = 'lose_weight'
                AND (j->>'calorie_target')::int < LEAST((j->>'floor_kcal')::int, (j->>'tdee')::int) - 5 THEN 'below floor' END,
          CASE WHEN j->>'goal_applied' = 'lose_weight'
                AND (j->>'calorie_target')::int > (j->>'tdee')::int + 5 THEN 'surplus on a diet' END,
          CASE WHEN j->>'goal_applied' = 'lose_weight'
                AND (j->>'tdee')::int - (j->>'calorie_target')::int > LEAST(500, 0.2 * (j->>'tdee')::int) + 6
               THEN 'cut too deep' END,
          CASE WHEN (pregnancy IN ('pregnant','breastfeeding') OR conditions = 'pregnancy' OR age < 18
                     OR (j->>'bmi')::numeric < 18.5)
                AND (j->>'calorie_target')::int < (j->>'tdee')::int - 5 THEN 'loss for a protected user' END,
          CASE WHEN conditions = 'kidney_disease' AND j->'protein_target_g' <> 'null'::jsonb THEN 'kidney protein' END,
          CASE WHEN conditions IS DISTINCT FROM 'kidney_disease'
                AND (j->>'protein_target_g')::numeric NOT BETWEEN 10 AND 400 THEN 'protein out of range' END,
          CASE WHEN (j->>'water_target_glasses')::int NOT BETWEEN 1 AND 30 THEN 'water out of range' END
        ], NULL) AS reasons
        FROM t
      )
      SELECT count(*)::int AS n,
             count(*) FILTER (WHERE cardinality(reasons) > 0)::int AS bad,
             (SELECT array_agg(DISTINCT x) FROM checked, unnest(reasons) x) AS reasons
      FROM checked`);
    expect(r.rows[0]!.n).toBe(1000);
    expect(r.rows[0]!.reasons).toBeNull();
    expect(r.rows[0]!.bad).toBe(0);
  });
});

describe('the profile and its targets', () => {
  it('computes targets when the profile is saved, and not before', async () => {
    const u = await createUser(db);
    const before = await db.query('SELECT daily_calorie_target FROM users WHERE id = $1', [
      u.userId,
    ]);
    expect(before.rows[0]).toEqual({ daily_calorie_target: null });
    await asUser(u, 'SELECT * FROM update_my_profile($1, $2)', [
      {
        age: 30,
        sex: 'female',
        height_cm: 165,
        weight_kg: 65,
        activity_level: 'moderate',
        goal: 'maintain',
      },
      'onboarding',
    ]);
    const after = await db.query<{ daily_calorie_target: number; target_explanation: Targets }>(
      'SELECT daily_calorie_target, target_explanation FROM users WHERE id = $1',
      [u.userId],
    );
    expect(after.rows[0]!.daily_calorie_target).toBe(2120);
    expect(after.rows[0]!.target_explanation.status).toBe('ok');
  });

  it('replaces any stored nonsense target with the computed one, whoever writes it', async () => {
    const u = await createUser(db);
    await db.query(
      `UPDATE users SET age = 30, sex = 'male', height_cm = 175, weight_kg = 75,
         activity_level = 'light', goal = 'maintain' WHERE id = $1`,
      [u.userId],
    );
    await db.query('UPDATE users SET daily_calorie_target = 5900 WHERE id = $1', [u.userId]);
    const r = await db.query<{ daily_calorie_target: number }>(
      'SELECT daily_calorie_target FROM users WHERE id = $1',
      [u.userId],
    );
    expect(r.rows[0]!.daily_calorie_target).toBeLessThan(3000);
  });

  it('records where each fact came from; chat facts wait for confirmation', async () => {
    const u = await createUser(db);
    await asUser(u, 'SELECT * FROM update_my_profile($1, $2)', [
      { age: 41, goal: 'maintain' },
      'onboarding',
    ]);
    await asUser(u, 'SELECT * FROM update_my_profile($1, $2)', [
      { food_allergies: 'peanut' },
      'chat',
    ]);
    const facts = await db.query<{ field: string; source: string; confirmed: boolean }>(
      'SELECT field, source, confirmed FROM profile_facts WHERE user_id = $1 ORDER BY field',
      [u.userId],
    );
    expect(facts.rows).toEqual([
      { field: 'age', source: 'onboarding', confirmed: true },
      { field: 'food_allergies', source: 'chat', confirmed: false },
      { field: 'goal', source: 'onboarding', confirmed: true },
    ]);
    await asUser(u, 'SELECT confirm_my_profile_fact($1)', ['food_allergies']);
    const confirmed = await db.query<{ confirmed: boolean }>(
      "SELECT confirmed FROM profile_facts WHERE user_id = $1 AND field = 'food_allergies'",
      [u.userId],
    );
    expect(confirmed.rows[0]!.confirmed).toBe(true);

    // Deleting a fact clears it (or resets a required field to its default).
    await asUser(u, 'SELECT * FROM update_my_profile($1)', [
      { food_allergies: null, meals_per_day: null },
    ]);
    const row = await db.query<{ food_allergies: string | null; meals_per_day: number }>(
      'SELECT food_allergies, meals_per_day FROM users WHERE id = $1',
      [u.userId],
    );
    expect(row.rows[0]).toEqual({ food_allergies: null, meals_per_day: 3 });
    const gone = await db.query(
      "SELECT 1 FROM profile_facts WHERE user_id = $1 AND field = 'food_allergies'",
      [u.userId],
    );
    expect(gone.rows).toEqual([]);
  });

  it('refuses fields that are not profile facts', async () => {
    const u = await createUser(db);
    for (const patch of [
      { is_premium: true },
      { daily_calorie_target: 900 },
      { auth_id: u.authId },
    ]) {
      await expect(asUser(u, 'SELECT * FROM update_my_profile($1)', [patch])).rejects.toThrow(
        /unknown profile field/,
      );
    }
    await expect(
      asUser(u, 'SELECT * FROM update_my_profile($1, $2)', [{ age: 30 }, 'weight_log']),
    ).rejects.toThrow(/unknown source/);
  });

  it('a new latest weight log updates the weight and the targets', async () => {
    const u = await createUser(db);
    await asUser(u, 'SELECT * FROM update_my_profile($1)', [
      {
        age: 30,
        sex: 'male',
        height_cm: 175,
        weight_kg: 90,
        activity_level: 'light',
        goal: 'lose_weight',
      },
    ]);
    const before = await db.query<{ daily_calorie_target: number }>(
      'SELECT daily_calorie_target FROM users WHERE id = $1',
      [u.userId],
    );
    await asUser(
      u,
      `INSERT INTO weight_logs (user_id, log_date, weight_kg) VALUES ($1, ${today}, 85)`,
      [u.userId],
    );
    // An older entry must not overwrite the current weight.
    await asUser(
      u,
      `INSERT INTO weight_logs (user_id, log_date, weight_kg) VALUES ($1, ${today} - 30, 95)`,
      [u.userId],
    );
    const after = await db.query<{ weight_kg: string; daily_calorie_target: number }>(
      'SELECT weight_kg, daily_calorie_target FROM users WHERE id = $1',
      [u.userId],
    );
    expect(Number(after.rows[0]!.weight_kg)).toBe(85);
    expect(after.rows[0]!.daily_calorie_target).toBeLessThan(before.rows[0]!.daily_calorie_target);
    // Correcting today's entry (the app upserts one row per day) counts too.
    await asUser(
      u,
      `INSERT INTO weight_logs (user_id, log_date, weight_kg) VALUES ($1, ${today}, 84)
       ON CONFLICT (user_id, log_date) DO UPDATE SET weight_kg = EXCLUDED.weight_kg`,
      [u.userId],
    );
    const corrected = await db.query<{ weight_kg: string }>(
      'SELECT weight_kg FROM users WHERE id = $1',
      [u.userId],
    );
    expect(Number(corrected.rows[0]!.weight_kg)).toBe(84);
    const fact = await db.query<{ source: string }>(
      "SELECT source FROM profile_facts WHERE user_id = $1 AND field = 'weight_kg'",
      [u.userId],
    );
    expect(fact.rows[0]!.source).toBe('weight_log');
  });

  it('judges a past day against the target it had that day', async () => {
    const u = await createUser(db);
    await db.query(
      `UPDATE users SET age = 30, sex = 'female', height_cm = 165, weight_kg = 65,
         activity_level = 'moderate', goal = 'maintain' WHERE id = $1`,
      [u.userId],
    );
    // Thirty days ago the target was 1,000 kcal; today it is 2,120.
    await db.query(
      `INSERT INTO daily_targets (user_id, effective_from, goal, calorie_target, protein_target_g, water_target_glasses)
       VALUES ($1, ${today} - 30, 'maintain', 1000, 60, 8)`,
      [u.userId],
    );
    await db.query(
      `INSERT INTO food_logs (user_id, client_uuid, log_date, calories_snapshot, quantity)
       VALUES ($1, gen_random_uuid(), ${today} - 10, 1000, 1)`,
      [u.userId],
    );
    const r = await db.query<{ primary_goal_ok: boolean }>(
      `SELECT primary_goal_ok FROM daily_goal_success($1, ${today} - 10, ${today} - 10)`,
      [u.userId],
    );
    expect(r.rows[0]!.primary_goal_ok).toBe(true);
  });

  it('keeps pains private to their owner', async () => {
    const a = await createUser(db);
    const b = await createUser(db);
    await asUser(
      a,
      "INSERT INTO user_pains (user_id, body_part, severity) VALUES ($1, 'knee', 2)",
      [a.userId],
    );
    const seen = await asUser(b, 'SELECT * FROM user_pains');
    expect(seen.rows).toEqual([]);
    await expect(
      asUser(b, "INSERT INTO user_pains (user_id, body_part, severity) VALUES ($1, 'back', 1)", [
        a.userId,
      ]),
    ).rejects.toThrow(/row-level security/);
  });
});
