import { hg } from "../design/tokens"
import { useEffect, useRef, useState } from "react"
import type { NavProps, AppState } from "../types"
import { t } from "../types"
import { planRequest, sendCoachMessage, undoCoachChange } from "../lib/api/ai"
import {
  addFoodLog,
  addWaterGlass,
  addWorkoutLog,
  stampLog,
  upsertWeightLog,
} from "../lib/api/logs"
import { enqueueWrite, isOfflineLikeError } from "../lib/offlineQueue"
import { todayLocalDate } from "../lib/date"
import {
  COACH_HISTORY_LIMIT,
  mealSlotForHour,
  type CoachOffer,
  type CoachResponse,
} from "../lib/coachTypes"
import { useToast } from "../hooks/useToast"
import {
  ChevronLeftIcon,
  Panel,
  PageTitle,
  SectionLabel,
} from "../components/Primitives"
import PlantImage from "../components/PlantImage"
import CoachCard from "../components/CoachCard"
import EmergencyHelp from "../components/EmergencyHelp"
import { QUICK_ACTIONS, type QuickActionId } from "./aiCoachReplies"

interface Props extends NavProps {
  state: AppState
  setState: (p: Partial<AppState>) => void
  userId?: string
  refetch?: () => Promise<void>
}

type Message = AppState["aiChat"]["messages"][number]

/** Example messages: each one shows a different thing the coach can do. */
const EXAMPLES: { en: string, ur: string }[] = [
  { en: "I don't eat onions", ur: "میں پیاز نہیں کھاتا" },
  {
    en: "I ate 2 roti and a katori of daal",
    ur: "میں نے 2 روٹی اور ایک کٹوری دال کھائی",
  },
  { en: "kamar mein dard hai", ur: "کمر میں درد ہے" },
  { en: "drank 2 glasses of water", ur: "میں نے 2 گلاس پانی پیا" },
]

const TEXT = {
  title: { en: "Your garden coach", ur: "آپ کا باغبان" },
  subtitle: {
    en: "Tell me in English, Urdu or Roman Urdu. I save what you don't eat, allergies and pains, change your goal or budget, and log food, water, workouts and weight.",
    ur: "انگریزی، اردو یا رومن اردو میں بتائیں۔ میں وہ کھانے جو آپ نہیں کھاتے، الرجی اور درد محفوظ کرتا ہوں، مقصد یا بجٹ بدلتا ہوں، اور کھانا، پانی، ورزش اور وزن لکھتا ہوں۔",
  },
  clear: { en: "Clear", ur: "صاف کریں" },
  messages: { en: "Messages", ur: "پیغامات" },
  empty: {
    en: "Try one of these, or write your own:",
    ur: "ان میں سے ایک آزمائیں، یا اپنا پیغام لکھیں:",
  },
  placeholder: { en: "Write a message…", ur: "پیغام لکھیں…" },
  send: { en: "Send", ur: "بھیجیں" },
  message: { en: "Message", ur: "پیغام" },
  saved: { en: "Saved.", ur: "محفوظ ہو گیا۔" },
  savedOffline: {
    en: "Saved on this phone. It will sync when you are online.",
    ur: "اس فون پر محفوظ ہو گیا۔ انٹرنیٹ آنے پر سنک ہو جائے گا۔",
  },
  planUpdated: { en: "Plan updated.", ur: "پلان اپڈیٹ ہو گیا۔" },
  signIn: { en: "Please sign in again.", ur: "دوبارہ سائن ان کریں۔" },
  error: { en: "Something went wrong.", ur: "کچھ غلط ہو گیا۔" },
} as const

const errorText = (err: unknown, lang: "en" | "ur") =>
  err instanceof Error ? err.message : TEXT.error[lang]

export default function AICoachScreen({
  navigate,
  lang,
  isPremium,
  state,
  setState,
  userId,
  refetch,
}: Props) {
  const { showToast } = useToast()
  const [input, setInput] = useState("")
  const [loading, setLoading] = useState(false)
  const [busyIndex, setBusyIndex] = useState<number | null>(null)
  const [emergency, setEmergency] = useState<"medical" | "mental" | null>(null)
  const listRef = useRef<HTMLDivElement>(null)
  // The latest messages, so async handlers never write back a stale list.
  const messagesRef = useRef<Message[]>(state.aiChat.messages)
  messagesRef.current = state.aiChat.messages

  const { aiChat } = state

  // Scroll the message list itself, not via scrollIntoView -- that walks up to
  // the nearest scrollable ancestor (the page) and drags the whole screen
  // down, cutting off the header the moment the chat opens.
  useEffect(() => {
    const el = listRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [aiChat.messages])

  const nowLabel = () =>
    new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })

  const setMessages = (messages: Message[], usedDelta = 0) => {
    messagesRef.current = messages.slice(-COACH_HISTORY_LIMIT)
    setState({
      aiChat: {
        ...state.aiChat,
        messages: messagesRef.current,
        usedToday: state.aiChat.usedToday + usedDelta,
      },
    })
  }

  const addReply = (res: CoachResponse) => {
    setMessages(
      [
        ...messagesRef.current,
        { role: "ai", text: res.reply, time: nowLabel(), card: res },
      ],
      res.ai_used ? 1 : 0,
    )
    if (res.emergency) setEmergency(res.safety === "self_harm" ? "mental" : "medical")
  }

  const markDone = (index: number) => {
    setMessages(
      messagesRef.current.map((m, i) =>
        i === index ? { ...m, cardDone: true } : m,
      ),
    )
  }

  const send = async (raw?: string) => {
    const text = (raw ?? input).trim()
    if (!text || loading) return
    const userMsg: Message = { role: "user", text, time: nowLabel() }
    setInput("")
    setLoading(true)
    setMessages([...messagesRef.current, userMsg])
    try {
      addReply(await sendCoachMessage(text))
    } catch (err) {
      showToast(errorText(err, lang), "error")
      // Roll back the unanswered message so it does not look answered.
      setMessages(messagesRef.current.filter((m) => m !== userMsg))
    } finally {
      setLoading(false)
    }
  }

  // A card's log ids and date are fixed on the first tap and reused on a
  // retry, so items saved before a failure are recognised by the server
  // (client_uuid) and never saved twice (audit M3). Stamps are keyed by the
  // card object, not its list position: the history is trimmed and can be
  // cleared, so positions are reused by later cards.
  const cardStamps = useRef(
    new WeakMap<CoachResponse, { date: string; ids: string[] }>(),
  )
  const stampFor = (card: CoachResponse, count: number) => {
    let stamp = cardStamps.current.get(card)
    if (!stamp || stamp.ids.length < count) {
      stamp = {
        date: stamp?.date ?? todayLocalDate(),
        ids: Array.from(
          { length: count },
          (_, i) => stamp?.ids[i] ?? crypto.randomUUID(),
        ),
      }
      cardStamps.current.set(card, stamp)
    }
    return stamp
  }

  const logCard = async (index: number, card: CoachResponse) => {
    const log = card.log
    if (!log || !userId) {
      if (!userId) showToast(TEXT.signIn[lang], "error")
      return
    }
    setBusyIndex(index)
    let offline = false
    try {
      if (log.kind === "food") {
        const mealSlot = mealSlotForHour(new Date().getHours())
        const stamp = stampFor(card, log.items.length)
        for (const [i, item] of log.items.entries()) {
          const entry = stampLog({
            clientUuid: stamp.ids[i],
            logDate: stamp.date,
            foodId: item.food_id ?? undefined,
            recipeId: item.recipe_id ?? undefined,
            mealSlot,
            quantity: item.qty,
            caloriesSnapshot: item.kcal,
            proteinGSnapshot: item.protein_g,
            sugarFlagSnapshot: item.sugar_flag,
          })
          try {
            await addFoodLog(userId, entry)
          } catch (err) {
            if (!isOfflineLikeError(err)) throw err
            await enqueueWrite("food", { userId, entry })
            offline = true
          }
        }
      } else if (log.kind === "water") {
        // One card adds at most 10 glasses, the same cap as one water entry.
        const glasses = Math.min(10, Math.max(1, Math.round(log.glasses)))
        const { date, ids } = stampFor(card, glasses)
        for (let g = 0; g < glasses; g++) {
          const clientUuid = ids[g]
          try {
            await addWaterGlass(userId, date, clientUuid)
          } catch (err) {
            if (!isOfflineLikeError(err)) throw err
            await enqueueWrite("water", { userId, date, clientUuid })
            offline = true
          }
        }
      } else if (log.kind === "workout") {
        const stamp = stampFor(card, 1)
        const entry = stampLog({
          clientUuid: stamp.ids[0],
          logDate: stamp.date,
          exerciseId: log.exercise_id ?? undefined,
          durationMin: log.minutes,
          caloriesBurned: log.kcal ?? 0,
        })
        try {
          await addWorkoutLog(userId, entry)
        } catch (err) {
          if (!isOfflineLikeError(err)) throw err
          await enqueueWrite("workout", { userId, entry })
          offline = true
        }
      } else {
        const { date } = stampFor(card, 0)
        try {
          await upsertWeightLog(userId, log.kg, date)
        } catch (err) {
          if (!isOfflineLikeError(err)) throw err
          await enqueueWrite("weight", { userId, weightKg: log.kg, date })
          offline = true
        }
      }
      markDone(index)
      showToast(offline ? TEXT.savedOffline[lang] : TEXT.saved[lang], "success")
      await refetch?.()
    } catch (err) {
      showToast(errorText(err, lang), "error")
    } finally {
      setBusyIndex(null)
    }
  }

  const undoCard = async (index: number, card: CoachResponse) => {
    if (!card.undo) return
    setBusyIndex(index)
    try {
      const res = await undoCoachChange(card.undo)
      markDone(index)
      addReply(res)
      await refetch?.()
    } catch (err) {
      showToast(errorText(err, lang), "error")
    } finally {
      setBusyIndex(null)
    }
  }

  const runOffer = async (index: number, offer: CoachOffer) => {
    if (offer === "swap_meal") {
      navigate("ai-plan")
      return
    }
    setBusyIndex(index)
    try {
      await planRequest(offer === "update_meal_plan" ? "diet" : "workout", {
        action: "regenerate",
      })
      showToast(TEXT.planUpdated[lang], "success")
      navigate("ai-plan")
    } catch (err) {
      showToast(errorText(err, lang), "error")
    } finally {
      setBusyIndex(null)
    }
  }

  /** Plans live on the plan screen; they never spend a chat turn. */
  const runQuickAction = (id: QuickActionId) => {
    if (id === "diet_plan" || id === "workout_plan") navigate("ai-plan")
  }

  if (!isPremium) {
    return (
      <div className="min-h-screen px-5 pb-24 pt-5">
        <div className="mx-auto max-w-[460px]">
          <button
            onClick={() => navigate("home")}
            className="mb-4 inline-flex items-center gap-2 text-sm font-bold text-hg-quiet"
          >
            <ChevronLeftIcon className="h-4 w-4" /> {t("back", lang)}
          </button>
          <Panel className="px-5 py-8 text-center">
            <PageTitle
              eyebrow={lang === "ur" ? "پریمیم" : "Premium"}
              title={t("premiumTeaser", lang)}
              subtitle={t("premiumDesc", lang)}
              align="center"
            />
            <button
              onClick={() => navigate("premium")}
              className="mt-7 rounded-full bg-hg-green px-7 py-3.5 font-extrabold text-white"
            >
              {t("upgrade", lang)}
            </button>
          </Panel>
        </div>
      </div>
    )
  }

  return (
    // Fixed-height column so the composer sits at the bottom of the screen and
    // the message list takes whatever space is left, instead of the page
    // growing and pushing the input below the fold.
    <div className="flex h-[100dvh] flex-col px-5 pt-5 pb-[calc(4.5rem+env(safe-area-inset-bottom))]">
      {emergency !== null && (
        <EmergencyHelp
          lang={lang}
          mentalHealth={emergency === "mental"}
          onClose={() => setEmergency(null)}
        />
      )}
      <div className="mx-auto flex w-full max-w-[460px] min-h-0 flex-1 flex-col">
        <div className="flex items-center justify-between">
          <button
            onClick={() => navigate("home")}
            className="inline-flex items-center gap-2 text-sm font-bold text-hg-quiet"
          >
            <ChevronLeftIcon className="h-4 w-4" /> {t("back", lang)}
          </button>
          {aiChat.messages.length > 0 && (
            <button
              onClick={() => setMessages([])}
              disabled={loading}
              className="rounded-full bg-hg-sand px-3 py-1.5 text-sm font-extrabold text-hg-gold-ink disabled:opacity-45"
            >
              {TEXT.clear[lang]}
            </button>
          )}
        </div>

        <Panel tone="warm" className="mt-4 overflow-hidden p-0">
          <div className="flex items-center gap-3 px-4 py-4">
            <div className="flex h-14 w-14 shrink-0 items-end justify-center rounded-full bg-hg-paper shadow-[inset_0_1px_0_rgba(255,255,255,0.7)]">
              <PlantImage plant="succulent" stage={3} size={46} />
            </div>
            <div className="min-w-0 flex-1">
              <div className="font-heading text-[20px] font-semibold leading-tight text-hg-ink">
                {TEXT.title[lang]}
              </div>
              <p className="mt-1 text-[14px] leading-[1.5] text-hg-quiet">
                {TEXT.subtitle[lang]}
              </p>
            </div>
          </div>
        </Panel>

        <div className="mt-3 flex flex-wrap gap-2">
          {QUICK_ACTIONS.map((a) => (
            <button
              key={a.id}
              onClick={() => runQuickAction(a.id)}
              disabled={loading}
              className="rounded-full border border-hg-line bg-hg-paper px-3.5 py-2 text-[14px] font-extrabold text-hg-ink transition-colors disabled:opacity-45"
            >
              {lang === "ur" ? a.ur : a.en}
            </button>
          ))}
        </div>

        <Panel className="mt-4 flex min-h-0 flex-1 flex-col overflow-hidden">
          <div className="shrink-0 border-b border-hg-line-soft px-4 py-3">
            <SectionLabel>{TEXT.messages[lang]}</SectionLabel>
          </div>
          <div
            ref={listRef}
            className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-4"
            aria-live="polite"
          >
            {aiChat.messages.length === 0 && (
              <div className="rounded-[22px] bg-hg-cream p-5 text-center">
                <div className="text-4xl">🌿</div>
                <p className="mt-3 text-sm leading-7 text-hg-quiet">
                  {TEXT.empty[lang]}
                </p>
                <div className="mt-3 flex flex-wrap justify-center gap-2">
                  {EXAMPLES.map((e) => (
                    <button
                      key={e.en}
                      onClick={() => send(e[lang])}
                      disabled={loading}
                      className="rounded-full border border-hg-line bg-white px-3 py-1.5 text-[14px] font-bold text-hg-ink disabled:opacity-45"
                    >
                      {e[lang]}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {aiChat.messages.map((msg, i) => (
              <div
                key={i}
                className={`flex ${
                  msg.role === "user" ? "justify-end" : "justify-start"
                }`}
              >
                <div
                  className="max-w-[88%] rounded-[22px] px-4 py-3"
                  style={{
                    background: msg.role === "user" ? hg.green : hg.cream,
                    color: msg.role === "user" ? hg.white : hg.ink,
                    border: msg.role === "ai" ? "1px solid var(--color-hg-line)" : "none",
                  }}
                  dir="auto"
                >
                  <p className="whitespace-pre-line text-[14px] leading-7">
                    {msg.text}
                  </p>
                  {msg.card && (
                    <CoachCard
                      card={msg.card}
                      done={msg.cardDone === true}
                      busy={busyIndex !== null}
                      lang={lang}
                      onLog={() => logCard(i, msg.card!)}
                      onUndo={() => undoCard(i, msg.card!)}
                      onOffer={(o) => runOffer(i, o)}
                    />
                  )}
                  <p className="mt-1 text-[14px] font-bold opacity-60">
                    {msg.time}
                  </p>
                </div>
              </div>
            ))}

            {loading && (
              <div className="flex justify-start">
                <div className="rounded-[22px] border border-hg-line bg-hg-cream px-4 py-3">
                  <div className="flex gap-1">
                    {[0, 1, 2].map((i) => (
                      <div
                        key={i}
                        className="h-2 w-2 rounded-full bg-hg-green pulse-soft"
                        style={{ animationDelay: `${i * 0.16}s` }}
                      />
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </Panel>

        <div className="mt-3 flex shrink-0 items-end gap-2 rounded-[24px] border border-hg-line bg-hg-paper p-3">
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value.slice(0, 1000))}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault()
                send()
              }
            }}
            placeholder={TEXT.placeholder[lang]}
            rows={1}
            disabled={loading}
            dir="auto"
            aria-label={TEXT.message[lang]}
            className="min-h-[46px] flex-1 resize-none border-0 bg-transparent px-2 py-2 text-[14px] outline-none disabled:opacity-60"
          />
          <button
            onClick={() => send()}
            disabled={!input.trim() || loading}
            aria-label={TEXT.send[lang]}
            className="h-12 w-12 rounded-full bg-hg-green text-lg font-black text-white disabled:bg-hg-green-light"
          >
            <span className="inline-block rtl:-scale-x-100">→</span>
          </button>
        </div>

        <p className="mt-2 shrink-0 text-center text-[14px] leading-[1.5] text-hg-quiet">
          {t("disclaimer", lang)}
        </p>
      </div>
    </div>
  )
}
