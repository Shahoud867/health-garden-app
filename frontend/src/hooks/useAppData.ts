import { useCallback, useEffect, useRef, useState } from "react"
import type { Session } from "@supabase/supabase-js"
import type { AppState, PlantState } from "../types"
import { getProfile } from "../lib/api/profile"
import {
  getTodayCalories,
  getTodayWorkoutMinutes,
  getTodayWaterGlasses,
  listWeightHistory,
  listFoodLogsForDate,
  listWorkoutLogsForDate,
} from "../lib/api/logs"
import { getGardenState } from "../lib/api/garden"
import {
  getTodayAiChatUsage,
  AI_CHAT_DAILY_CAP_DEFAULT,
  AI_PLAN_REGENERATION_CAP_DEFAULT,
} from "../lib/api/ai"
import { todayLocalDate } from "../lib/date"
import {
  GOAL_TYPE_TO_PLANT,
  GOAL_TYPE_ORDER,
  goalLabel,
} from "../lib/gardenMapping"
import type { UserRow } from "../lib/database.types"
import { normalizeError } from "../lib/errors"
import { withTimeout } from "../lib/timeout"

/** No individual query here should ever take this long against a healthy
 * backend; a stalled connection otherwise hangs this whole load forever
 * with no error a user could act on (see lib/timeout.ts's doc comment). */
const LOAD_TIMEOUT_MS = 15_000

const EMPTY_STATE_DEFAULTS: Omit<AppState, "lang" | "isLoggedIn" | "onboardingComplete" | "isPremium" | "syncStatus"> =
  {
    user: {
      name: "",
      age: null,
      sex: null,
      heightCm: null,
      weightKg: null,
      activityLevel: "moderate",
      goal: "general_health",
      conditions: [],
      calorieTarget: null,
      proteinTarget: null,
      waterTarget: 8,
      targets: null,
    },
    today: {
      caloriesLogged: 0,
      waterGlasses: 0,
      workoutMinutes: 0,
      foodEntries: [],
      workoutEntries: [],
      weightLog: null,
    },
    garden: [],
    weightHistory: [],
    aiChat: {
      messages: [],
      usedToday: 0,
      dailyCap: AI_CHAT_DAILY_CAP_DEFAULT,
      enabled: true,
    },
    aiPlan: {
      plan: null,
      regenUsed: 0,
      regenCap: AI_PLAN_REGENERATION_CAP_DEFAULT,
    },
  }

function profileToUser(profile: UserRow): AppState["user"] {
  return {
    name: profile.full_name ?? "",
    age: profile.age,
    sex: profile.sex,
    heightCm: profile.height_cm,
    weightKg: profile.weight_kg,
    activityLevel: profile.activity_level ?? "moderate",
    goal: profile.goal ?? "general_health",
    conditions: profile.conditions
      ? profile.conditions.split(",").filter(Boolean)
      : [],
    // Targets come from the database (0024) and are null until it has the
    // body data it needs: the app shows "not set yet", never a made-up 2000.
    calorieTarget: profile.daily_calorie_target,
    proteinTarget: profile.daily_protein_target_g,
    // The garden itself falls back to 8 glasses (0024 daily_goal_success),
    // a general guideline rather than body data; the app shows the same.
    waterTarget: profile.daily_water_target_glasses ?? 8,
    targets: profile.target_explanation ?? null,
  }
}

/**
 * Loads everything a logged-in session needs into the existing `AppState`
 * shape (unchanged, so every screen's props stay the same) from real
 * backend data instead of `App.tsx`'s old hardcoded mock. `onboardingComplete`
 * is derived from `profile.goal` being set — the last field every
 * onboarding path fills in before calling `onComplete` (OnboardingScreen).
 */
export function useAppData(session: Session | null) {
  const [state, setStateRaw] = useState<AppState>({
    lang: "en",
    isPremium: false,
    syncStatus: "synced",
    onboardingComplete: false,
    isLoggedIn: false,
    ...EMPTY_STATE_DEFAULTS,
  })
  const [profile, setProfile] = useState<UserRow | null>(null)
  const [loading, setLoading] = useState(true)
  // Distinct from `loading` -- `loading` flips true/false on *every* call to
  // `load` (including a screen's post-save `refetch()`), but callers (see
  // App.tsx) only want a full-screen blocker for the very first load, not on
  // every subsequent background refresh. Sticky: sets once, on the first
  // load's completion (any outcome), and never resets. Without this
  // distinction, a save that calls `refetch()` (e.g. WeightScreen's
  // logWeight) makes App.tsx swap the whole screen out for a spinner and
  // back, unmounting and remounting the calling screen -- discarding any
  // local state it set right before/after the call (a "✓ Saved" flip that
  // never became visible, traced from a real, reproducible E2E failure).
  const [hasLoadedOnce, setHasLoadedOnce] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)

  const setState = useCallback((patch: Partial<AppState>) => {
    setStateRaw((prev) => ({ ...prev, ...patch }))
  }, [])

  const finishLoading = useCallback(() => {
    setLoading(false)
    setHasLoadedOnce(true)
  }, [])

  // Each load gets a number; only the latest may write state. A load that
  // finishes after sign-out or after switching accounts is dropped, so it can
  // never put a signed-out user back in or show one person another's data.
  const loadSeq = useRef(0)
  const authId = session?.user.id ?? null

  const load = useCallback(async () => {
    const seq = ++loadSeq.current
    const current = () => seq === loadSeq.current

    if (!authId) {
      // Sign-out: forget everything the previous user had in memory.
      setStateRaw((prev) => ({
        ...prev,
        ...EMPTY_STATE_DEFAULTS,
        isPremium: false,
        isLoggedIn: false,
        onboardingComplete: false,
      }))
      setProfile(null)
      finishLoading()
      return
    }

    setLoading(true)
    setLoadError(null)
    try {
      const profileRow = await withTimeout(
        getProfile(authId),
        LOAD_TIMEOUT_MS,
        "Could not load your profile — please check your connection and try again.",
      )
      if (!current()) return
      if (!profileRow) {
        // handle_new_auth_user (migration 0005) creates this row synchronously
        // on signup -- absent here means the row genuinely hasn't landed yet
        // (a rare replication-lag edge case) or signup itself failed
        // partway. Treat as "not onboarded" rather than crash the screen.
        setStateRaw((prev) => ({
          ...prev,
          isLoggedIn: true,
          onboardingComplete: false,
        }))
        finishLoading()
        return
      }
      setProfile(profileRow)

      const userId = profileRow.id
      const today = todayLocalDate()
      const onboardingComplete = profileRow.goal !== null

      if (!onboardingComplete) {
        setStateRaw((prev) => ({
          ...prev,
          isLoggedIn: true,
          onboardingComplete: false,
          isPremium: profileRow.is_premium,
          user: profileToUser(profileRow),
        }))
        finishLoading()
        return
      }

      // Each piece loads on its own (A16): one failing query no longer throws
      // away the other seven. A failed piece keeps what was shown before, and
      // the user is told some data could not load.
      const results = await withTimeout(
        Promise.allSettled([
          getTodayCalories(userId, today),
          getTodayWorkoutMinutes(userId, today),
          getTodayWaterGlasses(userId, today),
          listWeightHistory(userId),
          getGardenState(userId),
          getTodayAiChatUsage(userId),
          listFoodLogsForDate(userId, today),
          listWorkoutLogsForDate(userId, today),
        ] as const),
        LOAD_TIMEOUT_MS,
        "Could not load your data — please check your connection and try again.",
      )
      if (!current()) return
      const value = <T,>(r: PromiseSettledResult<T>): T | undefined =>
        r.status === "fulfilled" ? r.value : undefined
      const failed = results.filter((r) => r.status === "rejected")
      if (failed.length > 0) {
        const first = (failed[0] as PromiseRejectedResult).reason
        setLoadError(
          failed.length === results.length
            ? normalizeError(first).message
            : "Some of your data could not load, so parts of this screen may be out of date. Try again in a moment.",
        )
      }
      const calories = value(results[0])
      const workoutMinutes = value(results[1])
      const waterGlasses = value(results[2])
      const weightRows = value(results[3])
      const gardenRows = value(results[4])
      const aiUsage = value(results[5])
      const foodEntries = value(results[6])
      const workoutEntries = value(results[7])

      const garden: PlantState[] | undefined = gardenRows && GOAL_TYPE_ORDER.map((goalType) => {
        const row = gardenRows.find((g) => g.goal_type === goalType)
        return {
          type: GOAL_TYPE_TO_PLANT[goalType],
          goal: goalLabel(goalType, "en"),
          goalUr: goalLabel(goalType, "ur"),
          cycleDays: (row?.current_stage ?? 0) as 0 | 1 | 2,
          metToday: row ? !row.is_dormant_today : false,
        }
      })

      const latestWeight =
        weightRows && weightRows.length > 0 ? weightRows[weightRows.length - 1] : null
      const todayWeightRow = weightRows?.find((w) => w.log_date === today)

      setStateRaw((prev) => ({
        ...prev,
        isLoggedIn: true,
        onboardingComplete: true,
        isPremium: profileRow.is_premium,
        user: {
          ...profileToUser(profileRow),
          weightKg:
            latestWeight?.weight_kg ??
            (weightRows ? profileToUser(profileRow).weightKg : prev.user.weightKg),
        },
        today: {
          caloriesLogged: calories ?? prev.today.caloriesLogged,
          waterGlasses: waterGlasses ?? prev.today.waterGlasses,
          workoutMinutes: workoutMinutes ?? prev.today.workoutMinutes,
          foodEntries: foodEntries
            ? foodEntries.map((f) => ({
                id: String(f.id),
                name: f.foods?.dish_name ?? "Food",
                nameUr: f.foods?.urdu_name ?? "",
                slot: f.meal_slot ?? "snack",
                unit: f.foods?.portion_unit ?? "serving",
                qty: f.quantity,
                calories: f.calories_snapshot,
                protein: f.protein_g_snapshot ?? 0,
              }))
            : prev.today.foodEntries,
          workoutEntries: workoutEntries
            ? workoutEntries.map((w) => ({
                id: String(w.id),
                // exercise_id is null for the curated quick-log catalog --
                // a generic label rather than a name never recorded.
                name: w.exercises?.exercise_name ?? "Workout",
                nameUr: w.exercises?.urdu_name ?? "",
                category: w.exercises?.category ?? "",
                duration: w.duration_min,
                caloriesBurned: w.calories_burned,
              }))
            : prev.today.workoutEntries,
          weightLog: weightRows ? (todayWeightRow?.weight_kg ?? null) : prev.today.weightLog,
        },
        garden: garden ?? prev.garden,
        weightHistory: weightRows
          ? weightRows.map((w) => ({ date: w.log_date, weight: w.weight_kg }))
          : prev.weightHistory,
        aiChat: { ...prev.aiChat, usedToday: aiUsage ?? prev.aiChat.usedToday },
        aiPlan: prev.aiPlan,
      }))
    } catch (err) {
      if (current()) setLoadError(normalizeError(err).message)
    } finally {
      if (current()) finishLoading()
    }
    // authId, not the session object: a token refresh (about hourly) makes a
    // new session object for the same user and must not reload everything.
  }, [authId, finishLoading])

  useEffect(() => {
    load()
  }, [load])

  return {
    state,
    setState,
    profile,
    loading,
    hasLoadedOnce,
    loadError,
    refetch: load,
  }
}
