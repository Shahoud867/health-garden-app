import { hg } from "../design/tokens"
import { useEffect, useState, type ReactNode } from "react"
import type { Lang } from "../types"
import { hasAiConsent, setAiConsent } from "../lib/api/ai"
import { Spinner } from "./Loading"
import { Panel, PageTitle } from "./Primitives"

/** Per device and user: the user said "Not now", so the coach opens on its
 * built-in rules without asking again. Profile can clear it. */
export function declinedKey(userId: string): string {
  return `hg-ai-consent-declined:${userId}`
}

function readDeclined(userId: string): boolean {
  try {
    return localStorage.getItem(declinedKey(userId)) === "1"
  } catch {
    return false
  }
}

/** Lets the gate ask again the next time the coach opens. */
export function clearAiConsentDecline(userId: string): void {
  try {
    localStorage.removeItem(declinedKey(userId))
  } catch {
    // Storage blocked: the gate simply asks again anyway.
  }
}

/**
 * Asks once, in plain words, before anything may be sent to the AI provider.
 * The coach and plans work on built-in rules without it: the server never
 * calls the AI without this consent (migration 0019, ai-chat handler), and
 * the AI is also off unless the owner turns it on. So "Not now" opens the
 * same screen on rules only (audit 2 F4) instead of locking a paying user out.
 */
export default function AiConsentGate({
  lang,
  userId,
  children,
}: {
  lang: Lang
  userId: string
  children: ReactNode
}) {
  const [state, setState] = useState<"loading" | "needed" | "given" | "error">(
    () => (readDeclined(userId) ? "given" : "loading"),
  )
  const [saving, setSaving] = useState(false)
  const ur = lang === "ur"

  useEffect(() => {
    if (readDeclined(userId)) return
    let active = true
    hasAiConsent()
      .then((given) => active && setState(given ? "given" : "needed"))
      .catch(() => active && setState("error"))
    return () => {
      active = false
    }
  }, [userId])

  if (state === "given") return <>{children}</>
  if (state === "loading") {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <Spinner size={22} />
      </div>
    )
  }

  const decline = () => {
    try {
      localStorage.setItem(declinedKey(userId), "1")
    } catch {
      // Storage blocked: open the coach now; the question comes back next time.
    }
    setState("given")
  }

  const agree = async () => {
    setSaving(true)
    try {
      await setAiConsent(true)
      setState("given")
    } catch {
      setState("error")
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="px-5 pb-28 pt-5">
      <Panel className="mx-auto max-w-[460px] p-6">
        <PageTitle
          eyebrow={ur ? "اختیاری" : "Optional"}
          title={ur ? "اے آئی مددگار" : "The AI helper"}
        />
        <ul className="mt-4 list-disc space-y-2 ps-5 text-sm leading-relaxed text-hg-ink-soft">
          <li>
            {ur
              ? "کوچ اپنے بنے ہوئے اصولوں پر چلتا ہے، اس کے لیے کسی اجازت کی ضرورت نہیں۔ اگر اے آئی مددگار چالو ہو تو کچھ جوابات اور پلان کے نوٹ گوگل جیمنائی سے بھی لکھوائے جا سکتے ہیں۔"
              : "The coach runs on built-in rules and needs no permission. When the AI helper is switched on, some replies and plan notes can also be written by Google Gemini."}
          </li>
          <li>
            {ur
              ? "صرف آپ کی اجازت سے: آپ کا پیغام، آپ کا مقصد، صحت کی حالتیں اور حالیہ لاگز کا خلاصہ گوگل جیمنائی کو بھیجا جا سکتا ہے۔ آپ کا نام اور ای میل کبھی نہیں بھیجے جاتے۔"
              : "Only if you agree: your message, your goal, any health conditions you shared and a summary of recent logs may be sent to Google Gemini. Your name and email are never sent."}
          </li>
          <li>
            {ur
              ? "مفت ٹیئر پر گوگل یہ مواد اپنی سروس بہتر بنانے کے لیے رکھ سکتا ہے۔ یہ طبی مشورہ نہیں ہے۔ آپ پروفائل سے کبھی بھی یہ فیصلہ بدل سکتے ہیں۔"
              : "On its free tier Google may keep this content to improve its service. This is not medical advice. You can change this any time from Profile."}
          </li>
        </ul>
        {state === "error" && (
          <p role="alert" className="mt-4 text-sm font-semibold text-hg-clay">
            {ur ? "کچھ مسئلہ ہوا، دوبارہ کوشش کریں۔" : "Something went wrong — please try again."}
          </p>
        )}
        <div className="mt-6 flex gap-3">
          <button
            type="button"
            onClick={decline}
            className="flex-1 rounded-full border border-hg-line bg-hg-cream px-4 py-3 font-extrabold text-hg-ink"
          >
            {ur ? "صرف اصول" : "Rules only"}
          </button>
          <button
            type="button"
            onClick={agree}
            disabled={saving}
            className="flex flex-1 items-center justify-center gap-2 rounded-full bg-hg-green px-4 py-3 font-extrabold text-white disabled:opacity-70"
          >
            {saving && <Spinner size={14} color={hg.white} />}
            {ur ? "میں متفق ہوں" : "I agree"}
          </button>
        </div>
      </Panel>
    </div>
  )
}
