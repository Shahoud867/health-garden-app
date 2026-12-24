import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createSupabaseMock } from '../helpers/mockSupabase'

const mockSupabase = vi.hoisted(() => ({ instance: null as ReturnType<typeof createSupabaseMock> | null }))
vi.mock('../../../src/lib/supabase', () => ({
  get supabase() {
    return mockSupabase.instance
  },
}))

describe('lib/api/mfa', () => {
  beforeEach(() => {
    mockSupabase.instance = createSupabaseMock()
  })

  it('reports two-step login as on only when a verified authenticator exists', async () => {
    const { twoStepStatus } = await import('../../../src/lib/api/mfa')
    const m = mockSupabase.instance!
    m.auth.mfa.listFactors.mockResolvedValue({
      data: { totp: [{ id: 'f1', status: 'unverified' }], all: [] },
      error: null,
    })
    expect(await twoStepStatus()).toEqual({ enabled: false, factorId: null })
    m.auth.mfa.listFactors.mockResolvedValue({
      data: { totp: [{ id: 'f2', status: 'verified' }], all: [] },
      error: null,
    })
    expect(await twoStepStatus()).toEqual({ enabled: true, factorId: 'f2' })
  })

  it('starting setup clears an abandoned attempt and returns the QR code', async () => {
    const { startTwoStepSetup } = await import('../../../src/lib/api/mfa')
    const m = mockSupabase.instance!
    m.auth.mfa.listFactors.mockResolvedValue({
      data: { totp: [{ id: 'old', status: 'unverified' }], all: [{ id: 'old', factor_type: 'totp', status: 'unverified' }] },
      error: null,
    })
    m.auth.mfa.unenroll.mockResolvedValue({ data: {}, error: null })
    m.auth.mfa.enroll.mockResolvedValue({
      data: { id: 'new', totp: { qr_code: 'data:image/svg+xml;utf8,<svg/>', secret: 'ABCD', uri: 'otpauth://x' } },
      error: null,
    })
    const setup = await startTwoStepSetup()
    expect(m.auth.mfa.unenroll).toHaveBeenCalledWith({ factorId: 'old' })
    expect(setup).toEqual({ factorId: 'new', qrCode: 'data:image/svg+xml;utf8,<svg/>', secret: 'ABCD' })
  })

  it('confirms setup with the 6-digit code and rejects anything else locally', async () => {
    const { confirmTwoStepSetup } = await import('../../../src/lib/api/mfa')
    const m = mockSupabase.instance!
    await expect(confirmTwoStepSetup('new', '12ab')).rejects.toThrow()
    expect(m.auth.mfa.challengeAndVerify).not.toHaveBeenCalled()
    m.auth.mfa.challengeAndVerify.mockResolvedValue({ data: {}, error: null })
    await confirmTwoStepSetup('new', ' 123 456 ')
    expect(m.auth.mfa.challengeAndVerify).toHaveBeenCalledWith({ factorId: 'new', code: '123456' })
  })

  it('asks for the second step only when the account has it on and the session lacks it', async () => {
    const { secondStepPending } = await import('../../../src/lib/api/mfa')
    const m = mockSupabase.instance!
    m.auth.mfa.getAuthenticatorAssuranceLevel.mockResolvedValue({ data: { currentLevel: 'aal1', nextLevel: 'aal2' }, error: null })
    expect(await secondStepPending()).toBe(true)
    m.auth.mfa.getAuthenticatorAssuranceLevel.mockResolvedValue({ data: { currentLevel: 'aal2', nextLevel: 'aal2' }, error: null })
    expect(await secondStepPending()).toBe(false)
    m.auth.mfa.getAuthenticatorAssuranceLevel.mockResolvedValue({ data: { currentLevel: 'aal1', nextLevel: 'aal1' }, error: null })
    expect(await secondStepPending()).toBe(false)
  })

  it('verifySignInCode uses the verified authenticator', async () => {
    const { verifySignInCode } = await import('../../../src/lib/api/mfa')
    const m = mockSupabase.instance!
    m.auth.mfa.listFactors.mockResolvedValue({ data: { totp: [{ id: 'f9', status: 'verified' }], all: [] }, error: null })
    m.auth.mfa.challengeAndVerify.mockResolvedValue({ data: {}, error: null })
    await verifySignInCode('654321')
    expect(m.auth.mfa.challengeAndVerify).toHaveBeenCalledWith({ factorId: 'f9', code: '654321' })
  })
})
