/**
 * Real-time JazzCash checkout — callback side (ADR-0028). JazzCash's own
 * browser (the customer's, redirected off the hosted checkout page) POSTs
 * form-encoded `pp_*` response fields directly here — there is no Supabase
 * session to check (`auth: 'none'`, and `verify_jwt = false` in
 * `supabase/config.toml`, since the platform gateway would otherwise reject
 * the call before this code ever runs). Trust instead rests entirely on
 * `pp_SecureHash` — the same model Stripe/most gateways use for webhooks,
 * where a shared-secret signature substitutes for a session.
 *
 * Fails closed: a missing/unknown txn ref, a hash mismatch or an amount
 * mismatch never touches `subscriptions`. Activation and the transaction's
 * status change are one database transaction (migration 0016), so "paid
 * but not activated" cannot happen; a database error leaves the
 * transaction 'initiated' for reconciliation and a retried callback.
 *
 * Every terminal state returns a real HTTP redirect (303, POST→GET) back
 * into the web app rather than a JSON error body — unlike every other
 * endpoint in this codebase, the caller here is a customer's browser doing
 * a full-page navigation, not a fetch() client that can parse `{error,
 * message}`.
 */

import { defineEndpoint } from '../_shared/http/endpoint.ts';
import { Errors } from '../_shared/http/errors.ts';
import { createServiceRoleClient } from '../_shared/auth/context.ts';
import { createPostHogClient, type PostHogClient } from '../_shared/observability/posthog.ts';
import { createSentryReporter, type SentryReporter } from '../_shared/observability/sentry.ts';
import type { Logger } from '../_shared/observability/logger.ts';
import { type CheckoutCallbackFields, verifyResponseHash } from '../_shared/payments/jazzcash.ts';

/** Generic `fn: string` signature (deno check depth limit, as elsewhere). */
export interface WebhookDbClient {
  rpc(
    fn: string,
    args: Record<string, unknown>,
  ): PromiseLike<{ data: unknown; error: { message: string } | null }>;
}

function formDataToFields(formData: FormData): CheckoutCallbackFields {
  const fields: Record<string, string> = {};
  for (const [key, value] of formData.entries()) {
    if (typeof value === 'string') fields[key] = value;
  }
  return fields;
}

/**
 * JazzCash sends pp_Amount in paisa as a digit string. Returns whole rupees,
 * or null when the value is malformed or not a whole number of rupees (the
 * database then reports an amount mismatch instead of activating).
 */
export function paisaToPkr(raw: string | undefined): number | null {
  if (raw === undefined || !/^\d{1,9}$/.test(raw.trim())) return null;
  const paisa = Number(raw.trim());
  return paisa % 100 === 0 ? paisa / 100 : null;
}

/**
 * Handles one browser-posted JazzCash callback and returns where to send the
 * customer. Order matters:
 *  1. The hash is checked first, with no database access, so a forged or
 *     replayed-with-edits POST can neither probe nor change any row (and
 *     never poisons a real transaction, N21).
 *  2. Everything else (amount check, status change, subscription, audit) is
 *     one database transaction: `complete_gateway_payment` (migration 0016).
 *     Repeats and concurrent callbacks are idempotent there.
 */
export async function processJazzCashCallback(deps: {
  readonly serviceDb: WebhookDbClient;
  readonly fields: CheckoutCallbackFields;
  readonly integritySalt: string;
  readonly appUrl: string;
  readonly analytics: PostHogClient;
  readonly sentry: SentryReporter;
  readonly logger: Logger;
}): Promise<string> {
  const { serviceDb, fields, integritySalt, appUrl, analytics, sentry, logger } = deps;
  const failureRedirect = `${appUrl}/premium?payment=failed`;
  const successRedirect = `${appUrl}/premium?payment=success`;
  const pendingRedirect = `${appUrl}/premium?payment=pending`;

  const txnRefNo = fields.pp_TxnRefNo?.trim() ?? '';
  if (txnRefNo === '' || txnRefNo.length > 50) {
    logger.warn('jazzcash_webhook_missing_txn_ref', { receivedKeys: Object.keys(fields) });
    return failureRedirect;
  }

  if (!(await verifyResponseHash(fields, integritySalt))) {
    // Logged only: unauthenticated POSTs must not fill Sentry or the database.
    logger.warn('jazzcash_webhook_hash_mismatch', { txnRefNo });
    return failureRedirect;
  }

  const amountPkr = paisaToPkr(fields.pp_Amount);
  const { data, error } = await serviceDb.rpc('complete_gateway_payment', {
    p_txn_ref: txnRefNo,
    p_amount_pkr: amountPkr ?? -1,
    p_response_code: (fields.pp_ResponseCode ?? '').slice(0, 10),
    p_response_message: (fields.pp_ResponseMessage ?? '').slice(0, 255),
    p_hash_ok: true,
  });
  if (error !== null) {
    logger.error('jazzcash_webhook_rpc_failed', { txnRefNo, message: error.message });
    sentry.captureException(new Error('complete_gateway_payment failed'), {
      txnRefNo,
      message: error.message,
    });
    // The transaction stays 'initiated'; reconciliation flags it and a
    // retried callback can still complete it.
    return pendingRedirect;
  }

  const result = (data ?? {}) as { outcome?: string; user_id?: string };
  switch (result.outcome) {
    case 'activated':
      if (result.user_id) {
        analytics.capture('subscription_activated', result.user_id, { provider: 'jazzcash' });
      }
      return successRedirect;
    case 'already_completed':
      return successRedirect;
    case 'pending':
      return pendingRedirect;
    case 'amount_mismatch':
      sentry.captureException(new Error('JazzCash callback amount mismatch'), { txnRefNo });
      return failureRedirect;
    case 'unknown_reference':
      logger.warn('jazzcash_webhook_unknown_txn', { txnRefNo });
      return failureRedirect;
    default:
      return failureRedirect;
  }
}

export const handlePaymentsJazzCashWebhook = defineEndpoint<undefined, void>({
  name: 'payments-jazzcash-webhook',
  methods: ['POST'],
  auth: 'none',
  handler: async (ctx) => {
    const integritySalt = Deno.env.get('JAZZCASH_INTEGRITY_SALT');
    const appUrl = Deno.env.get('PUBLIC_APP_URL');
    if (
      integritySalt === undefined || integritySalt.trim() === '' ||
      appUrl === undefined || appUrl.trim() === ''
    ) {
      throw Errors.internal({ details: { step: 'missing_jazzcash_webhook_config' } });
    }

    let fields: CheckoutCallbackFields;
    try {
      fields = formDataToFields(await ctx.req.formData());
    } catch (cause) {
      throw Errors.invalidPayload({ details: { step: 'parse_form_data' }, cause });
    }

    const redirectTo = await processJazzCashCallback({
      serviceDb: createServiceRoleClient(ctx.config) as unknown as WebhookDbClient,
      fields,
      integritySalt: integritySalt.trim(),
      appUrl: appUrl.trim().replace(/\/$/, ''),
      analytics: createPostHogClient(ctx.config.posthogApiKey, { host: ctx.config.posthogHost }),
      sentry: createSentryReporter(ctx.config.sentryDsn, { environment: ctx.config.environment }),
      logger: ctx.logger,
    });

    return Response.redirect(redirectTo, 303);
  },
});
