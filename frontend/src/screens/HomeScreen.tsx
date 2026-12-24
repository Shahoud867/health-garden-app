import { hg } from "../design/tokens"
import { useState } from "react"
import { useToast } from "../hooks/useToast"
import { logOneGlass } from "../lib/waterGlass"
import { track } from "../lib/analytics"
import OneQuestionCard from "../components/OneQuestionCard"
import { explainSteps, missingText, noticeText } from "../lib/targets"
import type { NavProps, AppState } from "../types"
import { CYCLE_LENGTH } from "../types"
import PlantImage from "../components/PlantImage"
import PushPromptBanner from "../components/PushPromptBanner"
import StreakCard from "../components/StreakCard"
import { usePushPrompt } from "../hooks/usePushPrompt"
import {
  ActionTile,
  FlameIcon,
  MiniIconBadge,
  Panel,
  SectionLabel,
  StatTile,
  WaterIcon,
  ActivityIcon,
  LeafIcon,
} from "../components/Primitives"

interface Props extends NavProps {
  state: AppState
  setState: (p: Partial<AppState>) => void
  userId: string
  refetch?: () => Promise<void>
}

const GARDEN_META = [
  {
    type: "cactus" as const,
    labelEn: "Sugar-free",
    labelUr: "شوگر فری",
    color: hg.clay,
  },
  {
    type: "sunflower" as const,
    labelEn: "Movement",
    labelUr: "حرکت",
    color: hg.green,
  },
  {
    type: "bellflower" as const,
    labelEn: "Hydration",
    labelUr: "پانی",
    color: hg.water,
  },
  {
    type: "bamboo" as const,
    labelEn: "Protein",
    labelUr: "پروٹین",
    color: hg.goldInk,
  },
  {
    type: "succulent" as const,
    labelEn: "Consistency",
    labelUr: "تسلسل",
    color: hg.olive,
  },
] as const

/** "/ 1650 cal": the number part stays left-to-right inside Urdu text, so
 * it never shows reversed as "1650 /". */
function OfTarget({ n, unit }: { n: number; unit: string }) {
  return (
    <>
      <bdi dir="ltr">/ {n}</bdi> {unit}
    </>
  )
}

export default function HomeScreen({ navigate, lang, state, setState, userId, refetch }: Props) {
  const { user, today, garden } = state
  const { showToast } = useToast()
  const [addingGlass, setAddingGlass] = useState(false)
  // Water in one tap from Home (master prompt speed target), offline-safe.
  const addGlass = async () => {
    if (addingGlass || !userId) return
    setAddingGlass(true)
    try {
      const result = await logOneGlass(userId)
      if (result === "saved") {
        track("log_created", { type: "water" })
        showToast(lang === "ur" ? "ایک گلاس درج ہو گیا" : "1 glass added", "success")
        await refetch?.()
      } else {
        setState({
          today: { ...today, waterGlasses: today.waterGlasses + 1 },
          syncStatus: "pending",
        })
        showToast(
          lang === "ur" ? "گلاس اس فون پر محفوظ ہے، کنکشن آنے پر بھیج دیں گے" : "Saved on this phone, will send when online",
          "success",
        )
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not log that glass.", "error")
    } finally {
      setAddingGlass(false)
    }
  }
  const firstName =
    user.name?.trim().split(/\s+/)[0] || (lang === "ur" ? "دوست" : "there")
  const habitsMet = garden.filter((plant) => plant.metToday).length
  // Personalized from body weight at onboarding -- see WaterScreen's
  // identical comment for the formula. No longer the same flat number
  // every user saw regardless of who they are.
  const waterGoal = user.waterTarget
  const activeGoal = 30
  const [showWhyTargets, setShowWhyTargets] = useState(false)
  const hasLoggedToday =
    today.caloriesLogged > 0 ||
    today.waterGlasses > 0 ||
    today.workoutMinutes > 0 ||
    today.weightLog !== null
  const pushPrompt = usePushPrompt(hasLoggedToday, userId, lang)

  return (
    <div className="min-h-screen pb-24 pt-3">
      <div className="px-4">
        <div className="flex items-start gap-3">
          <div className="flex-1">
            <p className="text-[0.92rem] font-extrabold text-hg-clay">
              {lang === "ur" ? `ہیلو ${firstName}!` : `Hey ${firstName}!`} 👋
            </p>
            <h1 className="mt-1.5 max-w-[8.5ch] text-[clamp(1.35rem,3.3vw,1.9rem)] font-semibold leading-[1] tracking-[-0.06em] text-hg-ink">
              {lang === "ur"
                ? "ہر اچھا قدم\nآپ کو بڑھاتا ہے۔"
                : "Every good choice\ngrows you."}
            </h1>
            <p className="mt-2.5 max-w-[28ch] text-[14px] leading-[1.45] text-hg-quiet">
              {lang === "ur"
                ? "خوراک، پانی، اور حرکت کو آسانی سے ٹریک کریں۔"
                : "Track food, water, movement, and habits with ease."}
            </p>
          </div>

          <StreakCard
            lang={lang}
            refreshKey={`${today.caloriesLogged}|${today.waterGlasses}|${today.workoutMinutes}|${today.weightLog ?? ""}`}
          />
        </div>

        {pushPrompt.visible && (
          <div className="mt-3">
            <PushPromptBanner
              lang={lang}
              enabling={pushPrompt.enabling}
              onEnable={pushPrompt.enable}
              onDismiss={pushPrompt.dismiss}
            />
          </div>
        )}

        <div className="mt-3 grid grid-cols-4 gap-1.5">
          <StatTile
            title={lang === "ur" ? "کیلوریز" : "Calories"}
            value={today.caloriesLogged}
            subtext={user.calorieTarget != null ? <OfTarget n={user.calorieTarget} unit={lang === "ur" ? "کیلوری" : "cal"} /> : lang === "ur" ? "ہدف ابھی نہیں" : "/ not set yet"}
            color={hg.clay}
            icon={<FlameIcon className="h-5 w-5" />}
          />
          <StatTile
            title={lang === "ur" ? "پانی" : "Water"}
            value={today.waterGlasses}
            subtext={<OfTarget n={waterGoal} unit={lang === "ur" ? "گلاس" : "glasses"} />}
            color={hg.water}
            icon={<WaterIcon className="h-5 w-5" />}
          />
          <StatTile
            title={lang === "ur" ? "سرگرمی" : "Activity"}
            value={today.workoutMinutes}
            subtext={<OfTarget n={activeGoal} unit={lang === "ur" ? "منٹ" : "min"} />}
            color={hg.green}
            icon={<ActivityIcon className="h-5 w-5" />}
          />
          <StatTile
            title={lang === "ur" ? "عادتیں" : "Habits"}
            value={habitsMet}
            subtext={<OfTarget n={5} unit={lang === "ur" ? "عادتیں" : "habits"} />}
            color={hg.goldInk}
            icon={<LeafIcon className="h-5 w-5" />}
          />
        </div>

        <div className="mt-2 flex items-center justify-between gap-3">
          <button
            onClick={() => setShowWhyTargets((v) => !v)}
            className="min-h-12 text-[14px] font-bold text-hg-quiet underline decoration-dotted underline-offset-2"
          >
            {lang === "ur" ? "یہ اہداف کیوں؟" : "Why these numbers?"}
          </button>
          <button
            onClick={() => void addGlass()}
            disabled={addingGlass}
            className="min-h-12 shrink-0 rounded-full bg-hg-water px-5 text-[14px] font-extrabold text-white disabled:opacity-70"
          >
            {lang === "ur" ? "+ ایک گلاس پانی" : "+ 1 glass of water"}
          </button>
        </div>
        {showWhyTargets && (
          <div className="mt-1.5 text-[14px] leading-[1.55] text-hg-quiet">
            {user.targets?.status === "ok" ? (
              <ol className="list-decimal space-y-0.5 ps-4">
                {explainSteps(user.targets, lang).map((line) => (
                  <li key={line}>{line}</li>
                ))}
                {(user.targets.notices ?? []).map((n) => {
                  const text = noticeText(n, lang)
                  return text ? <li key={n}>{text}</li> : null
                })}
              </ol>
            ) : (
              <p>
                {(user.targets && missingText(user.targets, lang)) ??
                  (lang === "ur"
                    ? "اپنا قد، وزن اور سرگرمی پروفائل میں درج کریں تو ہم آپ کے اہداف بنا دیں گے۔"
                    : "Add your height, weight and activity in your profile and we will work out your targets.")}
              </p>
            )}
            <p className="mt-1">
              {lang === "ur"
                ? "یہ معیاری فارمولوں سے تخمینے ہیں، طبی نسخہ نہیں۔"
                : "Estimates from standard formulas, not a medical prescription."}
            </p>
          </div>
        )}

        <OneQuestionCard lang={lang} />

        <div className="mt-4 flex items-center justify-between border-t border-hg-line-soft pt-3.5">
          <div>
            <h2 className="font-heading text-[18px] font-semibold tracking-[-0.04em] text-hg-ink">
              {lang === "ur" ? "آج ایک نظر میں" : "Today at a glance"}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => navigate("weight")}
            className="text-[14px] font-extrabold text-hg-clay"
          >
            {lang === "ur" ? "سب دیکھیں" : "See all"} {lang === "ur" ? "←" : "→"}
          </button>
        </div>

        <Panel className="mt-3 p-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-heading text-[22px] font-semibold tracking-[-0.04em] text-hg-ink">
                {lang === "ur" ? "آپ کا باغ" : "Your Garden"}
              </h2>
              <p className="mt-1 text-[14px] text-hg-quiet">
                {lang === "ur"
                  ? "ہر پودا ایک عادت کی نمائندگی کرتا ہے۔"
                  : "Each plant reflects a habit you are growing."}
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate("garden")}
              className="text-[14px] font-extrabold text-hg-green"
            >
              {lang === "ur" ? "باغ دیکھیں" : "View garden"} {lang === "ur" ? "←" : "→"}
            </button>
          </div>

          <div className="mt-4 grid grid-cols-3 gap-x-1.5 gap-y-4 rounded-[24px] bg-hg-cream px-3 py-3 min-[430px]:grid-cols-5">
            {GARDEN_META.map((meta) => {
              const plant = garden.find((p) => p.type === meta.type)!
              const stage = Math.min(
                CYCLE_LENGTH,
                plant.cycleDays,
              ) as 0 | 1 | 2 | 3
              return (
                <div
                  key={meta.type}
                  className="flex flex-col items-center text-center"
                >
                  {/* Fixed-height box so the five plants share one ground line
                      despite the artwork varying in height. */}
                  <div className="flex h-11 items-end justify-center">
                    <PlantImage
                      plant={meta.type}
                      stage={stage}
                      dormant={!plant.metToday}
                      size={44}
                    />
                  </div>
                  <div className="mt-1.5 text-[14px] font-bold leading-tight text-hg-ink [overflow-wrap:anywhere]">
                    {lang === "ur" ? meta.labelUr : meta.labelEn}
                  </div>
                  <div
                    className="mt-0.5 text-[14px] font-extrabold"
                    style={{ color: meta.color }}
                  >
                    {plant.cycleDays}/{CYCLE_LENGTH}
                  </div>
                </div>
              )
            })}
          </div>
        </Panel>

        <div className="mt-6">
          <h2 className="font-heading text-[22px] font-semibold tracking-[-0.04em] text-hg-ink">
            {lang === "ur"
              ? "آپ کیا کرنا چاہیں گے؟"
              : "What would you like to do?"}
          </h2>

          <div className="mt-3.5 grid gap-2.5 sm:grid-cols-2">
            <ActionTile
              title={lang === "ur" ? "کھانا درج کریں" : "Log a Meal"}
              subtitle={
                lang === "ur" ? "اپنی خوراک ٹریک کریں" : "Track your nutrition"
              }
              onClick={() => navigate("food")}
              color={hg.clay}
              icon={<span className="text-xl">🍽️</span>}
            />
            <ActionTile
              title={lang === "ur" ? "پانی درج کریں" : "Log Water"}
              subtitle={lang === "ur" ? "ہائیڈریٹ رہیں" : "Stay hydrated"}
              onClick={() => navigate("water")}
              color={hg.water}
              icon={<span className="text-xl">💧</span>}
            />
            <ActionTile
              title={lang === "ur" ? "ورزش درج کریں" : "Log a Workout"}
              subtitle={
                lang === "ur" ? "اپنے جسم کو حرکت دیں" : "Move your body"
              }
              onClick={() => navigate("workout")}
              color={hg.green}
              icon={<span className="text-xl">🏃</span>}
            />
            <ActionTile
              title={lang === "ur" ? "وزن ٹریک کریں" : "Track Weight"}
              subtitle={
                lang === "ur" ? "ہفتہ وار رجحان دیکھیں" : "See your trend"
              }
              onClick={() => navigate("weight")}
              color={hg.goldInk}
              icon={<span className="text-xl">⚖️</span>}
            />
          </div>
        </div>

        <Panel
          tone="warm"
          className="mt-6 flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-center gap-4">
            <MiniIconBadge color={hg.goldInk}>
              <span className="text-xl">🏆</span>
            </MiniIconBadge>
            <div>
              <p className="text-[16px] font-extrabold text-hg-ink">
                {lang === "ur" ? "آج کی عادتیں" : "Today's habits"}
              </p>
              <p className="mt-1 text-[14px] leading-[1.55] text-hg-ink-soft">
                {habitsMet === 0
                  ? lang === "ur"
                    ? "ہر چھوٹا اندراج آپ کے باغ کو بڑھاتا ہے۔"
                    : "Every small log helps your garden grow."
                  : lang === "ur"
                    ? `آج 5 میں سے ${habitsMet} عادتیں پوری ہوئیں۔`
                    : `${habitsMet} of 5 habits met today.`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => navigate("garden-history")}
            className="rounded-full bg-hg-gold px-5 py-2.5 text-[14px] font-extrabold text-hg-ink shadow-[0_10px_22px_rgba(240,185,62,0.2)]"
          >
            {lang === "ur" ? "پیش رفت دیکھیں" : "View Progress"} {lang === "ur" ? "←" : "→"}
          </button>
        </Panel>

        {state.user.conditions.includes("diabetes") && (
          <Panel className="mt-6 p-4">
            <SectionLabel>
              {lang === "ur" ? "ذیابیطس کا نرم اشارہ" : "Diabetes tip"}
            </SectionLabel>
            <p className="text-[14px] leading-[1.55] text-hg-ink-soft">
              {lang === "ur"
                ? "کھانے کے بعد تھوڑی چہل قدمی بلڈ شوگر کو متوازن رکھنے میں مدد دے سکتی ہے۔"
                : "A short walk after meals can help keep blood sugar balanced."}
            </p>
          </Panel>
        )}
      </div>
    </div>
  )
}
