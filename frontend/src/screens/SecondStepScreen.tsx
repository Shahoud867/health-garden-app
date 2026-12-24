import { hg } from "../design/tokens"
import { useState } from "react"
import type { Lang } from "../types"
import { verifySignInCode } from "../lib/api/mfa"
import { useToast } from "../hooks/useToast"
import { Spinner } from "../components/Loading"
import { Panel, PageTitle } from "../components/Primitives"

/** Sign-in step two: the 6-digit code from the user's authenticator app. */
export default function SecondStepScreen({
  lang,
  onVerified,
  onSignOut,
}: {
  lang: Lang
  onVerified: () => void
  onSignOut: () => void
}) {
  const { showToast } = useToast()
  const [code, setCode] = useState("")
  const [busy, setBusy] = useState(false)
  const ur = lang === "ur"

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    try {
      await verifySignInCode(code)
      onVerified()
    } catch (err) {
      showToast(err instanceof Error ? err.message : "That code did not work.", "error")
      setCode("")
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="min-h-screen px-5 pb-24 pt-5">
      <Panel className="mx-auto mt-16 max-w-[420px] p-6">
        <PageTitle
          eyebrow={ur ? "دو مرحلہ لاگ ان" : "Two-step login"}
          title={ur ? "اپنا کوڈ لکھیں" : "Enter your code"}
          subtitle={
            ur
              ? "اپنی آتھنٹیکیٹر ایپ کھولیں اور ہیلتھ گارڈن کا 6 ہندسوں کا کوڈ لکھیں۔"
              : "Open your authenticator app and type the 6-digit Health Garden code."
          }
        />
        <form onSubmit={submit} className="mt-5">
          <label className="block text-sm font-bold text-hg-ink-soft">
            {ur ? "6 ہندسوں کا کوڈ" : "6-digit code"}
            <input
              inputMode="numeric"
              autoComplete="one-time-code"
              autoFocus
              maxLength={7}
              value={code}
              onChange={(e) => setCode(e.target.value)}
              className="mt-2 w-full rounded-2xl border-[1.5px] border-hg-line bg-hg-paper px-4 py-3 text-center font-mono text-lg tracking-widest"
            />
          </label>
          <button
            type="submit"
            disabled={busy || code.replace(/\s/g, "").length !== 6}
            className="mt-5 flex w-full items-center justify-center gap-2 rounded-full bg-hg-green px-5 py-3.5 font-extrabold text-white disabled:opacity-60"
          >
            {busy && <Spinner size={16} color={hg.white} />}
            {ur ? "تصدیق کریں" : "Verify"}
          </button>
        </form>
        <button
          type="button"
          onClick={onSignOut}
          className="mt-4 w-full text-sm font-bold text-hg-quiet underline"
        >
          {ur ? "کسی اور اکاؤنٹ سے لاگ ان کریں" : "Use a different account"}
        </button>
      </Panel>
    </div>
  )
}
