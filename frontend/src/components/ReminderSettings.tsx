import { hg } from "../design/tokens"
import { useEffect, useState } from "react"
import { getMyReminder, setMyReminder } from "../lib/api/profile"
import { disablePushNotifications, enablePushNotifications, isPushSupported } from "../lib/push"
import { useToast } from "../hooks/useToast"
import type { Lang } from "../types"

/**
 * One gentle daily reminder at a time the user picks (07:00-22:00, Karachi
 * time), sent only on a day with nothing logged (migration 0027). Turning it
 * on asks the browser for notification permission first; turning it off
 * also removes this device's push subscription.
 */
export default function ReminderSettings({ lang, userId }: { lang: Lang; userId: string }) {
  const { showToast } = useToast()
  const [enabled, setEnabled] = useState(false)
  const [time, setTime] = useState("20:00")
  const [loaded, setLoaded] = useState(false)
  const [busy, setBusy] = useState(false)
  const ur = lang === "ur"
  const supported = isPushSupported()

  useEffect(() => {
    if (!userId) return
    let live = true
    getMyReminder(userId)
      .then((r) => {
        if (!live) return
        setEnabled(r.enabled)
        setTime(r.time)
      })
      .catch(() => {})
      .finally(() => {
        if (live) setLoaded(true)
      })
    return () => {
      live = false
    }
  }, [userId])

  const fail = (err: unknown) =>
    showToast(err instanceof Error ? err.message : ur ? "محفوظ نہیں ہو سکا۔" : "Could not save.", "error")

  const toggle = async () => {
    if (busy) return
    setBusy(true)
    try {
      if (!enabled) {
        const outcome = await enablePushNotifications(userId)
        if (outcome !== "granted") {
          showToast(
            outcome === "denied"
              ? ur
                ? "اطلاعات کی اجازت بند ہے۔ براؤزر کی ترتیبات میں اجازت دیں۔"
                : "Notifications are blocked. Allow them in your browser settings."
              : ur
                ? "یہ براؤزر یاد دہانیاں نہیں بھیج سکتا۔"
                : "This browser cannot show reminders.",
            "error",
          )
          return
        }
        const saved = await setMyReminder(true, time)
        setEnabled(saved.enabled)
        showToast(ur ? `یاد دہانی ${saved.time} بجے۔` : `Reminder set for ${saved.time}.`, "success")
      } else {
        const saved = await setMyReminder(false)
        setEnabled(saved.enabled)
        await disablePushNotifications().catch(() => {})
      }
    } catch (err) {
      fail(err)
    } finally {
      setBusy(false)
    }
  }

  const changeTime = async (value: string) => {
    if (!value || value < "07:00" || value > "22:00") {
      showToast(ur ? "صبح 7 سے رات 10 بجے کے درمیان وقت چنیں۔" : "Pick a time between 07:00 and 22:00.", "error")
      return
    }
    setTime(value)
    if (!enabled) return
    try {
      await setMyReminder(true, value)
    } catch (err) {
      fail(err)
    }
  }

  const label = ur ? "روزانہ یاددہانی" : "Daily reminder"
  return (
    <div className="py-2">
      <div className="flex items-center justify-between">
        <span className="text-sm font-semibold text-hg-ink">{label}</span>
        <button
          onClick={toggle}
          role="switch"
          aria-checked={enabled}
          aria-label={label}
          disabled={!loaded || busy || (!supported && !enabled)}
          className="relative h-7 w-14 rounded-full transition-colors disabled:opacity-50"
          style={{ background: enabled ? hg.green : hg.line }}
        >
          <span
            className="absolute top-1 h-5 w-5 rounded-full bg-white shadow-sm transition-all"
            style={{ left: enabled ? "calc(100% - 22px)" : 4 }}
          />
        </button>
      </div>
      <label className="mt-2 flex items-center justify-between text-[14px] text-hg-ink-soft">
        <span>{ur ? "وقت" : "Time"}</span>
        <input
          type="time"
          min="07:00"
          max="22:00"
          step={900}
          value={time}
          onChange={(e) => void changeTime(e.target.value)}
          disabled={!loaded}
          className="rounded-lg border border-hg-line bg-white px-2 py-1 text-hg-ink"
        />
      </label>
      <p className="mt-1.5 text-[14px] leading-[1.45] text-hg-quiet">
        {!supported
          ? ur
            ? "یہ براؤزر یاد دہانیاں نہیں بھیج سکتا۔"
            : "This browser cannot show reminders."
          : ur
            ? "صرف اس دن، جب آپ نے ابھی کچھ نہ لکھا ہو۔ دن میں ایک سے زیادہ نہیں۔"
            : "Only on a day you have not logged anything yet. Never more than one a day."}
      </p>
    </div>
  )
}
