import { hg } from "../design/tokens"
import { useEffect, useState } from "react"
import { getMyStreak, type Streak, type StreakDayStatus } from "../lib/api/garden"
import { FlameIcon, Panel } from "./Primitives"
import type { Lang } from "../types"

const DAY_EN = ["S", "M", "T", "W", "T", "F", "S"]
const DAY_UR = ["اتوار", "پیر", "منگل", "بدھ", "جمعرات", "جمعہ", "ہفتہ"]
const DAY_EN_FULL = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]

const STATUS_TEXT: Record<StreakDayStatus, { en: string; ur: string }> = {
  active: { en: "logged", ur: "اندراج ہوا" },
  rest: { en: "rest day", ur: "آرام کا دن" },
  missed: { en: "no log", ur: "اندراج نہیں" },
  open: { en: "today, still open", ur: "آج، ابھی باقی" },
}

/** Day of week for a YYYY-MM-DD date, read as a calendar date (no time zone shift). */
function weekday(date: string): number {
  const [y, m, d] = date.split("-").map(Number)
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay()
}

function dotStyle(status: StreakDayStatus): React.CSSProperties {
  switch (status) {
    case "active":
      return { background: hg.clay, borderColor: hg.clay }
    case "rest":
      return { background: hg.clayLight, borderColor: hg.clay, borderStyle: "dashed" }
    case "open":
      return { background: hg.cream, borderColor: hg.clay }
    default:
      return { background: hg.cream, borderColor: hg.clayMid }
  }
}

/**
 * The true streak from the database (migration 0027). Shows nothing invented:
 * while loading or offline it says so instead of showing a number.
 * `refreshKey` changes whenever today's logs change, so the card catches up.
 */
export default function StreakCard({ lang, refreshKey }: { lang: Lang; refreshKey: string }) {
  const [streak, setStreak] = useState<Streak | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let live = true
    getMyStreak()
      .then((s) => {
        if (!live) return
        setStreak(s)
        setFailed(false)
      })
      .catch(() => {
        if (live) setFailed(true)
      })
    return () => {
      live = false
    }
  }, [refreshKey])

  const ur = lang === "ur"
  let title: string
  let note: string
  if (!streak) {
    title = ur ? "تسلسل" : "Streak"
    note = failed
      ? ur
        ? "ابھی دستیاب نہیں"
        : "Not available offline"
      : ur
        ? "لوڈ ہو رہا ہے…"
        : "Loading…"
  } else if (streak.current === 0) {
    title = ur ? "تسلسل شروع کریں" : "Start a streak"
    note = ur ? "آج کچھ بھی لکھیں۔" : "Log anything today."
  } else {
    title = ur ? `${streak.current} دن کا تسلسل` : `${streak.current}-day streak`
    note = streak.todayLogged
      ? ur
        ? "آج کا اندراج ہو گیا۔"
        : "Logged today."
      : ur
        ? "آج کچھ لکھیں تو جاری رہے گا۔"
        : "Log today to keep it going."
  }

  return (
    <Panel tone="warm" className="w-[142px] shrink-0 px-4 py-3">
      <div className="flex flex-col items-center gap-2">
        <div className="flex h-14 w-14 items-center justify-center rounded-full bg-hg-paper shadow-[inset_0_1px_0_rgba(255,255,255,0.7)]">
          <FlameIcon className="h-6 w-6 text-hg-clay" />
        </div>
        <div className="text-center" aria-live="polite">
          <p className="text-[14px] font-extrabold text-hg-ink">{title}</p>
          <p className="mt-0.5 text-[14px] text-hg-ink-soft">{note}</p>
          {streak && streak.restDays > 0 && (
            <p className="mt-0.5 text-[14px] text-hg-quiet">
              {ur ? "آرام کا دن شامل ہے" : "Includes a rest day"}
            </p>
          )}
        </div>
        {streak && streak.week.length > 0 && (
          <ol className="flex items-end gap-[3px]" aria-label={ur ? "پچھلے 7 دن" : "Last 7 days"}>
            {streak.week.map((day) => {
              const wd = weekday(day.date)
              const label = `${ur ? DAY_UR[wd] : DAY_EN_FULL[wd]}: ${STATUS_TEXT[day.status][lang === "ur" ? "ur" : "en"]}`
              return (
                <li key={day.date} className="flex flex-col items-center gap-0.5" title={label}>
                  <span
                    className="inline-flex h-2.5 w-2.5 rounded-full border"
                    style={dotStyle(day.status)}
                    aria-label={label}
                    role="img"
                  />
                  <span className="text-[14px] font-bold leading-none text-hg-quiet" aria-hidden="true">
                    {ur ? DAY_UR[wd].slice(0, 1) : DAY_EN[wd]}
                  </span>
                </li>
              )
            })}
          </ol>
        )}
      </div>
    </Panel>
  )
}
