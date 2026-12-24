import { hg } from "../design/tokens"
import { useCallback, useEffect, useState } from "react"
import type { NavProps, AppState } from "../types"
import { t } from "../types"
import {
  planRequest,
  type PlanAction,
  type RegenerationReason,
} from "../lib/api/ai"
import { addFoodLog, stampLog } from "../lib/api/logs"
import { enqueueWrite, isOfflineLikeError } from "../lib/offlineQueue"
import { track } from "../lib/analytics"
import {
  logSlotFor,
  type BodyPart,
  type MealPlan,
  type PlannedMeal,
  type PlanResponse,
  type PlanSlot,
  type WorkoutPlan,
} from "../lib/planTypes"
import { useToast } from "../hooks/useToast"
import {
  ChevronLeftIcon,
  Panel,
  PageTitle,
  SectionLabel,
} from "../components/Primitives"
import { Spinner, Skeleton } from "../components/Loading"
import MealPlanView from "../components/plan/MealPlanView"
import WorkoutPlanView from "../components/plan/WorkoutPlanView"

interface Props extends NavProps {
  state: AppState
  setState: (p: Partial<AppState>) => void
  userId: string
  refetch: () => Promise<void>
}

type PlanKind = "diet" | "workout"

const REGEN_REASONS: { id: RegenerationReason, en: string, ur: string }[] = [
  { id: "too_repetitive", en: "Too repetitive", ur: "بہت دہرایا ہوا" },
  { id: "too_expensive", en: "Too expensive", ur: "بہت مہنگا" },
  {
    id: "no_time_to_cook",
    en: "Don't have time to cook",
    ur: "پکانے کا وقت نہیں",
  },
  {
    id: "want_more_protein",
    en: "Want more protein",
    ur: "زیادہ پروٹین چاہیے",
  },
  {
    id: "too_much_dairy",
    en: "Too much dairy",
    ur: "بہت زیادہ دودھ والی اشیاء",
  },
  { id: "make_it_lighter", en: "Make it lighter", ur: "ہلکا بنائیں" },
]

const HOME_KEY = "hg.haveAtHome"

function readHome(): string {
  try {
    return localStorage.getItem(HOME_KEY) ?? ""
  } catch {
    return ""
  }
}

function homeList(text: string): string[] {
  return text
    .split(/[,،\n]/)
    .map((s) => s.trim().slice(0, 30))
    .filter(Boolean)
    .slice(0, 20)
}

export default function AIPlanScreen({
  navigate,
  lang,
  isPremium,
  setState,
  userId,
  refetch,
}: Props) {
  const ur = lang === "ur"
  const { showToast } = useToast()
  const [planKind, setPlanKind] = useState<PlanKind>("diet")
  const [res, setRes] = useState<PlanResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState<string | null>(null)
  const [showReasons, setShowReasons] = useState(false)
  const [home, setHome] = useState(readHome)
  const locked = !isPremium

  const fail = useCallback(
    (err: unknown, fallback: string) =>
      showToast(err instanceof Error ? err.message : fallback, "error"),
    [showToast],
  )

  const view = useCallback(
    async (kind: PlanKind) => {
      setLoading(true)
      try {
        setRes(
          await planRequest(kind, {
            action: "view",
            haveAtHome: homeList(readHome()),
          }),
        )
      } catch (err) {
        fail(err, "Could not load your plan.")
      } finally {
        setLoading(false)
      }
    },
    [fail],
  )

  useEffect(() => {
    if (locked || !userId) return
    void view(planKind)
  }, [planKind, userId, locked, view])

  const run = async (tag: string, a: PlanAction) => {
    setBusy(tag)
    setShowReasons(false)
    try {
      const next = await planRequest(planKind, a)
      // An edit that could not be built keeps the plan already shown.
      setRes((prev) =>
        next.plan === null &&
        prev?.plan &&
        a.action !== "generate" &&
        a.action !== "regenerate"
          ? { ...prev, problem: next.problem }
          : next,
      )
    } catch (err) {
      fail(err, "Could not update your plan.")
      // A stale version means another device changed it: show the latest.
      if (a.action !== "generate" && a.action !== "regenerate")
        void view(planKind)
    } finally {
      setBusy(null)
    }
  }

  const version = res?.plan?.version ?? 0
  const content = res?.plan?.content ?? null

  const logMeal = async (meal: PlannedMeal, day: number) => {
    setBusy(`log:${day}:${meal.slot}`)
    const entries = meal.items.map((i) =>
      stampLog({
        ...(i.source === "recipe" ? { recipeId: i.id } : { foodId: i.id }),
        mealSlot: logSlotFor(meal.slot),
        quantity: i.qty,
        caloriesSnapshot: i.kcal,
        proteinGSnapshot:
          i.proteinG === null ? null : Math.round(i.proteinG * 10) / 10,
      }),
    )
    let queued = false
    try {
      for (const entry of entries) {
        if (!navigator.onLine) {
          await enqueueWrite("food", { userId, entry })
          queued = true
          continue
        }
        try {
          await addFoodLog(userId, entry)
        } catch (err) {
          if (!isOfflineLikeError(err)) throw err
          await enqueueWrite("food", { userId, entry })
          queued = true
        }
      }
      track("log_created", { type: "food", from: "plan" })
      if (queued) {
        setState({ syncStatus: "pending" })
        showToast(t("syncPending", lang), "success")
      } else {
        await refetch()
        showToast(ur ? "کھانا درج ہو گیا" : "Meal logged.", "success")
      }
    } catch (err) {
      fail(err, "Could not log that meal.")
    } finally {
      setBusy(null)
    }
  }

  const saveHome = (text: string) => {
    setHome(text)
    try {
      localStorage.setItem(HOME_KEY, text)
    } catch {
      /* private mode: keep it for this visit only */
    }
  }

  if (locked) {
    return (
      <main className="min-h-screen px-5 pb-24 pt-6">
        <button
          onClick={() => navigate("premium")}
          className="mb-4 inline-flex items-center gap-2 text-sm font-bold text-hg-quiet"
        >
          <ChevronLeftIcon className="h-4 w-4" /> {t("back", lang)}
        </button>
        <Panel className="px-5 py-8 text-center">
          <PageTitle
            eyebrow={ur ? "پریمیم فیچر" : "Premium feature"}
            title={ur ? "ہفتہ وار منصوبہ" : "Weekly plan"}
            subtitle={t("premiumDesc", lang)}
            align="center"
          />
          <button
            type="button"
            onClick={() => navigate("premium")}
            className="mt-8 rounded-full bg-hg-clay px-7 py-3 font-extrabold text-white shadow-[0_10px_24px_rgba(217,109,32,0.18)]"
          >
            {t("upgrade", lang)}
          </button>
        </Panel>
      </main>
    )
  }

  const left = res?.regenerations_left ?? null
  const generating = busy === "generate"

  return (
    <main className="min-h-screen px-5 pb-24 pt-6">
      <button
        onClick={() => navigate("home")}
        className="mb-3 inline-flex items-center gap-2 text-sm font-bold text-hg-quiet"
      >
        <ChevronLeftIcon className="h-4 w-4" /> {t("back", lang)}
      </button>

      <PageTitle
        eyebrow={ur ? "آپ کا منصوبہ" : "Your plan"}
        title={
          planKind === "diet"
            ? ur
              ? "اس ہفتے کا کھانا"
              : "This week's meals"
            : ur
              ? "اس مہینے کی ورزش"
              : "This month's workouts"
        }
        subtitle={
          ur
            ? "ایپ کی اصل ڈشوں اور ورزشوں سے، آپ کے ہدف، صحت اور پسند کے مطابق بنایا گیا۔"
            : "Built from real dishes and exercises in the app, to fit your targets, health and tastes."
        }
      />

      <div className="mt-5 flex gap-2">
        {(["diet", "workout"] as PlanKind[]).map((k) => (
          <button
            key={k}
            onClick={() => setPlanKind(k)}
            aria-pressed={planKind === k}
            className="flex-1 rounded-full border px-4 py-2.5 text-sm font-extrabold"
            style={{
              background: planKind === k ? hg.green : hg.cream,
              borderColor: planKind === k ? hg.green : hg.line,
              color: planKind === k ? hg.white : hg.ink,
            }}
          >
            {k === "diet" ? (ur ? "خوراک" : "Meals") : ur ? "ورزش" : "Workout"}
          </button>
        ))}
      </div>

      {planKind === "diet" && (
        <label className="mt-4 block text-sm font-bold text-hg-ink">
          {ur
            ? "گھر میں کیا ہے؟ (کاما سے الگ کریں)"
            : "What do you have at home? (comma-separated)"}
          <input
            value={home}
            maxLength={400}
            onChange={(e) => saveHome(e.target.value)}
            placeholder={
              ur ? "مثلاً آلو، انڈے، دال" : "e.g. potatoes, eggs, daal"
            }
            className="mt-1 w-full rounded-2xl border border-hg-line bg-white px-4 py-2 font-normal"
          />
        </label>
      )}

      <div className="mt-4 flex gap-3">
        <button
          type="button"
          onClick={() =>
            content
              ? planKind === "diet"
                ? setShowReasons(true)
                : run("generate", { action: "regenerate" })
              : run("generate", {
                  action: "generate",
                  haveAtHome: homeList(home),
                })
          }
          disabled={busy !== null || (content !== null && left === 0)}
          className="flex flex-1 items-center justify-center gap-2 rounded-full bg-hg-green px-5 py-3 font-extrabold text-white shadow-[0_10px_24px_rgba(108,158,54,0.18)] disabled:opacity-60"
        >
          {generating && <Spinner size={16} color={hg.white} />}
          {content
            ? ur
              ? "نیا منصوبہ"
              : "New plan"
            : ur
              ? "منصوبہ بنائیں"
              : "Make my plan"}
        </button>
        {content && left !== null && (
          <span className="self-center text-sm font-bold text-hg-quiet">
            {ur ? `${left} باقی` : `${left} left`}
          </span>
        )}
      </div>

      {showReasons && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-hg-ink/28 p-4">
          <Panel className="mx-auto w-full max-w-[380px] rounded-[30px] p-5">
            <div className="mb-4 flex items-center justify-between">
              <div className="font-heading text-[18px] font-semibold text-hg-ink">
                {ur ? "کیا بدلنا ہے؟" : "What should change?"}
              </div>
              <button
                onClick={() => setShowReasons(false)}
                aria-label={ur ? "بند کریں" : "Close"}
                className="text-2xl leading-none text-hg-quiet"
              >
                ×
              </button>
            </div>
            <div className="space-y-2">
              {REGEN_REASONS.map((r) => (
                <button
                  key={r.id}
                  onClick={() =>
                    run("generate", {
                      action: "regenerate",
                      reason: r.id,
                      haveAtHome: homeList(home),
                    })
                  }
                  className="w-full rounded-2xl border border-hg-line bg-hg-paper px-4 py-3 text-left text-sm font-bold text-hg-ink"
                >
                  {ur ? r.ur : r.en}
                </button>
              ))}
              <button
                onClick={() =>
                  run("generate", {
                    action: "regenerate",
                    haveAtHome: homeList(home),
                  })
                }
                className="w-full rounded-2xl border border-hg-line bg-hg-paper px-4 py-3 text-left text-sm font-bold text-hg-ink"
              >
                {ur ? "بس کچھ نیا" : "Just something different"}
              </button>
            </div>
          </Panel>
        </div>
      )}

      {res?.problem && (
        <Panel className="mt-5 p-5">
          <SectionLabel>
            {ur ? "ہم یہ نہیں بنا سکے" : "We couldn't build this"}
          </SectionLabel>
          <p className="text-[14px] leading-7 text-hg-ink">
            {res.problem.reason}
          </p>
          {res.problem.limits.length > 0 && (
            <p className="mt-1 text-[14px] text-hg-quiet">
              {ur ? "حدود" : "Limits involved"}: {res.problem.limits.join(", ")}
            </p>
          )}
        </Panel>
      )}

      {loading ? (
        <div className="mt-5 space-y-2">
          <Skeleton height={80} />
          <Skeleton height={160} />
        </div>
      ) : content ? (
        <>
          {(content.note || content.notices.length > 0) && (
            <Panel className="mt-5 p-4">
              {content.note && (
                <p className="text-[14px] leading-7 text-hg-ink">
                  {content.note}
                </p>
              )}
              {content.notices.length > 0 && (
                <ul className="mt-2 list-disc space-y-1 pl-5 text-[14px] text-hg-quiet">
                  {content.notices.map((n) => (
                    <li key={n}>{n}</li>
                  ))}
                </ul>
              )}
            </Panel>
          )}
          {content.kind === "diet" ? (
            <MealPlanView
              plan={content as MealPlan}
              shopping={res?.plan?.shopping ?? null}
              lang={lang}
              busy={busy}
              onLog={(meal: PlannedMeal) => {
                const day =
                  (content as MealPlan).days.find((d) => d.meals.includes(meal))
                    ?.day ?? 0
                void logMeal(meal, day)
              }}
              onSwap={(day: number, slot: PlanSlot) =>
                run(`swap:${day}:${slot}`, {
                  action: "swap",
                  day,
                  slot,
                  expectedVersion: version,
                })
              }
              onLock={(day: number, slot: PlanSlot, lock: boolean) =>
                run(`lock:${day}:${slot}`, {
                  action: lock ? "lock" : "unlock",
                  day,
                  slot,
                  expectedVersion: version,
                })
              }
              onAdapt={(
                day: number,
                doneSlots: PlanSlot[],
                eatenKcal: number,
              ) =>
                run(`adapt:${day}`, {
                  action: "adapt",
                  day,
                  doneSlots,
                  eatenKcal,
                  expectedVersion: version,
                })
              }
            />
          ) : (
            <WorkoutPlanView
              plan={content as WorkoutPlan}
              lang={lang}
              busy={busy}
              onHurts={(bodyPart: BodyPart) =>
                run("hurts", {
                  action: "this_hurts",
                  bodyPart,
                  expectedVersion: version,
                })
              }
            />
          )}
        </>
      ) : (
        !res?.problem && (
          <Panel className="mt-5 p-6 text-center">
            <p className="text-[15px] leading-7 text-hg-quiet">
              {ur
                ? "ابھی منصوبہ نہیں بنا۔ اوپر والا بٹن دبائیں۔"
                : "No plan yet. Tap the button above to make one."}
            </p>
          </Panel>
        )
      )}
    </main>
  )
}
