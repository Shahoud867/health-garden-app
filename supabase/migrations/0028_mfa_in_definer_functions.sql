-- Two-step login inside the functions that bypass RLS (audit M4).
--
-- 0020 protects every table with a restrictive policy, but a SECURITY
-- DEFINER function runs as its owner, so that policy never applies inside
-- it. Five such functions are callable by signed-in users and touch the
-- caller's own data. Each keeps its body under a new, non-callable name, and
-- the public name becomes a guard that refuses a password-only (aal1)
-- session of a user who has a verified authenticator, then calls the body.
-- Users without two-step login, and aal2 sessions, see no change.

CREATE OR REPLACE FUNCTION public.require_session_mfa()
RETURNS VOID
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NOT public.session_meets_mfa() THEN
    RAISE EXCEPTION 'two-step login required for this account'
      USING ERRCODE = '42501';
  END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.require_session_mfa() FROM PUBLIC, anon, authenticated;

-- my_entitlement()
ALTER FUNCTION public.my_entitlement() RENAME TO my_entitlement_unchecked;
REVOKE ALL ON FUNCTION public.my_entitlement_unchecked() FROM PUBLIC, anon, authenticated;
CREATE FUNCTION public.my_entitlement() RETURNS JSONB
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp
AS $$
BEGIN
  PERFORM public.require_session_mfa();
  RETURN public.my_entitlement_unchecked();
END;
$$;
REVOKE ALL ON FUNCTION public.my_entitlement() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_entitlement() TO authenticated;

-- set_my_consent(kind, given)
ALTER FUNCTION public.set_my_consent(TEXT, BOOLEAN) RENAME TO set_my_consent_unchecked;
REVOKE ALL ON FUNCTION public.set_my_consent_unchecked(TEXT, BOOLEAN) FROM PUBLIC, anon, authenticated;
CREATE FUNCTION public.set_my_consent(p_kind TEXT, p_given BOOLEAN) RETURNS TIMESTAMPTZ
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
BEGIN
  PERFORM public.require_session_mfa();
  RETURN public.set_my_consent_unchecked(p_kind, p_given);
END;
$$;
REVOKE ALL ON FUNCTION public.set_my_consent(TEXT, BOOLEAN) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_my_consent(TEXT, BOOLEAN) TO authenticated;

-- confirm_my_profile_fact(field)
ALTER FUNCTION public.confirm_my_profile_fact(TEXT) RENAME TO confirm_my_profile_fact_unchecked;
REVOKE ALL ON FUNCTION public.confirm_my_profile_fact_unchecked(TEXT) FROM PUBLIC, anon, authenticated;
CREATE FUNCTION public.confirm_my_profile_fact(p_field TEXT) RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
BEGIN
  PERFORM public.require_session_mfa();
  PERFORM public.confirm_my_profile_fact_unchecked(p_field);
END;
$$;
REVOKE ALL ON FUNCTION public.confirm_my_profile_fact(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.confirm_my_profile_fact(TEXT) TO authenticated;

-- my_streak()
ALTER FUNCTION public.my_streak() RENAME TO my_streak_unchecked;
REVOKE ALL ON FUNCTION public.my_streak_unchecked() FROM PUBLIC, anon, authenticated;
CREATE FUNCTION public.my_streak() RETURNS JSONB
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp
AS $$
BEGIN
  PERFORM public.require_session_mfa();
  RETURN public.my_streak_unchecked();
END;
$$;
REVOKE ALL ON FUNCTION public.my_streak() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_streak() TO authenticated;

-- set_my_reminder(enabled, time)
ALTER FUNCTION public.set_my_reminder(BOOLEAN, TIME) RENAME TO set_my_reminder_unchecked;
REVOKE ALL ON FUNCTION public.set_my_reminder_unchecked(BOOLEAN, TIME) FROM PUBLIC, anon, authenticated;
CREATE FUNCTION public.set_my_reminder(p_enabled BOOLEAN, p_time TIME DEFAULT NULL) RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
BEGIN
  PERFORM public.require_session_mfa();
  RETURN public.set_my_reminder_unchecked(p_enabled, p_time);
END;
$$;
REVOKE ALL ON FUNCTION public.set_my_reminder(BOOLEAN, TIME) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_my_reminder(BOOLEAN, TIME) TO authenticated;
