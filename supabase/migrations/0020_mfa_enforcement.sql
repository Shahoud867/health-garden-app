-- Two-step login protects the data itself, not only the screen.
--
-- Once a user has a VERIFIED authenticator (auth.mfa_factors), every client
-- query on their behalf must come from an aal2 session. A stolen password
-- alone (aal1) then reads and writes nothing. Users without a verified
-- factor are unaffected. This is Supabase's documented restrictive-policy
-- pattern; restrictive policies AND with the existing permissive ones, so no
-- existing rule is loosened.

CREATE OR REPLACE FUNCTION public.session_meets_mfa()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2'
      OR NOT EXISTS (
        SELECT 1 FROM auth.mfa_factors f
        WHERE f.user_id = auth.uid() AND f.status::text = 'verified'
      )
$$;

REVOKE ALL ON FUNCTION public.session_meets_mfa() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.session_meets_mfa() TO authenticated;

-- One restrictive policy per RLS-enabled table in public.
DO $$
DECLARE
  t RECORD;
BEGIN
  FOR t IN
    SELECT c.relname
    FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind = 'r' AND c.relrowsecurity
  LOOP
    EXECUTE format(
      'CREATE POLICY "Two-step login required when enrolled" ON public.%I
         AS RESTRICTIVE FOR ALL TO authenticated
         USING (public.session_meets_mfa())
         WITH CHECK (public.session_meets_mfa())',
      t.relname
    );
  END LOOP;
END;
$$;
