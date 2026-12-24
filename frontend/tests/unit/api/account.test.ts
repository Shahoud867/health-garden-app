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

describe('lib/api/account', () => {
  beforeEach(() => {
    mockSupabase.instance = createSupabaseMock()
  })

  it('deleteAccount signs in again with the password before deleting', async () => {
    const { deleteAccount } = await import('../../../src/lib/api/account')
    const m = mockSupabase.instance!
    m.auth.getUser.mockResolvedValue({ data: { user: { email: 'a@example.test' } }, error: null })
    m.auth.signInWithPassword.mockResolvedValue({ data: {}, error: null })
    m.functions.invoke.mockResolvedValue({ data: { deleted: true }, error: null })

    await deleteAccount('correct horse')

    expect(m.auth.signInWithPassword).toHaveBeenCalledWith({
      email: 'a@example.test',
      password: 'correct horse',
    })
    expect(m.functions.invoke).toHaveBeenCalledWith('account-delete', {
      body: { confirm: true },
      method: undefined,
    })
    const signInOrder = m.auth.signInWithPassword.mock.invocationCallOrder[0]!
    const deleteOrder = m.functions.invoke.mock.invocationCallOrder[0]!
    expect(signInOrder).toBeLessThan(deleteOrder)
  })

  it('a wrong password stops before anything is deleted', async () => {
    const { deleteAccount } = await import('../../../src/lib/api/account')
    const m = mockSupabase.instance!
    m.auth.getUser.mockResolvedValue({ data: { user: { email: 'a@example.test' } }, error: null })
    m.auth.signInWithPassword.mockResolvedValue({
      data: {},
      error: { name: 'AuthApiError', message: 'Invalid login credentials', code: 'invalid_credentials', status: 400 },
    })

    await expect(deleteAccount('wrong')).rejects.toThrow()
    expect(m.functions.invoke).not.toHaveBeenCalled()
  })

  it('exportAccountData signs in again with the password before exporting', async () => {
    const { exportAccountData } = await import('../../../src/lib/api/account')
    const m = mockSupabase.instance!
    m.auth.getUser.mockResolvedValue({ data: { user: { email: 'a@example.test' } }, error: null })
    m.auth.signInWithPassword.mockResolvedValue({ data: {}, error: null })
    m.functions.invoke.mockResolvedValue({ data: { exportedAt: 'x', data: {} }, error: null })

    await exportAccountData('correct horse')

    expect(m.auth.signInWithPassword).toHaveBeenCalledWith({
      email: 'a@example.test',
      password: 'correct horse',
    })
    const signInOrder = m.auth.signInWithPassword.mock.invocationCallOrder[0]!
    const exportOrder = m.functions.invoke.mock.invocationCallOrder[0]!
    expect(signInOrder).toBeLessThan(exportOrder)
  })

  it('a wrong password stops the export before any data is fetched', async () => {
    const { exportAccountData } = await import('../../../src/lib/api/account')
    const m = mockSupabase.instance!
    m.auth.getUser.mockResolvedValue({ data: { user: { email: 'a@example.test' } }, error: null })
    m.auth.signInWithPassword.mockResolvedValue({
      data: {},
      error: { name: 'AuthApiError', message: 'Invalid login credentials', code: 'invalid_credentials', status: 400 },
    })

    await expect(exportAccountData('wrong')).rejects.toThrow()
    expect(m.functions.invoke).not.toHaveBeenCalled()
  })
})

describe('lib/api/account Google-only accounts', () => {
  it('hasPassword tells password accounts from Google-only ones', async () => {
    const { hasPassword } = await import('../../../src/lib/api/account')
    const user = (app_metadata: Record<string, unknown>) => ({ app_metadata }) as never
    expect(hasPassword(user({ provider: 'email', providers: ['email'] }))).toBe(true)
    expect(hasPassword(user({ provider: 'google', providers: ['google'] }))).toBe(false)
    expect(hasPassword(user({ provider: 'google', providers: ['google', 'email'] }))).toBe(true)
    expect(hasPassword(null)).toBe(false)
  })

  it('a pending action survives the trip to Google once, and only while fresh', async () => {
    const { rememberPendingAction, takePendingAction } = await import('../../../src/lib/api/account')
    rememberPendingAction('export')
    expect(takePendingAction()).toBe('export')
    expect(takePendingAction()).toBeNull() // used up
    rememberPendingAction('delete')
    expect(takePendingAction(Date.now() + 11 * 60 * 1000)).toBeNull() // stale
  })
})
