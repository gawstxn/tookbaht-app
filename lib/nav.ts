"use client"

import { useRouter } from "next/navigation"
import { useEffect, useRef } from "react"
import { nextStack } from "./swipeBack"

/*
 * Going back through history (router.back) isn't a React transition, so the
 * page slide never ran for close / back buttons that pop the stack. goBack
 * wraps it in a view transition itself and waits for the previous page to
 * commit (PageTransition calls notifyPathCommitted) before the slide starts.
 */

let manualBack: "pop" | "swipe" | null = null
const recent: string[] = []

/** Remember visited screens (PageTransition calls this), for problem reports. */
export function rememberPath(path: string) {
  if (recent.at(-1) !== path) recent.push(path)
  if (recent.length > 10) recent.shift()
}

/** The last screen visited other than `except` (e.g. the one before opening the profile). */
export function lastPathExcept(except: string): string {
  return [...recent].reverse().find((p) => p !== except) ?? ""
}

/*
 * The screens in history behind the current one, as far as the app can tell:
 * a history pop (back button, swipe, popstate) back to the screen before
 * removes the top; anything else adds one. Replacements look like pushes, so
 * this is a best guess, used only to show the right screen under a swipe.
 */
let stack: string[] = []
let traversing = false
if (typeof window !== "undefined") window.addEventListener("popstate", () => (traversing = true))

/** Follow route changes (PageTransition calls this). */
export function trackPath(path: string) {
  stack = nextStack(stack, path, traversing)
  traversing = false
}

/** The screen going back is expected to show, if known. */
export function previousPath(): string | undefined {
  return stack.at(-2)
}

let committed: (() => void) | null = null

/** Called by PageTransition after a route change has been committed to the DOM. */
export function notifyPathCommitted() {
  committed?.()
  committed = null
}

/** Which of goBack's own transitions is running ("swipe" after an edge swipe); PageTransition styles it. */
export function manualBackKind() {
  return manualBack
}

type BackOptions = {
  /** The element the swipe dragged; put back in place once the previous screen is in. */
  swiped?: HTMLElement
  /** The swipe already slid the page away: go back without a transition. */
  animated?: boolean
  /** Runs once the previous screen is in the DOM, before it is painted. */
  onCommitted?: () => void
}
type Back = { go: (opts?: BackOptions) => void }
let current: Back | null = null

/** The back action of the screen on show, if it has a back button (for the edge swipe). */
export function currentBack(): Back | null {
  return current
}

/**
 * Back one step with the slide-back animation; `fallback` when there is no history (opened from a link).
 * A screen that calls this also goes back with an edge swipe (useSwipeBack in components/SwipeBack.tsx).
 */
export function useGoBack(fallback: string) {
  const router = useRouter()
  const go = ({ swiped, animated, onCommitted }: BackOptions = {}) => {
    const nav = () => (window.history.length > 1 ? router.back() : router.replace(fallback))
    const reset = () => {
      if (swiped) {
        swiped.style.transform = ""
        swiped.style.transition = ""
        swiped.style.viewTransitionName = ""
      }
      onCommitted?.()
    }
    const once = () => {
      let ran = false
      return () => {
        if (!ran) reset()
        ran = true
      }
    }
    if (animated || !document.startViewTransition || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const done = once()
      committed = done
      // Never leave the page dragged away if the route somehow doesn't change.
      setTimeout(done, 800)
      return nav()
    }
    manualBack = swiped ? "swipe" : "pop"
    // Snapshot the dragged page on its own, where the finger left it, so it can carry on off-screen.
    if (swiped) swiped.style.viewTransitionName = "swipe-page"
    const vt = document.startViewTransition(
      () =>
        new Promise<void>((resolve) => {
          const finish = once()
          const done = () => {
            finish()
            resolve()
          }
          committed = done
          // Never hold the page frozen if the route somehow doesn't change.
          setTimeout(done, 800)
          nav()
        }),
    )
    void vt.finished.finally(() => {
      manualBack = null
    })
  }
  // Read through a ref, so the registered action always has this render's router and fallback.
  const latest = useRef(go)
  useEffect(() => {
    latest.current = go
  })
  useEffect(() => {
    const back: Back = { go: (opts) => latest.current(opts) }
    current = back
    return () => {
      if (current === back) current = null
    }
  }, [])
  return () => go()
}
