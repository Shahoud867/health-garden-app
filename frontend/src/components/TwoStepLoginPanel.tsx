import { hg } from "../design/tokens"
import { useEffect, useState } from "react"
import type { Lang } from "../types"
import {
  confirmTwoStepSetup,
  startTwoStepSetup,
  turnOffTwoStep,
  twoStepStatus,
} from "../lib/api/mfa"
import { useToast } from "../hooks/useToast"
import { Spinner } from "./Loading"

type View =
  | { kind: "loading" }
  | { kind: "off" }
  | { kind: "setup"; factorId: string; qrCode: string; secret: string }
  | { kind: "on"; factorId: string }

/** Profile → Data & Privacy → Two-step login (authenticator app). */
export default function TwoStepLoginPanel({ lang }: { lang: Lang }) {
  const { showToast } = useToast()
  const [view, setView] = useState<View>({ kind: "loading" })
  const [code, setCode] = useState("")
  const [busy, setBusy] = useState(false)
  const ur = lang === "ur"

  useEffect(() => {
    twoStepStatus()
      .then((s) => setView(s.enabled && s.factorId ? { kind: "on", factorId: s.factorId } : { kind: "off" }))
      .catch(() => setView({ kind: "off" }))
  }, [])

  const run = async (action: () => Promise<void>) => {
    setBusy(true)
    try {
      await action()
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Something went wrong.", "error")
    } finally {
      setBusy(false)
    }
  }

  const title = ur ? "دو مرحلہ لاگ ان" : "Two-step login"

  if (view.kind === "loading") {
    return (
      <div className="flex items-center justify-between py-3.5">
        <span className="text-sm font-semibold text-hg-ink">{title}</span>
        <Spinner size={14} />
      </div>
    )
  }

  if (view.kind === "on") {
    return (
      <div className="flex items-center justify-between py-3.5">
        <span className="text-sm font-semibold text-hg-ink">
          {title} <span className="text-hg-green">✓ {ur ? "آن" : "On"}</span>
        </span>
        <button
          type="button"
          disabled={busy}
          onClick={() =>
            run(async () => {
              await turnOffTwoStep(view.factorId)
              setView({ kind: "off" })
            })
          }
          className="text-sm font-bold text-hg-clay disabled:opacity-60"
        >
          {ur ? "بند کریں" : "Turn off"}
        </button>
      </div>
    )
  }

  if (view.kind === "off") {
    return (
      <button
        type="button"
        disabled={busy}
        onClick={() =>
          run(async () => {
            const setup = await startTwoStepSetup()
            setCode("")
            setView({ kind: "setup", ...setup })
          })
        }
        className="flex w-full items-center justify-between py-3.5 text-left disabled:opacity-60"
      >
        <span className="text-sm font-semibold text-hg-ink">
          {title}
          <span className="block text-sm font-normal text-hg-quiet">
            {ur ? "اضافی حفاظت کے لیے آتھنٹیکیٹر ایپ" : "Extra protection with an authenticator app"}
          </span>
        </span>
        {busy ? <Spinner size={14} /> : <span className="inline-block text-sm text-hg-quiet rtl:-scale-x-100">›</span>}
      </button>
    )
  }

  return (
    <div className="py-3.5">
      <p className="text-sm font-semibold text-hg-ink">{title}</p>
      <p className="mt-1 text-sm leading-relaxed text-hg-quiet">
        {ur
          ? "گوگل آتھنٹیکیٹر یا کسی بھی آتھنٹیکیٹر ایپ سے یہ کوڈ اسکین کریں، پھر ایپ میں دکھایا گیا 6 ہندسوں کا کوڈ لکھیں۔"
          : "Scan this with Google Authenticator or any authenticator app, then type the 6-digit code it shows."}
      </p>
      <img
        src={view.qrCode}
        alt={ur ? "آتھنٹیکیٹر کے لیے QR کوڈ" : "QR code for your authenticator app"}
        className="mx-auto my-3 h-44 w-44 rounded-xl bg-white p-2"
      />
      <p className="break-all text-center font-mono text-sm text-hg-quiet">
        {ur ? "یا یہ کلید لکھیں: " : "Or enter this key: "}
        {view.secret}
      </p>
      <label className="mt-3 block text-sm font-bold text-hg-ink">
        {ur ? "6 ہندسوں کا کوڈ" : "6-digit code"}
        <input
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={7}
          value={code}
          onChange={(e) => setCode(e.target.value)}
          className="mt-2 w-full rounded-2xl border-[1.5px] border-hg-line bg-hg-paper px-4 py-3 text-center font-mono text-lg tracking-widest"
        />
      </label>
      <div className="mt-3 flex gap-3">
        <button
          type="button"
          onClick={() => setView({ kind: "off" })}
          disabled={busy}
          className="flex-1 rounded-full border border-hg-line bg-hg-cream px-4 py-2.5 font-extrabold text-hg-ink"
        >
          {ur ? "منسوخ" : "Cancel"}
        </button>
        <button
          type="button"
          disabled={busy || code.replace(/\s/g, "").length !== 6}
          onClick={() =>
            run(async () => {
              await confirmTwoStepSetup(view.factorId, code)
              setView({ kind: "on", factorId: view.factorId })
              showToast(ur ? "دو مرحلہ لاگ ان آن ہو گیا" : "Two-step login is on.", "success")
            })
          }
          className="flex flex-1 items-center justify-center gap-2 rounded-full bg-hg-green px-4 py-2.5 font-extrabold text-white disabled:opacity-60"
        >
          {busy && <Spinner size={14} color={hg.white} />}
          {ur ? "تصدیق کریں" : "Confirm"}
        </button>
      </div>
    </div>
  )
}
