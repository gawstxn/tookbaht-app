"use client"

import { usePathname, useRouter } from "next/navigation"
import { Fragment, ViewTransition, useEffect, useLayoutEffect, useRef, useState } from "react"
import { useTranslation } from "react-i18next"
import { applyLang, preferredLang } from "@/lib/i18n"
import { applyTheme, followSystemTheme, themePref } from "@/lib/theme"
import { useAmountsHidden } from "@/lib/hideAmounts"
import { currentBack, manualBackKind, notifyPathCommitted, rememberPath } from "@/lib/nav"
import { dragIntent, shouldCommit, startsAtEdge, swipeSupported } from "@/lib/swipeBack"
import { keepScreensOffline } from "@/lib/offlineScreens"
import { allowPromptPayEdit, hasPendingReauth, takeReauth } from "@/lib/reauth"
import { setUnlocked, writeLock } from "@/lib/appLock"
import { preloadBrandLogos } from "@/lib/brandLogos"
import { shortDate, toISO } from "@/lib/format"
import { TERMS_VERSION } from "@/lib/legal"
import { CONTACT_EMAIL } from "./LegalPage"
import { TermsGate } from "./TermsConsent"
import { LockGate } from "./AppLock"
import { getSupabase } from "@/lib/supabase/client"
import { useStore, type Toast } from "@/lib/store"
import { Icon } from "./ui/Icon"
import { PrimaryButton, cx } from "./ui/primitives"

/** Tab roots sit at depth 0; everything else is pushed on top of them. */
const TAB_ROOTS = ["/", "/features", "/calendar", "/profile"]
const depth = (path: string) => (TAB_ROOTS.includes(path) ? 0 : path.split("/").filter(Boolean).length)

/** Screens that work without a session or before any data exists. */
const NO_DATA_PATHS = ["/login", "/auth/", "/terms", "/privacy"]

/**
 * Follows the Supabase session, loads the user's data, and sends users
 * without accounts to onboarding. proxy.ts already keeps signed-out
 * visitors on /login.
 */
export function AppShell({ children }: { children: React.ReactNode }) {
  const status = useStore((s) => s.status)
  const needsOnboarding = useStore((s) => s.status === "ready" && s.accounts.length === 0)
  // Onboarded users who haven't accepted the current terms (onboarding asks new users itself).
  const needsTerms = useStore(
    (s) => s.status === "ready" && s.accounts.length > 0 && s.settings.termsAcceptedVersion !== TERMS_VERSION,
  )
  const pathname = usePathname()
  const router = useRouter()
  const noData = NO_DATA_PATHS.some((p) => pathname.startsWith(p))
  const onOnboarding = pathname === "/onboarding"
  const { i18n } = useTranslation()
  const hidden = useAmountsHidden()
  const contentRef = useRef<HTMLDivElement>(null)
  useSwipeBack(contentRef)

  // Pages prerender in Thai; switch to the saved/device language once in the browser.
  useEffect(() => {
    applyLang(preferredLang())
  }, [])

  // Send changes made offline when the connection comes back, the app returns
  // to the foreground, and every 10 s while some are still waiting.
  useEffect(() => {
    const sync = () => void useStore.getState().sync()
    const onVisible = () => {
      if (document.visibilityState !== "visible") return
      sync()
      useStore.getState().touchActive()
    }
    // The connection is often not usable yet when "online" fires; try again shortly.
    let retry: ReturnType<typeof setTimeout> | undefined
    const onOnline = () => {
      sync()
      clearTimeout(retry)
      retry = setTimeout(sync, 2500)
    }
    window.addEventListener("online", onOnline)
    document.addEventListener("visibilitychange", onVisible)
    const timer = setInterval(() => {
      if (useStore.getState().pending > 0 || useStore.getState().offline) sync()
    }, 10_000)
    return () => {
      window.removeEventListener("online", onOnline)
      clearTimeout(retry)
      document.removeEventListener("visibilitychange", onVisible)
      clearInterval(timer)
    }
  }, [])

  // Once signed in, have the service worker keep the app's screens for offline use.
  useEffect(() => {
    if (status === "ready") keepScreensOffline()
  }, [status])

  // Logos are a separate chunk; fetch it while the user's data loads.
  useEffect(() => {
    void preloadBrandLogos()
  }, [])

  // The boot script already set the theme; keep "system" in step with the OS.
  useEffect(() => {
    applyTheme(themePref())
    return followSystemTheme()
  }, [])

  useEffect(() => {
    const sb = getSupabase()
    const { data } = sb.auth.onAuthStateChange((event, session) => {
      const { userId, load, signedOut } = useStore.getState()
      if (session?.user && session.user.id !== userId) {
        // Defer so we don't call Supabase inside its own auth callback.
        setTimeout(() => void load(session.user.id), 0)
      } else if (!session && event === "SIGNED_OUT") {
        signedOut()
        router.replace("/login")
      }
    })
    return () => data.subscription.unsubscribe()
  }, [router])

  // iOS Safari still pinch-zooms despite the viewport settings; cancel its gesture events.
  useEffect(() => {
    const block = (e: Event) => e.preventDefault()
    document.addEventListener("gesturestart", block)
    return () => document.removeEventListener("gesturestart", block)
  }, [])

  useEffect(() => {
    if (needsOnboarding && !onOnboarding && !noData) router.replace("/onboarding")
  }, [needsOnboarding, onOnboarding, noData, router])

  // Back from confirming with Google: finish what it was for.
  useEffect(() => {
    if (status !== "ready" || !hasPendingReauth()) return
    void takeReauth().then(async (intent) => {
      const { notify, deleteAccount } = useStore.getState()
      if (intent === "unlock") {
        writeLock(null)
        setUnlocked(true)
        notify(i18n.t("lock.resetDone"))
      } else if (intent === "promptpay") {
        allowPromptPayEdit()
        router.replace("/profile?edit=promptpay")
      } else if (intent === "delete") {
        const until = await deleteAccount()
        if (until) router.replace(`/login?deleted=${until}`)
      } else {
        notify(i18n.t("reauth.failed"), { tone: "error" })
      }
    })
  }, [status, router, i18n])
  const deletionRequestedAt = useStore((s) => s.deletionRequestedAt)
  const suspended = useStore((s) => s.suspended)

  let content: React.ReactNode
  if (noData) content = children
  else if (suspended) content = <Suspended />
  else if (status === "error") content = <LoadError />
  else if (status === "ready" && deletionRequestedAt) content = <DeletionPending requestedAt={deletionRequestedAt} />
  else if (needsTerms) content = <TermsGate />
  // Plain background while loading: iOS already showed its launch image.
  else if (status !== "ready" || (needsOnboarding && !onOnboarding))
    content = <div aria-busy="true" className="min-h-dvh" />
  else content = children

  return (
    <div className="relative mx-auto min-h-dvh w-full max-w-[430px] bg-paper">
      <div ref={contentRef} className="app-content">
        <PageTransition path={pathname}>
          {/* Remount on language change or hiding amounts so memoised labels recompute. */}
          <Fragment key={`${i18n.language}-${hidden}`}>{content}</Fragment>
        </PageTransition>
      </div>
      {status === "ready" && TAB_ROOTS.includes(pathname) ? <OfflinePill /> : null}
      <LockGate active={!noData && !suspended} />
      <ToastHost />
    </div>
  )
}

/**
 * Swipe from the left edge to go back, on every screen with a back button
 * (those that call useGoBack). The page follows the finger; letting go past
 * a third of the width, or with a flick, slides it off and goes back (the
 * "swipe" transition in globals.css), otherwise it springs back.
 * Only transform is touched, so the drag stays on the compositor.
 */
function useSwipeBack(ref: React.RefObject<HTMLDivElement | null>) {
  useEffect(() => {
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (navigator as { standalone?: boolean }).standalone === true
    if (!swipeSupported({ ua: navigator.userAgent, maxTouchPoints: navigator.maxTouchPoints, standalone })) return

    let startX = 0
    let startY = 0
    let dx = 0
    let intent: ReturnType<typeof dragIntent> = "pending"
    // Recent positions, for the speed when the finger lifts.
    let lastX = 0
    let lastT = 0
    let speed = 0
    let frame = 0

    const el = () => ref.current
    const paint = () => {
      frame = 0
      const node = el()
      if (node) node.style.transform = `translateX(${dx}px)`
    }

    const onMove = (e: TouchEvent) => {
      const touch = e.touches[0]
      if (!touch) return
      const mx = touch.clientX - startX
      const my = touch.clientY - startY
      if (intent === "pending") {
        intent = dragIntent(mx, my)
        if (intent === "scroll") return stop()
        if (intent === "pending") return
        const node = el()
        if (node) node.style.transition = "none"
      }
      // Ours now: keep the page from scrolling under the finger.
      if (e.cancelable) e.preventDefault()
      dx = Math.max(0, mx)
      const now = e.timeStamp
      if (now > lastT) speed = speed * 0.2 + ((touch.clientX - lastX) / (now - lastT)) * 0.8
      lastX = touch.clientX
      lastT = now
      if (!frame) frame = requestAnimationFrame(paint)
    }

    const onEnd = () => {
      const node = el()
      const wasSwipe = intent === "swipe"
      stop()
      if (!wasSwipe || !node) return
      cancelAnimationFrame(frame)
      frame = 0
      const back = currentBack()
      if (back && shouldCommit(dx, node.offsetWidth, speed)) {
        node.style.transform = `translateX(${dx}px)`
        back.go(node)
        return
      }
      // Spring back.
      node.style.transition = "transform 220ms cubic-bezier(0.2, 0.8, 0.2, 1)"
      node.style.transform = ""
      const clear = () => {
        node.style.transition = ""
        node.removeEventListener("transitionend", clear)
      }
      node.addEventListener("transitionend", clear)
    }

    // The move listener can't be passive (it stops the scroll), so it is only
    // attached for touches that start at the edge; other scrolling stays fast.
    const stop = () => {
      document.removeEventListener("touchmove", onMove)
      document.removeEventListener("touchend", onEnd)
      document.removeEventListener("touchcancel", onCancel)
    }
    // The system took the touch (a call, a notification): never go back on that.
    const onCancel = () => {
      speed = -Infinity
      onEnd()
    }

    const onStart = (e: TouchEvent) => {
      const node = el()
      const touch = e.touches[0]
      if (e.touches.length !== 1 || !touch || !node || !currentBack()) return
      // Not while a sheet or the lock screen is up, or a transition is running.
      const root = document.documentElement
      if (document.querySelector('[aria-modal="true"]') || "locked" in root.dataset || manualBackKind()) return
      if (!startsAtEdge(touch.clientX, node.getBoundingClientRect().left)) return
      startX = lastX = touch.clientX
      startY = touch.clientY
      lastT = e.timeStamp
      dx = 0
      speed = 0
      intent = "pending"
      document.addEventListener("touchmove", onMove, { passive: false })
      document.addEventListener("touchend", onEnd)
      document.addEventListener("touchcancel", onCancel)
    }

    document.addEventListener("touchstart", onStart, { passive: true })
    return () => {
      document.removeEventListener("touchstart", onStart)
      stop()
      cancelAnimationFrame(frame)
    }
  }, [ref])
}

/**
 * Animates route changes (styles in globals.css): deeper screens slide in from
 * the right (also sideways moves between screens at the same depth), going up
 * slides back, tab switches are instant. Navigations are
 * transitions, so keying by path makes React run a view transition.
 */
function PageTransition({ path, children }: { path: string; children: React.ReactNode }) {
  const prev = useRef(path)
  // Runs inside the transition's DOM update, before the animation starts.
  useLayoutEffect(() => {
    const from = prev.current
    prev.current = path
    rememberPath(path)
    if (from === path) return
    const [a, b] = [depth(from), depth(path)]
    // A history pop (goBack) runs its own whole-page transition, styled as "pop" (or "swipe").
    // Between two screens at the same depth (Insights → Trips or Tax), opening one slides in too;
    // only switching between tab roots is instant.
    document.documentElement.dataset.nav =
      manualBackKind() ?? (b > a || (b === a && b > 0) ? "forward" : b < a ? "back" : "tab")
    notifyPathCommitted()
  }, [path])
  return (
    <ViewTransition key={path} enter="page" exit="page" default="none">
      {/* Opaque and full-height, so the outgoing page never shows through the incoming one. */}
      <div className="min-h-dvh bg-paper">{children}</div>
    </ViewTransition>
  )
}

/** Signed in to an account that is closed and waiting to be deleted: restore it, or leave. */
function DeletionPending({ requestedAt }: { requestedAt: string }) {
  const { t } = useTranslation()
  const router = useRouter()
  const cancelDeletion = useStore((s) => s.cancelDeletion)
  const signOut = useStore((s) => s.signOut)
  const [busy, setBusy] = useState(false)
  const purgeOn = toISO(new Date(Date.parse(requestedAt) + 30 * 86_400_000))
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 px-6 text-center">
      <span
        aria-hidden="true"
        className="flex h-14 w-14 items-center justify-center rounded-2xl bg-expense-tint text-danger"
      >
        <Icon name="alert" size={26} strokeWidth={2} />
      </span>
      <h1 className="font-serif text-2xl font-bold">{t("deletion.title")}</h1>
      <p className="text-sm leading-relaxed text-muted">{t("deletion.lead", { date: shortDate(purgeOn) })}</p>
      <div className="mt-4 flex w-full flex-col gap-2.5">
        <PrimaryButton
          disabled={busy}
          onClick={async () => {
            setBusy(true)
            if (!(await cancelDeletion())) setBusy(false)
          }}
        >
          {t("deletion.restore")}
        </PrimaryButton>
        <button
          type="button"
          onClick={async () => {
            await signOut()
            router.replace("/login")
          }}
          className="min-h-11 text-sm font-medium text-muted"
        >
          {t("profile.logout")}
        </button>
      </div>
    </main>
  )
}

/** An admin suspended the account: nothing loads until it's lifted. */
function Suspended() {
  const { t } = useTranslation()
  const router = useRouter()
  const signOut = useStore((s) => s.signOut)
  const [busy, setBusy] = useState(false)
  const retry = () => {
    const { userId, load } = useStore.getState()
    if (!userId) return
    useStore.setState({ suspended: false })
    void load(userId)
  }
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 px-6 text-center">
      <span
        aria-hidden="true"
        className="flex h-14 w-14 items-center justify-center rounded-2xl bg-expense-tint text-danger"
      >
        <Icon name="lock" size={26} strokeWidth={2} />
      </span>
      <h1 className="font-serif text-2xl font-bold">{t("suspended.title")}</h1>
      <p className="text-sm leading-relaxed text-muted">{t("suspended.lead")}</p>
      {CONTACT_EMAIL ? (
        <a href={`mailto:${CONTACT_EMAIL}`} className="text-sm font-semibold underline underline-offset-2">
          {CONTACT_EMAIL}
        </a>
      ) : null}
      <div className="mt-4 flex w-full flex-col gap-2.5">
        <PrimaryButton onClick={retry}>{t("common.retry")}</PrimaryButton>
        <button
          type="button"
          disabled={busy}
          onClick={async () => {
            setBusy(true)
            await signOut()
            router.replace("/login")
          }}
          className="min-h-11 text-sm font-medium text-muted"
        >
          {t("profile.logout")}
        </button>
      </div>
    </main>
  )
}

function LoadError() {
  const { t } = useTranslation()
  const retry = () => {
    const { userId, load } = useStore.getState()
    if (userId) void load(userId)
  }
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 px-6 text-center">
      <h1 className="font-serif text-xl font-bold">{t("shell.loadFailed")}</h1>
      <p className="text-sm text-muted">{t("shell.checkConnection")}</p>
      <PrimaryButton onClick={retry}>{t("common.retry")}</PrimaryButton>
    </main>
  )
}

/** Small pill above the tab bar while offline, while the server can't be reached, or while changes wait to be sent (tab screens only). */
function OfflinePill() {
  const { t } = useTranslation()
  const pending = useStore((s) => s.pending)
  const offline = useStore((s) => s.offline)
  // Shares the toast's spot; the toast wins while it's up.
  const toast = useStore((s) => s.toast)
  const [online, setOnline] = useState(true)
  useEffect(() => {
    const update = () => setOnline(navigator.onLine)
    update()
    window.addEventListener("online", update)
    window.addEventListener("offline", update)
    return () => {
      window.removeEventListener("online", update)
      window.removeEventListener("offline", update)
    }
  }, [])
  if (toast || (online && !offline && pending === 0)) return null
  // Online but the data couldn't be fetched: the server is down, not the connection.
  const text = pending > 0 ? t("offline.pending", { count: pending }) : t("offline.noServer")
  return (
    <div
      role="status"
      className="pointer-events-none fixed inset-x-0 bottom-[calc(86px+env(safe-area-inset-bottom))] z-[55] mx-auto flex max-w-[430px] justify-center"
    >
      <span className="flex min-h-6 items-center gap-1.5 rounded-full bg-hero px-3 text-[11px] font-semibold text-on-hero shadow-hero">
        <span className={cx("h-1.5 w-1.5 rounded-full", online ? "bg-accent-on-hero" : "bg-peach")} />
        {online ? text : `${t("offline.label")}${pending > 0 ? " · " + text : ""}`}
      </span>
    </div>
  )
}

/** Bottom toast for the last change; delete toasts carry an undo button. */
function ToastHost() {
  const toast = useStore((s) => s.toast)
  const dismiss = useStore((s) => s.dismissToast)
  // Keep the last toast on screen while it animates out.
  const [shown, setShown] = useState<Toast | null>(toast)
  if (toast && toast !== shown) setShown(toast)
  const leaving = !toast && !!shown

  // Same fallback as the sheet: clear the toast even if animationend never fires.
  useEffect(() => {
    if (!leaving) return
    const t = setTimeout(() => setShown(null), 280)
    return () => clearTimeout(t)
  }, [leaving])

  useEffect(() => {
    if (!toast) return
    const t = setTimeout(dismiss, toast.action ? 5000 : 2800)
    return () => clearTimeout(t)
  }, [toast, dismiss])

  if (!shown) return null
  return (
    <div
      role={shown.tone === "error" ? "alert" : "status"}
      className="pointer-events-none fixed inset-x-0 bottom-[calc(92px+env(safe-area-inset-bottom))] z-[60] mx-auto flex max-w-[430px] justify-center px-4"
    >
      <div
        key={shown.id}
        onAnimationEnd={() => {
          if (leaving) setShown(null)
        }}
        className={cx(
          "flex min-h-12 w-full items-center gap-3 rounded-2xl py-2 pr-2 pl-4 text-sm shadow-hero",
          leaving ? "animate-toast-out" : "animate-toast pointer-events-auto",
          shown.tone === "error" ? "bg-danger text-white" : "bg-hero text-on-hero",
        )}
      >
        {shown.tone === "ok" ? (
          <Icon name="check" size={16} strokeWidth={2.4} className="shrink-0 text-accent-on-hero" />
        ) : null}
        <span className="grow">{shown.text}</span>
        {shown.action && !leaving ? (
          <button
            type="button"
            onClick={() => {
              shown.action!.run()
              dismiss()
            }}
            className="min-h-9 shrink-0 rounded-xl px-3 font-semibold text-accent-on-hero"
          >
            {shown.action.label}
          </button>
        ) : null}
      </div>
    </div>
  )
}
