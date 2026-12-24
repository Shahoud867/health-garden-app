-- ============================================================
-- 0016: data integrity, payment atomicity, premium entitlement,
-- account erasure and garden fairness.
--
-- Every change here is covered by supabase/tests/pglite/db-money.test.ts.
-- New constraints are added NOT VALID so that a deploy never fails on old
-- rows; they still apply to every insert and update from now on.
-- ============================================================

-- ------------------------------------------------------------
-- 1. Privileges. 0001 granted ALL on every table to anon and
--    authenticated (including TRUNCATE, which ignores RLS). Clients only
--    ever need SELECT plus writes on their own log tables and profile.
-- ------------------------------------------------------------
REVOKE TRUNCATE, REFERENCES, TRIGGER ON ALL TABLES IN SCHEMA public FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE TRUNCATE, REFERENCES, TRIGGER ON TABLES FROM anon, authenticated;

REVOKE INSERT, UPDATE, DELETE ON
  subscriptions, payment_intents, payment_gateway_transactions,
  garden_state, permanent_garden, audit_log, daily_ai_usage, ai_plans,
  app_config, organizations, organization_members,
  condition_programs, condition_program_content, foods, recipes, exercises
FROM anon, authenticated;

-- Writes to own logs are for signed-in users only.
REVOKE INSERT, UPDATE, DELETE ON food_logs, workout_logs, water_logs, weight_logs, symptom_logs, push_tokens
FROM anon;

-- users: no client INSERT/DELETE (rows come from the auth trigger and go
-- with the auth user); UPDATE only on profile columns, never on auth_id,
-- is_premium, premium_started_at or created_at.
REVOKE INSERT, UPDATE, DELETE ON users FROM anon, authenticated;
GRANT UPDATE (
  full_name, age, sex, height_cm, weight_kg, activity_level, goal, conditions,
  daily_calorie_target, daily_protein_target_g, daily_water_target_glasses,
  food_allergies, disliked_food_tags, daily_food_budget_pkr, meals_per_day,
  workout_days_per_week, workout_session_minutes, equipment_access
) ON users TO authenticated;

-- The direct-insert policy let any user skip Turnstile, the rate limit and
-- the price (N6). Intents are created only by submit_payment_intent below.
DROP POLICY IF EXISTS "Users submit own payment intents" ON payment_intents;

-- ------------------------------------------------------------
-- 2. Value limits (N14).
-- ------------------------------------------------------------
-- The limits are added NOT VALID, but every later UPDATE of a row rechecks
-- them, so a profile the old app saved (age 13 was allowed; height, weight
-- and targets had no limits) would make every later change to that user
-- fail, including 0024's own UPDATE. Clear the impossible values first: the
-- app asks for any missing profile value again; nothing is guessed.
UPDATE users SET
  age = CASE WHEN age BETWEEN 16 AND 100 THEN age END,
  height_cm = CASE WHEN height_cm BETWEEN 90 AND 250 THEN height_cm END,
  weight_kg = CASE WHEN weight_kg BETWEEN 20 AND 350 THEN weight_kg END,
  daily_calorie_target = CASE WHEN daily_calorie_target BETWEEN 800 AND 6000
    THEN daily_calorie_target END,
  daily_protein_target_g = CASE WHEN daily_protein_target_g BETWEEN 10 AND 400
    THEN daily_protein_target_g END,
  full_name = left(full_name, 100),
  sex = CASE WHEN sex IN ('male', 'female', 'other', 'prefer_not') THEN sex END,
  activity_level = CASE WHEN activity_level IN
    ('sedentary', 'light', 'moderate', 'active', 'very_active') THEN activity_level END
WHERE NOT (age BETWEEN 16 AND 100) OR NOT (height_cm BETWEEN 90 AND 250)
   OR NOT (weight_kg BETWEEN 20 AND 350)
   OR NOT (daily_calorie_target BETWEEN 800 AND 6000)
   OR NOT (daily_protein_target_g BETWEEN 10 AND 400)
   OR char_length(full_name) > 100
   OR sex NOT IN ('male', 'female', 'other', 'prefer_not')
   OR activity_level NOT IN ('sedentary', 'light', 'moderate', 'active', 'very_active');

ALTER TABLE users
  ADD CONSTRAINT users_age_range CHECK (age BETWEEN 16 AND 100) NOT VALID, -- Privacy Policy: 16+
  ADD CONSTRAINT users_height_range CHECK (height_cm BETWEEN 90 AND 250) NOT VALID,
  ADD CONSTRAINT users_weight_range CHECK (weight_kg BETWEEN 20 AND 350) NOT VALID,
  ADD CONSTRAINT users_calorie_target_range CHECK (daily_calorie_target BETWEEN 800 AND 6000) NOT VALID,
  ADD CONSTRAINT users_protein_target_range CHECK (daily_protein_target_g BETWEEN 10 AND 400) NOT VALID,
  ADD CONSTRAINT users_full_name_len CHECK (char_length(full_name) <= 100) NOT VALID,
  ADD CONSTRAINT users_sex_values CHECK (sex IN ('male', 'female', 'other', 'prefer_not')) NOT VALID,
  ADD CONSTRAINT users_activity_values CHECK (
    activity_level IN ('sedentary', 'light', 'moderate', 'active', 'very_active')) NOT VALID;

ALTER TABLE food_logs
  ADD CONSTRAINT food_logs_kcal_range CHECK (calories_snapshot BETWEEN 0 AND 5000) NOT VALID,
  ADD CONSTRAINT food_logs_protein_range CHECK (protein_g_snapshot BETWEEN 0 AND 400) NOT VALID,
  ADD CONSTRAINT food_logs_quantity_max CHECK (quantity <= 50) NOT VALID;
ALTER TABLE workout_logs
  ADD CONSTRAINT workout_logs_duration_max CHECK (duration_min <= 600) NOT VALID,
  ADD CONSTRAINT workout_logs_kcal_range CHECK (calories_burned BETWEEN 0 AND 3000) NOT VALID;
ALTER TABLE water_logs
  ADD CONSTRAINT water_logs_glasses_max CHECK (glasses_logged <= 30) NOT VALID;
ALTER TABLE weight_logs
  ADD CONSTRAINT weight_logs_range CHECK (weight_kg BETWEEN 20 AND 350) NOT VALID;

-- A log may be dated up to a year back and one day ahead (a phone whose
-- clock is just past midnight). CHECK cannot use CURRENT_DATE, so a trigger.
CREATE OR REPLACE FUNCTION enforce_log_date_window() RETURNS TRIGGER AS $$
DECLARE
  v_today DATE := (now() AT TIME ZONE 'Asia/Karachi')::date;
BEGIN
  IF NEW.log_date > v_today + 1 OR NEW.log_date < v_today - 366 THEN
    RAISE EXCEPTION 'log_date % is outside the allowed window', NEW.log_date
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['food_logs', 'workout_logs', 'water_logs', 'weight_logs'] LOOP
    EXECUTE format(
      'CREATE TRIGGER trg_%1$s_date_window BEFORE INSERT OR UPDATE OF log_date ON %1$s
       FOR EACH ROW EXECUTE FUNCTION enforce_log_date_window()', t);
  END LOOP;
END $$;

-- ------------------------------------------------------------
-- 3. Account erasure (A1). Plants stay immutable while the account
--    exists; when the owning users row is gone (the ON DELETE CASCADE
--    from auth.users), the cascade may remove them. The log trigger
--    also stops recomputing a garden that is being erased.
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION reject_permanent_garden_mutation() RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'DELETE' AND NOT EXISTS (SELECT 1 FROM users WHERE id = OLD.user_id) THEN
    RETURN OLD;
  END IF;
  RAISE EXCEPTION 'permanent_garden is insert-only; % is not permitted', TG_OP;
END;
$$ LANGUAGE plpgsql SET search_path = public;

CREATE OR REPLACE FUNCTION on_log_change() RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF EXISTS (SELECT 1 FROM users WHERE id = OLD.user_id) THEN
      PERFORM sync_garden_state(OLD.user_id);
    END IF;
    RETURN OLD;
  END IF;
  PERFORM sync_garden_state(NEW.user_id);
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- ------------------------------------------------------------
-- 4. Premium price, periods and entitlement (A4, N6).
-- ------------------------------------------------------------
INSERT INTO app_config (key, value) VALUES ('premium_price_pkr', '299'::jsonb)
ON CONFLICT (key) DO NOTHING;

CREATE OR REPLACE FUNCTION premium_price_pkr() RETURNS INT AS $$
  SELECT COALESCE((SELECT (value #>> '{}')::int FROM app_config WHERE key = 'premium_price_pkr'), 299)
$$ LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public;

ALTER TABLE subscriptions
  ADD COLUMN payment_intent_id BIGINT UNIQUE REFERENCES payment_intents (id) ON DELETE SET NULL,
  ADD COLUMN gateway_transaction_id BIGINT UNIQUE REFERENCES payment_gateway_transactions (id) ON DELETE SET NULL;

-- One wallet reference can pay for one intent only (a rejected one may be retried).
CREATE UNIQUE INDEX uniq_payment_intent_reference
  ON payment_intents (method, lower(user_submitted_reference))
  WHERE status <> 'rejected';

CREATE OR REPLACE FUNCTION user_is_premium(p_user_id UUID) RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1 FROM subscriptions
    WHERE user_id = p_user_id AND status = 'active'
      AND (now() AT TIME ZONE 'Asia/Karachi')::date BETWEEN current_period_start AND current_period_end
  )
$$ LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public;

-- What a signed-in client may ask about itself.
CREATE OR REPLACE FUNCTION my_entitlement() RETURNS JSONB AS $$
  SELECT jsonb_build_object(
    'is_premium', user_is_premium(u.id),
    'current_period_end', (
      SELECT max(current_period_end) FROM subscriptions
      WHERE user_id = u.id AND status = 'active'
        AND current_period_end >= (now() AT TIME ZONE 'Asia/Karachi')::date)
  )
  FROM users u WHERE u.auth_id = auth.uid()
$$ LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public;

-- Keeps the stored flag (used for display) honest after midnight.
CREATE OR REPLACE FUNCTION refresh_premium_flags() RETURNS INT AS $$
DECLARE n INT;
BEGIN
  UPDATE users SET is_premium = user_is_premium(id) WHERE is_premium IS DISTINCT FROM user_is_premium(id);
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- Inserts one 30-day period that starts after any paid days already owed.
CREATE OR REPLACE FUNCTION grant_premium_period(
  p_user_id UUID, p_provider TEXT, p_reference TEXT, p_amount INT,
  p_intent_id BIGINT, p_gateway_id BIGINT
) RETURNS BIGINT AS $$
DECLARE
  v_today DATE := (now() AT TIME ZONE 'Asia/Karachi')::date;
  v_start DATE;
  v_id BIGINT;
BEGIN
  SELECT GREATEST(v_today, COALESCE(max(current_period_end) + 1, v_today)) INTO v_start
  FROM subscriptions WHERE user_id = p_user_id AND status = 'active' AND current_period_end >= v_today;
  INSERT INTO subscriptions (user_id, provider, provider_reference, status, amount_pkr,
    current_period_start, current_period_end, payment_intent_id, gateway_transaction_id)
  VALUES (p_user_id, p_provider, p_reference, 'active', p_amount, v_start, v_start + 29, p_intent_id, p_gateway_id)
  RETURNING id INTO v_id;
  INSERT INTO audit_log (user_id, event_type, event_payload)
  VALUES (p_user_id, 'subscription_activated',
          jsonb_build_object('subscription_id', v_id, 'provider', p_provider, 'start', v_start, 'end', v_start + 29));
  RETURN v_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- ------------------------------------------------------------
-- 5. Manual payment intents.
-- ------------------------------------------------------------
DROP FUNCTION IF EXISTS submit_payment_intent_if_under_limit(UUID, INT, VARCHAR, VARCHAR, INT);

-- Returns the new intent id, or NULL when the caller already has 3
-- pending intents in 24 h. The amount is always the current price.
CREATE OR REPLACE FUNCTION submit_payment_intent(p_user_id UUID, p_method TEXT, p_reference TEXT)
RETURNS BIGINT AS $$
DECLARE
  v_count INT;
  v_id BIGINT;
BEGIN
  IF p_reference IS NULL OR char_length(btrim(p_reference)) NOT BETWEEN 4 AND 64 THEN
    RAISE EXCEPTION 'invalid reference' USING ERRCODE = 'check_violation';
  END IF;
  PERFORM 1 FROM users WHERE id = p_user_id FOR UPDATE;
  SELECT count(*) INTO v_count FROM payment_intents
  WHERE user_id = p_user_id AND status = 'pending_review' AND created_at >= now() - INTERVAL '24 hours';
  IF v_count >= 3 THEN
    RETURN NULL;
  END IF;
  INSERT INTO payment_intents (user_id, amount_pkr, method, user_submitted_reference)
  VALUES (p_user_id, premium_price_pkr(), p_method, btrim(p_reference))
  RETURNING id INTO v_id;
  RETURN v_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- Atomic, idempotent review. Outcomes: approved, rejected,
-- already_approved, already_rejected, not_found, self_review, amount_mismatch.
CREATE OR REPLACE FUNCTION review_payment_intent(p_intent_id BIGINT, p_reviewer UUID, p_decision TEXT)
RETURNS JSONB AS $$
DECLARE
  i payment_intents%ROWTYPE;
  v_sub BIGINT;
BEGIN
  IF p_decision NOT IN ('approve', 'reject') THEN
    RAISE EXCEPTION 'decision must be approve or reject' USING ERRCODE = 'check_violation';
  END IF;
  SELECT * INTO i FROM payment_intents WHERE id = p_intent_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('outcome', 'not_found');
  END IF;
  IF i.status = 'approved' THEN
    RETURN jsonb_build_object('outcome', 'already_approved', 'user_id', i.user_id);
  ELSIF i.status = 'rejected' THEN
    RETURN jsonb_build_object('outcome', 'already_rejected', 'user_id', i.user_id);
  END IF;
  IF p_reviewer = i.user_id THEN
    RETURN jsonb_build_object('outcome', 'self_review');
  END IF;

  IF p_decision = 'reject' THEN
    UPDATE payment_intents SET status = 'rejected', reviewed_by = p_reviewer, reviewed_at = now() WHERE id = i.id;
    INSERT INTO audit_log (user_id, event_type, event_payload)
    VALUES (i.user_id, 'payment_intent_rejected', jsonb_build_object('intent_id', i.id, 'reviewer', p_reviewer));
    RETURN jsonb_build_object('outcome', 'rejected', 'user_id', i.user_id);
  END IF;

  IF i.amount_pkr <> premium_price_pkr() THEN
    RETURN jsonb_build_object('outcome', 'amount_mismatch', 'user_id', i.user_id);
  END IF;
  UPDATE payment_intents SET status = 'approved', reviewed_by = p_reviewer, reviewed_at = now() WHERE id = i.id;
  v_sub := grant_premium_period(i.user_id, 'manual_interim', i.user_submitted_reference, i.amount_pkr, i.id, NULL);
  INSERT INTO audit_log (user_id, event_type, event_payload)
  VALUES (i.user_id, 'payment_intent_approved',
          jsonb_build_object('intent_id', i.id, 'reviewer', p_reviewer, 'subscription_id', v_sub));
  RETURN jsonb_build_object('outcome', 'approved', 'user_id', i.user_id, 'subscription_id', v_sub);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- ------------------------------------------------------------
-- 6. Gateway callbacks (A2, N21). One transaction; a bad hash is logged
--    but never changes state, so a later genuine callback still works.
--    p_amount_pkr is the callback's amount converted from paisa.
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION complete_gateway_payment(
  p_txn_ref TEXT, p_amount_pkr INT, p_response_code TEXT, p_response_message TEXT, p_hash_ok BOOLEAN
) RETURNS JSONB AS $$
DECLARE
  t payment_gateway_transactions%ROWTYPE;
  v_sub BIGINT;
BEGIN
  SELECT * INTO t FROM payment_gateway_transactions WHERE txn_ref_no = p_txn_ref FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('outcome', 'unknown_reference');
  END IF;
  IF NOT p_hash_ok THEN
    INSERT INTO audit_log (user_id, event_type, event_payload)
    VALUES (t.user_id, 'gateway_callback_bad_hash', jsonb_build_object('txn_ref', p_txn_ref));
    RETURN jsonb_build_object('outcome', 'rejected_bad_hash', 'status', t.status);
  END IF;
  IF t.status = 'completed' THEN
    RETURN jsonb_build_object('outcome', 'already_completed', 'user_id', t.user_id);
  ELSIF t.status = 'failed' THEN
    RETURN jsonb_build_object('outcome', 'already_failed', 'user_id', t.user_id);
  END IF;
  IF p_amount_pkr IS DISTINCT FROM t.amount_pkr THEN
    UPDATE payment_gateway_transactions
      SET status = 'verification_failed', provider_response_code = left(p_response_code, 10),
          provider_response_message = 'amount mismatch'
      WHERE id = t.id;
    INSERT INTO audit_log (user_id, event_type, event_payload)
    VALUES (t.user_id, 'gateway_amount_mismatch',
            jsonb_build_object('txn_ref', p_txn_ref, 'expected', t.amount_pkr, 'got', p_amount_pkr));
    RETURN jsonb_build_object('outcome', 'amount_mismatch', 'user_id', t.user_id);
  END IF;
  -- JazzCash: 000 = success; 124 and 157 = still pending.
  IF p_response_code IN ('124', '157') THEN
    RETURN jsonb_build_object('outcome', 'pending', 'user_id', t.user_id);
  END IF;
  IF p_response_code <> '000' THEN
    UPDATE payment_gateway_transactions
      SET status = 'failed', provider_response_code = left(p_response_code, 10),
          provider_response_message = left(p_response_message, 255), completed_at = now()
      WHERE id = t.id;
    RETURN jsonb_build_object('outcome', 'failed', 'user_id', t.user_id);
  END IF;
  UPDATE payment_gateway_transactions
    SET status = 'completed', provider_response_code = left(p_response_code, 10),
        provider_response_message = left(p_response_message, 255), completed_at = now()
    WHERE id = t.id;
  v_sub := grant_premium_period(t.user_id, 'jazzcash', t.txn_ref_no, t.amount_pkr, NULL, t.id);
  RETURN jsonb_build_object('outcome', 'activated', 'user_id', t.user_id, 'subscription_id', v_sub);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- ------------------------------------------------------------
-- 7. Garden fairness.
--    - Sugar-free needs every logged item to be known sugar-free (A19).
--    - Movement needs at least 10 minutes in the day (N15).
--    - A weight-loss day counts only between 70% and 100% of target, so
--      eating far too little is never rewarded.
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION daily_goal_success(
  p_user_id UUID, p_from_date DATE, p_to_date DATE
) RETURNS TABLE (
  log_date DATE,
  hydration_ok BOOLEAN,
  sugar_free_ok BOOLEAN,
  primary_goal_ok BOOLEAN,
  movement_ok BOOLEAN,
  consistency_ok BOOLEAN
) AS $$
DECLARE
  u RECORD;
BEGIN
  SELECT * INTO u FROM users WHERE id = p_user_id;
  RETURN QUERY
  WITH days AS (
    SELECT gs::DATE AS d FROM generate_series(p_from_date, p_to_date, INTERVAL '1 day') gs
  ),
  water AS (
    SELECT wl.log_date, SUM(wl.glasses_logged) AS glasses
    FROM water_logs wl
    WHERE wl.user_id = p_user_id AND wl.log_date BETWEEN p_from_date AND p_to_date
    GROUP BY wl.log_date
  ),
  food AS (
    SELECT
      fl.log_date,
      SUM(fl.calories_snapshot) AS calories,
      SUM(fl.protein_g_snapshot) AS protein,
      BOOL_OR(fl.sugar_flag_snapshot IS DISTINCT FROM 'N') AS sugar_or_unknown,
      COUNT(*) AS n
    FROM food_logs fl
    WHERE fl.user_id = p_user_id AND fl.log_date BETWEEN p_from_date AND p_to_date
    GROUP BY fl.log_date
  ),
  workout AS (
    SELECT wo.log_date, SUM(wo.duration_min) AS minutes FROM workout_logs wo
    WHERE wo.user_id = p_user_id AND wo.log_date BETWEEN p_from_date AND p_to_date
    GROUP BY wo.log_date
  ),
  per_day AS (
    SELECT
      days.d AS log_date,
      COALESCE(water.glasses, 0) >= COALESCE(u.daily_water_target_glasses, 8) AS hydration_ok,
      COALESCE(food.n, 0) > 0 AND NOT food.sugar_or_unknown AS sugar_free_ok,
      COALESCE(food.n, 0) > 0 AND COALESCE(
        CASE u.goal
          WHEN 'lose_weight' THEN
            food.calories BETWEEN u.daily_calorie_target * 0.7 AND u.daily_calorie_target
          WHEN 'gain_weight' THEN
            food.calories >= u.daily_calorie_target
          WHEN 'build_muscle' THEN
            food.protein >= u.daily_protein_target_g
          ELSE
            food.calories BETWEEN u.daily_calorie_target * 0.9 AND u.daily_calorie_target * 1.1
        END, FALSE) AS primary_goal_ok,
      COALESCE(workout.minutes, 0) >= 10 AS movement_ok
    FROM days
    LEFT JOIN water ON water.log_date = days.d
    LEFT JOIN food ON food.log_date = days.d
    LEFT JOIN workout ON workout.log_date = days.d
  )
  SELECT
    per_day.log_date,
    per_day.hydration_ok,
    per_day.sugar_free_ok,
    per_day.primary_goal_ok,
    per_day.movement_ok,
    per_day.hydration_ok AND per_day.sugar_free_ok AND per_day.primary_goal_ok AND per_day.movement_ok
  FROM per_day;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- ------------------------------------------------------------
-- 8. Who may call what. Only my_entitlement() is for clients.
-- ------------------------------------------------------------
REVOKE EXECUTE ON FUNCTION
  premium_price_pkr(), user_is_premium(UUID), refresh_premium_flags(),
  grant_premium_period(UUID, TEXT, TEXT, INT, BIGINT, BIGINT),
  submit_payment_intent(UUID, TEXT, TEXT),
  review_payment_intent(BIGINT, UUID, TEXT),
  complete_gateway_payment(TEXT, INT, TEXT, TEXT, BOOLEAN),
  daily_goal_success(UUID, DATE, DATE),
  enforce_log_date_window()
FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION my_entitlement() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION my_entitlement() TO authenticated;
GRANT EXECUTE ON FUNCTION
  premium_price_pkr(), user_is_premium(UUID), refresh_premium_flags(),
  submit_payment_intent(UUID, TEXT, TEXT), review_payment_intent(BIGINT, UUID, TEXT),
  complete_gateway_payment(TEXT, INT, TEXT, TEXT, BOOLEAN)
TO service_role;

-- Nightly at 00:05 Pakistan time (19:05 UTC; pg_cron runs in UTC).
SELECT cron.schedule('refresh-premium-flags', '5 19 * * *', 'SELECT public.refresh_premium_flags()');
