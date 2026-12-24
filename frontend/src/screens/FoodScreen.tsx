import { hg } from "../design/tokens"
import { useEffect, useState } from "react"
import type { NavProps, AppState } from "../types"
import { t } from "../types"
import { searchFoods, listUsualFoods } from "../lib/api/reference"
import { addFoodLog, deleteFoodLog, stampLog } from "../lib/api/logs"
import { useToast } from "../hooks/useToast"
import { track } from "../lib/analytics"
import { enqueueWrite, isOfflineLikeError } from "../lib/offlineQueue"
import type { FoodRow } from "../lib/database.types"
import SyncBadge from "../components/SyncBadge"
import { Spinner, Skeleton } from "../components/Loading"
import {
  ChevronLeftIcon,
  Panel,
  PageTitle,
  SectionLabel,
} from "../components/Primitives"

interface Props extends NavProps {
  state: AppState
  setState: (p: Partial<AppState>) => void
  userId: string
  refetch: () => Promise<void>
}

type Slot = "breakfast" | "lunch" | "dinner" | "snack"

/**
 * Serving units a portion can be logged in, with how much each one holds
 * relative to the dish's own base unit -- so switching from katori to plate
 * scales the calories instead of only relabelling them.
 */
const UNIT_OPTIONS: {
  val: string
  en: string
  ur: string
  factor: number
}[] = [
  { val: "katori", en: "Katori", ur: "کٹوری", factor: 1 },
  { val: "cup", en: "Cup", ur: "کپ", factor: 1.25 },
  { val: "bowl", en: "Bowl", ur: "پیالہ", factor: 1.5 },
  { val: "plate", en: "Plate", ur: "پلیٹ", factor: 2 },
  { val: "piece", en: "Piece", ur: "عدد", factor: 1 },
  { val: "tbsp", en: "Tbsp", ur: "چمچ", factor: 0.25 },
  { val: "glass", en: "Glass", ur: "گلاس", factor: 1.5 },
]

function unitScale(baseUnit: string, chosenUnit: string): number {
  const base = UNIT_OPTIONS.find((u) => u.val === baseUnit)?.factor ?? 1
  const chosen = UNIT_OPTIONS.find((u) => u.val === chosenUnit)?.factor ?? 1
  return chosen / base
}

export default function FoodScreen({
  navigate,
  lang,
  state,
  setState,
  userId,
  refetch,
}: Props) {
  const { showToast } = useToast()
  const [query, setQuery] = useState("")
  const [results, setResults] = useState<FoodRow[]>([])
  const [searching, setSearching] = useState(false)
  const [usuals, setUsuals] = useState<FoodRow[]>([])
  const [usualsLoading, setUsualsLoading] = useState(true)
  const [slot, setSlot] = useState<Slot>("breakfast")
  const [qty, setQty] = useState(1)
  const [selected, setSelected] = useState<FoodRow | null>(null)
  const [unit, setUnit] = useState("katori")
  const [saving, setSaving] = useState(false)
  const [removingId, setRemovingId] = useState<string | null>(null)

  useEffect(() => {
    listUsualFoods()
      .then(setUsuals)
      .catch((err) =>
        showToast(
          err instanceof Error ? err.message : "Could not load foods.",
          "error",
        ),
      )
      .finally(() => setUsualsLoading(false))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (query.trim().length === 0) {
      setResults([])
      setSearching(false)
      return
    }
    setSearching(true)
    // Only the answer for the text still in the box may show (A25): when the
    // query changes, this run is marked stale, so a slow earlier answer can
    // neither replace newer results nor switch the spinner off early.
    let stale = false
    const handle = window.setTimeout(() => {
      searchFoods(query)
        .then((rows) => {
          if (!stale) setResults(rows)
        })
        .catch((err) => {
          if (!stale)
            showToast(
              err instanceof Error ? err.message : "Search failed.",
              "error",
            )
        })
        .finally(() => {
          if (!stale) setSearching(false)
        })
    }, 300) // debounce -- avoids a query per keystroke
    return () => {
      stale = true
      window.clearTimeout(handle)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query])

  const grouped = (["breakfast", "lunch", "dinner", "snack"] as const)
    .map((s) => ({
      slot: s,
      entries: state.today.foodEntries.filter((e) => e.slot === s),
    }))
    .filter((g) => g.entries.length > 0)

  const logFood = async (food: FoodRow) => {
    const scale = qty * unitScale(food.portion_unit, unit)
    // Identity and date fixed now, so a retry or offline replay can never
    // make a second row or move the meal to another day (A5).
    const entry = stampLog({
      foodId: food.id,
      mealSlot: slot,
      quantity: qty,
      caloriesSnapshot: Math.round((food.calories ?? 0) * scale),
      proteinGSnapshot: food.protein_g
        ? Math.round(food.protein_g * scale * 10) / 10
        : null,
      sugarFlagSnapshot: food.sugar_flag,
    })
    setSaving(true)

    // See WeightScreen's identical comment: offline is checked upfront
    // rather than waited out, and the same fallback applies if the request
    // fails mid-flight despite navigator.onLine reporting true.
    if (!navigator.onLine) {
      await enqueueWrite("food", { userId, entry })
      setState({ syncStatus: "pending" })
      setSelected(null)
      setQuery("")
      showToast(t("syncPending", lang), "success")
      setSaving(false)
      return
    }

    try {
      await addFoodLog(userId, entry)
      track("log_created", { type: "food" })
      await refetch()
      setSelected(null)
      setQuery("")
      showToast(lang === "ur" ? "کھانا درج ہو گیا" : "Meal logged.", "success")
    } catch (err) {
      if (isOfflineLikeError(err)) {
        await enqueueWrite("food", { userId, entry })
        setState({ syncStatus: "pending" })
        setSelected(null)
        setQuery("")
        showToast(t("syncPending", lang), "success")
      } else {
        showToast(
          err instanceof Error ? err.message : "Could not log that meal.",
          "error",
        )
      }
    } finally {
      setSaving(false)
    }
  }

  const removeEntry = async (id: string) => {
    setRemovingId(id)
    try {
      await deleteFoodLog(Number(id))
      await refetch()
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Could not remove that entry.",
        "error",
      )
    } finally {
      setRemovingId(null)
    }
  }

  const slotLabels: Record<Slot, string> = {
    breakfast: t("breakfast", lang),
    lunch: t("lunch", lang),
    dinner: t("dinner", lang),
    snack: t("snack", lang),
  }

  const inputStyle = {
    width: "100%",
    borderRadius: 18,
    border: "1.5px solid var(--color-hg-line)",
    background: hg.paper,
    color: hg.ink,
    fontSize: 15,
    fontFamily: "'Nunito', sans-serif",
    outline: "none",
    padding: "13px 14px",
  }

  return (
    <div className="min-h-screen px-5 pb-24 pt-5">
      <div className="mx-auto max-w-[460px]">
        <div className="flex items-center justify-between">
          <button
            onClick={() => navigate("home")}
            className="inline-flex items-center gap-2 text-sm font-bold text-hg-quiet"
          >
            <ChevronLeftIcon className="h-4 w-4" /> {t("back", lang)}
          </button>
          <SyncBadge status={state.syncStatus} lang={lang} />
        </div>

        <PageTitle
          eyebrow={lang === "ur" ? "کھانا" : "Food"}
          title={t("logMeal", lang)}
          subtitle={
            lang === "ur"
              ? "مقامی یونٹوں میں کھانا تلاش کریں، مقدار منتخب کریں، اور ایک ہی قدم میں لاگ کریں۔"
              : "Search in local units, pick a quantity, and log in one smooth flow."
          }
        />

        <div className="mt-6 flex gap-2 overflow-x-auto pb-1">
          {(["breakfast", "lunch", "dinner", "snack"] as const).map((s) => (
            <button
              key={s}
              onClick={() => setSlot(s)}
              className="shrink-0 rounded-full border px-4 py-2 text-sm font-extrabold"
              style={{
                background: slot === s ? hg.green : hg.cream,
                borderColor: slot === s ? hg.green : hg.line,
                color: slot === s ? hg.white : hg.ink,
              }}
            >
              {slotLabels[s]}
            </button>
          ))}
        </div>

        <div className="mt-4">
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("search", lang)}
            style={inputStyle}
            aria-label={t("search", lang)}
          />
        </div>

        {query.length > 0 && (
          <Panel className="mt-4 overflow-hidden">
            {searching ? (
              <div className="space-y-2 p-4">
                <Skeleton height={48} />
                <Skeleton height={48} />
              </div>
            ) : results.length === 0 ? (
              <div className="py-8 text-center text-sm text-hg-quiet">
                {t("noResults", lang)}
              </div>
            ) : (
              <div className="divide-y divide-hg-line-soft">
                {results.map((food) => (
                  <button
                    key={food.id}
                    onClick={() => {
                      setSelected(food)
                      setUnit(food.portion_unit)
                      setQuery("")
                    }}
                    className="flex w-full items-center justify-between gap-4 px-4 py-4 text-left"
                  >
                    <div>
                      <div className="text-[15px] font-extrabold text-hg-ink">
                        {food.dish_name}
                      </div>
                      <div className="mt-1 text-sm text-hg-quiet">
                        {food.urdu_name} · {lang === "ur" ? "فی" : "per"}{" "}
                        {food.portion_unit}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="font-extrabold text-hg-clay">
                        {food.calories ?? "—"} cal
                      </div>
                      <div className="mt-1 text-sm text-hg-quiet">
                        {food.protein_g ?? 0}g protein
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </Panel>
        )}

        {selected && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center bg-hg-ink/28 p-4">
            <Panel className="mx-auto flex max-h-[76vh] w-full max-w-[380px] flex-col overflow-hidden rounded-[30px] p-5">
              <div className="mb-4 flex shrink-0 items-start justify-between">
                <div>
                  <div className="font-heading text-[22px] font-semibold text-hg-ink">
                    {selected.dish_name}
                  </div>
                  <div className="mt-1 text-sm text-hg-quiet">
                    {selected.urdu_name}
                  </div>
                </div>
                <button
                  onClick={() => setSelected(null)}
                  className="text-2xl leading-none text-hg-quiet"
                >
                  ×
                </button>
              </div>

              <div className="min-h-0 flex-1 overflow-y-auto">
                <div className="mb-3">
                  <div className="mb-2 text-sm font-bold text-hg-ink">
                    {lang === "ur" ? "پیمانہ" : "Serving unit"}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {UNIT_OPTIONS.map((u) => (
                      <button
                        key={u.val}
                        onClick={() => setUnit(u.val)}
                        className="rounded-full border px-3.5 py-1.5 text-[14px] font-extrabold transition-colors"
                        style={{
                          background: unit === u.val ? hg.green : hg.paper,
                          borderColor: unit === u.val ? hg.green : hg.line,
                          color: unit === u.val ? hg.white : hg.ink,
                        }}
                      >
                        {lang === "ur" ? u.ur : u.en}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="mb-4 flex items-center justify-between rounded-[22px] bg-hg-cream p-4">
                  <span className="text-sm font-bold text-hg-ink">
                    {lang === "ur" ? "مقدار" : "Quantity"}
                  </span>
                  <div className="flex items-center gap-3">
                    <button
                      onClick={() => setQty(Math.max(0.5, qty - 0.5))}
                      className="h-10 w-10 rounded-full bg-hg-line-soft text-xl font-bold"
                    >
                      −
                    </button>
                    <span className="w-10 text-center text-xl font-black text-hg-ink">
                      {qty}
                    </span>
                    <button
                      onClick={() => setQty(qty + 0.5)}
                      className="h-10 w-10 rounded-full bg-hg-green text-xl font-bold text-white"
                    >
                      +
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-[22px] bg-hg-cream p-4 text-center">
                    <div className="text-sm font-bold text-hg-quiet">
                      {lang === "ur" ? "کیلوریز" : "Calories"}
                    </div>
                    <div className="mt-1 text-[22px] font-black text-hg-clay">
                      {Math.round(
                        (selected.calories ?? 0) *
                          qty *
                          unitScale(selected.portion_unit, unit),
                      )}
                    </div>
                  </div>
                  <div className="rounded-[22px] bg-hg-cream p-4 text-center">
                    <div className="text-sm font-bold text-hg-quiet">
                      {lang === "ur" ? "پروٹین" : "Protein"}
                    </div>
                    <div className="mt-1 text-[22px] font-black text-hg-water">
                      {Math.round(
                        (selected.protein_g ?? 0) *
                          qty *
                          unitScale(selected.portion_unit, unit),
                      )}
                      g
                    </div>
                  </div>
                </div>
              </div>

              <button
                onClick={() => logFood(selected)}
                disabled={saving}
                className="mt-4 flex w-full shrink-0 items-center justify-center gap-2 rounded-full bg-hg-green px-5 py-3.5 font-extrabold text-white shadow-[0_12px_26px_rgba(108,158,54,0.16)] disabled:opacity-70"
              >
                {saving && <Spinner size={16} color={hg.white} />}
                {t("log", lang)} {slotLabels[slot]}
              </button>
            </Panel>
          </div>
        )}

        {query.length === 0 && (
          <div className="mt-6">
            <SectionLabel>{t("usuals", lang)}</SectionLabel>
            {usualsLoading ? (
              <div className="grid grid-cols-2 gap-3">
                <Skeleton height={78} />
                <Skeleton height={78} />
                <Skeleton height={78} />
                <Skeleton height={78} />
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                {usuals.map((food) => (
                  <button
                    key={food.id}
                    onClick={() => {
                      setSelected(food)
                      setUnit(food.portion_unit)
                    }}
                    className="rounded-[20px] border border-hg-line bg-hg-cream p-4 text-left"
                  >
                    <div className="text-[15px] font-extrabold text-hg-ink">
                      {food.dish_name}
                    </div>
                    <div className="mt-1 text-[14px] text-hg-quiet">
                      {food.urdu_name} · {food.calories ?? "—"} cal
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="mt-6">
          <SectionLabel>
            {lang === "ur" ? "آج کا لاگ" : "Today's log"}
          </SectionLabel>
          {grouped.length > 0 ? (
            <div className="space-y-4">
              {grouped.map((g) => (
                <Panel key={g.slot} className="overflow-hidden">
                  <div className="border-b border-hg-line-soft px-4 py-3 text-sm font-extrabold uppercase tracking-[0.18em] text-hg-quiet">
                    {slotLabels[g.slot]}
                  </div>
                  <div className="divide-y divide-hg-line-soft">
                    {g.entries.map((entry) => (
                      <div
                        key={entry.id}
                        className="flex items-center justify-between px-4 py-4"
                      >
                        <div>
                          <div className="text-[15px] font-extrabold text-hg-ink">
                            {entry.name}
                          </div>
                          <div className="mt-1 text-sm text-hg-quiet">
                            {entry.qty} × {entry.unit} · {entry.calories} cal
                          </div>
                        </div>
                        <button
                          onClick={() => removeEntry(entry.id)}
                          disabled={removingId === entry.id}
                          aria-label={
                            lang === "ur" ? "حذف کریں" : "Remove entry"
                          }
                          className="rounded-full bg-hg-sand px-3 py-1.5 text-sm font-extrabold text-hg-clay disabled:opacity-50"
                        >
                          {removingId === entry.id ? (
                            <Spinner size={12} color={hg.clay} />
                          ) : (
                            "×"
                          )}
                        </button>
                      </div>
                    ))}
                  </div>
                </Panel>
              ))}

              <Panel
                className="flex items-center justify-between px-4 py-4"
                style={{ background: hg.gold, borderColor: hg.gold }}
              >
                <span className="text-sm font-extrabold text-hg-ink">
                  {lang === "ur" ? "کل" : "Total"}
                </span>
                <span className="text-sm font-black text-hg-ink">
                  <bdi dir="ltr">
                    {state.today.caloriesLogged}
                    {state.user.calorieTarget != null ? ` / ${state.user.calorieTarget}` : ""}
                  </bdi>{" "}
                  {lang === "ur" ? "کیلوری" : "cal"}
                </span>
              </Panel>
            </div>
          ) : (
            <Panel className="mt-2 p-6 text-center">
              <p className="text-sm leading-7 text-hg-quiet">
                {lang === "ur"
                  ? "ابھی کچھ درج نہیں ہوا۔ اوپر سے تلاش کر کے شروع کریں۔"
                  : "Nothing logged yet. Search above to add a meal."}
              </p>
            </Panel>
          )}
        </div>
      </div>
    </div>
  )
}
