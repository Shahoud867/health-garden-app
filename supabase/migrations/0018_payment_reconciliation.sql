-- ============================================================
-- 0018: one report of every inconsistent payment state (PAY-19).
-- The nightly payment-reconciliation job used to look only at manual
-- intents waiting for review. Tests: supabase/tests/pglite/reconciliation.test.ts.
-- ============================================================

CREATE OR REPLACE FUNCTION payment_reconciliation_report() RETURNS JSONB AS $$
  SELECT jsonb_build_object(
    'stale_pending_intents', (
      SELECT count(*) FROM payment_intents
      WHERE status = 'pending_review' AND created_at < now() - INTERVAL '48 hours'),
    'stuck_gateway_transactions', (
      SELECT count(*) FROM payment_gateway_transactions
      WHERE status = 'initiated' AND created_at < now() - INTERVAL '2 hours'),
    'completed_without_subscription', (
      SELECT count(*) FROM payment_gateway_transactions t
      WHERE t.status = 'completed'
        AND NOT EXISTS (SELECT 1 FROM subscriptions s WHERE s.gateway_transaction_id = t.id)),
    'approved_without_subscription', (
      SELECT count(*) FROM payment_intents i
      WHERE i.status = 'approved'
        AND NOT EXISTS (SELECT 1 FROM subscriptions s WHERE s.payment_intent_id = i.id)),
    'verification_failed', (
      SELECT count(*) FROM payment_gateway_transactions WHERE status = 'verification_failed')
  )
$$ LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public;

REVOKE EXECUTE ON FUNCTION payment_reconciliation_report() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION payment_reconciliation_report() TO service_role;

-- ------------------------------------------------------------
-- Gateway checkout creation (PAY-23). Real JazzCash checkout stays off
-- until app_config.jazzcash_enabled is set to true, which the owner does
-- only after one real sandbox payment has proven the hash check. Each user
-- may open at most 5 checkouts an hour; the amount is always the price.
-- Outcomes: created, disabled, rate_limited.
-- ------------------------------------------------------------
INSERT INTO app_config (key, value) VALUES ('jazzcash_enabled', 'false'::jsonb)
ON CONFLICT (key) DO NOTHING;

CREATE OR REPLACE FUNCTION create_gateway_transaction(p_user_id UUID, p_txn_ref TEXT)
RETURNS JSONB AS $$
DECLARE
  v_price INT := premium_price_pkr();
  v_recent INT;
BEGIN
  IF COALESCE((SELECT (value #>> '{}')::boolean FROM app_config WHERE key = 'jazzcash_enabled'), FALSE)
     IS NOT TRUE THEN
    RETURN jsonb_build_object('outcome', 'disabled');
  END IF;
  PERFORM 1 FROM users WHERE id = p_user_id FOR UPDATE;
  SELECT count(*) INTO v_recent FROM payment_gateway_transactions
  WHERE user_id = p_user_id AND created_at > now() - INTERVAL '1 hour';
  IF v_recent >= 5 THEN
    RETURN jsonb_build_object('outcome', 'rate_limited');
  END IF;
  INSERT INTO payment_gateway_transactions (user_id, provider, txn_ref_no, amount_pkr)
  VALUES (p_user_id, 'jazzcash', p_txn_ref, v_price);
  RETURN jsonb_build_object('outcome', 'created', 'amount_pkr', v_price);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

REVOKE EXECUTE ON FUNCTION create_gateway_transaction(UUID, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION create_gateway_transaction(UUID, TEXT) TO service_role;
