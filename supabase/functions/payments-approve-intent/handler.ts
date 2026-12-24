/**
 * Interim manual payment verification — approval side (Blueprint §6.2,
 * §12.6, ADR-008; admin-auth mechanism recorded in ADR-0025).
 *
 * The founder signs in as a real Supabase Auth user. They may review only
 * when their email is on the ADMIN_EMAILS allowlist, that email is
 * confirmed, and the session passed a second factor (aal2).
 *
 * The review itself is one database call, `review_payment_intent`
 * (migration 0016): it locks the intent, refuses an already-reviewed or
 * self-owned intent, checks the stored amount against the current price,
 * and writes the status, the subscription and the audit rows in a single
 * transaction. Two reviewers clicking at once cannot both activate, and a
 * failed insert cannot leave an "approved" intent without a subscription.
 */

import { defineEndpoint } from '../_shared/http/endpoint.ts';
import { z } from '../_shared/deps.ts';
import { Errors } from '../_shared/http/errors.ts';
import { createServiceRoleClient } from '../_shared/auth/context.ts';
import { createPostHogClient, type PostHogClient } from '../_shared/observability/posthog.ts';

const bodySchema = z.object({
  intentId: z.number().int().positive(),
  decision: z.enum(['approved', 'rejected']),
});

export interface ApproveIntentResponse {
  readonly status: 'approved' | 'rejected';
}

/** Generic `fn: string` signature (deno check depth limit, as elsewhere). */
export interface ApproveIntentClient {
  rpc(
    fn: string,
    args: Record<string, unknown>,
  ): PromiseLike<{ data: unknown; error: { message: string } | null }>;
}

/** Checks the caller's email against ADMIN_EMAILS (comma-separated, case-insensitive). */
export function isAdminEmail(
  email: string | null | undefined,
  adminEmailsEnv: string | undefined,
): boolean {
  if (email === null || email === undefined || email.trim() === '') return false;
  const allowlist = (adminEmailsEnv ?? '')
    .split(',')
    .map((entry) => entry.trim().toLowerCase())
    .filter((entry) => entry.length > 0);
  return allowlist.includes(email.trim().toLowerCase());
}

/** Why a caller may not review payments, or null when they may. */
export function adminRefusal(
  user: { email?: string | null; email_confirmed_at?: string | null },
  aal: 'aal1' | 'aal2',
  adminEmailsEnv: string | undefined,
): 'not_admin' | 'email_unconfirmed' | 'mfa_required' | null {
  if (!isAdminEmail(user.email, adminEmailsEnv)) return 'not_admin';
  if (!user.email_confirmed_at) return 'email_unconfirmed';
  if (aal !== 'aal2') return 'mfa_required';
  return null;
}

interface ReviewOutcome {
  readonly outcome?: string;
  readonly user_id?: string;
}

export async function approvePaymentIntent(deps: {
  readonly serviceDb: ApproveIntentClient;
  readonly reviewerUserId: string;
  readonly intentId: number;
  readonly decision: 'approved' | 'rejected';
  readonly analytics: PostHogClient;
}): Promise<ApproveIntentResponse> {
  const { serviceDb, reviewerUserId, intentId, decision, analytics } = deps;

  const { data, error } = await serviceDb.rpc('review_payment_intent', {
    p_intent_id: intentId,
    p_reviewer: reviewerUserId,
    p_decision: decision === 'approved' ? 'approve' : 'reject',
  });
  if (error !== null) {
    throw Errors.internal({ details: { step: 'review_payment_intent', message: error.message } });
  }
  const result = (data ?? {}) as ReviewOutcome;

  switch (result.outcome) {
    case 'approved':
      // After the commit; analytics must never be why an approval fails.
      if (result.user_id) analytics.capture('subscription_activated', result.user_id, {});
      return { status: 'approved' };
    case 'rejected':
      return { status: 'rejected' };
    case 'already_approved':
      if (decision === 'approved') return { status: 'approved' };
      throw Errors.invalidPayload({ userMessage: 'This submission was already approved.' });
    case 'already_rejected':
      if (decision === 'rejected') return { status: 'rejected' };
      throw Errors.invalidPayload({ userMessage: 'This submission was already rejected.' });
    case 'not_found':
      throw Errors.notFound({ userMessage: 'That payment submission could not be found.' });
    case 'amount_mismatch':
      throw Errors.invalidPayload({
        userMessage: 'The submitted amount does not match the current price. Reject it instead.',
      });
    case 'self_review':
      throw Errors.forbidden({ userMessage: 'You cannot review your own payment.' });
    default:
      throw Errors.internal({ details: { step: 'unexpected_outcome', outcome: result.outcome } });
  }
}

export const handlePaymentsApproveIntent = defineEndpoint<
  z.infer<typeof bodySchema>,
  ApproveIntentResponse
>({
  name: 'payments-approve-intent',
  methods: ['POST'],
  auth: 'required',
  bodySchema,
  handler: async (ctx) => {
    const refusal = adminRefusal(ctx.auth!.user, ctx.auth!.aal, Deno.env.get('ADMIN_EMAILS'));
    if (refusal !== null) {
      throw Errors.forbidden({
        userMessage: refusal === 'mfa_required'
          ? 'Sign in with your second factor to review payments.'
          : undefined,
        details: { reason: refusal },
      });
    }

    const serviceDb = createServiceRoleClient(ctx.config);
    const { data: reviewerRows, error: reviewerError } = await serviceDb
      .from('users')
      .select('id')
      .eq('auth_id', ctx.auth!.authId);
    const reviewer = (reviewerRows?.[0] as unknown as { id: string } | undefined) ?? null;
    if (reviewerError !== null || reviewer === null) {
      throw Errors.internal({
        details: { step: 'resolve_reviewer', message: reviewerError?.message },
      });
    }

    return approvePaymentIntent({
      serviceDb: serviceDb as unknown as ApproveIntentClient,
      reviewerUserId: reviewer.id,
      intentId: ctx.body.intentId,
      decision: ctx.body.decision,
      analytics: createPostHogClient(ctx.config.posthogApiKey, { host: ctx.config.posthogHost }),
    });
  },
});
