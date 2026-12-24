-- Explicit, withdrawable consent for (1) storing health data and (2) sending
-- it to the AI provider (Google Gemini). Timestamps come from the server
-- clock through set_my_consent(); clients have no direct write on the
-- columns (0016 grants UPDATE on an explicit column list that excludes them),
-- so consent cannot be backdated or forged.

ALTER TABLE users
  ADD COLUMN health_data_consent_at TIMESTAMPTZ,
  ADD COLUMN ai_consent_at TIMESTAMPTZ;

CREATE OR REPLACE FUNCTION set_my_consent(p_kind TEXT, p_given BOOLEAN)
RETURNS TIMESTAMPTZ
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_at TIMESTAMPTZ := CASE WHEN p_given THEN now() ELSE NULL END;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'not signed in' USING ERRCODE = '42501';
  END IF;
  IF p_kind = 'health_data' THEN
    UPDATE users SET health_data_consent_at = v_at WHERE auth_id = auth.uid();
  ELSIF p_kind = 'ai' THEN
    UPDATE users SET ai_consent_at = v_at WHERE auth_id = auth.uid();
  ELSE
    RAISE EXCEPTION 'unknown consent kind %', p_kind USING ERRCODE = '22023';
  END IF;
  RETURN v_at;
END;
$$;

REVOKE ALL ON FUNCTION set_my_consent(TEXT, BOOLEAN) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION set_my_consent(TEXT, BOOLEAN) TO authenticated;
