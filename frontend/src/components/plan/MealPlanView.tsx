import { hg } from "../../design/tokens"
import { useState } from "react"
import type { Lang } from "../../types"
import type {
  MealPlan,
  PlannedItem,
  PlannedMeal,
  PlanSlot,
  ShoppingLine,
} from "../../lib/planTypes"
import { Panel, SectionLabel } from "../Primitives"
import { Spinner } from "../Loading"

const DAYS_EN = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
const DAYS_UR = ["پیر", "منگل", "بدھ", "جمعرات", "جمعہ", "ہفتہ", "اتوار"]

const SLOT_NAMES: Record<PlanSlot, { en: string, ur: string }> = {
  breakfast: { en: "Breakfast", ur: "ناشتہ" },
  lunch: { en: "Lunch", ur: "دوپہر کا کھانا" },
  dinner: { en: "Dinner", ur: "رات کا کھانا" },
  snack: { en: "Snack", ur: "ہلکا ناشتہ" },
  sehri: { en: "Sehri", ur: "سحری" },
  iftar: { en: "Iftar", ur: "افطار" },
}

export function dayName(day: number, lang: Lang): string {
  return (lang === "ur" ? DAYS_UR : DAYS_EN)[day] ?? String(day + 1)
}

/** Today's index in the plan week (Monday = 0). */
export function todayIndex(now = new Date()): number {
  return (now.getDay() + 6) % 7
}

function itemName(i: PlannedItem, lang: Lang): string {
  return lang === "ur" && i.urduName ? i.urduName : i.name
}

interface Props {
  plan: MealPlan
  shopping: ShoppingLine[] | null
  lang: Lang
  busy: string | null
  onLog: (meal: PlannedMeal) => void
  onSwap: (day: number, slot: PlanSlot) => void
  onLock: (day: number, slot: PlanSlot, locked: boolean) => void
  onAdapt: (day: number, doneSlots: PlanSlot[], eatenKcal: number) => void
}

export default function MealPlanView({
  plan,
  shopping,
  lang,
  busy,
  onLog,
  onSwap,
  onLock,
  onAdapt,
}: Props) {
  const ur = lang === "ur"
  const [day, setDay] = useState(() => todayIndex())
  const [showShopping, setShowShopping] = useState(false)
  const [adapting, setAdapting] = useState(false)
  const [eaten, setEaten] = useState("")
  const [done, setDone] = useState<PlanSlot[]>([])
  const d = plan.days[day] ?? plan.days[0]
  if (!d) return null
  const target = plan.target.kcal
  const off = Math.round(((d.kcal - target) / target) * 100)

  return (
    <div className="mt-5 space-y-4">
      <div className="flex gap-1.5 overflow-x-auto pb-1" role="tablist">
        {plan.days.map((x) => (
          <button
            key={x.day}
            role="tab"
            aria-selected={x.day === d.day}
            onClick={() => setDay(x.day)}
            className="min-w-[52px] rounded-full border px-3 py-2 text-sm font-extrabold"
            style={{
              background: x.day === d.day ? hg.green : hg.cream,
              borderColor: x.day === d.day ? hg.green : hg.line,
              color: x.day === d.day ? hg.white : hg.ink,
            }}
          >
            {dayName(x.day, lang)}
          </button>
        ))}
      </div>

      <Panel className="p-4">
        <div className="flex items-baseline justify-between">
          <div className="font-heading text-[20px] font-semibold text-hg-ink">
            {d.kcal} / {target} kcal
          </div>
          <div className="text-sm font-bold text-hg-quiet">
            {off === 0
              ? ur
                ? "ہدف پر"
                : "on target"
              : `${off > 0 ? "+" : ""}${off}%`}
          </div>
        </div>
        <div className="mt-1 text-sm text-hg-quiet">
          {ur ? "پروٹین" : "Protein"} {Math.round(d.proteinG)} g
          {plan.target.proteinG ? ` / ${plan.target.proteinG} g` : ""} ·{" "}
          {ur ? "خرچ" : "Cost"} ~Rs {d.costPkr}
          {d.unknownCostItems > 0
            ? ur
              ? ` (${d.unknownCostItems} کی قیمت معلوم نہیں)`
              : ` (+${d.unknownCostItems} unpriced)`
            : ""}
        </div>
        {d.eatenKcal !== undefined && (
          <div className="mt-1 text-sm font-bold text-hg-quiet">
            {ur
              ? `باقی دن ${d.eatenKcal} kcal کھانے کے بعد ترتیب دیا گیا`
              : `Rest of day re-planned after ${d.eatenKcal} kcal eaten`}
          </div>
        )}
      </Panel>

      {d.meals.map((m) => {
        const key = `${d.day}:${m.slot}`
        return (
          <Panel key={m.slot} className="p-4">
            <div className="mb-2 flex items-center justify-between">
              <SectionLabel>
                {ur ? SLOT_NAMES[m.slot].ur : SLOT_NAMES[m.slot].en} · {m.kcal}{" "}
                kcal
              </SectionLabel>
              {m.locked && (
                <span className="text-sm font-bold text-hg-green">
                  {ur ? "مقفل" : "Locked"}
                </span>
              )}
            </div>
            <ul className="space-y-2">
              {m.items.map((i) => (
                <li
                  key={`${i.source}:${i.id}`}
                  className="text-[14px] text-hg-ink"
                >
                  <div className="font-bold">{itemName(i, lang)}</div>
                  <div className="text-[14px] text-hg-quiet">
                    {i.portion}
                    {i.grams ? ` (${i.grams} g)` : ""} · {i.kcal} kcal
                    {i.proteinG !== null
                      ? ` · P ${Math.round(i.proteinG)}g`
                      : ""}
                    {i.carbsG !== null ? ` C ${Math.round(i.carbsG)}g` : ""}
                    {i.fatG !== null ? ` F ${Math.round(i.fatG)}g` : ""}
                    {i.costPkr !== null ? ` · Rs ${i.costPkr}` : ""}
                    {i.leftover
                      ? ur
                        ? " · کل کا بچا ہوا"
                        : " · leftover"
                      : i.cookMinutes
                        ? ` · ${i.cookMinutes} min`
                        : ""}
                  </div>
                </li>
              ))}
            </ul>
            <div className="mt-3 flex gap-2">
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => onLog(m)}
                className="flex flex-1 items-center justify-center gap-1 rounded-full bg-hg-green px-3 py-2 text-sm font-extrabold text-white disabled:opacity-60"
              >
                {busy === `log:${key}` && <Spinner size={14} color={hg.white} />}
                {ur ? "درج کریں" : "Log"}
              </button>
              <button
                type="button"
                disabled={busy !== null || m.locked}
                onClick={() => onSwap(d.day, m.slot)}
                className="flex flex-1 items-center justify-center gap-1 rounded-full border border-hg-line bg-hg-cream px-3 py-2 text-sm font-bold text-hg-ink disabled:opacity-50"
              >
                {busy === `swap:${key}` && <Spinner size={14} />}
                {ur ? "بدلیں" : "Swap"}
              </button>
              <button
                type="button"
                disabled={busy !== null}
                aria-pressed={Boolean(m.locked)}
                onClick={() => onLock(d.day, m.slot, !m.locked)}
                className="rounded-full border border-hg-line bg-hg-cream px-3 py-2 text-sm font-bold text-hg-ink disabled:opacity-50"
              >
                {m.locked ? (ur ? "کھولیں" : "Unlock") : ur ? "رکھیں" : "Keep"}
              </button>
            </div>
          </Panel>
        )
      })}

      <Panel className="p-4">
        {!adapting ? (
          <button
            type="button"
            onClick={() => setAdapting(true)}
            className="w-full text-left text-sm font-bold text-hg-quiet"
          >
            {ur
              ? "کچھ اور کھا لیا؟ باقی دن دوبارہ ترتیب دیں"
              : "Ate something else? Re-plan the rest of this day"}
          </button>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              const n = Number(eaten)
              if (!Number.isFinite(n) || n < 0) return
              onAdapt(d.day, done, Math.round(n))
              setAdapting(false)
            }}
            className="space-y-3"
          >
            <div className="text-sm font-bold text-hg-ink">
              {ur ? "کون سے کھانے ہو چکے؟" : "Which meals are done?"}
            </div>
            <div className="flex flex-wrap gap-2">
              {d.meals.map((m) => (
                <label key={m.slot} className="flex items-center gap-1 text-sm">
                  <input
                    type="checkbox"
                    checked={done.includes(m.slot)}
                    onChange={(e) =>
                      setDone((prev) =>
                        e.target.checked
                          ? [...prev, m.slot]
                          : prev.filter((s) => s !== m.slot),
                      )
                    }
                  />
                  {ur ? SLOT_NAMES[m.slot].ur : SLOT_NAMES[m.slot].en}
                </label>
              ))}
            </div>
            <label className="block text-sm font-bold text-hg-ink">
              {ur ? "ان میں کل کتنی کیلوریز کھائیں؟" : "Calories eaten in them"}
              <input
                type="number"
                inputMode="numeric"
                min={0}
                max={10000}
                required
                value={eaten}
                onChange={(e) => setEaten(e.target.value)}
                className="mt-1 w-full rounded-2xl border border-hg-line bg-white px-4 py-2"
              />
            </label>
            <button
              type="submit"
              disabled={busy !== null}
              className="w-full rounded-full bg-hg-green px-4 py-2 font-extrabold text-white disabled:opacity-60"
            >
              {ur ? "دوبارہ ترتیب دیں" : "Re-plan"}
            </button>
          </form>
        )}
      </Panel>

      {shopping && shopping.length > 0 && (
        <Panel className="p-4">
          <button
            type="button"
            aria-expanded={showShopping}
            onClick={() => setShowShopping((v) => !v)}
            className="flex w-full items-center justify-between font-heading text-[18px] font-semibold text-hg-ink"
          >
            {ur ? "ہفتے کی خریداری" : "Shopping list for the week"}
            <span>{showShopping ? "−" : "+"}</span>
          </button>
          {showShopping && (
            <ul className="mt-3 space-y-1 text-[14px]">
              {shopping.map((l) => (
                <li
                  key={l.name}
                  className="flex justify-between"
                  style={{ opacity: l.haveAtHome ? 0.5 : 1 }}
                >
                  <span>
                    {l.name}
                    {l.haveAtHome ? (ur ? " (گھر میں ہے)" : " (at home)") : ""}
                  </span>
                  <span className="text-hg-quiet">
                    {l.grams !== null
                      ? l.grams >= 1000
                        ? `${(l.grams / 1000).toFixed(1)} kg`
                        : `${l.grams} g`
                      : ur
                        ? `${l.dishes} کھانے`
                        : `${l.dishes} dish${l.dishes === 1 ? "" : "es"}`}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      )}
    </div>
  )
}
