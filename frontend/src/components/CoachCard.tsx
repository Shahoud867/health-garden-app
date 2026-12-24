import type { Lang } from "../types"
import type { CoachOffer, CoachResponse } from "../lib/coachTypes"

const L = {
  log: { en: "Log", ur: "محفوظ کریں" },
  logged: { en: "Done", ur: "ہو گیا" },
  undo: { en: "Undo", ur: "واپس" },
  total: { en: "Total", ur: "کل" },
  kcal: { en: "kcal", ur: "کیلوریز" },
  noKcal: { en: "calories not estimated", ur: "کیلوریز کا اندازہ نہیں" },
  glasses: { en: "glasses of water", ur: "گلاس پانی" },
  minutes: { en: "minutes", ur: "منٹ" },
  update_meal_plan: { en: "Update meal plan", ur: "کھانے کا پلان اپڈیٹ کریں" },
  update_workout_plan: {
    en: "Update workout plan",
    ur: "ورزش کا پلان اپڈیٹ کریں",
  },
  swap_meal: { en: "Swap", ur: "بدلیں" },
} as const

export interface CoachCardProps {
  card: CoachResponse
  done: boolean
  busy: boolean
  lang: Lang
  onLog: () => void
  onUndo: () => void
  onOffer: (offer: CoachOffer) => void
}

/** What the coach proposes after a message: nothing is saved until a tap. */
export default function CoachCard({
  card,
  done,
  busy,
  lang,
  onLog,
  onUndo,
  onOffer,
}: CoachCardProps) {
  const { log } = card
  const hasButtons =
    log !== null || card.undo !== null || card.offers.length > 0
  if (!hasButtons) return null
  const disabled = busy || done
  const btn =
    "rounded-full px-3.5 py-2 text-[14px] font-extrabold disabled:opacity-45"

  return (
    <div className="mt-2 rounded-[18px] border border-hg-line bg-white/70 p-3">
      {log?.kind === "food" && (
        <ul className="space-y-1 text-[14px] text-hg-ink">
          {log.items.map((i, k) => (
            <li key={k} className="flex justify-between gap-3">
              <span>
                {i.qty} × {i.name}{" "}
                <span className="text-hg-quiet">({i.portion})</span>
              </span>
              <span className="shrink-0 font-bold">
                {i.kcal} {L.kcal[lang]}
              </span>
            </li>
          ))}
          <li className="flex justify-between border-t border-hg-line-soft pt-1 font-extrabold">
            <span>{L.total[lang]}</span>
            <span>
              {log.items.reduce((s, i) => s + i.kcal, 0)} {L.kcal[lang]}
            </span>
          </li>
        </ul>
      )}
      {log?.kind === "water" && (
        <p className="text-[14px] font-bold text-hg-ink">
          {log.glasses} {L.glasses[lang]}
        </p>
      )}
      {log?.kind === "workout" && (
        <p className="text-[14px] font-bold text-hg-ink">
          {log.minutes} {L.minutes[lang]} ·{" "}
          {log.kcal === null ? L.noKcal[lang] : `${log.kcal} ${L.kcal[lang]}`}
        </p>
      )}
      {log?.kind === "weight" && (
        <p className="text-[14px] font-bold text-hg-ink">{log.kg} kg</p>
      )}

      <div className="mt-2 flex flex-wrap gap-2">
        {log !== null && !(log.kind === "food" && log.items.length === 0) && (
          <button
            onClick={onLog}
            disabled={disabled}
            className={`${btn} bg-hg-green text-white`}
          >
            {done ? L.logged[lang] : L.log[lang]}
          </button>
        )}
        {card.offers.map((o) => (
          <button
            key={o}
            onClick={() => onOffer(o)}
            disabled={busy}
            className={`${btn} border border-hg-line bg-hg-paper text-hg-ink`}
          >
            {L[o][lang]}
          </button>
        ))}
        {card.undo !== null && (
          <button
            onClick={onUndo}
            disabled={disabled}
            className={`${btn} text-hg-gold-ink underline`}
          >
            {L.undo[lang]}
          </button>
        )}
      </div>
    </div>
  )
}
