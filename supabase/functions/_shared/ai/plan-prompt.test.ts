import { assert, assertEquals, assertStringIncludes } from '@std/assert';
import { buildPlanNotePrompt, PLAN_NOTE_MAX_TOKENS } from './plan-prompt.ts';
import type { PlanNoteRequest } from './provider.ts';

function request(over: Partial<PlanNoteRequest> = {}): PlanNoteRequest {
  return {
    planType: 'diet',
    language: 'en',
    goal: 'lose_weight',
    summary: 'Day 1 (1800 kcal): breakfast Anda paratha; lunch Daal mash + Chapati',
    adjustmentReason: null,
    ...over,
  };
}

Deno.test('the note prompt carries the finished plan and forbids changing it', () => {
  const prompt = buildPlanNotePrompt(request());
  assertStringIncludes(prompt, 'Daal mash + Chapati');
  assertStringIncludes(prompt, 'Do not change it');
  assertStringIncludes(prompt, 'medical advice');
  assertStringIncludes(prompt, 'weekly meal plan');
});

Deno.test('the note prompt follows the language and the adjustment reason', () => {
  assertStringIncludes(buildPlanNotePrompt(request({ language: 'ur' })), 'Urdu script');
  assertStringIncludes(buildPlanNotePrompt(request({ language: 'roman_ur' })), 'Roman Urdu');
  assertStringIncludes(
    buildPlanNotePrompt(request({ adjustmentReason: 'too_expensive' })),
    'cheaper plan',
  );
  assertStringIncludes(
    buildPlanNotePrompt(request({ planType: 'workout' })),
    'monthly workout plan',
  );
});

Deno.test('the note is short', () => {
  assert(PLAN_NOTE_MAX_TOKENS <= 400);
  assertEquals(typeof PLAN_NOTE_MAX_TOKENS, 'number');
});
