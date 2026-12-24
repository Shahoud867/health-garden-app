-- ============================================================
-- 0017: AI call accounting (A12, AI-1).
--
-- increment_daily_ai_usage counted every request, including ones already
-- over the cap and ones whose provider call then failed. One user spamming
-- requests could inflate the global total and trip the quota kill switch
-- for everyone, and plan calls were never counted at all.
--
-- reserve_ai_call counts a call only if it is under the cap, atomically;
-- refund_ai_call gives the slot back when the provider request failed.
-- Tests: supabase/tests/pglite/ai-quota.test.ts.
-- ============================================================

ALTER TABLE daily_ai_usage
  ADD COLUMN plan_count INT NOT NULL DEFAULT 0 CHECK (plan_count >= 0);

CREATE OR REPLACE FUNCTION reserve_ai_call(p_user_id UUID, p_feature TEXT, p_cap INT)
RETURNS BOOLEAN AS $$
DECLARE
  v_today DATE := (now() AT TIME ZONE 'Asia/Karachi')::date;
  v_ok BOOLEAN;
BEGIN
  IF p_feature NOT IN ('chat', 'plan') THEN
    RAISE EXCEPTION 'unknown AI feature %', p_feature USING ERRCODE = 'check_violation';
  END IF;
  INSERT INTO daily_ai_usage (user_id, usage_date, message_count, plan_count)
  VALUES (p_user_id, v_today, 0, 0)
  ON CONFLICT (user_id, usage_date) DO NOTHING;

  IF p_feature = 'chat' THEN
    UPDATE daily_ai_usage SET message_count = message_count + 1
    WHERE user_id = p_user_id AND usage_date = v_today AND message_count < p_cap
    RETURNING TRUE INTO v_ok;
  ELSE
    UPDATE daily_ai_usage SET plan_count = plan_count + 1
    WHERE user_id = p_user_id AND usage_date = v_today AND plan_count < p_cap
    RETURNING TRUE INTO v_ok;
  END IF;
  RETURN COALESCE(v_ok, FALSE);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION refund_ai_call(p_user_id UUID, p_feature TEXT) RETURNS VOID AS $$
DECLARE
  v_today DATE := (now() AT TIME ZONE 'Asia/Karachi')::date;
BEGIN
  IF p_feature = 'chat' THEN
    UPDATE daily_ai_usage SET message_count = GREATEST(message_count - 1, 0)
    WHERE user_id = p_user_id AND usage_date = v_today;
  ELSIF p_feature = 'plan' THEN
    UPDATE daily_ai_usage SET plan_count = GREATEST(plan_count - 1, 0)
    WHERE user_id = p_user_id AND usage_date = v_today;
  END IF;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION sum_todays_ai_usage() RETURNS INT AS $$
  SELECT COALESCE(SUM(message_count + plan_count), 0)::INT FROM daily_ai_usage
  WHERE usage_date = (now() AT TIME ZONE 'Asia/Karachi')::date;
$$ LANGUAGE sql STABLE;

REVOKE EXECUTE ON FUNCTION reserve_ai_call(UUID, TEXT, INT), refund_ai_call(UUID, TEXT)
FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION reserve_ai_call(UUID, TEXT, INT), refund_ai_call(UUID, TEXT) TO service_role;
REVOKE EXECUTE ON FUNCTION sum_todays_ai_usage() FROM PUBLIC, anon, authenticated;
