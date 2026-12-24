import { hg } from "../design/tokens"
import { useEffect, useState } from "react"
import type { NavProps } from "../types"
import { t } from "../types"
import {
  submitPaymentIntent,
  getActiveSubscription,
  getMyEntitlement,
  getLatestPaymentIntent,
  createJazzCashCheckout,
  submitJazzCashCheckout,
} from "../lib/api/payments"
import { useToast } from "../hooks/useToast"
import { env } from "../lib/env"
import { Turnstile } from "../components/Turnstile"
import { Spinner, Skeleton } from "../components/Loading"
import {
  ChevronLeftIcon,
  Panel,
  PageTitle,
  SectionLabel,
} from "../components/Primitives"

interface Props extends NavProps {
  onUpgrade: () => void
  userId: string
}

type PayStep = "compare" | "pay" | "verify" | "confirm"

/**
 * The owner's real wallet numbers, set at build time. There are no defaults:
 * a placeholder number would send real customers' money to a stranger. A
 * method with no valid number is simply not offered.
 */
const PAYMENT_NUMBERS: Record<"jazzcash" | "easypaisa", string> = {
  jazzcash: (import.meta.env.VITE_MANUAL_PAY_JAZZCASH ?? "").trim(),
  easypaisa: (import.meta.env.VITE_MANUAL_PAY_EASYPAISA ?? "").trim(),
}
export const MANUAL_METHODS = (["jazzcash", "easypaisa"] as const).filter((m) =>
  /^03\d{9}$/.test(PAYMENT_NUMBERS[m]),
)

export default function PremiumScreen({
  navigate,
  lang,
  isPremium,
  onUpgrade,
  userId,
}: Props) {
  const { showToast } = useToast()
  const [step, setStep] = useState<PayStep>("compare")
  const [method, setMethod] = useState<"jazzcash" | "easypaisa">(
    MANUAL_METHODS[0] ?? "jazzcash",
  )
  const [txRef, setTxRef] = useState("")
  const [turnstileToken, setTurnstileToken] = useState("")
  const [submitting, setSubmitting] = useState(false)
  const [pendingReview, setPendingReview] = useState(false)
  const [checkingExisting, setCheckingExisting] = useState(true)
  const [subscriptionUntil, setSubscriptionUntil] = useState<string | null>(
    null,
  )
  const [redirectingToJazzCash, setRedirectingToJazzCash] = useState(false)

  useEffect(() => {
    if (!userId) return
    Promise.all([
      getLatestPaymentIntent(userId),
      isPremium ? getActiveSubscription(userId) : Promise.resolve(null),
    ])
      .then(([intent, subscription]) => {
        setPendingReview(intent?.status === "pending_review")
        setSubscriptionUntil(subscription?.current_period_end ?? null)
      })
      .catch(() => {
        // Non-critical -- the form still works without knowing prior state.
      })
      .finally(() => setCheckingExisting(false))
  }, [userId, isPremium])

  // Handles the browser's return from JazzCash's hosted checkout --
  // `payments-jazzcash-webhook` (ADR-0028) redirects here with
  // `?payment=success|failed` once it has verified JazzCash's own callback.
  // Runs once on mount only: re-running on every render would re-show the
  // toast and re-call onUpgrade after the query string is cleared below.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const payment = params.get("payment")
    if (payment === "success") {
      // The URL alone proves nothing: confirm with the server first.
      getMyEntitlement()
        .then(({ isPremium: active }) => {
          if (active) {
            showToast(
              lang === "ur"
                ? "ادائیگی کامیاب — پریمیم فعال ہو گیا۔"
                : "Payment successful — premium is now active.",
              "success",
            )
            onUpgrade()
          } else {
            showToast(
              lang === "ur"
                ? "ادائیگی موصول ہو رہی ہے۔ چند منٹ میں پریمیم فعال ہو جائے گا۔"
                : "We are confirming your payment. Premium will switch on within a few minutes.",
              "info",
            )
          }
        })
        .catch(() => {
          showToast(
            lang === "ur"
              ? "ادائیگی کی تصدیق نہیں ہو سکی۔ کچھ دیر بعد صفحہ دوبارہ کھولیں۔"
              : "We could not confirm your payment yet. Please reopen this page in a few minutes.",
            "info",
          )
        })
    } else if (payment === "pending") {
      showToast(
        lang === "ur"
          ? "آپ کی ادائیگی ابھی زیرِ کارروائی ہے۔ مکمل ہوتے ہی پریمیم فعال ہو جائے گا۔"
          : "Your payment is still being processed. Premium switches on as soon as it completes.",
        "info",
      )
    } else if (payment === "failed") {
      showToast(
        lang === "ur"
          ? "ادائیگی مکمل نہیں ہو سکی۔ دوبارہ کوشش کریں یا دستی ادائیگی آزمائیں۔"
          : "Payment could not be completed. Please try again, or use manual payment below.",
        "error",
      )
    }
    if (payment) {
      window.history.replaceState({}, "", window.location.pathname)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- fire once per mount, see comment above
  }, [])

  const payWithJazzCash = async () => {
    setRedirectingToJazzCash(true)
    try {
      const checkout = await createJazzCashCheckout()
      submitJazzCashCheckout(checkout)
      // The tab navigates away here (real form POST to JazzCash's hosted
      // checkout page) -- nothing below this line runs on success.
    } catch (err) {
      setRedirectingToJazzCash(false)
      showToast(
        err instanceof Error ? err.message : "Could not start checkout.",
        "error",
      )
    }
  }

  const submit = async () => {
    if (!txRef.trim() || !turnstileToken) return
    setSubmitting(true)
    try {
      await submitPaymentIntent(
        `${method}_manual`,
        txRef.trim(),
        turnstileToken,
      )
      setStep("confirm")
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Could not submit your payment.",
        "error",
      )
    } finally {
      setSubmitting(false)
    }
  }

  const fieldStyle = {
    width: "100%",
    padding: "12px 14px",
    borderRadius: 16,
    border: "1.5px solid var(--color-hg-line)",
    background: hg.paper,
    color: hg.ink,
    fontSize: 15,
    fontFamily: "'Nunito', sans-serif",
  }

  if (isPremium) {
    return (
      <div className="min-h-screen px-5 pb-24 pt-5">
        <div className="mx-auto max-w-[460px]">
          <button
            onClick={() => navigate("profile")}
            className="mb-4 inline-flex items-center gap-2 text-sm font-bold text-hg-quiet"
          >
            <ChevronLeftIcon className="h-4 w-4" /> {t("back", lang)}
          </button>
          <PageTitle
            eyebrow={lang === "ur" ? "سبسکرپشن" : "Subscription"}
            title={t("subscriptionStatus", lang)}
            subtitle={
              lang === "ur"
                ? "آپ کا پریمیم اکاؤنٹ فعال ہے۔"
                : "Your premium account is active."
            }
          />
          <Panel className="mt-6 p-5">
            <SectionLabel>{t("premiumPlan", lang)}</SectionLabel>
            <div className="text-[22px] font-black text-hg-green">
              {t("approved", lang)}
            </div>
            {checkingExisting ? (
              <Skeleton className="mt-2" height={20} />
            ) : (
              <p className="mt-2 text-sm leading-7 text-hg-quiet">
                {subscriptionUntil
                  ? lang === "ur"
                    ? `فعال سبسکرپشن — ${subscriptionUntil} تک`
                    : `Active subscription — until ${subscriptionUntil}`
                  : lang === "ur"
                    ? "فعال سبسکرپشن"
                    : "Active subscription"}
              </p>
            )}
          </Panel>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen px-5 pb-24 pt-5">
      <div className="mx-auto max-w-[460px]">
        <button
          onClick={() => navigate("profile")}
          className="mb-4 inline-flex items-center gap-2 text-sm font-bold text-hg-quiet"
        >
          <ChevronLeftIcon className="h-4 w-4" /> {t("back", lang)}
        </button>
        <PageTitle
          eyebrow={lang === "ur" ? "پریمیم" : "Premium"}
          title={t("upgrade", lang)}
          subtitle={
            lang === "ur"
              ? "سادہ، دستی ادائیگی، اور واضح جائزہ۔"
              : "Simple manual payment with a clear review flow."
          }
        />

        {step !== "compare" && (
          <div className="mt-6 flex gap-2">
            {(["pay", "verify", "confirm"] as PayStep[]).map((s, i) => (
              <div key={s} className="flex flex-1 items-center gap-2">
                <div
                  className="grid h-7 w-7 place-items-center rounded-full text-sm font-extrabold"
                  style={{
                    background:
                      step === s ||
                      (["confirm", "verify"].includes(step) &&
                        i < ["pay", "verify", "confirm"].indexOf(step))
                        ? hg.green
                        : hg.lineSoft,
                    color:
                      step === s ||
                      i < ["pay", "verify", "confirm"].indexOf(step)
                        ? hg.white
                        : hg.quiet,
                  }}
                >
                  {i + 1}
                </div>
                {i < 2 && <div className="h-px flex-1 bg-hg-line-soft" />}
              </div>
            ))}
          </div>
        )}

        {step === "compare" && (
          <>
            <div className="mt-6 grid gap-4">
              <Panel className="p-5">
                <SectionLabel>{t("freePlan", lang)}</SectionLabel>
                <ul className="space-y-2 text-sm leading-7 text-hg-ink-soft">
                  {[
                    lang === "ur" ? "کھانا لاگ" : "Food log",
                    lang === "ur" ? "باغیچہ" : "Garden",
                    lang === "ur" ? "پانی" : "Water",
                    lang === "ur" ? "وزن" : "Weight",
                  ].map((f) => (
                    <li key={f} className="flex gap-2">
                      <span className="text-hg-green">✓</span>
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>
              </Panel>

              <Panel className="p-5 bg-hg-ink border-hg-ink">
                <SectionLabel>{t("premiumPlan", lang)}</SectionLabel>
                <div className="text-[24px] font-black text-hg-gold">
                  PKR 299{" "}
                  <span className="text-[14px] font-bold text-hg-quiet">
                    {t("perMonth", lang)}
                  </span>
                </div>
                <ul className="mt-4 space-y-2 text-sm leading-7 text-hg-linen">
                  {[
                    lang === "ur" ? "کوچ سے بات چیت" : "Coach chat",
                    lang === "ur" ? "ہفتہ وار منصوبہ" : "Weekly plan",
                    lang === "ur" ? "اعلیٰ بصیرتیں" : "Advanced insights",
                  ].map((f) => (
                    <li key={f} className="flex gap-2">
                      <span className="text-hg-gold">✦</span>
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>
              </Panel>
            </div>
            <button
              onClick={payWithJazzCash}
              disabled={redirectingToJazzCash}
              className="mt-6 flex w-full items-center justify-center gap-2 rounded-full bg-hg-green px-5 py-3.5 font-extrabold text-white disabled:opacity-70"
            >
              {redirectingToJazzCash && <Spinner size={16} color={hg.white} />}
              {lang === "ur"
                ? "جیز کیش سے فوری ادائیگی"
                : "Pay instantly with JazzCash"}
            </button>
            {MANUAL_METHODS.length > 0 && (
              <button
                onClick={() => setStep("pay")}
                className="mt-3 w-full rounded-full border border-hg-line bg-transparent px-5 py-3 text-sm font-bold text-hg-quiet"
              >
                {lang === "ur"
                  ? "دستی ادائیگی (24-48 گھنٹے جائزہ)"
                  : "Pay manually instead (24–48h review)"}
              </button>
            )}
          </>
        )}

        {step === "pay" && (
          <Panel className="mt-6 p-5">
            <SectionLabel>
              {lang === "ur" ? "ادائیگی کا طریقہ" : "Payment method"}
            </SectionLabel>
            <div className="mt-3 flex gap-3">
              {MANUAL_METHODS.map((m) => (
                <button
                  key={m}
                  onClick={() => setMethod(m)}
                  className="flex-1 rounded-[18px] border px-4 py-3 font-extrabold"
                  style={{
                    background: method === m ? hg.green : hg.cream,
                    borderColor: method === m ? hg.green : hg.line,
                    color: method === m ? hg.white : hg.ink,
                  }}
                >
                  {t(m, lang)}
                </button>
              ))}
            </div>

            <div className="mt-4 rounded-[22px] bg-hg-sand p-4">
              <div className="text-[14px] font-black text-hg-ink">
                {PAYMENT_NUMBERS[method]}
              </div>
              <div className="mt-1 text-[22px] font-black text-hg-clay">
                PKR 299
              </div>
              <p className="mt-2 text-sm leading-7 text-hg-quiet">
                {t("paymentNote", lang)}
              </p>
            </div>

            <button
              onClick={() => setStep("verify")}
              className="mt-4 w-full rounded-full bg-hg-green px-5 py-3.5 font-extrabold text-white"
            >
              {lang === "ur" ? "ادائیگی کر دی ہے" : "I've paid"}
            </button>
          </Panel>
        )}

        {step === "verify" && (
          <Panel className="mt-6 p-5">
            <SectionLabel>
              {lang === "ur" ? "تصدیق" : "Verification"}
            </SectionLabel>
            {checkingExisting ? (
              <Skeleton height={60} />
            ) : pendingReview ? (
              <div className="rounded-[22px] bg-hg-sand p-4 text-sm leading-7 text-hg-quiet">
                {lang === "ur"
                  ? "آپ کی ایک درخواست پہلے سے زیر جائزہ ہے۔ براہ کرم فیصلے کا انتظار کریں۔"
                  : "You already have a submission pending review. Please wait before submitting another."}
              </div>
            ) : (
              <div className="space-y-4">
                <div>
                  <label
                    htmlFor="premium-tx-ref"
                    className="mb-1.5 block text-sm font-bold text-hg-ink-soft"
                  >
                    {t("txRef", lang)}
                  </label>
                  <input
                    id="premium-tx-ref"
                    type="text"
                    value={txRef}
                    onChange={(e) => setTxRef(e.target.value)}
                    style={fieldStyle}
                    placeholder="e.g. TXN12345678"
                  />
                </div>
                {env.turnstileSiteKey ? (
                  <Turnstile
                    siteKey={env.turnstileSiteKey}
                    onToken={setTurnstileToken}
                  />
                ) : (
                  <p className="rounded-2xl border border-hg-line bg-hg-cream p-3 text-sm leading-6 text-hg-quiet">
                    {lang === "ur"
                      ? "ادائیگی کی تصدیق فی الحال ترتیب نہیں دی گئی۔"
                      : "Payment verification isn't configured yet — see README for setup."}
                  </p>
                )}
                <button
                  onClick={submit}
                  disabled={!txRef.trim() || !turnstileToken || submitting}
                  className="flex w-full items-center justify-center gap-2 rounded-full px-5 py-3.5 font-extrabold text-white disabled:bg-hg-green-light"
                  style={{
                    background:
                      !txRef.trim() || !turnstileToken || submitting
                        ? undefined
                        : hg.green,
                  }}
                >
                  {submitting && <Spinner size={16} color={hg.white} />}
                  {t("submit", lang)}
                </button>
              </div>
            )}
          </Panel>
        )}

        {step === "confirm" && (
          <Panel className="mt-6 p-6 text-center">
            <div className="text-5xl">🌿</div>
            <PageTitle
              eyebrow={lang === "ur" ? "جمع ہو گیا" : "Submitted"}
              title={lang === "ur" ? "شکریہ!" : "Submitted!"}
              subtitle={
                lang === "ur"
                  ? "آپ کی ادائیگی 24-48 گھنٹوں میں چیک کی جائے گی۔"
                  : "Your payment will be reviewed within 24–48 hours."
              }
              align="center"
            />
            <button
              onClick={() => {
                onUpgrade()
                navigate("home")
              }}
              className="mt-6 rounded-full bg-hg-green px-7 py-3.5 font-extrabold text-white"
            >
              {lang === "ur" ? "گھر واپس" : "Back to home"}
            </button>
          </Panel>
        )}
      </div>
    </div>
  )
}
