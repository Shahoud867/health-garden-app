import { hg } from "../design/tokens"
import { useState } from "react"
import type { NavProps } from "../types"
import { t } from "../types"
import {
  signIn,
  signUp,
  signInWithGoogle,
  requestPasswordReset,
  resendConfirmationEmail,
} from "../lib/api/auth"
import { useToast } from "../hooks/useToast"
import { track } from "../lib/analytics"
import PlantSVG from "../components/PlantSVG"
import { Spinner } from "../components/Loading"
import {
  ChevronLeftIcon,
  LeafIcon,
  Panel,
  PageTitle,
} from "../components/Primitives"

type AuthMode = "login" | "signup" | "forgot-password" | "email-verify"

interface AuthScreenProps
  extends NavProps {
  /** Called after a successful login/signup -- App.tsx's session-watching
   *  effect handles the actual navigation once the auth state updates, so
   *  this is a no-op hook kept for prop-shape stability across screens. */
  mode: AuthMode
  onAuth: () => void
}

export default function AuthScreen({
  navigate,
  lang,
  setLang,
  mode,
  onAuth,
}: AuthScreenProps) {
  const { showToast } = useToast()
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [name, setName] = useState("")
  const [submitted, setSubmitted] = useState(false)
  const [loading, setLoading] = useState(false)
  const [needsConfirmation, setNeedsConfirmation] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    try {
      if (mode === "forgot-password") {
        await requestPasswordReset(email)
        setSubmitted(true)
        return
      }
      if (mode === "signup") {
        const session = await signUp(email, password)
        if (!session) {
          // No session back means Supabase Auth is configured to require
          // email confirmation before a session is issued -- the normal,
          // secure default. A session back means confirmations are off
          // (e.g. local dev) and the user is already logged in.
          track("signup_submitted", { needs_email_confirmation: true })
          setNeedsConfirmation(true)
          navigate("email-verify")
          return
        }
        track("signup_submitted", { needs_email_confirmation: false })
        onAuth()
        return
      }
      await signIn(email, password)
      track("login_completed")
      onAuth()
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Something went wrong.",
        "error",
      )
    } finally {
      setLoading(false)
    }
  }

  const handleGoogle = async () => {
    setLoading(true)
    try {
      await signInWithGoogle() // redirects the browser away on success
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Could not start Google sign-in.",
        "error",
      )
      setLoading(false)
    }
  }

  const handleResend = async () => {
    if (!email) return
    try {
      await resendConfirmationEmail(email)
      showToast(
        lang === "ur" ? "دوبارہ بھیج دیا گیا" : "Confirmation email resent.",
        "success",
      )
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Could not resend the email.",
        "error",
      )
    }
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

  if (mode === "email-verify") {
    return (
      <div className="min-h-screen px-5 pb-24 pt-5">
        <button
          onClick={() => navigate("landing")}
          className="mb-5 inline-flex items-center gap-2 text-sm font-bold text-hg-quiet"
        >
          <ChevronLeftIcon className="h-4 w-4" /> {t("back", lang)}
        </button>
        <Panel className="mx-auto max-w-[420px] px-6 py-8 text-center">
          <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-hg-sand">
            <PlantSVG plant="bellflower" stage={1} size={58} />
          </div>
          <PageTitle
            eyebrow={lang === "ur" ? "ای میل چیک کریں" : "Check your email"}
            title={t("verifyEmail", lang)}
            subtitle={t("verifyEmailSub", lang)}
            align="center"
          />
          {needsConfirmation && email && (
            <button
              onClick={handleResend}
              className="mt-4 text-sm font-bold text-hg-clay"
            >
              {lang === "ur" ? "دوبارہ بھیجیں" : "Resend email"}
            </button>
          )}
          <button
            onClick={() => navigate("login")}
            className="mt-8 rounded-full bg-hg-green px-7 py-3.5 font-extrabold text-white"
          >
            {t("logIn", lang)}
          </button>
        </Panel>
      </div>
    )
  }

  if (mode === "forgot-password" && submitted) {
    return (
      <div className="min-h-screen px-5 pb-24 pt-5">
        <Panel className="mx-auto mt-20 max-w-[420px] px-6 py-8 text-center">
          <div className="text-5xl">📬</div>
          <PageTitle
            eyebrow={lang === "ur" ? "لنک بھیج دیا گیا" : "Reset link sent"}
            title={t("resetSent", lang)}
            subtitle={
              lang === "ur"
                ? "چند لمحوں میں اپنا انباکس چیک کریں۔"
                : "Please check your inbox in a moment."
            }
            align="center"
          />
          <button
            onClick={() => navigate("login")}
            className="mt-6 rounded-full border border-hg-line bg-hg-cream px-6 py-3 font-extrabold text-hg-ink"
          >
            {t("back", lang)}
          </button>
        </Panel>
      </div>
    )
  }

  const titles: Record<AuthMode, string> = {
    login: t("logIn", lang),
    signup: t("signUp", lang),
    "forgot-password": t("forgotPassword", lang).replace("?", ""),
    "email-verify": t("verifyEmail", lang),
  }

  return (
    <div className="min-h-screen px-5 pb-24 pt-5">
      <div className="mx-auto max-w-[460px]">
        <div className="flex items-center justify-between">
          <button
            onClick={() =>
              navigate(
                mode === "login" || mode === "signup" ? "landing" : "login",
              )
            }
            className="inline-flex items-center gap-2 text-sm font-bold text-hg-quiet"
          >
            <ChevronLeftIcon className="h-4 w-4" /> {t("back", lang)}
          </button>
          <button
            onClick={() => setLang(lang === "en" ? "ur" : "en")}
            className="rounded-full border border-hg-line bg-hg-cream px-4 py-2 text-sm font-extrabold text-hg-ink"
          >
            {lang === "en" ? "اردو" : "English"}
          </button>
        </div>

        <Panel className="mt-6 px-5 py-7">
          <div className="flex items-center justify-between gap-4">
            <div className="flex-1">
              <PageTitle
                eyebrow={
                  mode === "signup"
                    ? lang === "ur"
                      ? "نیا سفر"
                      : "New journey"
                    : lang === "ur"
                      ? "واپسی"
                      : "Welcome back"
                }
                title={titles[mode]}
                subtitle={
                  mode === "signup"
                    ? lang === "ur"
                      ? "اپنا باغیچہ شروع کریں۔"
                      : "Start growing your garden."
                    : lang === "ur"
                      ? "آہستگی سے، مستقل مزاجی کے ساتھ۔"
                      : "Steady progress, one day at a time."
                }
              />
            </div>
            <div className="hidden sm:block">
              <PlantSVG
                plant={mode === "signup" ? "sunflower" : "succulent"}
                stage={mode === "signup" ? 1 : 2}
                size={64}
              />
            </div>
          </div>

          <form onSubmit={handleSubmit} className="mt-7 space-y-4">
            {mode === "signup" && (
              <div>
                <label
                  htmlFor="auth-name"
                  className="mb-1.5 block text-sm font-bold text-hg-ink-soft"
                >
                  {t("name", lang)}
                </label>
                <input
                  id="auth-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={
                    lang === "ur" ? "آپ کا پورا نام" : "Your full name"
                  }
                  style={fieldStyle}
                  autoComplete="name"
                />
              </div>
            )}

            <div>
              <label
                htmlFor="auth-email"
                className="mb-1.5 block text-sm font-bold text-hg-ink-soft"
              >
                {t("email", lang)}
              </label>
              <input
                id="auth-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                style={fieldStyle}
                autoComplete="email"
              />
            </div>

            {mode !== "forgot-password" && (
              <div>
                <label
                  htmlFor="auth-password"
                  className="mb-1.5 block text-sm font-bold text-hg-ink-soft"
                >
                  {t("password", lang)}
                </label>
                <input
                  id="auth-password"
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  style={fieldStyle}
                  autoComplete={
                    mode === "signup" ? "new-password" : "current-password"
                  }
                />
                {mode === "login" && (
                  <button
                    type="button"
                    onClick={() => navigate("forgot-password")}
                    className="mt-2 text-sm font-bold text-hg-clay"
                  >
                    {t("forgotPassword", lang)}
                  </button>
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-full px-5 py-3.5 font-extrabold text-white shadow-[0_12px_26px_rgba(108,158,54,0.16)] disabled:opacity-70"
              style={{ background: loading ? hg.greenMid : hg.green }}
            >
              {loading && <Spinner size={16} color={hg.white} />}
              {loading ? t("loading", lang) : titles[mode]}
            </button>
          </form>

          {mode !== "forgot-password" && (
            <>
              <div className="my-5 flex items-center gap-3">
                <div className="h-px flex-1 bg-hg-line-soft" />
                <span className="text-sm font-bold uppercase tracking-[0.2em] text-hg-quiet">
                  {t("orContinue", lang)}
                </span>
                <div className="h-px flex-1 bg-hg-line-soft" />
              </div>

              <button
                type="button"
                onClick={handleGoogle}
                disabled={loading}
                className="flex w-full items-center justify-center gap-3 rounded-full border border-hg-line bg-hg-cream px-5 py-3.5 font-extrabold text-hg-ink disabled:opacity-60"
              >
                <span className="grid h-7 w-7 place-items-center rounded-full bg-white shadow-sm">
                  <LeafIcon className="h-4 w-4 text-hg-green" />
                </span>
                {t("google", lang)}
              </button>
            </>
          )}

          <div className="mt-6 text-center text-sm text-hg-quiet">
            {mode === "login" ? (
              <>
                {lang === "ur" ? "اکاؤنٹ نہیں؟ " : "Don't have an account? "}
                <button
                  onClick={() => navigate("signup")}
                  className="font-extrabold text-hg-clay"
                >
                  {t("signUp", lang)}
                </button>
              </>
            ) : mode === "signup" ? (
              <>
                {lang === "ur"
                  ? "پہلے سے اکاؤنٹ ہے؟ "
                  : "Already have an account? "}
                <button
                  onClick={() => navigate("login")}
                  className="font-extrabold text-hg-clay"
                >
                  {t("logIn", lang)}
                </button>
              </>
            ) : null}
          </div>
        </Panel>
      </div>
    </div>
  )
}
