import { hg } from "../design/tokens"
import { useEffect, useState } from "react"
import type { Lang } from "../types"
import { listProfileFacts, updateProfile } from "../lib/api/profile"
import type { ProfileField } from "../lib/database.types"
import { useToast } from "../hooks/useToast"
import { todayLocalDate } from "../lib/date"

type L = { en: string; ur: string }
interface Question {
  field: ProfileField
  ask: L
  why: L
  multi?: boolean
  options: { val: string | number; label: L }[]
}

/**
 * The details the first plan did not need, asked later, one at a time
 * (master prompt 9.1). An answer becomes a profile fact like any other, so it
 * is never asked again and shows on "What I know about you".
 */
const QUESTIONS: Question[] = [
  {
    field: "food_allergies",
    ask: { en: "Are you allergic to any food?", ur: "کیا آپ کو کسی کھانے سے الرجی ہے؟" },
    why: { en: "So your meal plan never includes it.", ur: "تاکہ کھانے کے منصوبے میں یہ کبھی شامل نہ ہو۔" },
    multi: true,
    options: [
      { val: "none", label: { en: "No allergies", ur: "کوئی الرجی نہیں" } },
      { val: "peanut", label: { en: "Peanuts", ur: "مونگ پھلی" } },
      { val: "tree_nut", label: { en: "Nuts (almond, cashew…)", ur: "میوے (بادام، کاجو…)" } },
      { val: "milk", label: { en: "Milk", ur: "دودھ" } },
      { val: "egg", label: { en: "Egg", ur: "انڈا" } },
      { val: "wheat", label: { en: "Wheat / gluten", ur: "گندم / گلوٹن" } },
      { val: "fish", label: { en: "Fish", ur: "مچھلی" } },
      { val: "shellfish", label: { en: "Prawns / shellfish", ur: "جھینگے" } },
      { val: "soy", label: { en: "Soy", ur: "سویا" } },
      { val: "sesame", label: { en: "Sesame", ur: "تل" } },
    ],
  },
  {
    field: "diet_type",
    ask: { en: "Do you eat meat?", ur: "کیا آپ گوشت کھاتے ہیں؟" },
    why: { en: "So we only suggest dishes you eat.", ur: "تاکہ ہم صرف وہی کھانے تجویز کریں جو آپ کھاتے ہیں۔" },
    options: [
      { val: "everything", label: { en: "Yes, I eat everything", ur: "جی، سب کچھ کھاتا/کھاتی ہوں" } },
      { val: "eggetarian", label: { en: "No meat, but eggs", ur: "گوشت نہیں، انڈے ہاں" } },
      { val: "vegetarian", label: { en: "No meat or eggs", ur: "نہ گوشت نہ انڈے" } },
    ],
  },
  {
    field: "daily_food_budget_pkr",
    ask: { en: "About how much do you spend on food a day?", ur: "آپ روزانہ کھانے پر تقریباً کتنا خرچ کرتے ہیں؟" },
    why: { en: "So your plan fits your pocket.", ur: "تاکہ منصوبہ آپ کی جیب کے مطابق ہو۔" },
    options: [
      { val: 300, label: { en: "Up to Rs 300", ur: "300 روپے تک" } },
      { val: 500, label: { en: "About Rs 500", ur: "تقریباً 500 روپے" } },
      { val: 800, label: { en: "About Rs 800", ur: "تقریباً 800 روپے" } },
      { val: 1200, label: { en: "About Rs 1,200", ur: "تقریباً 1,200 روپے" } },
      { val: 2000, label: { en: "Rs 2,000 or more", ur: "2,000 روپے یا زیادہ" } },
    ],
  },
  {
    field: "cooking_minutes",
    ask: { en: "How much time can you give to cooking a meal?", ur: "ایک کھانا پکانے کے لیے کتنا وقت دے سکتے ہیں؟" },
    why: { en: "So we suggest dishes you have time for.", ur: "تاکہ ہم وہ کھانے تجویز کریں جن کا وقت آپ کے پاس ہو۔" },
    options: [
      { val: 15, label: { en: "15 minutes", ur: "15 منٹ" } },
      { val: 30, label: { en: "30 minutes", ur: "30 منٹ" } },
      { val: 45, label: { en: "45 minutes", ur: "45 منٹ" } },
      { val: 60, label: { en: "An hour", ur: "ایک گھنٹہ" } },
      { val: 90, label: { en: "As long as it takes", ur: "جتنا بھی وقت لگے" } },
    ],
  },
  {
    field: "equipment_access",
    ask: { en: "Where can you exercise?", ur: "آپ کہاں ورزش کر سکتے ہیں؟" },
    why: { en: "So workouts need only what you have.", ur: "تاکہ ورزش میں صرف وہی سامان ہو جو آپ کے پاس ہے۔" },
    options: [
      { val: "none", label: { en: "At home, no equipment", ur: "گھر پر، بغیر سامان" } },
      { val: "home_basic", label: { en: "At home, with weights", ur: "گھر پر، وزن کے ساتھ" } },
      { val: "gym", label: { en: "At a gym", ur: "جم میں" } },
    ],
  },
]

const SNOOZE_KEY = "hg.oneQuestion.snoozedOn"

export default function OneQuestionCard({ lang }: { lang: Lang }) {
  const { showToast } = useToast()
  const [question, setQuestion] = useState<Question | null>(null)
  const [picked, setPicked] = useState<(string | number)[]>([])
  const [saving, setSaving] = useState(false)
  const ur = lang === "ur"

  useEffect(() => {
    if (localStorage.getItem(SNOOZE_KEY) === todayLocalDate()) return
    let live = true
    listProfileFacts()
      .then((facts) => {
        const known = new Set(facts.map((f) => f.field))
        if (live) setQuestion(QUESTIONS.find((q) => !known.has(q.field)) ?? null)
      })
      .catch(() => {}) // A missed question is not worth an error message.
    return () => {
      live = false
    }
  }, [])

  if (!question) return null

  const answer = async (values: (string | number)[]) => {
    if (values.length === 0) return
    setSaving(true)
    try {
      const value = question.multi
        ? values.includes("none")
          ? "none"
          : values.join(",")
        : values[0]
      await updateProfile("", { [question.field]: value }, "profile")
      // One question at a time: the next waits for another day.
      localStorage.setItem(SNOOZE_KEY, todayLocalDate())
      setQuestion(null)
      showToast(ur ? "شکریہ، محفوظ ہو گیا۔" : "Thanks, saved.", "success")
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not save.", "error")
    } finally {
      setSaving(false)
    }
  }

  return (
    <section
      aria-label={ur ? "ایک سوال" : "One question"}
      className="mt-4 rounded-[24px] border border-hg-line bg-hg-paper p-4"
    >
      <p className="text-[15px] font-extrabold text-hg-ink">{question.ask[lang]}</p>
      <p className="mt-0.5 text-[14px] text-hg-quiet">{question.why[lang]}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {question.options.map((o) => {
          const on = picked.includes(o.val)
          return (
            <button
              key={String(o.val)}
              type="button"
              disabled={saving}
              aria-pressed={question.multi ? on : undefined}
              onClick={() => {
                if (!question.multi) return void answer([o.val])
                setPicked((p) =>
                  o.val === "none"
                    ? ["none"]
                    : on
                      ? p.filter((x) => x !== o.val)
                      : [...p.filter((x) => x !== "none"), o.val],
                )
              }}
              className="rounded-full border px-3 py-1.5 text-[14px] font-bold"
              style={{
                background: on ? hg.green : hg.white,
                borderColor: on ? hg.green : hg.line,
                color: on ? hg.white : hg.ink,
              }}
            >
              {o.label[lang]}
            </button>
          )
        })}
      </div>
      <div className="mt-3 flex gap-3">
        {question.multi && (
          <button
            type="button"
            disabled={saving || picked.length === 0}
            onClick={() => void answer(picked)}
            className="rounded-full bg-hg-green px-4 py-2 text-sm font-extrabold text-white disabled:opacity-50"
          >
            {ur ? "محفوظ کریں" : "Save"}
          </button>
        )}
        <button
          type="button"
          onClick={() => {
            localStorage.setItem(SNOOZE_KEY, todayLocalDate())
            setQuestion(null)
          }}
          className="text-sm font-bold text-hg-quiet"
        >
          {ur ? "ابھی نہیں" : "Not now"}
        </button>
      </div>
    </section>
  )
}
