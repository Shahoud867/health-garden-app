import { hg } from "../design/tokens"
import { ageProblem, bodyProblem, MIN_AGE } from "../lib/profileRules"
import { useEffect, useState } from "react"
import { previewTargets } from "../lib/api/profile"
import {
  explainSteps,
  missingText,
  noticeText,
  SERIOUS_NOTICES,
  type TargetExplanation,
} from "../lib/targets"
import type { NavProps, AppState } from "../types"
import { t } from "../types"
import { track } from "../lib/analytics"
import PlantSVG from "../components/PlantSVG"
import {
  ChevronLeftIcon,
  Panel,
  PageTitle,
  SectionLabel,
} from "../components/Primitives"

interface Props extends NavProps {
  onComplete: (
    user: AppState["user"],
    details: { pregnancyStatus: "pregnant" | "breastfeeding" | null },
  ) => void
}

const STEPS = [
  "disclaimer",
  "profile",
  "activity",
  "goal",
  "conditions",
  "targets",
] as const
type Step = typeof STEPS[number]

/**
 * Conditions offered at onboarding. Beyond the original three, these are the
 * concerns most commonly reported in Pakistan, so most users can pick rather
 * than type. 'other' reveals a free-text field; 'none' clears the rest.
 */
const CONDITION_OPTIONS: { val: string; en: string; ur: string }[] = [
  {
    val: "diabetes",
    en: t("conditionDiabetes", "en"),
    ur: t("conditionDiabetes", "ur"),
  },
  { val: "pcos", en: t("conditionPCOS", "en"), ur: t("conditionPCOS", "ur") },
  {
    val: "knee_pain",
    en: t("conditionJoint", "en"),
    ur: t("conditionJoint", "ur"),
  },
  { val: "obesity", en: "Obesity", ur: "موٹاپا" },
  { val: "hypertension", en: "High blood pressure", ur: "بلڈ پریشر" },
  { val: "heart_disease", en: "Heart problem", ur: "دل کی بیماری" },
  { val: "cholesterol", en: "High cholesterol", ur: "کولیسٹرول" },
  { val: "thyroid", en: "Thyroid problems", ur: "تھائیرائیڈ" },
  { val: "anaemia", en: "Anaemia / low iron", ur: "خون کی کمی" },
  { val: "acidity", en: "Acidity or reflux", ur: "تیزابیت" },
  { val: "asthma", en: "Asthma", ur: "دمہ" },
  { val: "back_pain", en: "Back pain", ur: "کمر درد" },
  { val: "pregnancy", en: "Pregnant or nursing", ur: "حمل یا دودھ پلانا" },
  { val: "kidney_disease", en: "Kidney disease", ur: "گردے کی بیماری" },
  { val: "other", en: "Other", ur: "دیگر" },
  { val: "none", en: t("conditionNone", "en"), ur: t("conditionNone", "ur") },
]

export default function OnboardingScreen({
  lang,
  navigate,
  onComplete,
}: Props) {
  const [step, setStep] = useState<Step>("disclaimer")
  const [form, setForm] = useState({
    name: "",
    age: "",
    sex: "",
    heightCm: "",
    weightKg: "",
    activityLevel: "",
    goal: "",
    conditions: [] as string[],
    otherCondition: "",
    pregnancyStatus: "" as "" | "pregnant" | "breastfeeding",
  })
  const [preview, setPreview] = useState<TargetExplanation | null>(null)
  const [previewFailed, setPreviewFailed] = useState(false)

  const stepIndex = STEPS.indexOf(step)
  const progress = (stepIndex / (STEPS.length - 1)) * 100

  // The audit's own #1 pick to instrument first: nobody currently knows the
  // real onboarding completion rate, let alone which step loses people.
  // One event per step actually shown, not per render.
  useEffect(() => {
    track("onboarding_step_viewed", { step, step_index: stepIndex })
    // stepIndex only changes with step, so this fires once per step shown.
  }, [step, stepIndex])

  const conditionList = () =>
    form.conditions.flatMap((c) =>
      c === "other"
        ? form.otherCondition.trim()
          ? [form.otherCondition.trim()]
          : []
        : [c],
    )

  // The summary shows exactly what the database will save (0024).
  useEffect(() => {
    if (step !== "targets") return
    let live = true
    setPreview(null)
    setPreviewFailed(false)
    previewTargets({
      age: parseInt(form.age) || null,
      sex: form.sex || null,
      heightCm: parseFloat(form.heightCm) || null,
      weightKg: parseFloat(form.weightKg) || null,
      activityLevel: form.activityLevel || null,
      goal: form.goal || null,
      conditions: conditionList().join(",") || null,
      pregnancyStatus: form.pregnancyStatus || null,
    })
      .then((t) => live && setPreview(t))
      .catch(() => live && setPreviewFailed(true))
    return () => {
      live = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- recompute when the summary opens
  }, [step])

  const next = () => {
    const idx = STEPS.indexOf(step)
    track("onboarding_step_completed", { step, step_index: idx })
    if (idx < STEPS.length - 1) {
      setStep(STEPS[idx + 1])
      return
    }
    // No goal property: a weight goal is health data (audit FE-17).
    track("onboarding_completed")
    onComplete(
      {
        name: form.name,
        age: parseInt(form.age) || null,
        sex: form.sex || null,
        heightCm: parseFloat(form.heightCm) || null,
        weightKg: parseFloat(form.weightKg) || null,
        activityLevel: form.activityLevel,
        goal: form.goal,
        // Free text replaces the 'other' marker so downstream code sees a real
        // condition rather than a placeholder value.
        conditions: conditionList(),
        calorieTarget: preview?.calorie_target ?? null,
        proteinTarget: preview?.protein_target_g ?? null,
        waterTarget: preview?.water_target_glasses ?? 8,
        targets: preview,
      },
      {
        pregnancyStatus: form.conditions.includes("pregnancy")
          ? form.pregnancyStatus || "pregnant"
          : null,
      },
    )
  }

  /** Step back through onboarding; only leave the flow from the first step. */
  const back = () => {
    const idx = STEPS.indexOf(step)
    if (idx > 0) setStep(STEPS[idx - 1])
    else navigate("login")
  }

  const toggleCondition = (c: string) => {
    if (c === "none") {
      setForm({ ...form, conditions: [] })
      return
    }
    const existing = form.conditions.filter((x) => x !== "none")
    setForm({
      ...form,
      conditions: existing.includes(c)
        ? existing.filter((x) => x !== c)
        : [...existing, c],
    })
  }

  const fieldStyle = {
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

  const optionButton = (
    val: string,
    label: string,
    selected: boolean,
    onSelect: () => void,
  ) => (
    <button
      key={val}
      type="button"
      onClick={onSelect}
      className="flex w-full items-center gap-3 rounded-[22px] border px-4 py-4 text-left font-bold transition-all"
      style={{
        background: selected ? hg.green : hg.paper,
        borderColor: selected ? hg.green : hg.line,
        color: selected ? hg.white : hg.ink,
      }}
    >
      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white/20 text-sm">
        {selected ? "✓" : "•"}
      </span>
      <span>{label}</span>
    </button>
  )

  return (
    <div className="min-h-screen px-5 pb-24 pt-5">
      <div className="mx-auto max-w-[460px]">
        <button
          onClick={back}
          className="mb-4 inline-flex items-center gap-2 text-sm font-bold text-hg-quiet"
        >
          <ChevronLeftIcon className="h-4 w-4" /> {t("back", lang)}
        </button>

        {step !== "disclaimer" && (
          <div className="mb-5">
            <div className="mb-2 flex items-center justify-between text-sm font-bold uppercase tracking-[0.18em] text-hg-quiet">
              <span>
                {lang === "ur" ? "مرحلہ" : "Step"} {stepIndex}{" "}
                {lang === "ur" ? "میں سے" : "of"} {STEPS.length - 1}
              </span>
              <span>{Math.round(progress)}%</span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-hg-line-soft">
              <div
                className="h-full rounded-full bg-hg-green transition-all duration-500"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>
        )}

        <Panel className="px-5 py-7">
          {step === "disclaimer" && (
            <div className="text-center">
              <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-hg-sand">
                <PlantSVG plant="succulent" stage={1} size={58} />
              </div>
              <PageTitle
                eyebrow={lang === "ur" ? "اہم" : "Important"}
                title="Health Garden"
                subtitle={t("medDisclaimer", lang)}
                align="center"
              />
              <p className="mx-auto mt-4 max-w-[360px] text-[14px] leading-relaxed text-hg-quiet">
                {lang === "ur"
                  ? "جاری رکھ کر آپ اجازت دیتے ہیں کہ ہیلتھ گارڈن آپ کی درج کردہ صحت کی معلومات (عمر، وزن، حالتیں، لاگز) محفوظ کرے تاکہ آپ کا باغیچہ اور اہداف چل سکیں۔ آپ انہیں کبھی بھی ڈاؤن لوڈ یا حذف کر سکتے ہیں۔"
                  : "By continuing, you agree that Health Garden stores the health details you enter (age, weight, conditions, logs) to run your garden and targets. You can download or delete them any time."}
              </p>
              <button
                onClick={next}
                className="mt-7 rounded-full bg-hg-green px-7 py-3.5 font-extrabold text-white shadow-[0_12px_26px_rgba(108,158,54,0.16)]"
              >
                {t("medAccept", lang)}
              </button>
            </div>
          )}

          {step === "profile" && (
            <>
              <SectionLabel>
                {lang === "ur" ? "آپ کے بارے میں" : "About you"}
              </SectionLabel>
              <PageTitle
                title={
                  lang === "ur" ? "اپنی بنیاد بتائیں" : "Build your baseline"
                }
                subtitle={
                  lang === "ur"
                    ? "یہ معلومات آپ کے اہداف کو ذاتی بناتی ہیں۔"
                    : "These details help personalize your goals."
                }
              />
              <div className="mt-6 space-y-4">
                <div>
                  <label
                    htmlFor="onboarding-name"
                    className="mb-1.5 block text-sm font-bold text-hg-ink-soft"
                  >
                    {t("name", lang)}
                  </label>
                  <input
                    id="onboarding-name"
                    type="text"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    style={fieldStyle}
                    placeholder={lang === "ur" ? "آپ کا نام" : "Your name"}
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="onboarding-age"
                      className="mb-1.5 block text-sm font-bold text-hg-ink-soft"
                    >
                      {lang === "ur" ? "عمر" : "Age"}
                    </label>
                    <input
                      id="onboarding-age"
                      type="number"
                      min={MIN_AGE}
                      max="100"
                      inputMode="numeric"
                      aria-invalid={form.age !== "" && ageProblem(form.age) !== null}
                      aria-describedby="onboarding-age-help"
                      value={form.age}
                      onChange={(e) =>
                        setForm({ ...form, age: e.target.value })
                      }
                      style={fieldStyle}
                      placeholder="25"
                    />
                    {form.age !== "" && ageProblem(form.age) !== null && (
                      <p
                        id="onboarding-age-help"
                        role="alert"
                        className="mt-1.5 text-sm font-semibold text-hg-clay"
                      >
                        {ageProblem(form.age) === "too_young"
                          ? lang === "ur"
                            ? "ہیلتھ گارڈن 16 سال اور اس سے زیادہ عمر کے لیے ہے۔"
                            : "Health Garden is for people aged 16 and over."
                          : lang === "ur"
                            ? "براہ کرم اپنی عمر سال میں لکھیں۔"
                            : "Please enter your age in whole years."}
                      </p>
                    )}
                  </div>
                  <div>
                    <label
                      htmlFor="onboarding-sex"
                      className="mb-1.5 block text-sm font-bold text-hg-ink-soft"
                    >
                      {lang === "ur" ? "جنس" : "Sex"}
                    </label>
                    <select
                      id="onboarding-sex"
                      value={form.sex}
                      onChange={(e) =>
                        setForm({ ...form, sex: e.target.value })
                      }
                      style={fieldStyle}
                    >
                      <option value="" disabled>
                        {lang === "ur" ? "منتخب کریں" : "Choose"}
                      </option>
                      <option value="female">
                        {lang === "ur" ? "خاتون" : "Female"}
                      </option>
                      <option value="male">
                        {lang === "ur" ? "مرد" : "Male"}
                      </option>
                      <option value="other">
                        {lang === "ur" ? "دیگر" : "Other"}
                      </option>
                      <option value="prefer_not">
                        {lang === "ur" ? "نہیں بتانا چاہتے" : "Prefer not to say"}
                      </option>
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="onboarding-height"
                      className="mb-1.5 block text-sm font-bold text-hg-ink-soft"
                    >
                      {lang === "ur" ? "قد (cm)" : "Height (cm)"}
                    </label>
                    <input
                      id="onboarding-height"
                      type="number"
                      inputMode="decimal"
                      min="90"
                      max="250"
                      aria-invalid={form.heightCm !== "" && bodyProblem("height", form.heightCm)}
                      value={form.heightCm}
                      onChange={(e) =>
                        setForm({ ...form, heightCm: e.target.value })
                      }
                      style={fieldStyle}
                      placeholder="165"
                    />
                    {form.heightCm !== "" && bodyProblem("height", form.heightCm) && (
                      <p role="alert" className="mt-1.5 text-sm font-semibold text-hg-clay">
                        {lang === "ur"
                          ? "قد 90 سے 250 سینٹی میٹر کے درمیان لکھیں۔"
                          : "Please enter a height between 90 and 250 cm."}
                      </p>
                    )}
                  </div>
                  <div>
                    <label
                      htmlFor="onboarding-weight"
                      className="mb-1.5 block text-sm font-bold text-hg-ink-soft"
                    >
                      {lang === "ur" ? "وزن (kg)" : "Weight (kg)"}
                    </label>
                    <input
                      id="onboarding-weight"
                      type="number"
                      inputMode="decimal"
                      min="20"
                      max="350"
                      aria-invalid={form.weightKg !== "" && bodyProblem("weight", form.weightKg)}
                      value={form.weightKg}
                      onChange={(e) =>
                        setForm({ ...form, weightKg: e.target.value })
                      }
                      style={fieldStyle}
                      placeholder="65"
                    />
                    {form.weightKg !== "" && bodyProblem("weight", form.weightKg) && (
                      <p role="alert" className="mt-1.5 text-sm font-semibold text-hg-clay">
                        {lang === "ur"
                          ? "وزن 20 سے 350 کلو کے درمیان لکھیں۔"
                          : "Please enter a weight between 20 and 350 kg."}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            </>
          )}

          {step === "activity" && (
            <>
              <SectionLabel>
                {lang === "ur" ? "سرگرمی" : "Activity"}
              </SectionLabel>
              <PageTitle
                title={
                  lang === "ur"
                    ? "ایک معمولی ہفتہ کیسا ہے؟"
                    : "What does a typical week look like?"
                }
                subtitle={
                  lang === "ur"
                    ? "بس قریب ترین انتخاب کریں۔"
                    : "Choose the closest fit."
                }
              />
              <div className="mt-6 space-y-3">
                {[
                  {
                    val: "sedentary",
                    en: t("actSedentary", "en"),
                    ur: t("actSedentary", "ur"),
                  },
                  {
                    val: "light",
                    en: t("actLight", "en"),
                    ur: t("actLight", "ur"),
                  },
                  {
                    val: "moderate",
                    en: t("actModerate", "en"),
                    ur: t("actModerate", "ur"),
                  },
                  {
                    val: "active",
                    en: t("actVery", "en"),
                    ur: t("actVery", "ur"),
                  },
                ].map((o) =>
                  optionButton(
                    o.val,
                    lang === "ur" ? o.ur : o.en,
                    form.activityLevel === o.val,
                    () => setForm({ ...form, activityLevel: o.val }),
                  ),
                )}
              </div>
            </>
          )}

          {step === "goal" && (
            <>
              <SectionLabel>{lang === "ur" ? "مقصد" : "Goal"}</SectionLabel>
              <PageTitle
                title={
                  lang === "ur"
                    ? "آپ کیا حاصل کرنا چاہتے ہیں؟"
                    : "What would you like to work toward?"
                }
                subtitle={
                  lang === "ur"
                    ? "ایک بنیادی مقصد منتخب کریں۔"
                    : "Choose one main focus."
                }
              />
              <div className="mt-6 space-y-3">
                {[
                  // Values match users.goal's CHECK constraint exactly -- the
                  // garden's primary-goal plant branches on this string, so a
                  // near-miss silently fails that plant every day.
                  {
                    val: "lose_weight",
                    en: t("goalLose", "en"),
                    ur: t("goalLose", "ur"),
                  },
                  {
                    val: "gain_weight",
                    en: t("goalGain", "en"),
                    ur: t("goalGain", "ur"),
                  },
                  {
                    val: "maintain",
                    en: t("goalMaintain", "en"),
                    ur: t("goalMaintain", "ur"),
                  },
                  {
                    val: "build_muscle",
                    en: t("goalStrength", "en"),
                    ur: t("goalStrength", "ur"),
                  },
                  {
                    val: "general_health",
                    en: t("goalGeneral", "en"),
                    ur: t("goalGeneral", "ur"),
                  },
                ].map((o) =>
                  optionButton(
                    o.val,
                    lang === "ur" ? o.ur : o.en,
                    form.goal === o.val,
                    () => setForm({ ...form, goal: o.val }),
                  ),
                )}
              </div>
            </>
          )}

          {step === "conditions" && (
            <>
              <SectionLabel>{lang === "ur" ? "صحت" : "Health"}</SectionLabel>
              <PageTitle
                title={
                  lang === "ur"
                    ? "کیا کوئی خاص خیال رکھنا ہے؟"
                    : "Anything we should be mindful of?"
                }
                subtitle={
                  lang === "ur"
                    ? "یہ محفوظ تجاویز دکھانے کے لیے استعمال ہوتا ہے۔"
                    : "This helps hide unsafe recommendations."
                }
              />
              {/* Scrolls rather than pushing Continue off-screen as the list grows. */}
              <div className="mt-6 max-h-[46vh] space-y-3 overflow-y-auto pr-1">
                {CONDITION_OPTIONS.map((o) => {
                  const selected =
                    o.val === "none"
                      ? form.conditions.length === 0
                      : form.conditions.includes(o.val)
                  return optionButton(
                    o.val,
                    lang === "ur" ? o.ur : o.en,
                    selected,
                    () => toggleCondition(o.val),
                  )
                })}

                {form.conditions.includes("pregnancy") && (
                  <div className="grid grid-cols-2 gap-2" role="group" aria-label={lang === "ur" ? "حمل یا دودھ پلانا" : "Pregnant or breastfeeding"}>
                    {(["pregnant", "breastfeeding"] as const).map((v) =>
                      optionButton(
                        v,
                        v === "pregnant"
                          ? lang === "ur" ? "حاملہ" : "Pregnant"
                          : lang === "ur" ? "دودھ پلا رہی ہیں" : "Breastfeeding",
                        form.pregnancyStatus === v,
                        () => setForm({ ...form, pregnancyStatus: v }),
                      ),
                    )}
                  </div>
                )}

                {form.conditions.includes("other") && (
                  <input
                    value={form.otherCondition}
                    onChange={(e) =>
                      setForm({ ...form, otherCondition: e.target.value })
                    }
                    placeholder={
                      lang === "ur" ? "اپنی حالت لکھیں" : "Type your condition"
                    }
                    className="w-full rounded-2xl border border-hg-line bg-hg-paper px-4 py-3 text-[15px] text-hg-ink outline-none placeholder:text-hg-quiet focus:border-hg-green"
                  />
                )}
              </div>
            </>
          )}

          {step === "targets" && (
            <div className="text-center">
              <div className="mx-auto flex justify-center gap-4">
                <PlantSVG plant="bamboo" stage={2} size={58} />
                <PlantSVG plant="sunflower" stage={2} size={58} />
              </div>
              <PageTitle
                eyebrow={lang === "ur" ? "خلاصہ" : "Summary"}
                title={t("computedTitle", lang)}
                subtitle={t("computedSub", lang)}
                align="center"
              />
              {!preview && !previewFailed && (
                <p className="mt-6 text-sm text-hg-quiet" role="status">
                  {lang === "ur" ? "حساب لگایا جا رہا ہے…" : "Working out your targets…"}
                </p>
              )}
              {previewFailed && (
                <p className="mt-6 text-sm font-semibold text-hg-clay" role="alert">
                  {lang === "ur"
                    ? "ابھی ہدف نہیں بن سکے۔ آپ جاری رکھ سکتے ہیں؛ ہدف محفوظ ہوتے ہی بن جائیں گے۔"
                    : "We could not work out your targets just now. You can continue; they are set as soon as your profile is saved."}
                </p>
              )}
              {preview?.status === "missing" && (
                <p className="mt-6 text-sm font-semibold text-hg-clay" role="alert">
                  {missingText(preview, lang)}
                </p>
              )}
              {preview?.status === "ok" && (
                <>
                  <div className="mt-6 grid grid-cols-2 gap-3">
                    <div className="rounded-[24px] border border-hg-line bg-hg-paper p-5 text-center">
                      <div className="text-[28px] font-black text-hg-green">
                        {preview.calorie_target}
                      </div>
                      <div className="mt-1 text-sm text-hg-quiet">
                        {lang === "ur" ? "روزانہ کیلوریز" : "daily calories"}
                      </div>
                    </div>
                    <div className="rounded-[24px] border border-hg-line bg-hg-paper p-5 text-center">
                      <div className="text-[28px] font-black text-hg-water">
                        {preview.protein_target_g != null ? `${preview.protein_target_g}g` : "—"}
                      </div>
                      <div className="mt-1 text-sm text-hg-quiet">
                        {lang === "ur" ? "روزانہ پروٹین" : "daily protein"}
                      </div>
                    </div>
                  </div>
                  {(preview.notices ?? []).filter((n) => SERIOUS_NOTICES.has(n)).map((n) => (
                    <p
                      key={n}
                      className="mt-4 rounded-2xl bg-hg-sand px-4 py-3 text-left text-[14px] leading-relaxed text-hg-ink-soft"
                    >
                      {noticeText(n, lang)}
                    </p>
                  ))}
                  <details className="mt-4 text-left">
                    <summary className="cursor-pointer text-sm font-bold text-hg-green">
                      {lang === "ur" ? "یہ نمبر کیسے بنا؟" : "How was this worked out?"}
                    </summary>
                    <ol className="mt-2 list-decimal space-y-1 ps-5 text-[14px] leading-relaxed text-hg-ink-soft">
                      {explainSteps(preview, lang).map((line) => (
                        <li key={line}>{line}</li>
                      ))}
                      {(preview.notices ?? [])
                        .filter((n) => !SERIOUS_NOTICES.has(n))
                        .map((n) => (
                          <li key={n}>{noticeText(n, lang)}</li>
                        ))}
                    </ol>
                  </details>
                </>
              )}
              {form.name && (
                <p className="mt-5 text-[15px] font-semibold italic text-hg-ink">
                  {lang === "ur"
                    ? `${form.name}، آپ کا باغیچہ انتظار کر رہا ہے۔`
                    : `${form.name}, your garden is waiting.`}
                </p>
              )}
            </div>
          )}

          {step !== "disclaimer" && (
            <button
              onClick={next}
              disabled={
                (step === "profile" &&
                  (ageProblem(form.age) !== null ||
                    !form.sex ||
                    bodyProblem("height", form.heightCm) ||
                    bodyProblem("weight", form.weightKg))) ||
                (step === "conditions" &&
                  form.conditions.includes("pregnancy") &&
                  !form.pregnancyStatus) ||
                (step === "activity" && !form.activityLevel) ||
                (step === "goal" && !form.goal)
              }
              className="mt-8 w-full rounded-full px-5 py-3.5 font-extrabold text-white shadow-[0_12px_26px_rgba(108,158,54,0.16)] disabled:opacity-60"
              style={{ background: hg.green }}
            >
              {step === "targets"
                ? lang === "ur"
                  ? "باغیچہ شروع کریں"
                  : "Start my garden"
                : t("continue", lang)}
            </button>
          )}
        </Panel>
      </div>
    </div>
  )
}
