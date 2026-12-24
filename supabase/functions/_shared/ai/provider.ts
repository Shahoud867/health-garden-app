/**
 * The AI provider abstraction (Blueprint §6.6, ADR-022).
 *
 * `ai-chat` and `ai-plan-generate` depend on this interface, never on the
 * Gemini SDK/REST shape directly — the same "no hard vendor lock-in"
 * discipline already applied to Supabase (ADR-011) and hosting (§3.1a),
 * extended to the one remaining unabstracted dependency. Swapping or adding
 * a provider is a new adapter, not a rewrite of every call site.
 */

/** What the chat feature needs about the caller to frame a response —
 * never diagnostic data, only enough for tone and relevance. */
export interface UserContext {
  readonly conditions: readonly string[];
  /** A short, human-readable line, e.g. "hydration: 2/3 days into their current mint" —
   * never raw health metrics (weight, symptom severity) passed to a third-party model.
   */
  readonly recentGardenSummary: string;
}

export type PlanType = 'diet' | 'workout';

/** One of the six fixed regeneration reasons a user can pick when tapping
 * "Adjust this plan". A closed enum, never free text, so the chip cannot
 * carry a prompt injection. The plan engine acts on it; the note mentions it. */
export type RegenerationReason =
  | 'too_repetitive'
  | 'too_expensive'
  | 'no_time_to_cook'
  | 'want_more_protein'
  | 'too_much_dairy'
  | 'make_it_lighter';

/** What the AI sees when it writes a plan's note. The plan itself is already
 * built and checked by code (supabase/functions/_shared/plan/); the model
 * never chooses a dish or an exercise, it only explains the plan in a few
 * friendly lines. The summary holds dish and exercise names and the day
 * totals, not raw health data. */
export interface PlanNoteRequest {
  readonly planType: PlanType;
  readonly language: 'en' | 'ur' | 'roman_ur';
  readonly goal: string | null;
  readonly summary: string;
  readonly adjustmentReason: RegenerationReason | null;
}

export interface AiProvider {
  chat(message: string, context: UserContext): Promise<string>;
  writePlanNote(request: PlanNoteRequest): Promise<string>;
}
