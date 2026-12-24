import { assertEquals, assertRejects } from '@std/assert';
import { AppError } from '../_shared/http/errors.ts';
import type { PostHogClient } from '../_shared/observability/posthog.ts';
import {
  adminRefusal,
  type ApproveIntentClient,
  approvePaymentIntent,
  isAdminEmail,
} from './handler.ts';

Deno.test('isAdminEmail', async (t) => {
  await t.step('matches an email in the allowlist case-insensitively', () => {
    assertEquals(
      isAdminEmail('Founder@Example.com', 'founder@example.com,other@example.com'),
      true,
    );
  });

  await t.step('rejects an email not in the allowlist', () => {
    assertEquals(isAdminEmail('stranger@example.com', 'founder@example.com'), false);
  });

  await t.step('rejects when the allowlist is unset', () => {
    assertEquals(isAdminEmail('founder@example.com', undefined), false);
  });

  await t.step('rejects a null/empty caller email', () => {
    assertEquals(isAdminEmail(null, 'founder@example.com'), false);
    assertEquals(isAdminEmail('', 'founder@example.com'), false);
  });
});

Deno.test('adminRefusal', async (t) => {
  const env = 'founder@example.com';
  const confirmed = { email: 'founder@example.com', email_confirmed_at: '2026-01-01T00:00:00Z' };

  await t.step('allows a listed, confirmed admin with two-step login', () => {
    assertEquals(adminRefusal(confirmed, 'aal2', env), null);
  });

  await t.step('refuses without a second factor', () => {
    assertEquals(adminRefusal(confirmed, 'aal1', env), 'mfa_required');
  });

  await t.step('refuses an unconfirmed email even if listed', () => {
    assertEquals(
      adminRefusal({ email: 'founder@example.com', email_confirmed_at: null }, 'aal2', env),
      'email_unconfirmed',
    );
  });

  await t.step('refuses anyone not on the list', () => {
    assertEquals(adminRefusal({ ...confirmed, email: 'x@example.com' }, 'aal2', env), 'not_admin');
  });
});

interface Calls {
  fn?: string;
  args?: Record<string, unknown>;
  captured: string[];
}

function fakeDb(
  result: { data?: Record<string, unknown> | null; error?: { message: string } | null },
  calls: Calls,
): ApproveIntentClient {
  return {
    rpc: (fn: string, args: Record<string, unknown>) => {
      calls.fn = fn;
      calls.args = args;
      return Promise.resolve({ data: result.data ?? null, error: result.error ?? null });
    },
  };
}

function fakeAnalytics(calls: Calls): PostHogClient {
  return {
    capture: (event: string) => {
      calls.captured.push(event);
    },
  } as unknown as PostHogClient;
}

function run(
  outcome: Record<string, unknown> | null,
  decision: 'approved' | 'rejected',
  calls: Calls,
): Promise<{ status: 'approved' | 'rejected' }> {
  return approvePaymentIntent({
    serviceDb: fakeDb({ data: outcome }, calls),
    reviewerUserId: 'reviewer-1',
    intentId: 7,
    decision,
    analytics: fakeAnalytics(calls),
  });
}

Deno.test('approvePaymentIntent', async (t) => {
  await t.step('runs the whole review as one atomic database call', async () => {
    const calls: Calls = { captured: [] };
    const res = await run({ outcome: 'approved', user_id: 'u-1' }, 'approved', calls);
    assertEquals(res, { status: 'approved' });
    assertEquals(calls.fn, 'review_payment_intent');
    assertEquals(calls.args, { p_intent_id: 7, p_reviewer: 'reviewer-1', p_decision: 'approve' });
    assertEquals(calls.captured, ['subscription_activated']);
  });

  await t.step('repeating the same approval is a harmless success (idempotent)', async () => {
    const calls: Calls = { captured: [] };
    const res = await run({ outcome: 'already_approved', user_id: 'u-1' }, 'approved', calls);
    assertEquals(res, { status: 'approved' });
    assertEquals(calls.captured, []); // no second activation event
  });

  await t.step('rejects', async () => {
    const calls: Calls = { captured: [] };
    assertEquals(await run({ outcome: 'rejected' }, 'rejected', calls), { status: 'rejected' });
    assertEquals(calls.args?.p_decision, 'reject');
  });

  for (
    const [outcome, code] of [
      ['not_found', 'not_found'],
      ['already_rejected', 'invalid_payload'],
      ['amount_mismatch', 'invalid_payload'],
      ['self_review', 'forbidden'],
    ] as const
  ) {
    // deno-lint-ignore no-await-in-loop -- test steps must run one at a time
    await t.step(`maps ${outcome} to ${code}`, async () => {
      const error = await assertRejects(
        () => run({ outcome }, 'approved', { captured: [] }),
        AppError,
      );
      assertEquals((error as AppError).code, code);
    });
  }

  await t.step('a database error is internal, never a false success', async () => {
    const error = await assertRejects(
      () =>
        approvePaymentIntent({
          serviceDb: fakeDb({ error: { message: 'boom' } }, { captured: [] }),
          reviewerUserId: 'r',
          intentId: 1,
          decision: 'approved',
          analytics: fakeAnalytics({ captured: [] }),
        }),
      AppError,
    );
    assertEquals((error as AppError).code, 'internal_error');
  });
});
