import { Suspense, lazy, useCallback, useEffect, useState } from "react"
import type { Lang } from "./types"
import { AuthProvider, useAuth } from "./hooks/useAuth"
import { ToastProvider, useToast } from "./hooks/useToast"
import { useScreenRouter } from "./hooks/useScreenRouter"
import { APP_SCREENS, authRedirect } from "./lib/router"
import { useOfflineSync } from "./hooks/useOfflineSync"
import { identify, resetIdentity } from "./lib/analytics"
import { applyLang, saveLang, savedLang } from "./lib/lang"
import { ErrorBoundary } from "./components/ErrorBoundary"
import { FullScreenLoading } from "./components/Loading"
import { useAppData } from "./hooks/useAppData"
import { signOut } from "./lib/api/auth"
import { disablePushNotifications } from "./lib/push"
import { updateProfile, recordHealthDataConsent } from "./lib/api/profile"
import type { Goal } from "./lib/database.types"
import BottomNav from "./components/BottomNav"
// Eager: the pre-auth critical path (a brand-new, not-yet-signed-up visitor
// needs these with no loading flash -- the highest-traffic, most latency-
// sensitive screens in the app, and small on their own). Every screen past
// this point only exists behind a real session, so it's lazy-loaded below
// instead of shipped in everyone's first-load bundle.
import LandingScreen from "./screens/LandingScreen"
import AuthScreen from "./screens/AuthScreen"
import SetNewPasswordScreen from "./screens/SetNewPasswordScreen"
import SecondStepScreen from "./screens/SecondStepScreen"
import AiConsentGate from "./components/AiConsentGate"
import PricingScreen from "./screens/PricingScreen"
import LegalScreen from "./screens/LegalScreen"
import type { AppState } from "./types"

const OnboardingScreen = lazy(() => import("./screens/OnboardingScreen"))
const HomeScreen = lazy(() => import("./screens/HomeScreen"))
const FoodScreen = lazy(() => import("./screens/FoodScreen"))
const WorkoutScreen = lazy(() => import("./screens/WorkoutScreen"))
const WaterScreen = lazy(() => import("./screens/WaterScreen"))
const WeightScreen = lazy(() => import("./screens/WeightScreen"))
const GardenScreen = lazy(() => import("./screens/GardenScreen"))
const AICoachScreen = lazy(() => import("./screens/AICoachScreen"))
const AIPlanScreen = lazy(() => import("./screens/AIPlanScreen"))
const PremiumScreen = lazy(() => import("./screens/PremiumScreen"))
const ProfileScreen = lazy(() => import("./screens/ProfileScreen"))
const AboutMeScreen = lazy(() => import("./screens/AboutMeScreen"))

function AppShell() {
  const {
    session,
    loading: authLoading,
    recoveringPassword,
    finishPasswordRecovery,
    secondStep,
    recheckSecondStep,
  } = useAuth()
  const {
    state: data,
    setState: setData,
    profile,
    loading: dataLoading,
    hasLoadedOnce: dataHasLoadedOnce,
    loadError,
    refetch,
  } = useAppData(secondStep === "clear" ? session : null)
  // The id every logging table's user_id actually references (users.id) --
  // distinct from session.user.id (auth.users.id / auth_id). Passing the
  // wrong one silently breaks RLS-scoped inserts, so this is the single
  // source every screen reads from, never session.user.id directly.
  const userId = profile?.id ?? ""
  const { showToast } = useToast()
  const { screen, navigate } = useScreenRouter()
  // The device's saved choice, or English until the profile says otherwise.
  const [lang, setLangRaw] = useState<Lang>(() => savedLang() ?? "en")
  useEffect(() => {
    applyLang(lang)
    // Only on first render: later changes go through setLang below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (userId) identify(userId)
  }, [userId])

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [screen])

  // Real signal, not decorative: "offline" reflects the browser's actual
  // connectivity, and "pending" now means what it says -- a write made
  // while offline (or that failed mid-flight) queues locally instead of
  // just failing, and replays the moment the browser comes back online
  // (see useOfflineSync.ts, and each logging screen's own catch block).
  const setSyncStatus = useCallback(
    (s: AppState["syncStatus"]) => setData({ syncStatus: s }),
    [setData],
  )
  const onQueueRejected = useCallback(
    (count: number, message: string) =>
      showToast(
        lang === "ur"
          ? `آف لائن محفوظ ${count} اندراج سرور نے قبول نہیں کیا: ${message}`
          : `${count} entry saved offline was refused by the server: ${message}`,
        "error",
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [lang],
  )
  useOfflineSync(refetch, setSyncStatus, userId, onQueueRejected)

  // Reactive redirect once a session resolves (login/signup succeeded, or a
  // persisted session was restored on boot) -- screens call the real auth
  // API directly and never navigate themselves on success; this is the one
  // place that decides where a freshly-authenticated user lands.
  // `screen` is a dependency: after sign-out, browser Back to /profile must
  // still lead to the landing page, not a blank screen (audit 2 F6). Both
  // redirects are idempotent, so re-running on each screen change is safe.
  const signedIn = !!session
  useEffect(() => {
    if (authLoading || dataLoading) return
    const target = authRedirect(screen, {
      signedIn,
      profileLoaded: data.isLoggedIn,
      onboardingComplete: data.onboardingComplete,
    })
    if (target) navigate(target)
  }, [
    screen,
    signedIn,
    data.isLoggedIn,
    data.onboardingComplete,
    authLoading,
    dataLoading,
    navigate,
  ])

  useEffect(() => {
    if (loadError) showToast(loadError, "error")
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadError])

  const setLang = (l: Lang) => {
    setLangRaw(l)
    applyLang(l)
    saveLang(l)
    // Best effort: keep the profile in step so another device opens in the
    // same language. Offline or signed out, the device copy is enough.
    if (profile && profile.language !== l) {
      updateProfile("", { language: l }, "profile").catch(() => {})
    }
  }

  // A new device (nothing saved here) opens in the profile's language; a
  // device with its own saved choice copies that choice to the profile.
  useEffect(() => {
    const fromProfile = profile?.language
    if (!profile) return
    const local = savedLang()
    if (local === null && (fromProfile === "ur" || fromProfile === "en")) {
      setLangRaw(fromProfile)
      applyLang(fromProfile)
      saveLang(fromProfile)
    } else if (local !== null && fromProfile !== local) {
      updateProfile("", { language: local }, "profile").catch(() => {})
    }
    // Once per loaded profile; `lang` itself is not a trigger.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile?.id, profile?.language])

  const isLoggedIn = data.isLoggedIn
  const onboardingComplete = data.onboardingComplete
  const isPremium = data.isPremium
  const showNav =
    !recoveringPassword &&
    secondStep === "clear" &&
    isLoggedIn &&
    onboardingComplete &&
    APP_SCREENS.includes(screen)

  const navProps = {
    navigate,
    currentScreen: screen,
    lang,
    setLang,
    isPremium,
    syncStatus: data.syncStatus,
  }
  const onOnboardingComplete = async (
    user: AppState["user"],
    details: { pregnancyStatus: "pregnant" | "breastfeeding" | null },
  ) => {
    if (!session) return
    try {
      // Consent first: no health detail is stored without it.
      await recordHealthDataConsent()
      await updateProfile(
        session.user.id,
        {
          full_name: user.name || null,
          age: user.age,
          sex: user.sex,
          height_cm: user.heightCm,
          weight_kg: user.weightKg,
          activity_level: user.activityLevel,
          // OnboardingScreen only ever assigns one of users.goal's five valid
          // CHECK values (0003_users.sql) -- AppState.user.goal is a bare
          // `string` for backward-compat with the pre-integration mock, so
          // this narrows to the real column type.
          goal: user.goal as Goal,
          conditions: user.conditions.join(",") || null,
          pregnancy_status: details.pregnancyStatus,
          // No targets here: the database computes them from these answers.
        },
        "onboarding",
      )
      await refetch()
      navigate("home")
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Could not save your profile.",
        "error",
      )
    }
  }

  const onLogout = async () => {
    // Before signing out (the delete needs the session): stop this device
    // receiving the previous user's reminders on a shared phone.
    await disablePushNotifications().catch(() => {})
    try {
      await signOut()
    } catch {
      // Sign-out failing client-side (e.g. offline) shouldn't trap the user
      // on the profile screen -- the local session is cleared either way
      // once onAuthStateChange fires, so proceed to the landing screen.
    }
    resetIdentity()
    navigate("landing")
  }

  // First-ever boot only: the persisted-session check hasn't resolved yet,
  // so we don't know if this is a logged-in user or a fresh visitor. Once
  // resolved, per-screen loading (skeletons) takes over instead of a
  // full-screen blocker on every subsequent data refresh.
  if (authLoading || (session && secondStep === "unknown")) {
    return <FullScreenLoading />
  }

  const renderScreen = () => {
    if (session && secondStep === "needed") {
      return (
        <SecondStepScreen
          lang={lang}
          onVerified={recheckSecondStep}
          onSignOut={onLogout}
        />
      )
    }
    // A reset link signed this user in: ask for the new password first.
    if (recoveringPassword && session) {
      return (
        <SetNewPasswordScreen lang={lang} onDone={finishPasswordRecovery} />
      )
    }
    if (!session && APP_SCREENS.includes(screen)) {
      return null // the redirect effect above handles navigation
    }
    // Signed in, profile not here yet: wait, or say it failed and offer a
    // retry. Never a blank screen, never a jump to another screen.
    if (!isLoggedIn && APP_SCREENS.includes(screen)) {
      if (!loadError) return <FullScreenLoading />
      return (
        <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4 px-6 text-center">
          <p className="text-[16px] text-hg-ink">{loadError}</p>
          <button
            onClick={() => void refetch()}
            className="min-h-12 rounded-full bg-hg-green px-6 font-extrabold text-white"
          >
            {lang === "ur" ? "دوبارہ کوشش کریں" : "Try again"}
          </button>
        </div>
      )
    }
    // Only the true first load blocks the whole screen -- a later
    // `refetch()` (e.g. a screen re-syncing after its own save) still flips
    // `dataLoading`, but must never unmount the calling screen: doing so
    // discards whatever local state that screen just set (a "✓ Saved" flip
    // that would otherwise never become visible -- see useAppData.ts's
    // `hasLoadedOnce` doc comment for the real, reproduced failure this
    // traces back to).
    if (
      isLoggedIn &&
      dataLoading &&
      !dataHasLoadedOnce &&
      screen !== "onboarding"
    ) {
      return <FullScreenLoading />
    }
    if (
      isLoggedIn &&
      !onboardingComplete &&
      screen !== "onboarding" &&
      APP_SCREENS.includes(screen)
    ) {
      return (
        <OnboardingScreen {...navProps} onComplete={onOnboardingComplete} />
      )
    }

    switch (screen) {
      case "landing":
        return <LandingScreen {...navProps} />

      case "pricing":
        return <PricingScreen {...navProps} />

      case "login":
        return <AuthScreen {...navProps} mode="login" onAuth={() => {}} />

      case "signup":
        return <AuthScreen {...navProps} mode="signup" onAuth={() => {}} />

      case "forgot-password":
        return (
          <AuthScreen {...navProps} mode="forgot-password" onAuth={() => {}} />
        )

      case "email-verify":
        return (
          <AuthScreen {...navProps} mode="email-verify" onAuth={() => {}} />
        )

      case "onboarding":
        return (
          <OnboardingScreen {...navProps} onComplete={onOnboardingComplete} />
        )

      case "home":
        return (
          <HomeScreen
            {...navProps}
            state={data}
            setState={setData}
            userId={userId}
            refetch={refetch}
          />
        )

      case "food":
        return (
          <FoodScreen
            {...navProps}
            state={data}
            setState={setData}
            userId={userId}
            refetch={refetch}
          />
        )

      case "workout":
        return (
          <WorkoutScreen
            {...navProps}
            state={data}
            setState={setData}
            userId={userId}
            refetch={refetch}
          />
        )

      case "water":
        return (
          <WaterScreen
            {...navProps}
            state={data}
            setState={setData}
            userId={userId}
            refetch={refetch}
          />
        )

      case "weight":
        return (
          <WeightScreen
            {...navProps}
            state={data}
            setState={setData}
            userId={userId}
            refetch={refetch}
          />
        )

      case "garden":
      case "garden-history":
        return <GardenScreen {...navProps} state={data} userId={userId} />
      // Premium users are asked once whether the AI helper may be used; the
      // coach works on rules either way. Free users see each screen's own
      // upgrade prompt.
      case "ai-coach": {
        const coach = (
          <AICoachScreen
            {...navProps}
            state={data}
            setState={setData}
            userId={userId}
            refetch={refetch}
          />
        )
        return isPremium ? (
          <AiConsentGate lang={lang} userId={userId}>
            {coach}
          </AiConsentGate>
        ) : (
          coach
        )
      }
      case "ai-plan": {
        const plan = (
          <AIPlanScreen
            {...navProps}
            state={data}
            setState={setData}
            userId={userId}
            refetch={refetch}
          />
        )
        return isPremium ? (
          <AiConsentGate lang={lang} userId={userId}>
            {plan}
          </AiConsentGate>
        ) : (
          plan
        )
      }

      case "premium":
        return (
          <PremiumScreen
            {...navProps}
            onUpgrade={() => refetch()}
            userId={userId}
          />
        )

      case "profile":
        return (
          <ProfileScreen
            {...navProps}
            state={data}
            setState={setData}
            onLogout={onLogout}
            authId={session?.user.id ?? ""}
            userId={userId}
            refetch={refetch}
          />
        )
      case "about-me":
        return (
          <AboutMeScreen
            {...navProps}
            authId={session?.user.id ?? ""}
            userId={userId}
            refetch={refetch}
          />
        )

      case "privacy":
      case "terms":
      case "about":
        return (
          <LegalScreen
            {...navProps}
            doc={screen}
            backTo={isLoggedIn ? "profile" : "landing"}
          />
        )

      default:
        return <LandingScreen {...navProps} />
    }
  }

  return (
    <div
      dir={lang === "ur" ? "rtl" : "ltr"}
      lang={lang}
      className="app-noise"
      style={{
        minHeight: "100vh",
        maxWidth: 430,
        margin: "0 auto",
        background:
          "radial-gradient(circle at 12% 10%, rgba(217,109,32,0.10), transparent 28%), radial-gradient(circle at 84% 18%, rgba(59,143,159,0.10), transparent 26%), radial-gradient(circle at 72% 88%, rgba(227,171,37,0.12), transparent 28%), linear-gradient(180deg, var(--color-hg-paper) 0%, var(--color-hg-linen) 100%)",
        position: "relative",
        overflow: "hidden",
        boxShadow: "0 0 60px rgba(58,36,18,0.07)",
        borderLeft: "1px solid rgba(232,216,188,0.55)",
        borderRight: "1px solid rgba(232,216,188,0.55)",
        fontFamily:
          lang === "ur"
            ? "'Noto Nastaliq Urdu', 'Nunito', serif"
            : "'Nunito', sans-serif",
      }}
    >
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute -top-24 -left-20 h-56 w-56 rounded-full bg-hg-clay/10 blur-3xl" />
        <div className="absolute top-[18%] -right-24 h-64 w-64 rounded-full bg-hg-water/10 blur-3xl" />
        <div className="absolute -bottom-28 left-10 h-72 w-72 rounded-full bg-hg-gold/12 blur-3xl" />
      </div>
      <main className="relative z-10">
        <Suspense fallback={<FullScreenLoading />}>{renderScreen()}</Suspense>
      </main>
      {showNav && <BottomNav {...navProps} />}
    </div>
  )
}

export default function App() {
  return (
    <ErrorBoundary>
      <ToastProvider>
        <AuthProvider>
          <AppShell />
        </AuthProvider>
      </ToastProvider>
    </ErrorBoundary>
  )
}
