import { hg } from "../design/tokens"
import { useState } from "react"
import type { Lang } from "../types"
import { updatePassword } from "../lib/api/auth"
import { useToast } from "../hooks/useToast"
import { Spinner } from "../components/Loading"
import { Panel, PageTitle } from "../components/Primitives"

/**
 * Shown when a password-reset link has signed the user in. Without this step
 * the reset link would only log them in once and the old password would stay
 * unchanged, so the app asks for the new one before anything else.
 */
export default function SetNewPasswordScreen({
  lang,
  onDone,
}: {
  lang: Lang
  onDone: () => void
}) {
  const { showToast } = useToast()
  const [password, setPassword] = useState("")
  const [confirm, setConfirm] = useState("")
  const [saving, setSaving] = useState(false)
  const ur = lang === "ur"

  const tooShort = password.length > 0 && password.length < 8
  const mismatch = confirm.length > 0 && confirm !== password
  const canSave = password.length >= 8 && confirm === password && !saving

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!canSave) return
    setSaving(true)
    try {
      await updatePassword(password)
      showToast(ur ? "نیا پاس ورڈ محفوظ ہو گیا" : "Your new password is saved.", "success")
      onDone()
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : ur ? "پاس ورڈ محفوظ نہیں ہو سکا" : "Could not save your password.",
        "error",
      )
      setSaving(false)
    }
  }

  const fieldClass =
    "mt-1.5 w-full rounded-2xl border-[1.5px] border-hg-line bg-hg-paper px-4 py-3 text-base text-hg-ink outline-none"

  return (
    <div className="min-h-screen px-5 pb-24 pt-5">
      <Panel className="mx-auto mt-16 max-w-[420px] p-6">
        <PageTitle
          eyebrow={ur ? "پاس ورڈ" : "Password"}
          title={ur ? "نیا پاس ورڈ چنیں" : "Choose a new password"}
          subtitle={
            ur
              ? "کم از کم 8 حروف۔ اگلی بار اسی سے لاگ ان کریں۔"
              : "At least 8 characters. You'll use it next time you log in."
          }
        />
        <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
          <label className="block text-sm font-bold text-hg-ink-soft">
            {ur ? "نیا پاس ورڈ" : "New password"}
            <input
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              aria-invalid={tooShort}
              className={fieldClass}
            />
          </label>
          {tooShort && (
            <p role="alert" className="text-sm text-hg-clay">
              {ur ? "کم از کم 8 حروف درکار ہیں۔" : "Use at least 8 characters."}
            </p>
          )}
          <label className="block text-sm font-bold text-hg-ink-soft">
            {ur ? "دوبارہ لکھیں" : "Type it again"}
            <input
              type="password"
              autoComplete="new-password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              aria-invalid={mismatch}
              className={fieldClass}
            />
          </label>
          {mismatch && (
            <p role="alert" className="text-sm text-hg-clay">
              {ur ? "دونوں پاس ورڈ ایک جیسے نہیں ہیں۔" : "The two passwords don't match."}
            </p>
          )}
          <button
            type="submit"
            disabled={!canSave}
            className="flex w-full items-center justify-center gap-2 rounded-full bg-hg-green px-5 py-3.5 font-extrabold text-white disabled:opacity-60"
          >
            {saving && <Spinner size={16} color={hg.white} />}
            {ur ? "پاس ورڈ محفوظ کریں" : "Save password"}
          </button>
        </form>
      </Panel>
    </div>
  )
}
