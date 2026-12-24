/**
 * Right-to-access data export (Blueprint §7.9, closes G-8).
 *
 * Dumps the calling user's own rows across every user-owned table to JSON.
 * Deliberately uses the caller's own RLS-scoped client (`ctx.auth.db`), never
 * the service-role client — every query below already returns exactly this
 * caller's rows because Row Level Security says so, not because this handler
 * filters by user id itself. That property is what makes this list safe to
 * extend later: a newly added user-owned table needs its RLS SELECT policy
 * regardless, and adding it here costs nothing extra in privilege risk.
 */

import { defineEndpoint } from '../_shared/http/endpoint.ts';
import { Errors } from '../_shared/http/errors.ts';
import { signedInRecently } from '../_shared/auth/reauth.ts';

/**
 * Every table RLS scopes to the caller. `users` first (a single row, by
 * primary key rather than `user_id`); the rest follow §5.2/§11.11's grouping.
 */
const EXPORTABLE_TABLES = [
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
] as const;

/** Stable sort key per table, so pages never overlap or skip a row. */
const ORDER_COLUMN: Partial<Record<(typeof EXPORTABLE_TABLES)[number], string>> = {
  organization_members: 'organization_id',
  profile_facts: 'field',
  daily_targets: 'effective_from',
};

/** PostgREST returns at most `max_rows` (1000 on Supabase) per request; an
 * export that does not page would silently drop older rows. */
const PAGE_SIZE = 1000;
/** Upper bound on pages per table — a guard against an endless loop. */
const MAX_PAGES = 500;

export interface AccountExportResponse {
  readonly exportedAt: string;
  readonly data: Record<(typeof EXPORTABLE_TABLES)[number], readonly Record<string, unknown>[]>;
}

/** The minimal shape this handler needs from a Supabase client — narrowed so
 * tests can inject a fake without a live Supabase stack (Blueprint §13.5). */
export interface QueryableClient {
  from(table: string): {
    select(columns: string): {
      order(column: string): {
        range(from: number, to: number): PromiseLike<{
          data: readonly Record<string, unknown>[] | null;
          error: { code: string; message: string } | null;
        }>;
      };
    };
  };
}

async function readAllRows(
  db: QueryableClient,
  table: (typeof EXPORTABLE_TABLES)[number],
): Promise<readonly Record<string, unknown>[]> {
  const column = ORDER_COLUMN[table] ?? 'id';
  const rows: Record<string, unknown>[] = [];
  for (let page = 0; page < MAX_PAGES; page++) {
    const from = page * PAGE_SIZE;
    // deno-lint-ignore no-await-in-loop -- each page depends on the last one's size
    const { data, error } = await db.from(table).select('*').order(column).range(
      from,
      from + PAGE_SIZE - 1,
    );
    if (error !== null) {
      throw Errors.internal({ details: { table, code: error.code, message: error.message } });
    }
    const batch = data ?? [];
    rows.push(...batch);
    if (batch.length < PAGE_SIZE) return rows;
  }
  throw Errors.internal({ details: { table, reason: 'export_too_large' } });
}

/** Export hands over everything someone has told the app about their body,
 * so a stolen session alone must not be enough to take it. */
export function exportRefusal(
  lastSignInAt: string | null | undefined,
  now: Date,
): 'reauth_required' | null {
  return signedInRecently(lastSignInAt, now) ? null : 'reauth_required';
}

/**
 * The exportable core, factored out of `handleAccountExport` so it can be
 * unit-tested against a fake client — resolving a real auth context needs a
 * live Supabase Auth server, which a Deno unit test does not have (Blueprint
 * §13.5 assigns that verification to the Vitest suite against a real stack
 * instead; this function is what that split makes independently testable).
 */
export async function buildAccountExport(db: QueryableClient): Promise<AccountExportResponse> {
  const entries = await Promise.all(
    EXPORTABLE_TABLES.map(async (table) => [table, await readAllRows(db, table)] as const),
  );

  return {
    exportedAt: new Date().toISOString(),
    data: Object.fromEntries(entries) as AccountExportResponse['data'],
  };
}

export const handleAccountExport = defineEndpoint<undefined, AccountExportResponse>({
  name: 'account-export',
  methods: ['GET'],
  auth: 'required',
  handler: (ctx) => {
    if (exportRefusal(ctx.auth!.user.last_sign_in_at, new Date()) !== null) {
      throw Errors.reauthRequired();
    }
    return buildAccountExport(ctx.auth!.db);
  },
});
