import { assertEquals, assertRejects } from '@std/assert';
import { AppError } from '../_shared/http/errors.ts';
import { buildAccountExport, exportRefusal, type QueryableClient } from './handler.ts';

/** Behaves like PostgREST: a query returns at most `pageCap` rows, so an
 * export that does not page silently loses everything past the cap. */
function fakeClient(
  rowsByTable: Record<string, readonly Record<string, unknown>[]>,
  failingTable?: string,
  pageCap = 1000,
): QueryableClient & { calls: string[] } {
  const calls: string[] = [];
  return {
    calls,
    from: (table: string) => ({
      select: (_columns: string) => ({
        order: (column: string) => ({
          range: (from: number, to: number) => {
            calls.push(`${table}:${column}:${from}-${to}`);
            if (table === failingTable) {
              return Promise.resolve({ data: null, error: { code: '42501', message: 'boom' } });
            }
            const all = rowsByTable[table] ?? [];
            const end = Math.min(to + 1, from + pageCap);
            return Promise.resolve({ data: all.slice(from, end), error: null });
          },
        }),
      }),
    }),
  };
}

Deno.test('buildAccountExport', async (t) => {
  await t.step('includes every user-owned table in the export', async () => {
    const result = await buildAccountExport(fakeClient({}));

    const expectedTables = [
      'users',
      'food_logs',
      'workout_logs',
      'water_logs',
      'weight_logs',
      'garden_state',
      'permanent_garden',
      'subscriptions',
      'payment_intents',
      'daily_ai_usage',
      'ai_plans',
      'symptom_logs',
      'push_tokens',
      'audit_log',
      'organization_members',
      'payment_gateway_transactions',
      'profile_facts',
      'user_pains',
      'daily_targets',
    ];
    assertEquals(Object.keys(result.data).sort(), expectedTables.sort());
  });

  await t.step("carries each table's own rows through unchanged", async () => {
    const foodLogs = [{ id: 1, log_date: '2026-01-01' }];
    const result = await buildAccountExport(fakeClient({ food_logs: foodLogs }));
    assertEquals(result.data.food_logs, foodLogs);
    assertEquals(result.data.workout_logs, []);
  });

  await t.step('stamps an exportedAt timestamp', async () => {
    const before = Date.now();
    const result = await buildAccountExport(fakeClient({}));
    const stamped = new Date(result.exportedAt).getTime();
    assertEquals(stamped >= before, true);
  });

  await t.step('fails the whole export rather than silently omitting a table', async () => {
    const error = await assertRejects(
      () => buildAccountExport(fakeClient({}, 'garden_state')),
      AppError,
    );
    assertEquals((error as AppError).code, 'internal_error');
    assertEquals((error as AppError).details?.table, 'garden_state');
  });
});

Deno.test('buildAccountExport pages past the API row cap so no row is lost', async () => {
  const many = Array.from({ length: 2345 }, (_, i) => ({ id: i + 1 }));
  const client = fakeClient({ food_logs: many }, undefined, 1000);
  const result = await buildAccountExport(client);
  assertEquals(result.data.food_logs.length, 2345);
  assertEquals(result.data.food_logs.at(-1), { id: 2345 });
  // ordered by a stable key so pages never overlap or skip
  assertEquals(client.calls.filter((c) => c.startsWith('food_logs:')), [
    'food_logs:id:0-999',
    'food_logs:id:1000-1999',
    'food_logs:id:2000-2999',
  ]);
});

Deno.test('exportRefusal asks for the password again unless the sign-in is fresh', () => {
  const now = new Date('2026-12-23T10:00:00Z');
  assertEquals(exportRefusal('2026-12-23T09:55:00Z', now), null);
  assertEquals(exportRefusal('2026-12-23T09:00:00Z', now), 'reauth_required');
  assertEquals(exportRefusal(null, now), 'reauth_required');
});
