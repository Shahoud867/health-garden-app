import { afterEach, describe, expect, it } from 'vitest';
import { createTestUser, deleteTestUser, serviceRoleClient, type TestUser } from './helpers';

describe('submit_payment_intent (ADR-0024, Phase 8 security review)', () => {
  let user: TestUser | undefined;

  afterEach(async () => {
    if (user) await deleteTestUser(user);
    user = undefined;
  });

  it('rejects a direct call from an authenticated user', async () => {
    user = await createTestUser();
    const { error } = await user.client.rpc('submit_payment_intent', {
      p_user_id: user.userId,
      p_method: 'jazzcash_manual',
      p_reference: 'TXN1',
    });
    expect(error).not.toBeNull();
    expect(error?.message).toMatch(/permission denied/i);
  });

  it('inserts a row and returns its id when under the limit', async () => {
    user = await createTestUser();
    const { data, error } = await serviceRoleClient.rpc('submit_payment_intent', {
      p_user_id: user.userId,
      p_method: 'jazzcash_manual',
      p_reference: 'TXN1',
    });
    expect(error).toBeNull();
    expect(typeof data).toBe('number');

    const { data: rows } = await serviceRoleClient
      .from('payment_intents')
      .select('id, status, amount_pkr')
      .eq('user_id', user.userId);
    expect(rows).toHaveLength(1);
    expect(rows![0]!.id).toBe(data);
    expect(rows![0]!.status).toBe('pending_review');
    expect(rows![0]!.amount_pkr).toBe(299); // the price, never a client value
  });

  it('returns NULL, not an error, once the caller is at the pending limit -- and inserts nothing', async () => {
    user = await createTestUser();
    for (let i = 0; i < 3; i += 1) {
      const { data, error } = await serviceRoleClient.rpc('submit_payment_intent', {
        p_user_id: user.userId,
        p_method: 'jazzcash_manual',
        p_reference: `TXN${i}`,
      });
      expect(error).toBeNull();
      expect(data).not.toBeNull();
    }

    const { data: fourth, error: fourthError } = await serviceRoleClient.rpc(
      'submit_payment_intent',
      {
        p_user_id: user.userId,
        p_method: 'jazzcash_manual',
        p_reference: 'TXN-over-limit',
      },
    );
    expect(fourthError).toBeNull();
    expect(fourth).toBeNull();

    const { data: rows } = await serviceRoleClient
      .from('payment_intents')
      .select('id')
      .eq('user_id', user.userId);
    expect(rows).toHaveLength(3); // the 4th call inserted nothing
  });

  it("does not count another user's pending submissions toward this user's limit", async () => {
    const userA = await createTestUser();
    const userB = await createTestUser();
    user = userA; // ensures cleanup even if an assertion below throws

    for (let i = 0; i < 3; i += 1) {
      await serviceRoleClient.rpc('submit_payment_intent', {
        p_user_id: userA.userId,
        p_method: 'jazzcash_manual',
        p_reference: `A-00${i}`,
      });
    }

    const { data, error } = await serviceRoleClient.rpc('submit_payment_intent', {
      p_user_id: userB.userId,
      p_method: 'easypaisa_manual',
      p_reference: 'B-000',
    });
    expect(error).toBeNull();
    expect(data).not.toBeNull(); // userB's own count is still 0

    await deleteTestUser(userB);
  });
});
