import { hg } from "../design/tokens"
import { useEffect, useState } from "react"
import type { NavProps, AppState } from "../types"
import { t } from "../types"
import { updateProfile } from "../lib/api/profile"
import {
  exportAccountData,
  deleteAccount,
  hasPassword,
  rememberPendingAction,
  takePendingAction,
} from "../lib/api/account"
import { signInWithGoogle, signOutEverywhere } from "../lib/api/auth"
import { disablePushNotifications } from "../lib/push"
import { hasAiConsent, setAiConsent } from "../lib/api/ai"
import { clearAiConsentDecline } from "../components/AiConsentGate"
import { useAuth } from "../hooks/useAuth"
import TwoStepLoginPanel from "../components/TwoStepLoginPanel"
import ReminderSettings from "../components/ReminderSettings"
import { useToast } from "../hooks/useToast"
import PlantSVG from "../components/PlantSVG"
import { Spinner } from "../components/Loading"
import {
  ChevronLeftIcon,
  Panel,
  PageTitle,
  SectionLabel,
} from "../components/Primitives"

interface Props extends NavProps {
  state: AppState
  setState: (p: Partial<AppState>) => void
  onLogout: () => void
  authId: string
  /** users.id, for this device's push subscription. */
  userId: string
  /** Reloads app data, so recomputed targets show after a change. */
  refetch?: () => Promise<void> | void
}

export default function ProfileScreen({
  navigate,
  lang,
  setLang,
  isPremium,
  state,
  setState,
  onLogout,
  authId,
  userId,
  refetch,
}: Props) {
  const { showToast } = useToast()
  const [editing, setEditing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState({
    name: state.user.name,
    heightCm: state.user.heightCm != null ? String(state.user.heightCm) : "",
    weightKg: state.user.weightKg != null ? String(state.user.weightKg) : "",
  })
  // One password dialog guards both export and delete: the server refuses
  // either unless the user signed in with their password minutes ago.
  const [confirmAction, setConfirmAction] = useState<"export" | "delete" | null>(null)
  const { session } = useAuth()
  const needsPassword = hasPassword(session?.user)
  // Google-only accounts confirm by signing in with Google again; when they
  // come back here the waiting action reopens, ready to continue.
  const [googleConfirmed, setGoogleConfirmed] = useState(false)
  const [aiConsent, setAiConsentState] = useState(false)
  useEffect(() => {
    hasAiConsent().then(setAiConsentState).catch(() => {})
  }, [])
  const withdrawAiConsent = async () => {
    try {
      await setAiConsent(false)
      setAiConsentState(false)
      showToast(
        lang === "ur"
          ? "اے آئی مددگار کی اجازت واپس لے لی گئی"
          : "The AI helper will no longer receive your information.",
        "success",
      )
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not save your choice.", "error")
    }
  }
  useEffect(() => {
    const pending = takePendingAction()
    if (pending) {
      setConfirmAction(pending)
      setGoogleConfirmed(true)
    }
  }, [])
  const [deleting, setDeleting] = useState(false)
  const [confirmPassword, setConfirmPassword] = useState("")
  const [exporting, setExporting] = useState(false)

  const save = async () => {
    setSaving(true)
    try {
      const heightCm = parseFloat(form.heightCm) || state.user.heightCm
      const weightKg = parseFloat(form.weightKg) || state.user.weightKg
      await updateProfile(authId, {
        full_name: form.name,
        height_cm: heightCm,
        weight_kg: weightKg,
      })
      setState({ user: { ...state.user, name: form.name, heightCm, weightKg } })
      // Height and weight change the targets, which the database recomputes.
      await refetch?.()
      setEditing(false)
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Could not save your profile.",
        "error",
      )
    } finally {
      setSaving(false)
    }
  }

  const closeConfirm = () => {
    setConfirmAction(null)
    setConfirmPassword("")
    setGoogleConfirmed(false)
  }
  const confirmReady = needsPassword ? confirmPassword !== "" : googleConfirmed
  const confirmCredential = needsPassword ? confirmPassword : null

  const confirmWithGoogle = async () => {
    if (!confirmAction) return
    rememberPendingAction(confirmAction)
    try {
      await signInWithGoogle("/profile") // leaves the page on success
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not reach Google.", "error")
    }
  }

  const handleExport = async () => {
    if (!confirmReady) return
    setExporting(true)
    try {
      const result = await exportAccountData(confirmCredential)
      closeConfirm()
      const blob = new Blob([JSON.stringify(result, null, 2)], {
        type: "application/json",
      })
      const url = URL.createObjectURL(blob)
      const a = document.createElement("a")
      a.href = url
      a.download = `health-garden-export-${new Date().toISOString().slice(0, 10)}.json`
      a.click()
      URL.revokeObjectURL(url)
      showToast(
        lang === "ur"
          ? "ڈیٹا ڈاؤن لوڈ ہو گیا"
          : "Your data has been downloaded.",
        "success",
      )
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Could not export your data.",
        "error",
      )
    } finally {
      setExporting(false)
    }
  }

  const handleDelete = async () => {
    if (!confirmReady) return
    setDeleting(true)
    try {
      await deleteAccount(confirmCredential)
      onLogout()
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Could not delete your account.",
        "error",
      )
      setDeleting(false)
    }
  }

  const fieldStyle = {
    width: "100%",
    borderRadius: 16,
    border: "1.5px solid var(--color-hg-line)",
    background: hg.paper,
    color: hg.ink,
    fontSize: 14,
    fontFamily: "'Nunito', sans-serif",
    outline: "none",
    padding: "11px 12px",
  }

  const Row = ({
    label,
    value,
    onPress,
  }: {
    label: string
    value?: string
    onPress?: () => void
  }) => (
    <button
      type="button"
      onClick={onPress}
      className="flex min-h-12 w-full items-center justify-between py-3.5 text-start"
    >
      <span className="text-sm font-semibold text-hg-ink">{label}</span>
      {/* bdi keeps "160 cm" in reading order inside Urdu; the arrow points
          the way the page reads. */}
      <span className="text-sm text-hg-quiet">
        {value ? <bdi>{value}</bdi> : lang === "ur" ? "‹" : "›"}
      </span>
    </button>
  )

  const Section = ({
    title,
    children,
  }: {
    title: string
    children: React.ReactNode
  }) => (
    <div className="mb-5">
      <SectionLabel>{title}</SectionLabel>
      <Panel className="p-4">{children}</Panel>
    </div>
  )

  return (
    <div className="min-h-screen px-5 pb-24 pt-5">
      <div className="mx-auto max-w-[460px]">
        <button
          onClick={() => navigate("home")}
          className="mb-4 inline-flex items-center gap-2 text-sm font-bold text-hg-quiet"
        >
          <ChevronLeftIcon className="h-4 w-4" /> {t("back", lang)}
        </button>

        <PageTitle
          eyebrow={lang === "ur" ? "آپ کا اکاؤنٹ" : "Your account"}
          title={t("profile", lang)}
          subtitle={
            lang === "ur"
              ? "ترجیحات، زبان، اور رازداری ایک جگہ۔"
              : "Preferences, language, and privacy in one place."
          }
        />

        <div className="mt-6 flex items-center gap-4">
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-hg-sand">
            <PlantSVG plant="succulent" stage={2} size={42} />
          </div>
          <div>
            <div className="font-heading text-[22px] font-semibold text-hg-ink">
              {state.user.name || (lang === "ur" ? "صارف" : "User")}
            </div>
            {isPremium && (
              <span className="mt-1 inline-flex rounded-full bg-hg-gold px-3 py-1 text-sm font-extrabold text-hg-ink">
                ✦ {t("premium", lang)}
              </span>
            )}
          </div>
        </div>

        <div className="mt-6">
          <Section title={lang === "ur" ? "پروفائل" : "Profile"}>
            {editing ? (
              <div className="space-y-3 py-1">
                {[
                  {
                    label: lang === "ur" ? "نام" : "Name",
                    key: "name",
                    type: "text" as const,
                  },
                  {
                    label: lang === "ur" ? "قد (cm)" : "Height (cm)",
                    key: "heightCm",
                    type: "number" as const,
                  },
                  {
                    label: lang === "ur" ? "وزن (kg)" : "Weight (kg)",
                    key: "weightKg",
                    type: "number" as const,
                  },
                ].map((f) => (
                  <div key={f.key}>
                    <label
                      htmlFor={`profile-${f.key}`}
                      className="mb-1.5 block text-sm font-bold uppercase tracking-[0.16em] text-hg-quiet"
                    >
                      {f.label}
                    </label>
                    <input
                      id={`profile-${f.key}`}
                      type={f.type}
                      value={form[(f.key as keyof typeof form)]}
                      onChange={(e) =>
                        setForm({ ...form, [f.key]: e.target.value })
                      }
                      style={fieldStyle}
                    />
                  </div>
                ))}
                <div className="flex gap-2 pt-2">
                  <button
                    onClick={save}
                    disabled={saving}
                    className="flex flex-1 items-center justify-center gap-2 rounded-full bg-hg-green px-4 py-3 font-extrabold text-white disabled:opacity-70"
                  >
                    {saving && <Spinner size={14} color={hg.white} />}
                    {t("save", lang)}
                  </button>
                  <button
                    onClick={() => setEditing(false)}
                    className="flex-1 rounded-full border border-hg-line bg-hg-cream px-4 py-3 font-extrabold text-hg-ink"
                  >
                    {t("cancel", lang)}
                  </button>
                </div>
              </div>
            ) : (
              <>
                <Row
                  label={lang === "ur" ? "نام" : "Name"}
                  value={state.user.name}
                />
                <Row
                  label={lang === "ur" ? "عمر" : "Age"}
                  value={state.user.age != null ? `${state.user.age}` : "—"}
                />
                <Row
                  label={lang === "ur" ? "قد" : "Height"}
                  value={state.user.heightCm != null ? `${state.user.heightCm} cm` : "—"}
                />
                <Row
                  label={lang === "ur" ? "وزن" : "Weight"}
                  value={state.user.weightKg != null ? `${state.user.weightKg} kg` : "—"}
                />
                <Row
                  label={lang === "ur" ? "ترمیم" : "Edit profile"}
                  onPress={() => setEditing(true)}
                />
                <Row
                  label={lang === "ur" ? "آپ کے بارے میں جو ہم جانتے ہیں" : "What I know about you"}
                  onPress={() => navigate("about-me")}
                />
              </>
            )}
          </Section>

          <Section title={lang === "ur" ? "زبان" : "Language"}>
            <div className="grid grid-cols-2 gap-2">
              {(["en", "ur"] as const).map((l) => (
                <button
                  key={l}
                  onClick={() => setLang(l)}
                  className="rounded-[18px] border px-4 py-3 font-extrabold transition-all"
                  style={{
                    background: lang === l ? hg.green : hg.paper,
                    borderColor: lang === l ? hg.green : hg.line,
                    color: lang === l ? hg.white : hg.ink,
                  }}
                >
                  {l === "en" ? "English" : "اردو"}
                </button>
              ))}
            </div>
          </Section>

          <Section title={t("notifPref", lang)}>
            <ReminderSettings lang={lang} userId={userId} />
          </Section>

          <Section title={t("billing", lang)}>
            {isPremium ? (
              <Row
                label={lang === "ur" ? "فعال پریمیم" : "Premium active"}
                onPress={() => navigate("premium")}
              />
            ) : (
              <Row
                label={lang === "ur" ? "مفت منصوبہ" : "Free plan"}
                onPress={() => navigate("premium")}
              />
            )}
          </Section>

          <Section title={t("installApp", lang)}>
            <Row
              label="Android / Chrome"
              value={
                lang === "ur" ? "ہوم اسکرین پر شامل کریں" : "Add to Home Screen"
              }
            />
            <Row
              label="iOS Safari"
              value={
                lang === "ur"
                  ? "Share → Add to Home Screen"
                  : "Share → Add to Home Screen"
              }
            />
          </Section>

          <Section
            title={lang === "ur" ? "ڈیٹا اور رازداری" : "Data & Privacy"}
          >
            <button
              type="button"
              onClick={() => setConfirmAction("export")}
              disabled={exporting}
              className="flex w-full items-center justify-between py-3.5 text-left disabled:opacity-60"
            >
              <span className="text-sm font-semibold text-hg-ink">
                {t("exportData", lang)}
              </span>
              {exporting ? (
                <Spinner size={14} />
              ) : (
                <span className="text-sm text-hg-quiet">{lang === "ur" ? "‹" : "›"}</span>
              )}
            </button>
            <Row
              label={t("privacy", lang)}
              onPress={() => navigate("privacy")}
            />
            <TwoStepLoginPanel lang={lang} />
            {aiConsent ? (
              <button
                type="button"
                onClick={withdrawAiConsent}
                className="min-h-12 w-full py-3.5 text-start text-sm font-semibold text-hg-ink"
              >
                {lang === "ur"
                  ? "اے آئی مددگار کو معلومات بھیجنا بند کریں"
                  : "Stop sharing my information with the AI helper"}
              </button>
            ) : (
              isPremium && (
                <button
                  type="button"
                  onClick={() => {
                    clearAiConsentDecline(userId)
                    navigate("ai-coach")
                  }}
                  className="min-h-12 w-full py-3.5 text-start text-sm font-semibold text-hg-ink"
                >
                  {lang === "ur"
                    ? "اے آئی مددگار کی اجازت پر دوبارہ غور کریں"
                    : "Review the AI helper permission"}
                </button>
              )
            )}
            <button
              onClick={() => setConfirmAction("delete")}
              className="w-full py-3.5 text-left"
            >
              <span className="text-sm font-semibold text-hg-clay">
                {t("deleteAccount", lang)}
              </span>
            </button>
          </Section>

          <Section title={lang === "ur" ? "معلومات" : "Info"}>
            <Row label={t("terms", lang)} onPress={() => navigate("terms")} />
            <Row label={t("about", lang)} onPress={() => navigate("about")} />
          </Section>

          <button
            onClick={onLogout}
            className="mb-4 w-full rounded-full border border-hg-clay bg-hg-clay px-5 py-3.5 font-extrabold text-white shadow-[0_12px_26px_rgba(217,109,32,0.2)]"
          >
            {t("logOut", lang)}
          </button>
          <button
            type="button"
            onClick={async () => {
              try {
                // While the session still works: drop this device's push subscription.
                await disablePushNotifications().catch(() => {})
                await signOutEverywhere()
                onLogout()
              } catch (err) {
                showToast(
                  err instanceof Error ? err.message : "Could not sign out everywhere.",
                  "error",
                )
              }
            }}
            className="mb-4 w-full py-2 text-sm font-bold text-hg-quiet underline"
          >
            {lang === "ur"
              ? "تمام فونز اور براؤزرز سے لاگ آؤٹ کریں"
              : "Log out on all phones and browsers"}
          </button>
        </div>
      </div>

      {confirmAction !== null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-hg-ink/35 px-5">
          <Panel className="w-full max-w-[420px] p-6">
            <PageTitle
              eyebrow={
                confirmAction === "delete"
                  ? lang === "ur" ? "حذف" : "Delete account"
                  : lang === "ur" ? "ڈیٹا" : "Your data"
              }
              title={t(confirmAction === "delete" ? "deleteAccount" : "exportData", lang)}
              subtitle={
                confirmAction === "delete"
                  ? lang === "ur"
                    ? "آپ کا تمام ڈیٹا، باغیچہ، اور لاگز مستقل طور پر حذف ہو جائیں گے۔"
                    : "All your data, garden history, and logs will be permanently deleted."
                  : lang === "ur"
                    ? "آپ کی صحت کی تمام معلومات ایک فائل میں ڈاؤن لوڈ ہوں گی۔ اسے محفوظ جگہ رکھیں۔"
                    : "All your health information will download as one file. Keep it somewhere safe."
              }
            />
            {needsPassword ? (
              <label className="mt-5 block text-sm font-bold text-hg-ink">
                {lang === "ur"
                  ? "تصدیق کے لیے اپنا پاس ورڈ درج کریں"
                  : "Enter your password to confirm"}
                <input
                  type="password"
                  autoComplete="current-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="mt-2 w-full rounded-2xl border-[1.5px] border-hg-line bg-hg-paper px-4 py-3 text-base"
                />
              </label>
            ) : googleConfirmed ? (
              <p className="mt-5 text-sm font-bold text-hg-green">
                {lang === "ur" ? "✓ گوگل سے تصدیق ہو گئی" : "✓ Confirmed with Google"}
              </p>
            ) : (
              <button
                type="button"
                onClick={confirmWithGoogle}
                className="mt-5 w-full rounded-full border border-hg-line bg-white px-4 py-3 font-extrabold text-hg-ink"
              >
                {lang === "ur" ? "گوگل سے تصدیق کریں" : "Confirm with Google"}
              </button>
            )}
            <div className="mt-6 flex gap-3">
              <button
                onClick={closeConfirm}
                disabled={deleting || exporting}
                className="flex-1 rounded-full border border-hg-line bg-hg-cream px-4 py-3 font-extrabold text-hg-ink disabled:opacity-60"
              >
                {t("cancel", lang)}
              </button>
              <button
                onClick={confirmAction === "delete" ? handleDelete : handleExport}
                disabled={deleting || exporting || !confirmReady}
                className={`flex flex-1 items-center justify-center gap-2 rounded-full px-4 py-3 font-extrabold text-white disabled:opacity-70 ${
                  confirmAction === "delete" ? "bg-hg-clay" : "bg-hg-green"
                }`}
              >
                {(deleting || exporting) && <Spinner size={14} color={hg.white} />}
                {confirmAction === "delete"
                  ? lang === "ur" ? "حذف کریں" : "Delete"
                  : lang === "ur" ? "ڈاؤن لوڈ کریں" : "Download"}
              </button>
            </div>
          </Panel>
        </div>
      )}
    </div>
  )
}
