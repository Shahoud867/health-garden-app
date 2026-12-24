-- Phase 8: a true streak, personal usual foods, and reminders at a time the
-- user picks. Also caps one water entry, so a single tap cannot claim a day.
--
-- Rules (docs/garden-rules.md):
--   * A day is active when the user logged anything that day: food, water,
--     a workout or weight (Karachi date).
--   * Today does not break a streak until it is over.
--   * One missed day between two active days is a rest day and keeps the
--     streak, at most one rest day in any 7 days. Two missed days in a row
--     end it. Rest days do not add to the count.
--   * Nothing is taken away: the streak is a display, the garden never wilts.

-- ------------------------------------------------------------
-- 1. Streak
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION streak_for_user(p_user_id UUID) RETURNS JSONB AS $$
DECLARE
  v_today DATE := (now() AT TIME ZONE 'Asia/Karachi')::date;
  v_active DATE[];
  v_rest DATE[] := '{}';
  v_count INT := 0;
  v_last_rest DATE;
  d DATE;
  v_week JSONB := '[]'::jsonb;
  i INT;
  v_day DATE;
BEGIN
  SELECT COALESCE(array_agg(DISTINCT x.log_date), '{}') INTO v_active
  FROM (
    SELECT log_date FROM food_logs WHERE user_id = p_user_id AND log_date BETWEEN v_today - 400 AND v_today
    UNION ALL
    SELECT log_date FROM water_logs WHERE user_id = p_user_id AND log_date BETWEEN v_today - 400 AND v_today
    UNION ALL
    SELECT log_date FROM workout_logs WHERE user_id = p_user_id AND log_date BETWEEN v_today - 400 AND v_today
    UNION ALL
    SELECT log_date FROM weight_logs WHERE user_id = p_user_id AND log_date BETWEEN v_today - 400 AND v_today
  ) x;

  d := v_today;
  IF NOT (v_today = ANY (v_active)) THEN
    d := v_today - 1; -- today is still open
  END IF;

  LOOP
    EXIT WHEN d < v_today - 400;
    IF d = ANY (v_active) THEN
      v_count := v_count + 1;
    ELSIF (d - 1) = ANY (v_active)
      AND (v_count > 0 OR d + 1 = v_today)
      AND (v_last_rest IS NULL OR v_last_rest - d >= 7) THEN
      v_last_rest := d;
      v_rest := v_rest || d;
    ELSE
      EXIT;
    END IF;
    d := d - 1;
  END LOOP;

  FOR i IN REVERSE 6..0 LOOP
    v_day := v_today - i;
    v_week := v_week || jsonb_build_object(
      'date', v_day,
      'status', CASE
        WHEN v_day = ANY (v_active) THEN 'active'
        WHEN v_day = ANY (v_rest) THEN 'rest'
        WHEN v_day = v_today THEN 'open'
        ELSE 'missed'
      END);
  END LOOP;

  RETURN jsonb_build_object(
    'current', v_count,
    'rest_days', cardinality(v_rest),
    'today_logged', v_today = ANY (v_active),
    'week', v_week);
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public;
REVOKE EXECUTE ON FUNCTION streak_for_user(UUID) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION my_streak() RETURNS JSONB AS $$
  SELECT streak_for_user(u.id) FROM users u WHERE u.auth_id = auth.uid()
$$ LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public;
REVOKE EXECUTE ON FUNCTION my_streak() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION my_streak() TO authenticated;

-- ------------------------------------------------------------
-- 2. Usual foods: what this user logged most in the last 60 days, then
--    common staples to fill the list for someone new. Runs as the caller,
--    so row-level security limits it to the caller's own logs.
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION my_usual_foods(p_limit INT DEFAULT 6) RETURNS SETOF foods AS $$
  WITH me AS (
    SELECT id FROM users WHERE auth_id = auth.uid()
  ),
  mine AS (
    SELECT fl.food_id, COUNT(*) AS n, MAX(fl.created_at) AS last_at
    FROM food_logs fl JOIN me ON fl.user_id = me.id
    WHERE fl.food_id IS NOT NULL
      AND fl.log_date >= (now() AT TIME ZONE 'Asia/Karachi')::date - 60
    GROUP BY fl.food_id
  ),
  staples AS (
    SELECT f.id, s.ord
    FROM unnest(ARRAY[
      'hg_chapati', 'hg_doodh_patti', 'hg_daal_tarka', 'hg_plain_rice', 'fndds_egg_boiled',
      'usda_dahi', 'usda_banana', 'hg_aloo_gobi', 'usda_milk_whole', 'indb_asc097'
    ]) WITH ORDINALITY AS s (k, ord)
    JOIN foods f ON f.source_key = s.k
  )
  SELECT f.*
  FROM foods f
  LEFT JOIN mine ON mine.food_id = f.id
  LEFT JOIN staples st ON st.id = f.id
  WHERE f.is_active AND (mine.food_id IS NOT NULL OR st.id IS NOT NULL)
  ORDER BY (mine.food_id IS NULL), mine.n DESC NULLS LAST, mine.last_at DESC NULLS LAST, st.ord
  LIMIT LEAST(GREATEST(COALESCE(p_limit, 6), 1), 20)
$$ LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public;
REVOKE EXECUTE ON FUNCTION my_usual_foods(INT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION my_usual_foods(INT) TO authenticated;

-- ------------------------------------------------------------
-- 3. Reminders at a time the user picks, between 07:00 and 22:00
--    Karachi time, at most one a day, only on a day with nothing logged.
-- ------------------------------------------------------------
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS reminder_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS reminder_time TIME NOT NULL DEFAULT '20:00'
    CHECK (reminder_time BETWEEN '07:00' AND '22:00'),
  ADD COLUMN IF NOT EXISTS last_reminded_on DATE;

-- Everyone who already allowed notifications was getting the old 18:00
-- nudge; keep that for them.
UPDATE users u SET reminder_enabled = TRUE, reminder_time = '18:00'
WHERE EXISTS (SELECT 1 FROM push_tokens pt WHERE pt.user_id = u.id);

CREATE OR REPLACE FUNCTION set_my_reminder(p_enabled BOOLEAN, p_time TIME DEFAULT NULL)
RETURNS JSONB AS $$
DECLARE
  v_out JSONB;
BEGIN
  IF p_enabled IS NULL THEN
    RAISE EXCEPTION 'enabled is required' USING ERRCODE = 'invalid_parameter_value';
  END IF;
  IF p_time IS NOT NULL AND (p_time < '07:00' OR p_time > '22:00') THEN
    RAISE EXCEPTION 'reminder time must be between 07:00 and 22:00' USING ERRCODE = 'check_violation';
  END IF;
  UPDATE users
    SET reminder_enabled = p_enabled,
        reminder_time = COALESCE(date_trunc('minute', DATE '2000-01-01' + p_time)::time, reminder_time)
    WHERE auth_id = auth.uid()
    RETURNING jsonb_build_object('enabled', reminder_enabled, 'time', to_char(reminder_time, 'HH24:MI'))
    INTO v_out;
  IF v_out IS NULL THEN
    RAISE EXCEPTION 'no profile' USING ERRCODE = 'no_data_found';
  END IF;
  RETURN v_out;
END;
$$ LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public;
REVOKE EXECUTE ON FUNCTION set_my_reminder(BOOLEAN, TIME) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION set_my_reminder(BOOLEAN, TIME) TO authenticated;

-- Claims (and marks) the reminders that are due now, so a retry or an
-- overlapping run never sends the same person two in a day. Service role only.
-- p_now exists for tests; the job always uses the real clock.
CREATE OR REPLACE FUNCTION claim_due_reminders(p_now TIMESTAMPTZ DEFAULT now())
RETURNS TABLE (user_id UUID, endpoint TEXT, p256dh TEXT, auth TEXT, language TEXT) AS $$
DECLARE
  v_today DATE := (p_now AT TIME ZONE 'Asia/Karachi')::date;
  v_now TIME := (p_now AT TIME ZONE 'Asia/Karachi')::time;
BEGIN
  RETURN QUERY
  WITH due AS (
    UPDATE users u SET last_reminded_on = v_today
    WHERE u.reminder_enabled
      AND u.reminder_time <= v_now
      AND (u.last_reminded_on IS NULL OR u.last_reminded_on < v_today)
      AND EXISTS (SELECT 1 FROM push_tokens pt WHERE pt.user_id = u.id)
      AND NOT EXISTS (SELECT 1 FROM food_logs f WHERE f.user_id = u.id AND f.log_date = v_today)
      AND NOT EXISTS (SELECT 1 FROM water_logs w WHERE w.user_id = u.id AND w.log_date = v_today)
      AND NOT EXISTS (SELECT 1 FROM workout_logs w WHERE w.user_id = u.id AND w.log_date = v_today)
      AND NOT EXISTS (SELECT 1 FROM weight_logs w WHERE w.user_id = u.id AND w.log_date = v_today)
    RETURNING u.id, u.language
  )
  SELECT pt.user_id, pt.endpoint::TEXT, pt.p256dh::TEXT, pt.auth::TEXT, COALESCE(due.language, 'en')::TEXT
  FROM due JOIN push_tokens pt ON pt.user_id = due.id;
END;
$$ LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public;
REVOKE EXECUTE ON FUNCTION claim_due_reminders(TIMESTAMPTZ) FROM PUBLIC, anon, authenticated;

DROP FUNCTION IF EXISTS find_inactive_users_for_nudge();

-- Every 15 minutes instead of once at 18:00, so each user's own time is met.
SELECT cron.unschedule('engagement-nudge');
SELECT cron.schedule(
  'engagement-nudge', '*/15 * * * *',
  $$ SELECT invoke_edge_function('notify-inactive-users'); $$
);

-- ------------------------------------------------------------
-- 4. One water entry is at most 10 glasses (2.5 litres), down from 30
--    (0016). More is still possible across entries; one entry cannot claim
--    a whole day. The app logs one glass per tap.
-- ------------------------------------------------------------
ALTER TABLE water_logs DROP CONSTRAINT water_logs_glasses_max;
ALTER TABLE water_logs
  ADD CONSTRAINT water_logs_glasses_max CHECK (glasses_logged <= 10) NOT VALID;

-- ------------------------------------------------------------
-- 5. The garden counts days by the Karachi date it computes itself, as
--    enforce_log_date_window already does, instead of trusting the session
--    time zone (CURRENT_DATE). Body otherwise unchanged from 0005.
-- ------------------------------------------------------------
ALTER TABLE garden_state ALTER COLUMN cycle_started_on SET DEFAULT ((now() AT TIME ZONE 'Asia/Karachi')::date);

CREATE OR REPLACE FUNCTION sync_garden_state(p_user_id UUID) RETURNS VOID AS $$
DECLARE
  goal RECORD;
  v_today DATE := (now() AT TIME ZONE 'Asia/Karachi')::date;
  v_qualifying INT;
  v_graduation_date DATE;
  v_next_index INT;
  v_today_ok BOOLEAN;
BEGIN
  PERFORM 1 FROM users WHERE id = p_user_id FOR UPDATE;

  FOR goal IN
    SELECT id, goal_type, plant_type, cycle_started_on
    FROM garden_state WHERE user_id = p_user_id
    ORDER BY goal_type
  LOOP
    LOOP
      SELECT COUNT(*) INTO v_qualifying
      FROM daily_goal_success(p_user_id, goal.cycle_started_on, v_today) d
      WHERE CASE goal.goal_type
        WHEN 'hydration' THEN d.hydration_ok
        WHEN 'sugar_free' THEN d.sugar_free_ok
        WHEN 'protein' THEN d.primary_goal_ok
        WHEN 'movement' THEN d.movement_ok
        WHEN 'consistency' THEN d.consistency_ok
      END;

      EXIT WHEN v_qualifying < 3;

      SELECT d.log_date INTO v_graduation_date
      FROM daily_goal_success(p_user_id, goal.cycle_started_on, v_today) d
      WHERE CASE goal.goal_type
        WHEN 'hydration' THEN d.hydration_ok
        WHEN 'sugar_free' THEN d.sugar_free_ok
        WHEN 'protein' THEN d.primary_goal_ok
        WHEN 'movement' THEN d.movement_ok
        WHEN 'consistency' THEN d.consistency_ok
      END
      ORDER BY d.log_date
      OFFSET 2 LIMIT 1;

      SELECT COUNT(*) INTO v_next_index FROM permanent_garden WHERE user_id = p_user_id;

      INSERT INTO permanent_garden (user_id, plant_type, board_number, slot_index, completed_on)
      VALUES (p_user_id, goal.plant_type, v_next_index / 25, v_next_index % 25, v_graduation_date);

      goal.cycle_started_on := v_graduation_date + 1;
      UPDATE garden_state SET cycle_started_on = goal.cycle_started_on WHERE id = goal.id;
    END LOOP;

    SELECT CASE goal.goal_type
      WHEN 'hydration' THEN d.hydration_ok
      WHEN 'sugar_free' THEN d.sugar_free_ok
      WHEN 'protein' THEN d.primary_goal_ok
      WHEN 'movement' THEN d.movement_ok
      WHEN 'consistency' THEN d.consistency_ok
    END INTO v_today_ok
    FROM daily_goal_success(p_user_id, v_today, v_today) d;

    UPDATE garden_state
      SET current_stage = v_qualifying,
          is_dormant_today = NOT COALESCE(v_today_ok, FALSE)
      WHERE id = goal.id;
  END LOOP;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;
REVOKE EXECUTE ON FUNCTION sync_garden_state(UUID) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION seed_garden_state_for_new_user(p_user_id UUID) RETURNS VOID AS $$
DECLARE
  v_today DATE := (now() AT TIME ZONE 'Asia/Karachi')::date;
BEGIN
  INSERT INTO garden_state (user_id, goal_type, plant_type, cycle_started_on)
  VALUES
    (p_user_id, 'hydration',   'mint',        v_today),
    (p_user_id, 'sugar_free',  'cactus',      v_today),
    (p_user_id, 'protein',     'wheat_stalk', v_today),
    (p_user_id, 'movement',    'sapling',     v_today),
    (p_user_id, 'consistency', 'succulent',   v_today)
  ON CONFLICT (user_id, goal_type) DO NOTHING;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;
