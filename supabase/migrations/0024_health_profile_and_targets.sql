-- One health profile, asked once, and safe targets (master prompt 9.1, 9.2).
--
-- 1. New profile fields, and a table for pains and injuries.
-- 2. profile_facts: for every profile field, where the value came from, when,
--    and whether the user confirmed it ("What I know about you").
-- 3. update_my_profile(): the one write path for profile fields. It runs as
--    the caller, so the column grants and RLS still apply.
-- 4. compute_targets(): calories, protein and water from the profile, with
--    every step and source returned so the app can show how the number was
--    made. Targets are computed here, never sent by the app, so every screen
--    and the plan engine see the same numbers. Missing body data gives no
--    target, never an invented default.
-- 5. daily_targets: the target in force on each day. The garden judges a past
--    day against the target it had then, not today's.
-- 6. A new latest weight log updates the profile weight, which recomputes the
--    targets.

-- ------------------------------------------------------------
-- 1. New profile fields
-- ------------------------------------------------------------
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS pregnancy_status VARCHAR(20)
    CHECK (pregnancy_status IN ('none', 'pregnant', 'breastfeeding')),
  ADD COLUMN IF NOT EXISTS diet_type VARCHAR(20)
    CHECK (diet_type IN ('everything', 'vegetarian', 'eggetarian')),
  ADD COLUMN IF NOT EXISTS cooking_minutes INT CHECK (cooking_minutes BETWEEN 5 AND 240),
  -- Comma-separated 24-hour times, e.g. '08:00,13:30,20:00'.
  ADD COLUMN IF NOT EXISTS meal_times VARCHAR(60)
    CHECK (meal_times ~ '^([01][0-9]|2[0-3]):[0-5][0-9](,([01][0-9]|2[0-3]):[0-5][0-9]){0,5}$'),
  ADD COLUMN IF NOT EXISTS ramadan_mode BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS language VARCHAR(10) CHECK (language IN ('en', 'ur', 'roman_ur')),
  ADD COLUMN IF NOT EXISTS target_explanation JSONB;

GRANT UPDATE (pregnancy_status, diet_type, cooking_minutes, meal_times, ramadan_mode, language)
  ON users TO authenticated;

-- Targets are computed by the database (section 4); the app may not write them.
REVOKE UPDATE (daily_calorie_target, daily_protein_target_g, daily_water_target_glasses)
  ON users FROM authenticated;

CREATE TABLE IF NOT EXISTS user_pains (
  id BIGSERIAL PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  body_part VARCHAR(20) NOT NULL CHECK (body_part IN (
    'knee', 'back', 'neck', 'shoulder', 'hip', 'ankle', 'wrist', 'elbow', 'foot', 'other')),
  severity SMALLINT NOT NULL CHECK (severity BETWEEN 1 AND 3), -- 1 mild, 2 moderate, 3 severe
  since DATE,
  note VARCHAR(200),
  source VARCHAR(20) NOT NULL DEFAULT 'profile' CHECK (source IN ('onboarding', 'profile', 'chat')),
  confirmed BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_user_pains_user ON user_pains (user_id);

ALTER TABLE user_pains ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users read own pains" ON user_pains
  FOR SELECT USING (user_id IN (SELECT id FROM users WHERE auth_id = auth.uid()));
CREATE POLICY "Users add own pains" ON user_pains
  FOR INSERT WITH CHECK (user_id IN (SELECT id FROM users WHERE auth_id = auth.uid()));
CREATE POLICY "Users change own pains" ON user_pains
  FOR UPDATE USING (user_id IN (SELECT id FROM users WHERE auth_id = auth.uid()))
  WITH CHECK (user_id IN (SELECT id FROM users WHERE auth_id = auth.uid()));
CREATE POLICY "Users delete own pains" ON user_pains
  FOR DELETE USING (user_id IN (SELECT id FROM users WHERE auth_id = auth.uid()));
REVOKE ALL ON user_pains FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON user_pains TO authenticated;
GRANT USAGE ON SEQUENCE user_pains_id_seq TO authenticated;

-- ------------------------------------------------------------
-- 2. Where each profile fact came from
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS profile_facts (
  user_id UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  field VARCHAR(40) NOT NULL,
  source VARCHAR(20) NOT NULL CHECK (source IN ('onboarding', 'profile', 'chat', 'weight_log')),
  confirmed BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, field)
);
ALTER TABLE profile_facts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users read own profile facts" ON profile_facts
  FOR SELECT USING (user_id IN (SELECT id FROM users WHERE auth_id = auth.uid()));
REVOKE ALL ON profile_facts FROM anon, authenticated;
GRANT SELECT ON profile_facts TO authenticated;

-- The profile fields a user can tell us, in the order "What I know about you"
-- lists them.
CREATE OR REPLACE FUNCTION profile_fields() RETURNS TEXT[] AS $$
  SELECT ARRAY[
    'full_name', 'age', 'sex', 'height_cm', 'weight_kg', 'activity_level', 'goal',
    'conditions', 'pregnancy_status', 'food_allergies', 'disliked_food_tags', 'diet_type',
    'meals_per_day', 'meal_times', 'daily_food_budget_pkr', 'cooking_minutes',
    'equipment_access', 'workout_days_per_week', 'workout_session_minutes',
    'language', 'ramadan_mode'
  ]::TEXT[];
$$ LANGUAGE sql IMMUTABLE;

CREATE OR REPLACE FUNCTION record_profile_facts() RETURNS TRIGGER AS $$
DECLARE
  f TEXT;
  v_old JSONB := CASE WHEN TG_OP = 'UPDATE' THEN to_jsonb(OLD) ELSE '{}'::JSONB END;
  v_new JSONB := to_jsonb(NEW);
  v_source TEXT := COALESCE(NULLIF(current_setting('hg.profile_source', TRUE), ''), 'profile');
BEGIN
  IF v_source NOT IN ('onboarding', 'profile', 'chat', 'weight_log') THEN
    v_source := 'profile';
  END IF;
  FOREACH f IN ARRAY profile_fields() LOOP
    IF (v_old -> f) IS DISTINCT FROM (v_new -> f) THEN
      IF v_new -> f IS NULL OR v_new -> f = 'null'::JSONB OR v_new ->> f = '' THEN
        DELETE FROM profile_facts WHERE user_id = NEW.id AND field = f;
      ELSIF TG_OP = 'UPDATE' THEN
        INSERT INTO profile_facts (user_id, field, source, confirmed, updated_at)
        VALUES (NEW.id, f, v_source, v_source <> 'chat', now())
        ON CONFLICT (user_id, field) DO UPDATE
          SET source = EXCLUDED.source, confirmed = EXCLUDED.confirmed, updated_at = now();
      END IF;
    END IF;
  END LOOP;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DROP TRIGGER IF EXISTS trg_users_profile_facts ON users;
CREATE TRIGGER trg_users_profile_facts
  AFTER UPDATE ON users
  FOR EACH ROW EXECUTE FUNCTION record_profile_facts();

-- ------------------------------------------------------------
-- 3. The write path for profile fields
-- ------------------------------------------------------------
-- p_patch: {"field": value, ...}. A JSON null clears a field (or resets it to
-- its default where the column cannot be empty). p_source says where the
-- values came from; a value from the chat is stored as not yet confirmed.
CREATE OR REPLACE FUNCTION update_my_profile(p_patch JSONB, p_source TEXT DEFAULT 'profile')
RETURNS SETOF users AS $$
DECLARE
  k TEXT;
  v_sets TEXT[] := ARRAY[]::TEXT[];
  v_not_null BOOLEAN;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'not signed in' USING ERRCODE = '42501';
  END IF;
  IF p_source NOT IN ('onboarding', 'profile', 'chat') THEN
    RAISE EXCEPTION 'unknown source %', p_source USING ERRCODE = '22023';
  END IF;
  IF jsonb_typeof(p_patch) IS DISTINCT FROM 'object' THEN
    RAISE EXCEPTION 'patch must be an object' USING ERRCODE = '22023';
  END IF;
  FOR k IN SELECT jsonb_object_keys(p_patch) LOOP
    IF NOT (k = ANY (profile_fields())) THEN
      RAISE EXCEPTION 'unknown profile field %', k USING ERRCODE = '22023';
    END IF;
    SELECT a.attnotnull INTO v_not_null
    FROM pg_attribute a WHERE a.attrelid = 'public.users'::regclass AND a.attname = k;
    IF p_patch -> k = 'null'::JSONB AND v_not_null THEN
      v_sets := v_sets || format('%I = DEFAULT', k);
    ELSE
      v_sets := v_sets || format('%I = r.%I', k, k);
    END IF;
  END LOOP;
  IF cardinality(v_sets) > 0 THEN
    PERFORM set_config('hg.profile_source', p_source, TRUE);
    EXECUTE format(
      'UPDATE users SET %s FROM jsonb_populate_record(NULL::users, $1) r WHERE users.auth_id = auth.uid()',
      array_to_string(v_sets, ', ')
    ) USING p_patch;
    PERFORM set_config('hg.profile_source', '', TRUE);
  END IF;
  RETURN QUERY SELECT * FROM users WHERE auth_id = auth.uid();
END;
$$ LANGUAGE plpgsql SECURITY INVOKER SET search_path = public;

REVOKE EXECUTE ON FUNCTION update_my_profile(JSONB, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION update_my_profile(JSONB, TEXT) TO authenticated;

-- The user confirms a fact the app picked up from the chat.
CREATE OR REPLACE FUNCTION confirm_my_profile_fact(p_field TEXT) RETURNS VOID AS $$
BEGIN
  UPDATE profile_facts SET confirmed = TRUE, updated_at = now()
  WHERE field = p_field
    AND user_id = (SELECT id FROM users WHERE auth_id = auth.uid());
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;
REVOKE EXECUTE ON FUNCTION confirm_my_profile_fact(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION confirm_my_profile_fact(TEXT) TO authenticated;

-- ------------------------------------------------------------
-- 4. Safe targets
-- ------------------------------------------------------------
-- Pure function: same profile in, same targets out. Returns a JSON object:
--   status        'ok' or 'missing' (then "missing" lists what to ask for)
--   bmr, activity_factor, tdee, bmi, bmi_class, goal, goal_applied,
--   adjustment_kcal, floor_kcal, calorie_target,
--   protein_g_per_kg, protein_reference_kg, protein_target_g,
--   water_target_glasses, notices (codes the app turns into kind messages),
--   sources (citation for each rule).
CREATE OR REPLACE FUNCTION compute_targets(
  p_age INT, p_sex TEXT, p_height_cm NUMERIC, p_weight_kg NUMERIC,
  p_activity TEXT, p_goal TEXT, p_conditions TEXT, p_pregnancy TEXT
) RETURNS JSONB AS $$
DECLARE
  v_missing TEXT[] := ARRAY[]::TEXT[];
  v_notices TEXT[] := ARRAY[]::TEXT[];
  v_sex_const NUMERIC;
  v_bmr NUMERIC;
  v_factor NUMERIC;
  v_tdee NUMERIC;
  v_bmi NUMERIC;
  v_bmi_class TEXT;
  v_pregnancy TEXT := COALESCE(p_pregnancy, 'none');
  v_kidney BOOLEAN := COALESCE(p_conditions, '') ~* 'kidney|renal|ckd';
  v_goal TEXT := p_goal;
  v_adjust NUMERIC := 0;
  v_floor NUMERIC;
  v_kcal NUMERIC;
  v_per_kg NUMERIC;
  v_ref_kg NUMERIC;
  v_protein NUMERIC;
  v_water INT;
  v_sources JSONB := jsonb_build_object(
    'energy', 'Mifflin MD, St Jeor ST, et al. A new predictive equation for resting energy expenditure in healthy individuals. Am J Clin Nutr 1990;51:241-247.',
    'activity', 'Standard physical activity multipliers used with predictive equations: 1.2 sedentary, 1.375 light, 1.55 moderate, 1.725 active, 1.9 very active.',
    'bmi', 'WHO Expert Consultation. Appropriate body-mass index for Asian populations and its implications for policy and intervention strategies. Lancet 2004;363:157-163. Cut-offs used: under 18.5, 23, 27.5.',
    'deficit', 'NHLBI. The Practical Guide: Identification, Evaluation, and Treatment of Overweight and Obesity in Adults, 2000: a deficit of 500 to 1,000 kcal a day. We use at most 500 kcal, and at most 20% of daily need.',
    'floor', 'NHLBI Practical Guide, 2000: low-calorie diets of 1,000 to 1,200 kcal for women and 1,200 to 1,600 kcal for men. We never go below 1,200 (women), 1,500 (men) or the resting energy need, whichever is higher.',
    'protein', 'WHO/FAO/UNU. Protein and amino acid requirements in human nutrition, 2007 (0.83 g/kg safe level); Leidy HJ et al. Am J Clin Nutr 2015;101:1320S (1.2-1.6 g/kg while losing weight); Jager R et al. ISSN position stand: protein and exercise. J Int Soc Sports Nutr 2017;14:20 (1.4-2.0 g/kg for muscle gain); Institute of Medicine, Dietary Reference Intakes 2005 (1.1 g/kg pregnancy, 1.3 g/kg breastfeeding).',
    'water', 'About 33 ml per kg of body weight, plus 500 ml on active days, in 250 ml glasses. For reference, EFSA 2010 adequate total water intake is 2.0 litres for women and 2.5 litres for men.'
  );
BEGIN
  IF p_age IS NULL THEN v_missing := v_missing || 'age'::TEXT; END IF;
  IF p_sex IS NULL THEN v_missing := v_missing || 'sex'::TEXT; END IF;
  IF p_height_cm IS NULL THEN v_missing := v_missing || 'height_cm'::TEXT; END IF;
  IF p_weight_kg IS NULL THEN v_missing := v_missing || 'weight_kg'::TEXT; END IF;
  IF p_activity IS NULL THEN v_missing := v_missing || 'activity_level'::TEXT; END IF;
  IF p_goal IS NULL THEN v_missing := v_missing || 'goal'::TEXT; END IF;
  IF cardinality(v_missing) > 0 THEN
    RETURN jsonb_build_object('status', 'missing', 'missing', to_jsonb(v_missing), 'sources', v_sources);
  END IF;

  v_sex_const := CASE p_sex WHEN 'male' THEN 5 WHEN 'female' THEN -161 ELSE -78 END;
  IF p_sex NOT IN ('male', 'female') THEN
    v_notices := v_notices || 'sex_midpoint'::TEXT;
  END IF;
  v_bmr := 10 * p_weight_kg + 6.25 * p_height_cm - 5 * p_age + v_sex_const;
  v_factor := CASE p_activity
    WHEN 'sedentary' THEN 1.2 WHEN 'light' THEN 1.375 WHEN 'moderate' THEN 1.55
    WHEN 'active' THEN 1.725 WHEN 'very_active' THEN 1.9 ELSE 1.2 END;
  v_tdee := v_bmr * v_factor;
  v_bmi := p_weight_kg / power(p_height_cm / 100.0, 2);
  v_bmi_class := CASE
    WHEN v_bmi < 18.5 THEN 'underweight' WHEN v_bmi < 23 THEN 'healthy'
    WHEN v_bmi < 27.5 THEN 'overweight' ELSE 'obese' END;

  -- Who must not be given a weight-loss target.
  IF p_goal = 'lose_weight' THEN
    IF v_pregnancy IN ('pregnant', 'breastfeeding') OR COALESCE(p_conditions, '') ~* 'pregnan' THEN
      v_goal := 'maintain'; v_notices := v_notices || 'no_loss_pregnancy'::TEXT;
    ELSIF p_age < 18 THEN
      v_goal := 'maintain'; v_notices := v_notices || 'no_loss_under_18'::TEXT;
    ELSIF v_bmi < 18.5 THEN
      v_goal := 'maintain'; v_notices := v_notices || 'no_loss_underweight'::TEXT;
    END IF;
  END IF;
  IF v_bmi < 18.5 THEN
    v_notices := v_notices || 'underweight_see_doctor'::TEXT;
  END IF;

  v_floor := GREATEST(CASE p_sex WHEN 'male' THEN 1500 WHEN 'female' THEN 1200 ELSE 1350 END, v_bmr);
  IF v_goal = 'lose_weight' THEN
    v_adjust := -LEAST(500, 0.20 * v_tdee);
    v_kcal := GREATEST(v_tdee + v_adjust, v_floor);
    IF v_kcal >= v_tdee THEN
      v_kcal := v_tdee;
      v_notices := v_notices || 'no_safe_deficit'::TEXT;
    END IF;
    v_adjust := v_kcal - v_tdee;
  ELSIF v_goal = 'gain_weight' THEN
    v_adjust := 300; v_kcal := v_tdee + v_adjust;
  ELSIF v_goal = 'build_muscle' THEN
    v_adjust := 200; v_kcal := v_tdee + v_adjust;
  ELSE
    v_kcal := v_tdee;
  END IF;
  v_kcal := round(v_kcal / 10) * 10;
  IF v_kcal < 800 OR v_kcal > 6000 THEN
    v_kcal := LEAST(GREATEST(v_kcal, 800), 6000);
    v_notices := v_notices || 'outside_usual_range'::TEXT;
  END IF;

  -- Protein: grams per kg by goal, against the weight at the top of the
  -- healthy Asian range when the user is above it.
  v_ref_kg := CASE WHEN v_bmi > 23 THEN 23 * power(p_height_cm / 100.0, 2) ELSE p_weight_kg END;
  v_per_kg := CASE
    WHEN v_pregnancy = 'breastfeeding' THEN 1.3
    WHEN v_pregnancy = 'pregnant' OR COALESCE(p_conditions, '') ~* 'pregnan' THEN 1.1
    WHEN v_goal = 'build_muscle' THEN 1.6
    WHEN v_goal IN ('lose_weight', 'gain_weight') THEN 1.2
    ELSE 1.0 END;
  IF v_kidney THEN
    v_protein := NULL; v_per_kg := NULL;
    v_notices := v_notices || 'kidney_protein_doctor'::TEXT;
  ELSE
    v_protein := LEAST(GREATEST(round(v_per_kg * v_ref_kg), 10), 400);
  END IF;

  v_water := LEAST(GREATEST(round((p_weight_kg * 33
    + CASE WHEN p_activity IN ('active', 'very_active') THEN 500 ELSE 0 END) / 250.0), 1), 30);

  RETURN jsonb_build_object(
    'status', 'ok',
    'bmr', round(v_bmr), 'activity_factor', v_factor, 'tdee', round(v_tdee),
    'bmi', round(v_bmi, 1), 'bmi_class', v_bmi_class,
    'goal', p_goal, 'goal_applied', v_goal,
    'adjustment_kcal', round(v_adjust), 'floor_kcal', round(v_floor),
    'calorie_target', v_kcal::INT,
    'protein_g_per_kg', v_per_kg, 'protein_reference_kg', round(v_ref_kg, 1),
    'protein_target_g', v_protein,
    'water_target_glasses', v_water,
    'notices', to_jsonb(v_notices),
    'sources', v_sources
  );
END;
$$ LANGUAGE plpgsql IMMUTABLE;

CREATE OR REPLACE FUNCTION apply_targets() RETURNS TRIGGER AS $$
DECLARE
  j JSONB;
BEGIN
  IF TG_OP = 'UPDATE'
     AND NEW.target_explanation IS NOT NULL
     AND (OLD.age, OLD.sex, OLD.height_cm, OLD.weight_kg, OLD.activity_level, OLD.goal,
          OLD.conditions, OLD.pregnancy_status)
         IS NOT DISTINCT FROM
         (NEW.age, NEW.sex, NEW.height_cm, NEW.weight_kg, NEW.activity_level, NEW.goal,
          NEW.conditions, NEW.pregnancy_status)
     AND (OLD.daily_calorie_target, OLD.daily_protein_target_g, OLD.daily_water_target_glasses)
         IS NOT DISTINCT FROM
         (NEW.daily_calorie_target, NEW.daily_protein_target_g, NEW.daily_water_target_glasses)
  THEN
    RETURN NEW;
  END IF;
  j := compute_targets(NEW.age, NEW.sex, NEW.height_cm, NEW.weight_kg, NEW.activity_level,
                       NEW.goal, NEW.conditions, NEW.pregnancy_status);
  NEW.target_explanation := j;
  NEW.daily_calorie_target := (j ->> 'calorie_target')::INT;
  NEW.daily_protein_target_g := (j ->> 'protein_target_g')::NUMERIC;
  NEW.daily_water_target_glasses := (j ->> 'water_target_glasses')::INT;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

DROP TRIGGER IF EXISTS trg_users_apply_targets ON users;
CREATE TRIGGER trg_users_apply_targets
  BEFORE INSERT OR UPDATE ON users
  FOR EACH ROW EXECUTE FUNCTION apply_targets();

-- ------------------------------------------------------------
-- 5. The target in force on each day
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS daily_targets (
  user_id UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  effective_from DATE NOT NULL,
  goal VARCHAR(50),
  calorie_target INT,
  protein_target_g DECIMAL(5, 2),
  water_target_glasses INT,
  PRIMARY KEY (user_id, effective_from)
);
ALTER TABLE daily_targets ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users read own targets" ON daily_targets
  FOR SELECT USING (user_id IN (SELECT id FROM users WHERE auth_id = auth.uid()));
REVOKE ALL ON daily_targets FROM anon, authenticated;
GRANT SELECT ON daily_targets TO authenticated;

CREATE OR REPLACE FUNCTION record_daily_targets() RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'INSERT'
     OR (OLD.goal, OLD.daily_calorie_target, OLD.daily_protein_target_g, OLD.daily_water_target_glasses)
        IS DISTINCT FROM
        (NEW.goal, NEW.daily_calorie_target, NEW.daily_protein_target_g, NEW.daily_water_target_glasses)
  THEN
    INSERT INTO daily_targets (user_id, effective_from, goal, calorie_target, protein_target_g, water_target_glasses)
    VALUES (NEW.id, (now() AT TIME ZONE 'Asia/Karachi')::DATE, NEW.goal, NEW.daily_calorie_target,
            NEW.daily_protein_target_g, NEW.daily_water_target_glasses)
    ON CONFLICT (user_id, effective_from) DO UPDATE SET
      goal = EXCLUDED.goal, calorie_target = EXCLUDED.calorie_target,
      protein_target_g = EXCLUDED.protein_target_g, water_target_glasses = EXCLUDED.water_target_glasses;
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DROP TRIGGER IF EXISTS trg_users_daily_targets ON users;
CREATE TRIGGER trg_users_daily_targets
  AFTER INSERT OR UPDATE ON users
  FOR EACH ROW EXECUTE FUNCTION record_daily_targets();

-- Existing users: keep the targets they had for every day so far, then
-- recompute from today with the safe rules.
INSERT INTO daily_targets (user_id, effective_from, goal, calorie_target, protein_target_g, water_target_glasses)
SELECT id, DATE '2000-01-01', goal, daily_calorie_target, daily_protein_target_g, daily_water_target_glasses
FROM users
ON CONFLICT DO NOTHING;
UPDATE users SET target_explanation = NULL;

-- The garden judges each day against the target in force that day.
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
  targets AS (
    SELECT
      days.d,
      COALESCE(t.goal, u.goal) AS goal,
      COALESCE(t.calorie_target, u.daily_calorie_target) AS kcal,
      COALESCE(t.protein_target_g, u.daily_protein_target_g) AS protein,
      COALESCE(t.water_target_glasses, u.daily_water_target_glasses) AS water
    FROM days
    LEFT JOIN LATERAL (
      SELECT dt.goal, dt.calorie_target, dt.protein_target_g, dt.water_target_glasses
      FROM daily_targets dt
      WHERE dt.user_id = p_user_id AND dt.effective_from <= days.d
      ORDER BY dt.effective_from DESC
      LIMIT 1
    ) t ON TRUE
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
      targets.d AS log_date,
      COALESCE(water.glasses, 0) >= COALESCE(targets.water, 8) AS hydration_ok,
      COALESCE(food.n, 0) > 0 AND NOT food.sugar_or_unknown AS sugar_free_ok,
      COALESCE(food.n, 0) > 0 AND COALESCE(
        CASE targets.goal
          WHEN 'lose_weight' THEN
            food.calories BETWEEN targets.kcal * 0.7 AND targets.kcal
          WHEN 'gain_weight' THEN
            food.calories >= targets.kcal
          WHEN 'build_muscle' THEN
            food.protein >= targets.protein
          ELSE
            food.calories BETWEEN targets.kcal * 0.9 AND targets.kcal * 1.1
        END, FALSE) AS primary_goal_ok,
      COALESCE(workout.minutes, 0) >= 10 AS movement_ok
    FROM targets
    LEFT JOIN water ON water.log_date = targets.d
    LEFT JOIN food ON food.log_date = targets.d
    LEFT JOIN workout ON workout.log_date = targets.d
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
REVOKE EXECUTE ON FUNCTION daily_goal_success(UUID, DATE, DATE) FROM PUBLIC, anon, authenticated;

-- ------------------------------------------------------------
-- 6. A new latest weight updates the profile (and so the targets)
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION sync_weight_from_log() RETURNS TRIGGER AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM weight_logs w
    WHERE w.user_id = NEW.user_id AND w.id <> NEW.id
      AND (w.log_date > NEW.log_date OR (w.log_date = NEW.log_date AND w.id > NEW.id))
  ) THEN
    PERFORM set_config('hg.profile_source', 'weight_log', TRUE);
    UPDATE users SET weight_kg = NEW.weight_kg
    WHERE id = NEW.user_id AND weight_kg IS DISTINCT FROM NEW.weight_kg;
    PERFORM set_config('hg.profile_source', '', TRUE);
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DROP TRIGGER IF EXISTS trg_weight_logs_sync ON weight_logs;
CREATE TRIGGER trg_weight_logs_sync
  AFTER INSERT OR UPDATE OF weight_kg, log_date ON weight_logs
  FOR EACH ROW EXECUTE FUNCTION sync_weight_from_log();

REVOKE EXECUTE ON FUNCTION record_profile_facts(), record_daily_targets(), sync_weight_from_log(),
  apply_targets() FROM PUBLIC, anon, authenticated;

-- Two-step login applies to the new tables too (same policy as 0020).
DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['user_pains', 'profile_facts', 'daily_targets'] LOOP
    EXECUTE format(
      'CREATE POLICY "Two-step login required when enrolled" ON public.%I
         AS RESTRICTIVE FOR ALL TO authenticated
         USING (public.session_meets_mfa())
         WITH CHECK (public.session_meets_mfa())',
      t
    );
  END LOOP;
END;
$$;
