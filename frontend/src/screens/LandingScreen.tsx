import { hg } from "../design/tokens"
import type { NavProps } from "../types"
import { t } from "../types"
import PlantSVG from "../components/PlantSVG"
import {
  BellIcon,
  Panel,
  PageTitle,
  SectionLabel,
} from "../components/Primitives"

export default function LandingScreen({ navigate, lang, setLang }: NavProps) {
  return (
    <div className="min-h-screen pb-16">
      <div className="px-5 pt-4">
        <div className="flex items-center justify-end">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setLang(lang === "en" ? "ur" : "en")}
              className="rounded-full border border-hg-line bg-hg-cream px-3.5 py-1.5 text-[14px] font-extrabold text-hg-ink"
            >
              {lang === "en" ? "اردو" : "English"}
            </button>
            <button
              type="button"
              onClick={() => navigate("login")}
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-hg-line bg-hg-cream text-hg-ink"
              aria-label={t("logIn", lang)}
            >
              <BellIcon className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="mt-8 flex items-start gap-4">
          <div className="flex-1">
            <PageTitle
              eyebrow={lang === "ur" ? "خوش آمدید" : "Welcome"}
              title={t("heroTitle", lang)}
              subtitle={t("heroSub", lang)}
            />
          </div>

          <div className="shrink-0">
            <div
              className="flex h-[124px] w-[124px] items-center justify-center rounded-full border-[8px] border-hg-gold/50 bg-hg-paper"
              style={{ borderTopColor: hg.gold }}
            >
              <PlantSVG plant="succulent" stage={3} size={64} />
            </div>
          </div>
        </div>

        {/* Full-width CTAs: outside the row above so the plant medallion no
            longer caps how wide they can grow. */}
        <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
          <button
            type="button"
            onClick={() => navigate("signup")}
            className="w-full rounded-2xl bg-hg-green px-5 py-3.5 text-[14px] font-extrabold text-white shadow-[0_12px_28px_rgba(108,158,54,0.18)] sm:flex-1"
          >
            {t("signUpCta", lang)}
          </button>
          <button
            type="button"
            onClick={() => navigate("pricing")}
            className="w-full rounded-2xl border border-hg-line bg-hg-cream px-5 py-3.5 text-[14px] font-extrabold text-hg-ink sm:flex-1"
          >
            {t("pricingCta", lang)}
          </button>
        </div>

        <Panel tone="warm" className="mt-7 p-4">
          <SectionLabel>{t("howItWorks", lang)}</SectionLabel>
          <div className="grid gap-3">
            <div className="flex items-center gap-3 rounded-[22px] bg-white/60 p-3.5">
              <div className="text-xl">🍽️</div>
              <div>
                <div className="font-bold text-hg-ink">
                  {t("step1", lang)}
                </div>
                <div className="mt-0.5 text-[14px] text-hg-quiet">
                  {t("step1sub", lang)}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-3 rounded-[22px] bg-white/60 p-3.5">
              <div className="text-xl">💧</div>
              <div>
                <div className="font-bold text-hg-ink">
                  {t("step2", lang)}
                </div>
                <div className="mt-0.5 text-[14px] text-hg-quiet">
                  {t("step2sub", lang)}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-3 rounded-[22px] bg-white/60 p-3.5">
              <div className="text-xl">🌱</div>
              <div>
                <div className="font-bold text-hg-ink">
                  {t("step3", lang)}
                </div>
                <div className="mt-0.5 text-[14px] text-hg-quiet">
                  {t("step3sub", lang)}
                </div>
              </div>
            </div>
          </div>
        </Panel>

        <div className="mt-7 grid gap-3 sm:grid-cols-2">
          <Panel className="p-4">
            <div className="text-[14px] font-extrabold text-hg-clay">
              {t("freePlan", lang)}
            </div>
            <div className="mt-1 text-[22px] font-black text-hg-ink">
              {lang === "ur" ? "مفت" : "Free"}
            </div>
            <p className="mt-2 text-[14px] leading-[1.55] text-hg-quiet">
              {lang === "ur"
                ? "کھانا، پانی، ورزش، وزن، اور باغیچہ۔"
                : "Logging, garden growth, weight tracking, and bilingual support."}
            </p>
            <button
              type="button"
              onClick={() => navigate("signup")}
              className="mt-4 w-full rounded-full bg-hg-green px-4 py-2.5 text-[14px] font-extrabold text-white"
            >
              {t("signUpCta", lang)}
            </button>
          </Panel>

          <Panel className="p-4">
            <div className="text-[14px] font-extrabold text-hg-gold-ink">
              {t("premiumPlan", lang)}
            </div>
            <div className="mt-1 text-[22px] font-black text-hg-ink">
              PKR 299
            </div>
            <p className="mt-2 text-[14px] leading-[1.55] text-hg-quiet">
              {lang === "ur"
                ? "ذاتی کوچ، آپ کے لیے بنا ہفتہ وار منصوبہ، اور گہری بصیرتیں۔"
                : "A personal coach, a weekly plan made for you, and deeper insights."}
            </p>
            <button
              type="button"
              onClick={() => navigate("pricing")}
              className="mt-4 w-full rounded-full border border-hg-line bg-hg-cream px-4 py-2.5 text-[14px] font-extrabold text-hg-ink"
            >
              {t("upgrade", lang)}
            </button>
          </Panel>
        </div>

        <Panel className="mt-7 p-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="font-heading text-[22px] font-semibold tracking-[-0.04em] text-hg-ink">
                {lang === "ur"
                  ? "آہستہ، نرم، مستقل"
                  : "Slow, steady, supportive"}
              </h2>
              <p className="mt-2 text-[14px] leading-[1.55] text-hg-quiet">
                {lang === "ur"
                  ? "یہ جگہ آپ کو شرمندہ کرنے کے لیے نہیں، بلکہ سہارا دینے کے لیے بنائی گئی ہے۔"
                  : "Built to support you, not shame you."}
              </p>
            </div>
            <div className="text-4xl">🌿</div>
          </div>
        </Panel>

        <footer className="mt-7 border-t border-hg-line-soft py-7 text-center">
          <div className="flex justify-center gap-5">
            {([
              ["privacy", t("privacy", lang)],
              ["terms", t("terms", lang)],
              ["about", t("about", lang)],
            ] as const).map(([screen, label]) => (
              <button
                key={screen}
                type="button"
                onClick={() => navigate(screen)}
                className="text-sm font-bold text-hg-quiet"
              >
                {label}
              </button>
            ))}
          </div>
          <p className="mt-4 text-sm font-semibold leading-6 text-hg-quiet">
            {t("legalNote", lang)}
          </p>
        </footer>
      </div>
    </div>
  )
}
