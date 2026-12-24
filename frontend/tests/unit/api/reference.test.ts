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

describe('lib/api/reference', () => {
  beforeEach(() => {
    mockSupabase.instance = createSupabaseMock()
  })

  it('searchTerm removes PostgREST filter syntax and wildcards from typed text', async () => {
    const { searchTerm } = await import('../../../src/lib/api/reference')
    expect(searchTerm('chai, doodh')).toBe('chai doodh')
    expect(searchTerm('karahi),id.gt.0')).toBe('karahi id gt 0')
    expect(searchTerm('100%_*')).toBe('100')
    expect(searchTerm('  نہاری  ')).toBe('نہاری')
    expect(searchTerm('x'.repeat(200))).toHaveLength(60)
  })

  it('searchFoods looks in names, Urdu names and aliases, active rows only', async () => {
    const { searchFoods } = await import('../../../src/lib/api/reference')
    mockSupabase.instance!.setTableResult('foods', { data: [{ id: 1 }], error: null })

    const rows = await searchFoods('Chaunsa, (aam)')

    expect(rows).toEqual([{ id: 1 }])
    const builder = mockSupabase.instance!.from.mock.results[0]!.value
    expect(builder._calls.eq).toContainEqual(['is_active', true])
    const filter = builder._calls.or[0][0] as string
    expect(filter).toBe(
      'dish_name.ilike.%Chaunsa aam%,urdu_name.ilike.%Chaunsa aam%,aliases.ilike.%Chaunsa aam%',
    )
  })

  it('searchFoods sends nothing for text that is only punctuation', async () => {
    const { searchFoods } = await import('../../../src/lib/api/reference')
    expect(await searchFoods(' ,(). ')).toEqual([])
    expect(mockSupabase.instance!.from).not.toHaveBeenCalled()
  })

  it('searchExercises cleans the typed text and returns active rows only', async () => {
    const { searchExercises } = await import('../../../src/lib/api/reference')
    mockSupabase.instance!.setTableResult('exercises', { data: [{ id: 7 }], error: null })

    const rows = await searchExercises('walk),id.gt.0')

    expect(rows).toEqual([{ id: 7 }])
    const builder = mockSupabase.instance!.from.mock.results[0]!.value
    expect(builder._calls.eq).toContainEqual(['is_active', true])
    expect(builder._calls.or[0][0]).toBe(
      'exercise_name.ilike.%walk id gt 0%,urdu_name.ilike.%walk id gt 0%',
    )
  })

  it('listUsualFoods asks the database for the own usual foods of this user', async () => {
    const { listUsualFoods } = await import('../../../src/lib/api/reference')
    mockSupabase.instance!.rpc.mockResolvedValue({ data: [{ id: 3 }], error: null })
    expect(await listUsualFoods(8)).toEqual([{ id: 3 }])
    expect(mockSupabase.instance!.rpc).toHaveBeenCalledWith('my_usual_foods', { p_limit: 8 })
  })
})
