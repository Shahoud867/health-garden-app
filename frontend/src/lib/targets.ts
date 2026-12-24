import type { Lang } from "../types"

/**
 * What the database's compute_targets() returns (migration 0024). The app
 * never computes a target itself: it shows this, so every screen and the
 * plan engine use the same number.
 */
export interface TargetExplanation {
  status: "ok" | "missing"
  missing?: string[]
  bmr?: number
  activity_factor?: number
  tdee?: number
  bmi?: number
  bmi_class?: "underweight" | "healthy" | "overweight" | "obese"
  goal?: string
  goal_applied?: string
  adjustment_kcal?: number
  floor_kcal?: number
  calorie_target?: number
  protein_g_per_kg?: number | null
  protein_reference_kg?: number
  protein_target_g?: number | null
  water_target_glasses?: number
  notices?: string[]
  sources?: Record<string, string>
}

type Text = { en: string; ur: string }

/** Kind, plain messages for each notice the target engine can raise. */
const NOTICES: Record<string, Text> = {
  no_loss_pregnancy: {
    en: "While you are pregnant or breastfeeding we will not set a weight-loss target. Your target is set to keep your weight steady. Your doctor or midwife can tell you what extra you need.",
    ur: "حمل یا دودھ پلانے کے دوران ہم وزن کم کرنے کا ہدف نہیں رکھتے۔ آپ کا ہدف وزن برقرار رکھنے کے لیے ہے۔ اضافی ضرورت کے بارے میں اپنی ڈاکٹر یا دائی سے پوچھیں۔",
  },
  no_loss_under_18: {
    en: "You are still growing, so we will not set a weight-loss target. Your target keeps your weight steady. A doctor can advise you if you are worried about your weight.",
    ur: "آپ ابھی بڑھ رہے ہیں، اس لیے ہم وزن کم کرنے کا ہدف نہیں رکھتے۔ آپ کا ہدف وزن برقرار رکھنے کے لیے ہے۔ اگر وزن کے بارے میں فکر ہو تو ڈاکٹر سے مشورہ کریں۔",
  },
  no_loss_underweight: {
    en: "Your weight is already below the healthy range for your height, so we will not help you lose more. Your target keeps your weight steady.",
    ur: "آپ کا وزن پہلے ہی آپ کے قد کے لحاظ سے صحت مند حد سے کم ہے، اس لیے ہم مزید کم کرنے میں مدد نہیں کریں گے۔ آپ کا ہدف وزن برقرار رکھنے کے لیے ہے۔",
  },
  underweight_see_doctor: {
    en: "Your weight is below the healthy range for your height. It is worth talking to a doctor about it.",
    ur: "آپ کا وزن آپ کے قد کے لحاظ سے صحت مند حد سے کم ہے۔ اس بارے میں ڈاکٹر سے بات کرنا اچھا رہے گا۔",
  },
  no_safe_deficit: {
    en: "Your daily need is already close to the safe minimum, so we have not cut it further. More movement is the gentler way to lose weight from here.",
    ur: "آپ کی روزانہ ضرورت پہلے ہی محفوظ کم از کم کے قریب ہے، اس لیے ہم نے اسے مزید کم نہیں کیا۔ یہاں سے زیادہ چلنا پھرنا وزن کم کرنے کا نرم طریقہ ہے۔",
  },
  kidney_protein_doctor: {
    en: "With kidney disease, the right amount of protein is for your doctor to set, so we do not set a protein target.",
    ur: "گردے کی بیماری میں پروٹین کی صحیح مقدار آپ کا ڈاکٹر طے کرے گا، اس لیے ہم پروٹین کا ہدف نہیں رکھتے۔",
  },
  sex_midpoint: {
    en: "The energy formula differs for men and women; we used the midpoint between the two.",
    ur: "توانائی کا فارمولا مردوں اور عورتوں کے لیے مختلف ہے؛ ہم نے دونوں کا درمیانی حساب استعمال کیا ہے۔",
  },
  outside_usual_range: {
    en: "Your result fell outside the usual range, so it was kept within safe limits. Please check your height and weight.",
    ur: "آپ کا نتیجہ عام حد سے باہر تھا، اس لیے اسے محفوظ حد میں رکھا گیا۔ براہِ کرم اپنا قد اور وزن دوبارہ دیکھیں۔",
  },
}

export function noticeText(code: string, lang: Lang): string | null {
  const n = NOTICES[code]
  return n ? n[lang] : null
}

/** The notices that should be shown prominently (a doctor is suggested). */
export const SERIOUS_NOTICES = new Set([
  "no_loss_pregnancy",
  "no_loss_under_18",
  "no_loss_underweight",
  "underweight_see_doctor",
  "kidney_protein_doctor",
])

const FIELD_NAMES: Record<string, Text> = {
  age: { en: "age", ur: "عمر" },
  sex: { en: "sex", ur: "جنس" },
  height_cm: { en: "height", ur: "قد" },
  weight_kg: { en: "weight", ur: "وزن" },
  activity_level: { en: "activity level", ur: "سرگرمی" },
  goal: { en: "goal", ur: "ہدف" },
}

export function missingText(t: TargetExplanation, lang: Lang): string | null {
  if (t.status !== "missing" || !t.missing?.length) return null
  const names = t.missing.map((f) => FIELD_NAMES[f]?.[lang] ?? f).join(lang === "ur" ? "، " : ", ")
  return lang === "ur"
    ? `ہدف بنانے کے لیے ہمیں آپ کی یہ معلومات چاہیے: ${names}۔`
    : `To set your targets we need your ${names}.`
}

/** "How the number was made", step by step, in the user's language. */
export function explainSteps(t: TargetExplanation, lang: Lang): string[] {
  if (t.status !== "ok") return []
  const ur = lang === "ur"
  const steps: string[] = []
  steps.push(
    ur
      ? `آرام کی حالت میں آپ کا جسم روزانہ تقریباً ${t.bmr} کیلوریز استعمال کرتا ہے (Mifflin-St Jeor فارمولا)۔`
      : `At rest your body uses about ${t.bmr} kcal a day (Mifflin-St Jeor equation).`,
  )
  steps.push(
    ur
      ? `آپ کی سرگرمی کے حساب سے (× ${t.activity_factor}) آپ کی روزانہ ضرورت تقریباً ${t.tdee} کیلوریز ہے۔`
      : `With your activity level (× ${t.activity_factor}) you need about ${t.tdee} kcal a day.`,
  )
  const adj = t.adjustment_kcal ?? 0
  if (adj < 0) {
    steps.push(
      ur
        ? `وزن کم کرنے کے لیے ${-adj} کیلوریز کم کی گئیں، جو آپ کی ضرورت کے 20٪ اور 500 کیلوریز سے زیادہ نہیں، اور کبھی ${t.floor_kcal} سے کم نہیں۔`
        : `To lose weight we take off ${-adj} kcal: never more than 20% of your need or 500 kcal, and never below ${t.floor_kcal} kcal.`,
    )
  } else if (adj > 0) {
    steps.push(
      ur
        ? `وزن یا پٹھے بڑھانے کے لیے ${adj} کیلوریز شامل کی گئیں۔`
        : `To gain weight or muscle we add ${adj} kcal.`,
    )
  }
  steps.push(
    ur ? `آپ کا روزانہ ہدف: ${t.calorie_target} کیلوریز۔` : `Your daily target: ${t.calorie_target} kcal.`,
  )
  if (t.protein_target_g != null && t.protein_g_per_kg != null) {
    steps.push(
      ur
        ? `پروٹین: ${t.protein_g_per_kg} گرام فی کلو، ${t.protein_reference_kg} کلو کے حساب سے = ${t.protein_target_g} گرام روزانہ۔`
        : `Protein: ${t.protein_g_per_kg} g per kg of ${t.protein_reference_kg} kg = ${t.protein_target_g} g a day.`,
    )
  }
  return steps
}
