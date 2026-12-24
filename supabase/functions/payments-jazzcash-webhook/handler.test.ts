import { assertEquals } from '@std/assert';
import type { Logger } from '../_shared/observability/logger.ts';
import type { PostHogClient } from '../_shared/observability/posthog.ts';
import type { SentryReporter } from '../_shared/observability/sentry.ts';
import { paisaToPkr, processJazzCashCallback, type WebhookDbClient } from './handler.ts';

const SALT = 'saltsalt1234';
const APP_URL = 'https://example.com';

async function signFields(
  fields: Record<string, string>,
  salt: string,
): Promise<Record<string, string>> {
  const order = Object.keys(fields).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(salt),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const message = [salt, ...order.map((k) => fields[k])].join('&');
  const signature = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(message));
  const pp_SecureHash = Array.from(new Uint8Array(signature))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase();
  return { ...fields, pp_SecureHash };
}

interface Calls {
  rpc: { fn: string; args: Record<string, unknown> }[];
  analytics: string[];
  sentry: number;
}

function fakeDb(
  result: { data?: unknown; error?: { message: string } | null },
  calls: Calls,
): WebhookDbClient {
  return {
    rpc: (fn, args) => {
      calls.rpc.push({ fn, args });
      return Promise.resolve({ data: result.data ?? null, error: result.error ?? null });
    },
  };
}

const silentLogger = {
  debug: () => {},
  info: () => {},
  warn: () => {},
  error: () => {},
  child: () => silentLogger,
} as unknown as Logger;

function run(
  fields: Record<string, string>,
  dbResult: { data?: unknown; error?: { message: string } | null },
  calls: Calls,
): Promise<string> {
  return processJazzCashCallback({
    serviceDb: fakeDb(dbResult, calls),
    fields,
    integritySalt: SALT,
    appUrl: APP_URL,
    analytics: { capture: (e: string) => calls.analytics.push(e) } as unknown as PostHogClient,
    sentry: { captureException: () => calls.sentry++ } as unknown as SentryReporter,
    logger: silentLogger,
  });
}

const base = {
  pp_TxnRefNo: 'T20261222000001',
  pp_Amount: '29900',
  pp_ResponseCode: '000',
  pp_ResponseMessage: 'Thank you',
};

const newCalls = (): Calls => ({ rpc: [], analytics: [], sentry: 0 });

Deno.test('paisaToPkr', () => {
  assertEquals(paisaToPkr('29900'), 299);
  assertEquals(paisaToPkr('29950'), null);
  assertEquals(paisaToPkr('abc'), null);
  assertEquals(paisaToPkr(undefined), null);
  assertEquals(paisaToPkr('-100'), null);
});

Deno.test('processJazzCashCallback', async (t) => {
  await t.step('a forged hash touches no database row at all', async () => {
    const calls = newCalls();
    const fields = { ...(await signFields(base, SALT)), pp_Amount: '100' }; // edited after signing
    assertEquals(await run(fields, {}, calls), `${APP_URL}/premium?payment=failed`);
    assertEquals(calls.rpc.length, 0);
    assertEquals(calls.sentry, 0);
  });

  await t.step(
    'a genuine success activates through one atomic call, amount in rupees',
    async () => {
      const calls = newCalls();
      const res = await run(await signFields(base, SALT), {
        data: { outcome: 'activated', user_id: 'u1' },
      }, calls);
      assertEquals(res, `${APP_URL}/premium?payment=success`);
      assertEquals(calls.rpc, [{
        fn: 'complete_gateway_payment',
        args: {
          p_txn_ref: 'T20261222000001',
          p_amount_pkr: 299,
          p_response_code: '000',
          p_response_message: 'Thank you',
          p_hash_ok: true,
        },
      }]);
      assertEquals(calls.analytics, ['subscription_activated']);
    },
  );

  await t.step('a repeated callback is a success with no second activation event', async () => {
    const calls = newCalls();
    const res = await run(
      await signFields(base, SALT),
      { data: { outcome: 'already_completed' } },
      calls,
    );
    assertEquals(res, `${APP_URL}/premium?payment=success`);
    assertEquals(calls.analytics, []);
  });

  await t.step('an amount mismatch fails and alerts', async () => {
    const calls = newCalls();
    const res = await run(
      await signFields(base, SALT),
      { data: { outcome: 'amount_mismatch' } },
      calls,
    );
    assertEquals(res, `${APP_URL}/premium?payment=failed`);
    assertEquals(calls.sentry, 1);
  });

  await t.step('a pending code sends the customer to a pending page', async () => {
    const calls = newCalls();
    const res = await run(await signFields(base, SALT), { data: { outcome: 'pending' } }, calls);
    assertEquals(res, `${APP_URL}/premium?payment=pending`);
  });

  await t.step('a database error is never shown as success', async () => {
    const calls = newCalls();
    const res = await run(await signFields(base, SALT), { error: { message: 'down' } }, calls);
    assertEquals(res, `${APP_URL}/premium?payment=pending`);
    assertEquals(calls.sentry, 1);
  });

  await t.step('a missing reference is refused before anything else', async () => {
    const calls = newCalls();
    const { pp_TxnRefNo: _omit, ...rest } = base;
    assertEquals(
      await run(await signFields(rest, SALT), {}, calls),
      `${APP_URL}/premium?payment=failed`,
    );
    assertEquals(calls.rpc.length, 0);
  });
});
