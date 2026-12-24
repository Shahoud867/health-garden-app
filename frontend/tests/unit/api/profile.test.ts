import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createSupabaseMock } from '../helpers/mockSupabase'

const mockSupabase = vi.hoisted(() => {
  return { instance: null as ReturnType<typeof createSupabaseMock> | null }
})

vi.mock('../../../src/lib/supabase', () => ({
  get supabase() {
    return mockSupabase.instance
  },
}))

describe('lib/api/profile', () => {
  beforeEach(() => {
    mockSupabase.instance = createSupabaseMock()
  })

  it('getProfile filters by auth_id (auth.users.id), never by the profile row\'s own id', async () => {
    // Regression guard for a real bug caught this session: every log
    // table's user_id references users.id, a *different* UUID from
    // session.user.id/auth_id. getProfile is the one function that
    // legitimately takes the auth id -- it's the lookup that resolves one
    // into the other -- so this pins that it queries the right column.
    const { getProfile } = await import('../../../src/lib/api/profile')
    mockSupabase.instance!.setTableResult('users', { data: { id: 'profile-uuid', auth_id: 'auth-uuid' }, error: null })

    await getProfile('auth-uuid')

    const builder = mockSupabase.instance!.from.mock.results[0]!.value
    expect(builder._calls.eq[0]).toEqual(['auth_id', 'auth-uuid'])
  })

  it('updateProfile saves through update_my_profile with its source and returns the row', async () => {
    const { updateProfile } = await import('../../../src/lib/api/profile')
    const updated = { id: 'profile-uuid', full_name: 'Ayesha' }
    mockSupabase.instance!.rpc.mockResolvedValue({ data: [updated], error: null })

    const result = await updateProfile('auth-uuid', { full_name: 'Ayesha' }, 'onboarding')

    expect(result).toEqual(updated)
    expect(mockSupabase.instance!.rpc).toHaveBeenCalledWith('update_my_profile', {
      p_patch: { full_name: 'Ayesha' },
      p_source: 'onboarding',
    })
    // Never a direct table write: targets and provenance are the server's job.
    expect(mockSupabase.instance!.from).not.toHaveBeenCalled()
  })

  it('previewTargets asks the database, so the preview equals what is saved', async () => {
    const { previewTargets } = await import('../../../src/lib/api/profile')
    mockSupabase.instance!.rpc.mockResolvedValue({ data: { status: 'ok', calorie_target: 1900 }, error: null })
    const t = await previewTargets({
      age: 30,
      sex: 'female',
      heightCm: 160,
      weightKg: 60,
      activityLevel: 'light',
      goal: 'maintain',
      conditions: null,
      pregnancyStatus: null,
    })
    expect(t.calorie_target).toBe(1900)
    expect(mockSupabase.instance!.rpc).toHaveBeenCalledWith('compute_targets', expect.objectContaining({ p_age: 30 }))
  })

  it('recordHealthDataConsent asks the server to stamp health-data consent', async () => {
    const { recordHealthDataConsent } = await import('../../../src/lib/api/profile')
    mockSupabase.instance!.rpc.mockResolvedValue({ data: '2026-12-23T00:00:00Z', error: null })
    await recordHealthDataConsent()
    expect(mockSupabase.instance!.rpc).toHaveBeenCalledWith('set_my_consent', {
      p_kind: 'health_data',
      p_given: true,
    })
  })

  it('recordHealthDataConsent surfaces a failure so nothing is saved without consent', async () => {
    const { recordHealthDataConsent } = await import('../../../src/lib/api/profile')
    mockSupabase.instance!.rpc.mockResolvedValue({ data: null, error: { message: 'boom', code: '500' } })
    await expect(recordHealthDataConsent()).rejects.toThrow()
  })
})
