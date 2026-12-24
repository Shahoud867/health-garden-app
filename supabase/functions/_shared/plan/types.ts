/**
 * Shared types for the meal and workout plan engines (master prompt 9.3, 9.4).
 *
 * The engines are plain deterministic functions: the same inputs and seed
 * give the same plan. They choose every dish and exercise; the AI only
 * writes a short note afterwards. Each plan is then checked by separate code
 * (meal-check.ts, workout-check.ts) and never shown if the check fails.
 */

export type MealSlot = 'breakfast' | 'lunch' | 'dinner' | 'snack';
export type PlanSlot = MealSlot | 'sehri' | 'iftar';
export type DishRole =
  | 'main'
  | 'complete'
  | 'staple'
  | 'side'
  | 'snack'
  | 'sweet'
  | 'drink'
  | 'fruit';
export type Diet = 'vegetarian' | 'eggetarian' | 'non_veg';

/** A dish or whole food the meal engine may place. Recipes and a few staple
 * foods share this shape; `source` says which table `id` belongs to. */
export interface PoolItem {
  readonly source: 'recipe' | 'food';
  readonly id: number;
  readonly key: string;
  readonly name: string;
  readonly urduName: string | null;
  readonly kcal: number;
  readonly proteinG: number | null;
  readonly carbsG: number | null;
  readonly fatG: number | null;
  readonly sugarFlag: 'Y' | 'N' | null;
  readonly conditionTags: readonly string[];
  readonly servingLabel: string | null;
  readonly servingGrams: number | null;
  readonly slots: readonly MealSlot[];
  readonly role: DishRole;
  /** null = not known. The planner never treats unknown as safe. */
  readonly allergens: readonly string[] | null;
  readonly diet: Diet | null;
  readonly cookMinutes: number | null;
  readonly costPkr: number | null;
  readonly cuisine: 'pk' | 'south_asian' | 'south_indian' | 'other';
  /** Ingredient names, for dislikes, free-text allergies and shopping. */
  readonly ingredients: readonly { readonly name: string; readonly g?: number }[];
}

export interface MealProfile {
  readonly calorieTarget: number | null;
  readonly proteinTargetG: number | null;
  readonly mealsPerDay: number;
  /** Allergy codes (milk, egg, ...) plus any free-text terms the user typed. */
  readonly allergyCodes: readonly string[];
  readonly allergyTerms: readonly string[];
  readonly dislikes: readonly string[];
  readonly diet: 'everything' | 'vegetarian' | 'eggetarian';
  readonly conditions: readonly string[];
  readonly pregnant: boolean;
  readonly budgetPkr: number | null;
  readonly cookMinutes: number | null;
  readonly ramadan: boolean;
}

export interface PlannedItem {
  readonly source: 'recipe' | 'food';
  readonly id: number;
  readonly name: string;
  readonly urduName: string | null;
  /** Servings of the item's own serving (0.5 to 3). */
  readonly qty: number;
  readonly portion: string;
  readonly grams: number | null;
  readonly kcal: number;
  readonly proteinG: number | null;
  readonly carbsG: number | null;
  readonly fatG: number | null;
  readonly costPkr: number | null;
  readonly cookMinutes: number | null;
  readonly role: DishRole;
  /** Cooked the day before: no cooking needed. */
  readonly leftover?: boolean;
}

export interface PlannedMeal {
  readonly slot: PlanSlot;
  readonly items: readonly PlannedItem[];
  readonly kcal: number;
  readonly locked?: boolean;
}

export interface PlannedDay {
  readonly day: number; // 0..6, Monday first
  readonly meals: readonly PlannedMeal[];
  readonly kcal: number;
  readonly proteinG: number;
  /** Known cost and how many items have no known cost. */
  readonly costPkr: number;
  readonly unknownCostItems: number;
  /** Set when the rest of the day was re-planned around what was eaten. */
  readonly eatenKcal?: number;
}

export interface MealPlan {
  readonly version: 2;
  readonly kind: 'diet';
  readonly seed: string;
  readonly target: { readonly kcal: number; readonly proteinG: number | null };
  readonly days: readonly PlannedDay[];
  /** Plain-language limits the plan could not fully meet (named honestly). */
  readonly notices: readonly string[];
  readonly note: string | null;
}

// ------------------------------------------------------------------ workouts
export interface ExerciseRow {
  readonly id: number;
  readonly key: string;
  readonly name: string;
  readonly urduName: string | null;
  readonly met: number;
  readonly kind: 'strength' | 'cardio' | 'mobility' | 'balance' | 'sport' | 'household';
  readonly muscles: readonly string[];
  readonly tier: 'none' | 'home_basic' | 'gym';
  readonly place: readonly string[];
  readonly level: 'beginner' | 'intermediate' | 'advanced';
  readonly loads: readonly string[];
  readonly impact: 'none' | 'low' | 'high';
  readonly position: string;
  readonly risks: readonly string[];
  readonly excludedFor: readonly string[];
  readonly doseUnit: 'reps' | 'seconds' | 'minutes';
  readonly sets: number | null;
  readonly reps: number | null;
  readonly seconds: number | null;
  readonly minutes: number | null;
  readonly easierKey: string | null;
  readonly harderKey: string | null;
  readonly cue: string | null;
}

export interface WorkoutProfile {
  readonly daysPerWeek: number;
  readonly sessionMinutes: number;
  readonly equipment: 'none' | 'home_basic' | 'gym';
  readonly activityLevel: string | null;
  readonly goal: string | null;
  readonly conditions: readonly string[];
  /** Body parts with reported pain (user_pains). */
  readonly pains: readonly string[];
  readonly pregnant: boolean;
  readonly age: number | null;
  readonly weightKg: number | null;
}

export interface PlannedExercise {
  readonly id: number;
  readonly key: string;
  readonly name: string;
  readonly urduName: string | null;
  readonly sets: number | null;
  readonly reps: number | null;
  readonly seconds: number | null;
  readonly minutes: number | null;
  readonly restSeconds: number;
  readonly totalMinutes: number;
  readonly kcal: number | null;
  readonly easier: string | null;
  readonly harder: string | null;
  readonly cue: string | null;
}

export interface WorkoutSession {
  readonly day: number; // 0..6, Monday first
  readonly focus: string;
  readonly warmUp: readonly PlannedExercise[];
  readonly main: readonly PlannedExercise[];
  readonly coolDown: readonly PlannedExercise[];
  readonly totalMinutes: number;
  readonly kcal: number | null;
}

export interface WorkoutPlan {
  readonly version: 2;
  readonly kind: 'workout';
  readonly seed: string;
  readonly level: 'beginner' | 'intermediate' | 'advanced';
  readonly sessions: readonly WorkoutSession[];
  readonly restDays: readonly number[];
  /** Week-by-week progression for the month. */
  readonly progression: readonly { readonly week: number; readonly change: string }[];
  readonly notices: readonly string[];
  readonly note: string | null;
}

export type PlanResult<P> =
  | { readonly ok: true; readonly plan: P }
  | { readonly ok: false; readonly reason: string; readonly limits: readonly string[] };
