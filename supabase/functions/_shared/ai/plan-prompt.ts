/**
 * The prompt for a plan's note. The plan is built and checked by code; the
 * model only writes a short, friendly explanation of it (master prompt 9.3
 * step 5). Kept as a plain function so any AiProvider gets the same prompt.
 */

import type { PlanNoteRequest, RegenerationReason } from './provider.ts';

const ADJUSTMENT_LINES: Record<RegenerationReason, string> = {
  too_repetitive: 'They asked for more variety than last time.',
  too_expensive: 'They asked for a cheaper plan than last time.',
  no_time_to_cook: 'They asked for quicker dishes than last time.',
  want_more_protein: 'They asked for more protein than last time.',
  too_much_dairy: 'They asked for less dairy than last time.',
  make_it_lighter: 'They asked for something lighter than last time.',
};

const LANGUAGE_LINES: Record<PlanNoteRequest['language'], string> = {
  en: 'Write in simple English.',
  ur: 'Write in simple Urdu, in Urdu script.',
  roman_ur: 'Write in simple Roman Urdu (Urdu in English letters).',
};

export function buildPlanNotePrompt(request: PlanNoteRequest): string {
  const kind = request.planType === 'diet' ? 'weekly meal plan' : 'monthly workout plan';
  return `Write a short note (at most 3 sentences, under 70 words) to go with this person's ${kind}.
The plan below is final and was checked by the app. Do not change it, add dishes or exercises,
give numbers that are not in it, or give medical advice. Point out one or two things that make
this plan work for them and one simple tip.
${LANGUAGE_LINES[request.language]}
Goal: ${request.goal ?? 'not given'}
${request.adjustmentReason !== null ? ADJUSTMENT_LINES[request.adjustmentReason] : ''}

PLAN
${request.summary}`;
}

export const PLAN_NOTE_MAX_TOKENS = 300;
