import { useCallback, useEffect, useState } from "react"
import type { NavProps } from "../types"
import { t } from "../types"
import { useToast } from "../hooks/useToast"
import { ChevronLeftIcon, PageTitle, Panel, SectionLabel } from "../components/Primitives"
import {
  addPain,
  confirmProfileFact,
  getProfile,
  listPains,
  listProfileFacts,
  removePain,
  updateProfile,
} from "../lib/api/profile"
import type {
  ProfileFactRow,
  ProfileField,
  UserPainRow,
  UserRow,
} from "../lib/database.types"
import { PROFILE_FIELDS } from "../lib/database.types"

interface Props extends NavProps {
  authId: string
  userId: string
  /** Reloads app data, so new targets show everywhere after a change. */
  refetch: () => Promise<void> | void
}

type L = { en: string; ur: string }
type Choice = { val: string; label: L }
type FieldSpec =
  | { kind: "text"; label: L; max: number; hint?: L }
  | { kind: "number"; label: L; min: number; max: number; unit?: L; step?: number }
  | { kind: "choice"; label: L; choices: Choice[] }

const yesNo: Choice[] = [
  { val: "true", label: { en: "On", ur: "آن" } },
  { val: "false", label: { en: "Off", ur: "آف" } },
]

/** How each profile field is shown and edited. Limits match the database. */
const SPEC: Record<ProfileField, FieldSpec> = {
  full_name: { kind: "text", label: { en: "Name", ur: "نام" }, max: 100 },
  age: { kind: "number", label: { en: "Age", ur: "عمر" }, min: 16, max: 100, unit: { en: "years", ur: "سال" } },
  sex: {
    kind: "choice",
    label: { en: "Sex", ur: "جنس" },
    choices: [
      { val: "female", label: { en: "Female", ur: "خاتون" } },
      { val: "male", label: { en: "Male", ur: "مرد" } },
      { val: "other", label: { en: "Other", ur: "دیگر" } },
      { val: "prefer_not", label: { en: "Prefer not to say", ur: "نہیں بتانا چاہتے" } },
    ],
  },
  height_cm: { kind: "number", label: { en: "Height", ur: "قد" }, min: 90, max: 250, unit: { en: "cm", ur: "سینٹی میٹر" } },
  weight_kg: {
    kind: "number",
    label: { en: "Weight", ur: "وزن" },
    min: 20,
    max: 350,
    step: 0.1,
    unit: { en: "kg", ur: "کلو" },
  },
  activity_level: {
    kind: "choice",
    label: { en: "Activity", ur: "سرگرمی" },
    choices: [
      { val: "sedentary", label: { en: "Mostly sitting", ur: "زیادہ تر بیٹھے رہنا" } },
      { val: "light", label: { en: "Light", ur: "ہلکی" } },
      { val: "moderate", label: { en: "Moderate", ur: "درمیانی" } },
      { val: "active", label: { en: "Active", ur: "متحرک" } },
      { val: "very_active", label: { en: "Very active", ur: "بہت متحرک" } },
    ],
  },
  goal: {
    kind: "choice",
    label: { en: "Goal", ur: "مقصد" },
    choices: [
      { val: "lose_weight", label: { en: "Lose weight", ur: "وزن کم کرنا" } },
      { val: "maintain", label: { en: "Keep my weight", ur: "وزن برقرار رکھنا" } },
      { val: "gain_weight", label: { en: "Gain weight", ur: "وزن بڑھانا" } },
      { val: "build_muscle", label: { en: "Build strength", ur: "طاقت بڑھانا" } },
      { val: "general_health", label: { en: "General health", ur: "عمومی صحت" } },
    ],
  },
  conditions: {
    kind: "text",
    label: { en: "Health conditions", ur: "صحت کی حالتیں" },
    max: 255,
    hint: { en: "Separate with commas", ur: "کاما سے الگ کریں" },
  },
  pregnancy_status: {
    kind: "choice",
    label: { en: "Pregnancy", ur: "حمل" },
    choices: [
      { val: "none", label: { en: "Neither", ur: "کوئی نہیں" } },
      { val: "pregnant", label: { en: "Pregnant", ur: "حاملہ" } },
      { val: "breastfeeding", label: { en: "Breastfeeding", ur: "دودھ پلا رہی ہیں" } },
    ],
  },
  food_allergies: {
    kind: "text",
    label: { en: "Food allergies", ur: "کھانے سے الرجی" },
    max: 255,
    hint: { en: "Separate with commas", ur: "کاما سے الگ کریں" },
  },
  disliked_food_tags: {
    kind: "text",
    label: { en: "Foods I don't eat", ur: "جو کھانے میں نہیں کھاتا/کھاتی" },
    max: 255,
    hint: { en: "Separate with commas", ur: "کاما سے الگ کریں" },
  },
  diet_type: {
    kind: "choice",
    label: { en: "Diet", ur: "غذا" },
    choices: [
      { val: "everything", label: { en: "I eat everything", ur: "سب کچھ کھاتا/کھاتی ہوں" } },
      { val: "vegetarian", label: { en: "Vegetarian", ur: "سبزی خور" } },
      { val: "eggetarian", label: { en: "Vegetarian with eggs", ur: "سبزی خور، انڈے کے ساتھ" } },
    ],
  },
  meals_per_day: { kind: "number", label: { en: "Meals a day", ur: "روزانہ کھانے" }, min: 2, max: 6 },
  meal_times: {
    kind: "text",
    label: { en: "Meal times", ur: "کھانے کے اوقات" },
    max: 60,
    hint: { en: "24-hour times, e.g. 08:00,13:30,20:00", ur: "24 گھنٹے کا وقت، مثلاً 08:00,13:30,20:00" },
  },
  daily_food_budget_pkr: {
    kind: "number",
    label: { en: "Daily food budget", ur: "روزانہ کھانے کا بجٹ" },
    min: 50,
    max: 100000,
    unit: { en: "PKR", ur: "روپے" },
  },
  cooking_minutes: {
    kind: "number",
    label: { en: "Time to cook", ur: "کھانا پکانے کا وقت" },
    min: 5,
    max: 240,
    unit: { en: "minutes", ur: "منٹ" },
  },
  equipment_access: {
    kind: "choice",
    label: { en: "Exercise equipment", ur: "ورزش کا سامان" },
    choices: [
      { val: "none", label: { en: "None", ur: "کوئی نہیں" } },
      { val: "home_basic", label: { en: "Basic at home", ur: "گھر پر بنیادی" } },
      { val: "gym", label: { en: "Gym", ur: "جم" } },
    ],
  },
  workout_days_per_week: { kind: "number", label: { en: "Workout days a week", ur: "ہفتے میں ورزش کے دن" }, min: 1, max: 7 },
  workout_session_minutes: {
    kind: "number",
    label: { en: "Minutes per workout", ur: "فی ورزش منٹ" },
    min: 10,
    max: 180,
    unit: { en: "minutes", ur: "منٹ" },
  },
  language: {
    kind: "choice",
    label: { en: "Language", ur: "زبان" },
    choices: [
      { val: "en", label: { en: "English", ur: "انگریزی" } },
      { val: "ur", label: { en: "Urdu", ur: "اردو" } },
      { val: "roman_ur", label: { en: "Roman Urdu", ur: "رومن اردو" } },
    ],
  },
  ramadan_mode: { kind: "choice", label: { en: "Ramadan mode", ur: "رمضان موڈ" }, choices: yesNo },
}

const SOURCE: Record<ProfileFactRow["source"], L> = {
  onboarding: { en: "You told us when you signed up", ur: "آپ نے سائن اپ پر بتایا" },
  profile: { en: "You set this", ur: "آپ نے خود درج کیا" },
  chat: { en: "From your chat with the coach", ur: "کوچ سے بات چیت سے" },
  weight_log: { en: "From your weight log", ur: "آپ کے وزن کے ریکارڈ سے" },
}

const BODY_PARTS: Choice[] = [
  { val: "knee", label: { en: "Knee", ur: "گھٹنا" } },
  { val: "back", label: { en: "Back", ur: "کمر" } },
  { val: "neck", label: { en: "Neck", ur: "گردن" } },
  { val: "shoulder", label: { en: "Shoulder", ur: "کندھا" } },
  { val: "hip", label: { en: "Hip", ur: "کولہا" } },
  { val: "ankle", label: { en: "Ankle", ur: "ٹخنہ" } },
  { val: "wrist", label: { en: "Wrist", ur: "کلائی" } },
  { val: "elbow", label: { en: "Elbow", ur: "کہنی" } },
  { val: "foot", label: { en: "Foot", ur: "پاؤں" } },
  { val: "other", label: { en: "Other", ur: "دیگر" } },
]
const SEVERITY: Choice[] = [
  { val: "1", label: { en: "Mild", ur: "ہلکا" } },
  { val: "2", label: { en: "Moderate", ur: "درمیانہ" } },
  { val: "3", label: { en: "Severe", ur: "شدید" } },
]

/** The fields compute_targets() needs; clearing one removes the targets. */
const TARGET_FIELDS = new Set<ProfileField>(["age", "sex", "height_cm", "weight_kg", "activity_level", "goal"])

function display(field: ProfileField, value: unknown, lang: "en" | "ur"): string | null {
  if (value === null || value === undefined || value === "") return null
  const spec = SPEC[field]
  if (spec.kind === "choice") {
    const c = spec.choices.find((x) => x.val === String(value))
    return c ? c.label[lang] : String(value)
  }
  if (spec.kind === "number" && spec.unit) return `${value} ${spec.unit[lang]}`
  return String(value)
}

function parse(field: ProfileField, raw: string): { ok: true; value: unknown } | { ok: false } {
  const spec = SPEC[field]
  const v = raw.trim()
  if (v === "") return { ok: true, value: null }
  if (spec.kind === "number") {
    const n = Number(v)
    if (!Number.isFinite(n) || n < spec.min || n > spec.max) return { ok: false }
    return { ok: true, value: spec.step ? n : Math.round(n) }
  }
  if (spec.kind === "choice") {
    if (field === "ramadan_mode") return { ok: true, value: v === "true" }
    return spec.choices.some((c) => c.val === v) ? { ok: true, value: v } : { ok: false }
  }
  if (v.length > spec.max) return { ok: false }
  if (field === "meal_times" && !/^([01]\d|2[0-3]):[0-5]\d(,([01]\d|2[0-3]):[0-5]\d){0,5}$/.test(v.replace(/\s/g, ""))) {
    return { ok: false }
  }
  return { ok: true, value: field === "meal_times" ? v.replace(/\s/g, "") : v }
}

export default function AboutMeScreen({ lang, navigate, authId, userId, refetch }: Props) {
  const { showToast } = useToast()
  const [profile, setProfile] = useState<UserRow | null>(null)
  const [facts, setFacts] = useState<Map<string, ProfileFactRow>>(new Map())
  const [pains, setPains] = useState<UserPainRow[]>([])
  const [editing, setEditing] = useState<ProfileField | null>(null)
  const [draft, setDraft] = useState("")
  const [busy, setBusy] = useState(false)
  const [painDraft, setPainDraft] = useState({ body_part: "knee", severity: "1" })
  const ur = lang === "ur"
  const tr = (l: L) => l[lang]

  const load = useCallback(async () => {
    const [p, f, pn] = await Promise.all([getProfile(authId), listProfileFacts(), listPains()])
    setProfile(p)
    setFacts(new Map(f.map((x) => [x.field, x])))
    setPains(pn)
  }, [authId])

  useEffect(() => {
    load().catch((err) =>
      showToast(err instanceof Error ? err.message : "Could not load your details.", "error"),
    )
  }, [load, showToast])

  const save = async (field: ProfileField, value: unknown) => {
    setBusy(true)
    try {
      await updateProfile(authId, { [field]: value }, "profile")
      setEditing(null)
      await Promise.all([load(), refetch()])
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not save.", "error")
    } finally {
      setBusy(false)
    }
  }

  const confirm = async (field: ProfileField) => {
    try {
      await confirmProfileFact(field)
      await load()
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not save.", "error")
    }
  }

  const fmtDate = (iso: string) =>
    new Date(iso).toLocaleDateString(ur ? "ur-PK" : "en-GB", { day: "numeric", month: "short", year: "numeric" })

  const fieldStyle =
    "w-full rounded-2xl border border-hg-line bg-hg-paper px-3 py-2.5 text-[15px] text-hg-ink outline-none focus:border-hg-green"

  return (
    <div className="min-h-screen px-5 pb-24 pt-5">
      <div className="mx-auto max-w-[460px]">
        <button
          onClick={() => navigate("profile")}
          className="mb-4 inline-flex items-center gap-2 text-sm font-bold text-hg-quiet"
        >
          <ChevronLeftIcon className="h-4 w-4" /> {t("back", lang)}
        </button>
        <PageTitle
          eyebrow={ur ? "پروفائل" : "Profile"}
          title={ur ? "آپ کے بارے میں جو ہم جانتے ہیں" : "What I know about you"}
          subtitle={
            ur
              ? "ہر بات جو آپ نے ہمیں بتائی، کہاں سے آئی اور کب۔ آپ کوئی بھی بات بدل یا مٹا سکتے ہیں۔"
              : "Everything you have told us, where it came from and when. Change or delete any line."
          }
        />

        <Panel className="mt-5 divide-y divide-hg-line-soft p-0">
          {PROFILE_FIELDS.map((field) => {
            const spec = SPEC[field]
            const fact = facts.get(field)
            const value = profile ? (profile as unknown as Record<string, unknown>)[field] : null
            const shown = display(field, value, lang)
            const isEditing = editing === field
            return (
              <div key={field} className="px-4 py-3.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-[14px] font-bold uppercase tracking-[0.12em] text-hg-quiet">
                      {tr(spec.label)}
                    </div>
                    <div className="mt-0.5 break-words text-[15px] font-semibold text-hg-ink">
                      {shown ?? (
                        <span className="font-normal text-hg-quiet">{ur ? "ابھی نہیں بتایا" : "Not told yet"}</span>
                      )}
                    </div>
                    {fact && (
                      <div className="mt-0.5 text-[14px] text-hg-quiet">
                        {tr(SOURCE[fact.source])} · {fmtDate(fact.updated_at)}
                      </div>
                    )}
                    {fact && !fact.confirmed && (
                      <button
                        onClick={() => confirm(field)}
                        className="mt-1.5 rounded-full bg-hg-sand px-3 py-1 text-[14px] font-bold text-hg-gold-ink"
                      >
                        {ur ? "یہ درست ہے، تصدیق کریں" : "This is right — confirm"}
                      </button>
                    )}
                  </div>
                  {!isEditing && (
                    <div className="flex shrink-0 gap-2">
                      <button
                        onClick={() => {
                          setEditing(field)
                          setDraft(value === null || value === undefined ? "" : String(value))
                        }}
                        className="text-[14px] font-bold text-hg-green"
                        aria-label={`${ur ? "بدلیں" : "Change"} ${tr(spec.label)}`}
                      >
                        {ur ? "بدلیں" : "Change"}
                      </button>
                      {shown !== null && (
                        <button
                          onClick={() => {
                            const ask = TARGET_FIELDS.has(field)
                              ? ur
                                ? "اسے مٹانے سے آپ کے اہداف بھی ہٹ جائیں گے جب تک آپ دوبارہ نہ بتائیں۔ مٹا دیں؟"
                                : "Without this we cannot work out your targets until you add it again. Delete it?"
                              : ur
                                ? "یہ بات مٹا دیں؟"
                                : "Delete this?"
                            if (window.confirm(ask)) void save(field, null)
                          }}
                          className="text-[14px] font-bold text-hg-clay"
                          aria-label={`${ur ? "مٹائیں" : "Delete"} ${tr(spec.label)}`}
                        >
                          {ur ? "مٹائیں" : "Delete"}
                        </button>
                      )}
                    </div>
                  )}
                </div>
                {isEditing && (
                  <form
                    className="mt-2.5 space-y-2"
                    onSubmit={(e) => {
                      e.preventDefault()
                      const r = parse(field, draft)
                      if (!r.ok) {
                        showToast(ur ? "براہ کرم درست قدر لکھیں۔" : "Please enter a valid value.", "error")
                        return
                      }
                      void save(field, r.value)
                    }}
                  >
                    {spec.kind === "choice" ? (
                      <select
                        value={draft}
                        onChange={(e) => setDraft(e.target.value)}
                        className={fieldStyle}
                        aria-label={tr(spec.label)}
                      >
                        <option value="">{ur ? "منتخب کریں" : "Choose"}</option>
                        {spec.choices.map((c) => (
                          <option key={c.val} value={c.val}>
                            {tr(c.label)}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        value={draft}
                        onChange={(e) => setDraft(e.target.value)}
                        type={spec.kind === "number" ? "number" : "text"}
                        inputMode={spec.kind === "number" ? "decimal" : undefined}
                        min={spec.kind === "number" ? spec.min : undefined}
                        max={spec.kind === "number" ? spec.max : undefined}
                        step={spec.kind === "number" ? (spec.step ?? 1) : undefined}
                        maxLength={spec.kind === "text" ? spec.max : undefined}
                        className={fieldStyle}
                        aria-label={tr(spec.label)}
                      />
                    )}
                    {spec.kind === "text" && spec.hint && (
                      <p className="text-[14px] text-hg-quiet">{tr(spec.hint)}</p>
                    )}
                    <div className="flex gap-2">
                      <button
                        type="submit"
                        disabled={busy}
                        className="rounded-full bg-hg-green px-4 py-2 text-sm font-extrabold text-white disabled:opacity-60"
                      >
                        {ur ? "محفوظ کریں" : "Save"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditing(null)}
                        className="rounded-full px-4 py-2 text-sm font-bold text-hg-quiet"
                      >
                        {ur ? "منسوخ" : "Cancel"}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            )
          })}
        </Panel>

        <div className="mt-6">
          <SectionLabel>{ur ? "درد اور چوٹیں" : "Pains and injuries"}</SectionLabel>
          <Panel className="mt-2 p-4">
            {pains.length === 0 && (
              <p className="text-[14px] text-hg-quiet">
                {ur ? "کوئی درد یا چوٹ درج نہیں۔" : "No pains or injuries noted."}
              </p>
            )}
            <ul className="space-y-2">
              {pains.map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-3">
                  <span className="text-[15px] font-semibold text-hg-ink">
                    {tr(BODY_PARTS.find((b) => b.val === p.body_part)?.label ?? BODY_PARTS[9]!.label)} ·{" "}
                    {tr(SEVERITY[p.severity - 1]!.label)}
                    <span className="block text-[14px] font-normal text-hg-quiet">
                      {tr(SOURCE[p.source])} · {fmtDate(p.created_at)}
                    </span>
                  </span>
                  <button
                    onClick={async () => {
                      try {
                        await removePain(p.id)
                        await load()
                      } catch (err) {
                        showToast(err instanceof Error ? err.message : "Could not save.", "error")
                      }
                    }}
                    className="text-[14px] font-bold text-hg-clay"
                  >
                    {ur ? "مٹائیں" : "Delete"}
                  </button>
                </li>
              ))}
            </ul>
            <div className="mt-3 grid grid-cols-[1fr_1fr_auto] gap-2">
              <select
                value={painDraft.body_part}
                onChange={(e) => setPainDraft({ ...painDraft, body_part: e.target.value })}
                className={fieldStyle}
                aria-label={ur ? "جسم کا حصہ" : "Body part"}
              >
                {BODY_PARTS.map((b) => (
                  <option key={b.val} value={b.val}>
                    {tr(b.label)}
                  </option>
                ))}
              </select>
              <select
                value={painDraft.severity}
                onChange={(e) => setPainDraft({ ...painDraft, severity: e.target.value })}
                className={fieldStyle}
                aria-label={ur ? "شدت" : "How bad"}
              >
                {SEVERITY.map((s) => (
                  <option key={s.val} value={s.val}>
                    {tr(s.label)}
                  </option>
                ))}
              </select>
              <button
                onClick={async () => {
                  try {
                    await addPain(userId, {
                      body_part: painDraft.body_part as UserPainRow["body_part"],
                      severity: Number(painDraft.severity) as UserPainRow["severity"],
                    })
                    await load()
                  } catch (err) {
                    showToast(err instanceof Error ? err.message : "Could not save.", "error")
                  }
                }}
                className="rounded-full bg-hg-green px-4 text-sm font-extrabold text-white"
              >
                {ur ? "شامل" : "Add"}
              </button>
            </div>
          </Panel>
        </div>
      </div>
    </div>
  )
}
