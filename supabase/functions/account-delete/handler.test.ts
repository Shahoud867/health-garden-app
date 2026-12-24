import { assertEquals, assertRejects } from '@std/assert';
import { AppError } from '../_shared/http/errors.ts';
import type { PostHogClient } from '../_shared/observability/posthog.ts';
import {
  type AdminAuthClient,
  type AuditLogClient,
  deleteAccount,
  type UserRowClient,
} from './handler.ts';

function fakeAnalytics(
  captured: { event: string; distinctId: string }[] = [],
): PostHogClient {
  return {
    capture: (event, distinctId) => {
      captured.push({ event, distinctId });
    },
  };
}

interface FakeState {
  auditInserts: Record<string, unknown>[];
  deletedAuthIds: string[];
}

function fakeDeps(overrides?: {
  profile?: { id: string } | null;
  profileError?: string;
  auditError?: string;
  deleteError?: string;
}): { userDb: UserRowClient; serviceDb: AuditLogClient & AdminAuthClient; state: FakeState } {
  const state: FakeState = { auditInserts: [], deletedAuthIds: [] };

  const userDb: UserRowClient = {
    from: () => ({
      select: () => ({
        single: () =>
          Promise.resolve({
            data: overrides?.profileError ? null : (overrides?.profile ?? { id: 'user-1' }),
            error: overrides?.profileError ? { message: overrides.profileError } : null,
          }),
      }),
    }),
  };

  const serviceDb: AuditLogClient & AdminAuthClient = {
    from: () => ({
      insert: (row: Record<string, unknown>) => {
        if (overrides?.auditError) {
          return Promise.resolve({ error: { message: overrides.auditError } });
        }
        state.auditInserts.push(row);
        return Promise.resolve({ error: null });
      },
    }),
    auth: {
      admin: {
        deleteUser: (authId: string) => {
          if (overrides?.deleteError) {
            return Promise.resolve({ error: { message: overrides.deleteError } });
          }
          state.deletedAuthIds.push(authId);
          return Promise.resolve({ error: null });
        },
      },
    },
  };

  return { userDb, serviceDb, state };
}

const NOW = new Date('2026-12-22T10:00:00Z');
const RECENT = '2026-12-22T09:55:00Z';

Deno.test('deleteAccount', async (t) => {
  await t.step('deletes the auth user, then writes an anonymous audit entry', async () => {
    const { userDb, serviceDb, state } = fakeDeps({ profile: { id: 'user-42' } });
    const captured: { event: string; distinctId: string }[] = [];
    const result = await deleteAccount({
      userDb,
      serviceDb,
      authId: 'auth-42',
      analytics: fakeAnalytics(captured),
      lastSignInAt: RECENT,
      now: NOW,
    });
    assertEquals(result, { deleted: true });
    assertEquals(state.deletedAuthIds, ['auth-42']);
    assertEquals(state.auditInserts.length, 1);
    assertEquals(state.auditInserts[0]?.user_id, null);
    assertEquals(state.auditInserts[0]?.event_type, 'account_deleted');
    assertEquals(captured, [{ event: 'account_deleted', distinctId: 'user-42' }]);
  });

  await t.step('asks for the password again when the last sign-in is old', async () => {
    const { userDb, serviceDb, state } = fakeDeps();
    const error = await assertRejects(
      () =>
        deleteAccount({
          userDb,
          serviceDb,
          authId: 'auth-1',
          analytics: fakeAnalytics(),
          lastSignInAt: '2026-12-22T09:00:00Z',
          now: NOW,
        }),
      AppError,
    );
    assertEquals((error as AppError).code, 'reauth_required');
    assertEquals(state.deletedAuthIds, []);
  });

  await t.step('asks for the password again when the sign-in time is unknown', async () => {
    const { userDb, serviceDb, state } = fakeDeps();
    await assertRejects(
      () => deleteAccount({ userDb, serviceDb, authId: 'a', analytics: fakeAnalytics(), now: NOW }),
      AppError,
    );
    assertEquals(state.deletedAuthIds, []);
  });

  await t.step('never accepts a caller-supplied target -- only ctx.auth.authId', async () => {
    const { userDb, serviceDb, state } = fakeDeps();
    await deleteAccount({
      userDb,
      serviceDb,
      authId: 'the-callers-own-auth-id',
      analytics: fakeAnalytics(),
      lastSignInAt: RECENT,
      now: NOW,
    });
    assertEquals(state.deletedAuthIds, ['the-callers-own-auth-id']);
  });

  await t.step('fails and does not delete when the profile cannot be resolved', async () => {
    const { userDb, serviceDb, state } = fakeDeps({ profileError: 'row not found' });
    const error = await assertRejects(
      () =>
        deleteAccount({
          userDb,
          serviceDb,
          authId: 'a',
          analytics: fakeAnalytics(),
          lastSignInAt: RECENT,
          now: NOW,
        }),
      AppError,
    );
    assertEquals((error as AppError).details?.step, 'resolve_profile');
    assertEquals(state.deletedAuthIds, []);
  });

  await t.step('a failed audit write after deletion does not report failure', async () => {
    const { userDb, serviceDb, state } = fakeDeps({ auditError: 'insert failed' });
    const res = await deleteAccount({
      userDb,
      serviceDb,
      authId: 'auth-1',
      analytics: fakeAnalytics(),
      lastSignInAt: RECENT,
      now: NOW,
    });
    assertEquals(res, { deleted: true });
    assertEquals(state.deletedAuthIds, ['auth-1']);
  });

  await t.step('a failed deletion writes no audit row', async () => {
    const { userDb, serviceDb, state } = fakeDeps({ deleteError: 'GoTrue unavailable' });
    const error = await assertRejects(
      () =>
        deleteAccount({
          userDb,
          serviceDb,
          authId: 'a',
          analytics: fakeAnalytics(),
          lastSignInAt: RECENT,
          now: NOW,
        }),
      AppError,
    );
    assertEquals((error as AppError).details?.step, 'delete_auth_user');
    assertEquals(state.auditInserts.length, 0);
  });
});
