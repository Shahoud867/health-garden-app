import { describe, expect, it } from 'vitest'
import { explainSteps, missingText, noticeText, type TargetExplanation } from '../../src/lib/targets'

const ok: TargetExplanation = {
  status: 'ok',
  bmr: 1370,
  activity_factor: 1.55,
  tdee: 2124,
  adjustment_kcal: -425,
  floor_kcal: 1370,
  calorie_target: 1700,
  protein_g_per_kg: 1.2,
  protein_reference_kg: 62.6,
  protein_target_g: 75,
  notices: [],
}

describe('target explanation', () => {
  it('shows each step with the numbers the database used', () => {
    const steps = explainSteps(ok, 'en')
    expect(steps[0]).toContain('1370 kcal')
    expect(steps[1]).toContain('× 1.55')
    expect(steps[2]).toContain('425 kcal')
    expect(steps[2]).toContain('never below 1370 kcal')
    expect(steps.join(' ')).toContain('75 g a day')
  })

  it('has every step in Urdu too', () => {
    const ur = explainSteps(ok, 'ur')
    expect(ur).toHaveLength(explainSteps(ok, 'en').length)
    expect(ur.every((line) => /[؀-ۿ]/.test(line))).toBe(true)
  })

  it('leaves protein out when a doctor should set it', () => {
    const kidney = { ...ok, protein_target_g: null, protein_g_per_kg: null, notices: ['kidney_protein_doctor'] }
    expect(explainSteps(kidney, 'en').join(' ')).not.toContain('Protein')
    expect(noticeText('kidney_protein_doctor', 'en')).toMatch(/doctor/)
  })

  it('asks for missing data by name instead of guessing', () => {
    const missing: TargetExplanation = { status: 'missing', missing: ['height_cm', 'weight_kg'] }
    expect(explainSteps(missing, 'en')).toEqual([])
    expect(missingText(missing, 'en')).toBe('To set your targets we need your height, weight.')
  })

  it('has a kind message in both languages for every notice the database can raise', () => {
    for (const code of [
      'no_loss_pregnancy',
      'no_loss_under_18',
      'no_loss_underweight',
      'underweight_see_doctor',
      'no_safe_deficit',
      'kidney_protein_doctor',
      'sex_midpoint',
      'outside_usual_range',
    ]) {
      expect(noticeText(code, 'en'), code).toBeTruthy()
      expect(noticeText(code, 'ur'), code).toBeTruthy()
    }
  })
})
