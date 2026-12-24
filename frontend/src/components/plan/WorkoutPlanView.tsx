import { useState } from "react"
import type { Lang } from "../../types"
import type {
  BodyPart,
  PlannedExercise,
  WorkoutPlan,
} from "../../lib/planTypes"
import { Panel, SectionLabel } from "../Primitives"
import EmergencyHelp, { WARNING_SIGNS } from "../EmergencyHelp"
import { dayName } from "./MealPlanView"

const BODY_PARTS: { id: BodyPart, en: string, ur: string }[] = [
  { id: "knee", en: "Knee", ur: "گھٹنا" },
  { id: "back", en: "Back", ur: "کمر" },
  { id: "neck", en: "Neck", ur: "گردن" },
  { id: "shoulder", en: "Shoulder", ur: "کندھا" },
  { id: "hip", en: "Hip", ur: "کولہا" },
  { id: "ankle", en: "Ankle", ur: "ٹخنہ" },
  { id: "wrist", en: "Wrist", ur: "کلائی" },
  { id: "elbow", en: "Elbow", ur: "کہنی" },
  { id: "foot", en: "Foot", ur: "پاؤں" },
]

export function doseText(x: PlannedExercise, lang: Lang): string {
  const ur = lang === "ur"
  const parts: string[] = []
  if (x.minutes) parts.push(ur ? `${x.minutes} منٹ` : `${x.minutes} min`)
  else if (x.sets && x.reps) parts.push(`${x.sets} × ${x.reps}`)
  else if (x.sets && x.seconds) parts.push(`${x.sets} × ${x.seconds}s`)
  else if (x.seconds) parts.push(`${x.seconds}s`)
  if (x.restSeconds > 0 && x.sets && x.sets > 1)
    parts.push(ur ? `${x.restSeconds}s آرام` : `rest ${x.restSeconds}s`)
  return parts.join(" · ")
}

interface Props {
  plan: WorkoutPlan
  lang: Lang
  busy: string | null
  onHurts: (part: BodyPart) => void
}

export default function WorkoutPlanView({ plan, lang, busy, onHurts }: Props) {
  const ur = lang === "ur"
  const [hurting, setHurting] = useState<PlannedExercise | null>(null)
  const [step, setStep] = useState<"signs" | "part">("signs")
  const [emergency, setEmergency] = useState(false)

  const block = (title: string, list: PlannedExercise[]) =>
    list.length > 0 && (
      <div className="mt-3">
        <div className="text-sm font-extrabold uppercase tracking-wide text-hg-quiet">
          {title}
        </div>
        <ul className="mt-1 space-y-2">
          {list.map((x, i) => (
            <li key={`${x.key}:${i}`} className="text-[14px] text-hg-ink">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-bold">
                    {ur && x.urduName ? x.urduName : x.name}
                  </div>
                  <div className="text-[14px] text-hg-quiet">
                    {doseText(x, lang)}
                    {x.kcal !== null ? ` · ~${x.kcal} kcal` : ""}
                  </div>
                  {x.cue && (
                    <div className="text-[14px] text-hg-quiet">{x.cue}</div>
                  )}
                  {(x.easier || x.harder) && (
                    <div className="text-[14px] text-hg-quiet">
                      {x.easier ? `${ur ? "آسان" : "Easier"}: ${x.easier}` : ""}
                      {x.easier && x.harder ? " · " : ""}
                      {x.harder ? `${ur ? "مشکل" : "Harder"}: ${x.harder}` : ""}
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => {
                    setHurting(x)
                    setStep("signs")
                  }}
                  className="shrink-0 rounded-full border border-hg-line bg-hg-cream px-3 py-1.5 text-sm font-bold text-hg-danger disabled:opacity-50"
                >
                  {ur ? "درد ہو رہا ہے" : "This hurts"}
                </button>
              </div>
            </li>
          ))}
        </ul>
      </div>
    )

  return (
    <div className="mt-5 space-y-4">
      {plan.sessions.map((s) => (
        <Panel key={s.day} className="p-4">
          <SectionLabel>
            {dayName(s.day, lang)} · {s.focus} · {s.totalMinutes}{" "}
            {ur ? "منٹ" : "min"}
            {s.kcal !== null ? ` · ~${s.kcal} kcal` : ""}
          </SectionLabel>
          {block(ur ? "وارم اپ" : "Warm-up", s.warmUp)}
          {block(ur ? "اصل ورزش" : "Main", s.main)}
          {block(ur ? "کول ڈاؤن" : "Cool-down", s.coolDown)}
        </Panel>
      ))}

      {plan.restDays.length > 0 && (
        <Panel className="p-4 text-sm text-hg-ink">
          {ur ? "آرام کے دن" : "Rest days"}:{" "}
          {plan.restDays.map((d) => dayName(d, lang)).join(", ")}
        </Panel>
      )}

      {plan.progression.length > 0 && (
        <Panel className="p-4">
          <SectionLabel>
            {ur ? "ہر ہفتے کی پیش رفت" : "Week by week"}
          </SectionLabel>
          <ul className="mt-1 space-y-1 text-[14px] text-hg-ink">
            {plan.progression.map((p) => (
              <li key={p.week}>
                {ur ? `ہفتہ ${p.week}` : `Week ${p.week}`}: {p.change}
              </li>
            ))}
          </ul>
        </Panel>
      )}

      {hurting && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[60] flex items-center justify-center bg-hg-ink/28 p-4"
        >
          <Panel className="mx-auto w-full max-w-[380px] rounded-[30px] p-5">
            {step === "signs" ? (
              <>
                <div className="font-heading text-[18px] font-semibold text-hg-ink">
                  {ur
                    ? "کیا ان میں سے کچھ ہو رہا ہے؟"
                    : "Is any of this happening?"}
                </div>
                <ul className="mt-3 list-disc space-y-1 pl-5 text-[14px] text-hg-ink">
                  {WARNING_SIGNS.map((w) => (
                    <li key={w.en}>{ur ? w.ur : w.en}</li>
                  ))}
                </ul>
                <div className="mt-4 flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setHurting(null)
                      setEmergency(true)
                    }}
                    className="flex-1 rounded-full bg-hg-danger px-4 py-3 font-extrabold text-white"
                  >
                    {ur ? "ہاں" : "Yes"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setStep("part")}
                    className="flex-1 rounded-full border border-hg-line bg-hg-cream px-4 py-3 font-bold text-hg-ink"
                  >
                    {ur ? "نہیں" : "No"}
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="font-heading text-[18px] font-semibold text-hg-ink">
                  {ur ? "کہاں درد ہے؟" : "Where does it hurt?"}
                </div>
                <p className="mt-1 text-[14px] text-hg-quiet">
                  {ur
                    ? "ہم اسے آپ کی پروفائل میں محفوظ کر کے اس جگہ پر زور ڈالنے والی ورزشیں بدل دیں گے۔"
                    : "We'll save it to your profile and swap every exercise that loads that part."}
                </p>
                <div className="mt-3 grid grid-cols-3 gap-2">
                  {BODY_PARTS.map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => {
                        setHurting(null)
                        onHurts(b.id)
                      }}
                      className="rounded-2xl border border-hg-line bg-hg-paper px-2 py-2 text-sm font-bold text-hg-ink"
                    >
                      {ur ? b.ur : b.en}
                    </button>
                  ))}
                </div>
              </>
            )}
            <button
              type="button"
              onClick={() => setHurting(null)}
              className="mt-3 w-full text-sm font-bold text-hg-quiet"
            >
              {ur ? "منسوخ" : "Cancel"}
            </button>
          </Panel>
        </div>
      )}

      {emergency && (
        <EmergencyHelp lang={lang} onClose={() => setEmergency(false)} />
      )}
    </div>
  )
}
