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

describe('lib/api/garden getMyStreak', () => {
  beforeEach(() => {
    mockSupabase.instance = createSupabaseMock()
  })

  it('maps the database streak as is, inventing nothing', async () => {
    const { getMyStreak } = await import('../../../src/lib/api/garden')
    const week = [{ date: '2026-12-24', status: 'open' }]
    mockSupabase.instance!.rpc.mockResolvedValue({
      data: { current: 4, rest_days: 1, today_logged: false, week },
      error: null,
    })
    expect(await getMyStreak()).toEqual({ current: 4, restDays: 1, todayLogged: false, week })
    expect(mockSupabase.instance!.rpc).toHaveBeenCalledWith('my_streak')
  })

  it('a new user with no row gets a zero streak, not a made-up one', async () => {
    const { getMyStreak } = await import('../../../src/lib/api/garden')
    mockSupabase.instance!.rpc.mockResolvedValue({ data: null, error: null })
    expect(await getMyStreak()).toEqual({ current: 0, restDays: 0, todayLogged: false, week: [] })
  })

  it('passes a database error on instead of showing a number', async () => {
    const { getMyStreak } = await import('../../../src/lib/api/garden')
    mockSupabase.instance!.rpc.mockResolvedValue({ data: null, error: { message: 'boom' } })
    await expect(getMyStreak()).rejects.toThrow()
  })
})
