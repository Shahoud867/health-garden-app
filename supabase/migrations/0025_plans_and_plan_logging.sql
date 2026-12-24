-- 0025: meal and workout plans built by code, logging from a plan (phase 6).
--
-- 1. food_logs.recipe_id: a plan meal is a recipe, so logging it from the
--    plan records which recipe it was. Calories stay a snapshot, as before.
-- 2. save_plan(): the regeneration cap is now claimed in the same statement
--    that writes the plan (audit A11 / DB-15). Before, the handler read
--    regenerations_used, called the AI, then wrote, so two requests at once
--    could both pass the check. Now the write itself refuses once the cap is
--    used, and nothing is counted when generation fails before the write.
-- 3. update_plan_content(): swaps, locks and "this hurts" edit the stored
--    plan with a version check, so two edits at once cannot overwrite each
--    other. Edits never use a regeneration.

-- ------------------------------------------------------------ 1. food_logs
ALTER TABLE food_logs
  ADD COLUMN recipe_id BIGINT REFERENCES recipes (id),
  ADD CONSTRAINT food_logs_one_item CHECK (food_id IS NULL OR recipe_id IS NULL);
CREATE INDEX idx_food_logs_recipe ON food_logs (recipe_id) WHERE recipe_id IS NOT NULL;

-- ------------------------------------------------------------ 2. ai_plans
ALTER TABLE ai_plans
  ADD COLUMN content_version INT NOT NULL DEFAULT 0 CHECK (content_version >= 0),
  ADD COLUMN edits_used INT NOT NULL DEFAULT 0 CHECK (edits_used >= 0);

CREATE OR REPLACE FUNCTION save_plan(
  p_user_id UUID,
  p_plan_type TEXT,
  p_period_start DATE,
  p_period_kind TEXT,
  p_content JSONB,
  p_cap INT
) RETURNS TABLE (plan_id BIGINT, regenerations_used INT, content_version INT, is_new BOOLEAN) AS $$
BEGIN
  RETURN QUERY
  INSERT INTO ai_plans AS p (user_id, plan_type, period_start, period_kind, regenerations_used, plan_content)
  VALUES (p_user_id, p_plan_type, p_period_start, p_period_kind, 0, p_content)
  ON CONFLICT (user_id, plan_type, period_start) DO UPDATE
    SET plan_content = EXCLUDED.plan_content,
        regenerations_used = p.regenerations_used + 1,
        content_version = p.content_version + 1,
        edits_used = 0,
        generated_at = NOW()
    WHERE p.regenerations_used < p_cap
  RETURNING p.id, p.regenerations_used, p.content_version, (p.xmax = 0);
  -- No row returned means the cap was already used: the caller reports it.
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

REVOKE EXECUTE ON FUNCTION save_plan(UUID, TEXT, DATE, TEXT, JSONB, INT) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION update_plan_content(
  p_plan_id BIGINT,
  p_user_id UUID,
  p_expected_version INT,
  p_content JSONB,
  p_edit_cap INT
) RETURNS TABLE (content_version INT, edits_used INT) AS $$
BEGIN
  RETURN QUERY
  UPDATE ai_plans AS p
  SET plan_content = p_content,
      content_version = p.content_version + 1,
      edits_used = p.edits_used + 1
  WHERE p.id = p_plan_id
    AND p.user_id = p_user_id
    AND p.content_version = p_expected_version
    AND p.edits_used < p_edit_cap
  RETURNING p.content_version, p.edits_used;
  -- No row: the plan changed since it was read, or the edit cap is used.
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

REVOKE EXECUTE ON FUNCTION update_plan_content(BIGINT, UUID, INT, JSONB, INT) FROM PUBLIC, anon, authenticated;
