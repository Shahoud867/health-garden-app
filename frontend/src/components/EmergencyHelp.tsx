import type { Lang } from "../types"

/**
 * Warning signs get no exercise or diet advice: only "get medical help now"
 * and the numbers to call (master prompt 9.4). Rescue 1122 covers Punjab
 * and is expanding to other provinces; Edhi 115 runs ambulances nationwide.
 * Coverage of both is a MANUAL_STEPS item for the owner to confirm.
 */
export const WARNING_SIGNS: { en: string, ur: string }[] = [
  { en: "Chest pain or pressure", ur: "سینے میں درد یا دباؤ" },
  { en: "Fainting or nearly fainting", ur: "بے ہوشی یا بے ہوش ہونے لگنا" },
  { en: "Numb or weak legs", ur: "ٹانگوں کا سن ہونا یا کمزوری" },
  {
    en: "Loss of bladder or bowel control",
    ur: "پیشاب یا پاخانے پر قابو نہ رہنا",
  },
  { en: "Severe or sudden pain", ur: "شدید یا اچانک درد" },
]

/** Umang: "Pakistan's very own 24/7 mental health helpline accessible totally
 * free of cost" (umang.com.pk). The number is the one every listing gives;
 * the owner confirms it by calling before launch (MANUAL_STEPS ★M-helpline). */
export const MENTAL_HEALTH_LINE = {
  number: "03117786264",
  display: "0311-7786264",
  en: "Umang mental health helpline (free, 24/7)",
  ur: "امنگ ذہنی صحت ہیلپ لائن (مفت، 24 گھنٹے)",
}

export const EMERGENCY_NUMBERS: { number: string, en: string, ur: string, display?: string }[] = [
  { number: "1122", en: "Rescue 1122", ur: "ریسکیو 1122" },
  { number: "115", en: "Edhi ambulance", ur: "ایدھی ایمبولینس" },
]

export default function EmergencyHelp({
  lang,
  onClose,
  mentalHealth = false,
}: {
  lang: Lang
  onClose: () => void
  /** Self-harm: the mental health helpline comes first. */
  mentalHealth?: boolean
}) {
  const numbers = mentalHealth ? [MENTAL_HEALTH_LINE, ...EMERGENCY_NUMBERS] : EMERGENCY_NUMBERS
  const ur = lang === "ur"
  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="emergency-title"
      className="fixed inset-0 z-[70] flex items-center justify-center bg-hg-ink/50 p-4"
    >
      <div className="w-full max-w-[380px] rounded-[28px] bg-hg-cream p-6 shadow-xl">
        <h2
          id="emergency-title"
          className="font-heading text-[22px] font-semibold text-hg-danger"
        >
          {ur ? "ابھی طبی مدد لیں" : "Get medical help now"}
        </h2>
        <p className="mt-2 text-[15px] leading-7 text-hg-ink">
          {ur
            ? "ورزش بند کریں۔ یہ علامات فوری توجہ مانگتی ہیں۔ کال کریں یا قریبی ایمرجنسی میں جائیں۔"
            : "Stop exercising. These signs need care straight away. Call for help or go to the nearest emergency department."}
        </p>
        <div className="mt-4 space-y-2">
          {numbers.map((n) => (
            <a
              key={n.number}
              href={`tel:${n.number}`}
              className="flex items-center justify-between rounded-2xl bg-hg-danger px-5 py-3 font-extrabold text-white"
            >
              <span>{ur ? n.ur : n.en}</span>
              <span className="text-[20px]">{n.display ?? n.number}</span>
            </a>
          ))}
        </div>
        <button
          type="button"
          onClick={onClose}
          className="mt-4 w-full rounded-full border border-hg-line px-5 py-3 font-bold text-hg-ink"
        >
          {ur ? "بند کریں" : "Close"}
        </button>
      </div>
    </div>
  )
}
