/**
 * Phase 8: the garden against its written rules (docs/garden-rules.md) on a
 * real Postgres engine: every plant, every stage, 3 days to grow, missed
 * days, deleted logs, changed targets, a full board, cheating, the true
 * streak, personal usual foods and reminders. All users are invented.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import type { PGlite } from '@electric-sql/pglite';
import { as, createUser, expectError, freshDb, type PgUser } from './harness';

let db: PGlite;
let a: PgUser;
let b: PgUser;

const today = "(now() AT TIME ZONE 'Asia/Karachi')::date";

beforeEach(async () => {
  db = await freshDb();
  a = await createUser(db);
  b = await createUser(db);
  for (const u of [a, b]) {
    // Fixed targets for every day in the tests: maintain at 2,000 kcal, 8 glasses.
    await db.query('DELETE FROM daily_targets WHERE user_id = $1', [u.userId]);
    await db.query(
      `INSERT INTO daily_targets (user_id, effective_from, goal, calorie_target, protein_target_g, water_target_glasses)
       VALUES ($1, ${today} - 60, 'maintain', 2000, 60, 8)`,
      [u.userId],
    );
    await db.query(`UPDATE garden_state SET cycle_started_on = ${today} - 30 WHERE user_id = $1`, [
      u.userId,
    ]);
  }
});

async function water(u: PgUser, glasses: number, day: number) {
  for (let left = glasses; left > 0; left -= 10) {
    await db.query(
      `INSERT INTO water_logs (user_id, client_uuid, log_date, glasses_logged)
       VALUES ($1, gen_random_uuid(), ${today} + $2::int, $3)`,
      [u.userId, day, Math.min(10, left)],
    );
  }
}
async function food(u: PgUser, kcal: number, day: number, sugar: 'Y' | 'N' | null = 'N') {
  await db.query(
    `INSERT INTO food_logs (user_id, client_uuid, log_date, calories_snapshot, protein_g_snapshot, sugar_flag_snapshot)
     VALUES ($1, gen_random_uuid(), ${today} + $2::int, $3, 20, $4)`,
    [u.userId, day, kcal, sugar],
  );
}
async function workout(u: PgUser, minutes: number, day: number) {
  await db.query(
    `INSERT INTO workout_logs (user_id, client_uuid, log_date, duration_min, calories_burned)
     VALUES ($1, gen_random_uuid(), ${today} + $2::int, $3, 50)`,
    [u.userId, day, minutes],
  );
}
async function plants(u: PgUser) {
  const r = await db.query<{ plant_type: string; board_number: number; slot_index: number }>(
    'SELECT plant_type, board_number, slot_index FROM permanent_garden WHERE user_id = $1 ORDER BY id',
    [u.userId],
  );
  return r.rows;
}
async function stage(u: PgUser, goal: string) {
  const r = await db.query<{ current_stage: number }>(
    'SELECT current_stage FROM garden_state WHERE user_id = $1 AND goal_type = $2',
    [u.userId, goal],
  );
  return r.rows[0].current_stage;
}

describe('every plant grows from its own habit in 3 qualifying days', () => {
  const cases: [string, string, (u: PgUser, day: number) => Promise<void>][] = [
    ['hydration', 'mint', (u, d) => water(u, 8, d)],
    ['sugar_free', 'cactus', (u, d) => food(u, 500, d, 'N')],
    ['protein', 'wheat_stalk', (u, d) => food(u, 2000, d, 'Y')],
    ['movement', 'sapling', (u, d) => workout(u, 20, d)],
    [
      'consistency',
      'succulent',
      async (u, d) => {
        await water(u, 8, d);
        await food(u, 2000, d, 'N');
        await workout(u, 20, d);
      },
    ],
  ];
  for (const [goal, plant, doDay] of cases) {
    it(`${goal} → ${plant}: stages 0, 1, 2, then a permanent plant`, async () => {
      expect(await stage(a, goal)).toBe(0);
      await doDay(a, -2);
      expect(await stage(a, goal)).toBe(1);
      await doDay(a, -1);
      expect(await stage(a, goal)).toBe(2);
      expect((await plants(a)).filter((p) => p.plant_type === plant)).toHaveLength(0);
      await doDay(a, 0);
      expect((await plants(a)).filter((p) => p.plant_type === plant)).toHaveLength(1);
      expect(await stage(a, goal)).toBe(0); // a fresh plant starts tomorrow
    });
  }
});

describe('fair rules', () => {
  it('missed days never undo growth: days -6, -3 and today still grow a plant', async () => {
    for (const d of [-6, -3, 0]) await water(a, 8, d);
    expect((await plants(a)).map((p) => p.plant_type)).toEqual(['mint']);
  });

  it('a day below the goal does not count, and the plant does not wilt', async () => {
    await water(a, 8, -2);
    await water(a, 7, -1);
    expect(await stage(a, 'hydration')).toBe(1);
  });

  it('deleting a log lowers the growing plant; an earned plant stays', async () => {
    await water(a, 8, -2);
    await water(a, 8, -1);
    expect(await stage(a, 'hydration')).toBe(2);
    await db.query(`DELETE FROM water_logs WHERE user_id = $1 AND log_date = ${today} - 1`, [
      a.userId,
    ]);
    expect(await stage(a, 'hydration')).toBe(1);

    await water(a, 8, -1);
    await water(a, 8, 0);
    expect(await plants(a)).toHaveLength(1);
    await db.query('DELETE FROM water_logs WHERE user_id = $1', [a.userId]);
    expect(await plants(a)).toHaveLength(1);
  });

  it('a past day is judged by the target in force that day', async () => {
    await water(a, 8, -1);
    await db.query(
      `INSERT INTO daily_targets (user_id, effective_from, goal, calorie_target, protein_target_g, water_target_glasses)
       VALUES ($1, ${today}, 'maintain', 2000, 60, 12)`,
      [a.userId],
    );
    await water(a, 8, 0);
    const r = await db.query<{ d: number; ok: boolean }>(
      `SELECT log_date - ${today} AS d, hydration_ok AS ok FROM daily_goal_success($1, ${today} - 1, ${today}) ORDER BY 1`,
      [a.userId],
    );
    expect(r.rows).toEqual([
      { d: -1, ok: true },
      { d: 0, ok: false },
    ]);
  });

  it('eating far too little never counts toward a weight-loss plant', async () => {
    await db.query(
      `UPDATE daily_targets SET goal = 'lose_weight', calorie_target = 1600 WHERE user_id = $1`,
      [a.userId],
    );
    for (const d of [-2, -1, 0]) await food(a, 600, d, 'N');
    expect((await plants(a)).filter((p) => p.plant_type === 'wheat_stalk')).toHaveLength(0);
    for (const d of [-2, -1, 0]) await food(a, 700, d, 'N'); // 1,300 kcal: 81% of target
    expect((await plants(a)).filter((p) => p.plant_type === 'wheat_stalk')).toHaveLength(1);
  });

  it('a full board of 25 starts a second board', async () => {
    for (let i = 0; i < 25; i++) {
      await db.query(
        `INSERT INTO permanent_garden (user_id, plant_type, board_number, slot_index, completed_on)
         VALUES ($1, 'cactus', 0, $2, ${today} - 40)`,
        [a.userId, i],
      );
    }
    for (const d of [-2, -1, 0]) await water(a, 8, d);
    const last = (await plants(a)).at(-1);
    expect(last).toEqual({ plant_type: 'mint', board_number: 1, slot_index: 0 });
  });
});

describe('cheating does not grow plants', () => {
  it('logging the same day many times counts once', async () => {
    for (let i = 0; i < 3; i++) await water(a, 8, 0);
    expect(await stage(a, 'hydration')).toBe(1);
    expect(await plants(a)).toHaveLength(0);
  });

  it('tomorrow (allowed for time-zone slack) does not count yet', async () => {
    for (const d of [-1, 0, 1]) await water(a, 8, d);
    expect(await plants(a)).toHaveLength(0);
    expect(await stage(a, 'hydration')).toBe(2);
  });

  it('one water entry cannot claim more than 10 glasses', async () => {
    const msg = await expectError(
      db.query(
        `INSERT INTO water_logs (user_id, client_uuid, log_date, glasses_logged)
         VALUES ($1, gen_random_uuid(), ${today}, 11)`,
        [a.userId],
      ),
    );
    expect(msg).toMatch(/water_logs_glasses_max/);
  });

  it('a user cannot plant, edit growth or run the engine directly', async () => {
    const tries = [
      `INSERT INTO permanent_garden (user_id, plant_type, slot_index, completed_on) VALUES ('${a.userId}', 'mint', 0, ${today})`,
      `UPDATE garden_state SET current_stage = 2 WHERE user_id = '${a.userId}'`,
      `SELECT sync_garden_state('${a.userId}')`,
      `SELECT streak_for_user('${b.userId}')`,
      'SELECT * FROM claim_due_reminders()',
    ];
    for (const sql of tries) {
      const msg = await as(db, 'authenticated', a.authId, (tx) => expectError(tx.query(sql)), {
        rollback: true,
      }).catch((e: Error) => e.message);
      expect(msg).toMatch(/permission denied|row-level security|violates/);
    }
    const r = await db.query('SELECT current_stage FROM garden_state WHERE user_id = $1', [
      a.userId,
    ]);
    expect(r.rows.every((x) => (x as { current_stage: number }).current_stage === 0)).toBe(true);
  });
});

describe('true streak', () => {
  async function activeOn(u: PgUser, days: number[]) {
    for (const d of days) await water(u, 1, d);
  }
  async function streak(u: PgUser) {
    return as(db, 'authenticated', u.authId, async (tx) => {
      const r = await tx.query<
        {
          s: {
            current: number;
            rest_days: number;
            today_logged: boolean;
            week: { status: string }[];
          };
        }
      >(
        'SELECT my_streak() AS s',
      );
      return r.rows[0].s;
    });
  }

  const cases: [string, number[], number, number][] = [
    ['nothing logged', [], 0, 0],
    ['three days in a row', [0, -1, -2], 3, 0],
    ['today still open does not break it', [-1, -2], 2, 0],
    ['one missed day is a rest day', [0, -2], 2, 1],
    ['yesterday missed, today open: still alive', [-2, -3], 2, 1],
    ['two rest days within 7 days: the older one ends it', [0, -2, -4], 2, 1],
    ['two missed days in a row end it', [0, -3, -4], 1, 0],
    ['rest days a week apart both count', [0, -1, -2, -4, -5, -6, -7, -8, -9, -11, -12], 11, 2],
  ];
  for (const [name, days, current, rest] of cases) {
    it(name, async () => {
      await activeOn(a, days);
      const s = await streak(a);
      expect([s.current, s.rest_days]).toEqual([current, rest]);
      expect(s.week).toHaveLength(7);
      expect(s.today_logged).toBe(days.includes(0));
    });
  }

  it('food, workouts and weight count as active too, and only your own', async () => {
    await food(a, 300, 0);
    await workout(a, 5, -1);
    await db.query(
      `INSERT INTO weight_logs (user_id, log_date, weight_kg) VALUES ($1, ${today} - 2, 70)`,
      [a.userId],
    );
    await activeOn(b, [0, -1, -2, -3, -4]);
    expect((await streak(a)).current).toBe(3);
  });

  it('the week shows active, rest, missed and open days', async () => {
    await activeOn(a, [-1, -3, -6]);
    const s = await streak(a);
    expect(s.week.map((d) => d.status)).toEqual([
      'active',
      'missed',
      'missed',
      'active',
      'rest',
      'active',
      'open',
    ]);
  });
});

describe('usual foods', () => {
  async function foodId(key: string) {
    const r = await db.query<{ id: number }>('SELECT id FROM foods WHERE source_key = $1', [key]);
    return r.rows[0].id;
  }
  async function logFood(u: PgUser, id: number, times: number) {
    for (let i = 0; i < times; i++) {
      await db.query(
        `INSERT INTO food_logs (user_id, client_uuid, food_id, log_date, calories_snapshot)
         VALUES ($1, gen_random_uuid(), $2, ${today}, 100)`,
        [u.userId, id],
      );
    }
  }
  async function usuals(u: PgUser) {
    return as(db, 'authenticated', u.authId, async (tx) => {
      const r = await tx.query<{ source_key: string }>('SELECT source_key FROM my_usual_foods(6)');
      return r.rows.map((x) => x.source_key);
    });
  }

  it('a new user sees common staples', async () => {
    expect(await usuals(a)).toEqual([
      'hg_chapati',
      'hg_doodh_patti',
      'hg_daal_tarka',
      'hg_plain_rice',
      'fndds_egg_boiled',
      'usda_dahi',
    ]);
  });

  it('your most logged foods come first, never anyone else’s', async () => {
    const mash = await foodId('pk_lab_mash_bean');
    const apple = await foodId('usda_apple');
    const yogurt = await foodId('usda_dahi_lowfat');
    await logFood(a, apple, 1);
    await logFood(a, mash, 3);
    await logFood(b, yogurt, 9);
    const mine = await usuals(a);
    expect(mine.slice(0, 2)).toEqual(['pk_lab_mash_bean', 'usda_apple']);
    expect(mine).not.toContain('usda_dahi_lowfat');
    expect(mine).toHaveLength(6);
  });
});

describe('reminders', () => {
  const at = (hhmm: string) => `(${today} + time '${hhmm}') AT TIME ZONE 'Asia/Karachi'`;

  async function subscribe(u: PgUser, time: string) {
    await as(
      db,
      'authenticated',
      u.authId,
      (tx) => tx.query('SELECT set_my_reminder(true, $1)', [time]),
    );
    await db.query(
      "INSERT INTO push_tokens (user_id, endpoint, p256dh, auth) VALUES ($1, $2, 'p', 'a')",
      [u.userId, `https://push.example/${u.userId}`],
    );
  }
  async function claim(hhmm: string) {
    const r = await db.query<{ user_id: string }>(
      `SELECT user_id FROM claim_due_reminders(${at(hhmm)})`,
    );
    return r.rows.map((x) => x.user_id);
  }

  it('only between 07:00 and 22:00', async () => {
    for (const t of ['06:59', '22:01', '03:00']) {
      const msg = await as(
        db,
        'authenticated',
        a.authId,
        (tx) => expectError(tx.query('SELECT set_my_reminder(true, $1)', [t])),
        { rollback: true },
      );
      expect(msg).toMatch(/between 07:00 and 22:00/);
    }
    const ok = await as(
      db,
      'authenticated',
      a.authId,
      async (tx) =>
        (await tx.query<{ r: unknown }>("SELECT set_my_reminder(true, '21:30') AS r")).rows[0].r,
    );
    expect(ok).toEqual({ enabled: true, time: '21:30' });
  });

  it('due at the chosen time, once a day, not before', async () => {
    await subscribe(a, '19:00');
    expect(await claim('18:45')).toEqual([]);
    expect(await claim('19:00')).toEqual([a.userId]);
    expect(await claim('19:15')).toEqual([]);
  });

  it('no reminder on a day already logged, or when turned off', async () => {
    await subscribe(a, '08:00');
    await subscribe(b, '08:00');
    await water(a, 1, 0);
    await as(db, 'authenticated', b.authId, (tx) => tx.query('SELECT set_my_reminder(false)'));
    expect(await claim('09:00')).toEqual([]);
  });
});
