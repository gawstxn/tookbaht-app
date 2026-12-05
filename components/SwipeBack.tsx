"use client"

import { useEffect } from "react"
import { currentBack, manualBackKind, previousPath } from "@/lib/nav"
import { pageSnapshot, type PageSnapshot } from "@/lib/pageSnapshots"
import {
  blocksSwipe,
  dragIntent,
  settleDuration,
  shouldCommit,
  swipeSupported,
  underOffset,
  type TouchedElement,
} from "@/lib/swipeBack"

const EASE = "cubic-bezier(0.2, 0.8, 0.2, 1)"

/** The touched element and its ancestors up to (not including) `page`, as blocksSwipe reads them. */
function touchedPath(target: EventTarget | null, page: HTMLElement): TouchedElement[] {
  const path: TouchedElement[] = []
  for (let el = target instanceof Element ? target : null; el && el !== page; el = el.parentElement) {
    const html = el as HTMLElement
    const overflowX = getComputedStyle(el).overflowX
    path.push({
      editable: el.matches("input, textarea, [contenteditable]:not([contenteditable='false'])"),
      optOut: html.dataset?.noSwipeBack !== undefined,
      scrollsX: (overflowX === "auto" || overflowX === "scroll") && el.scrollWidth > el.clientWidth + 1,
      scrollLeft: el.scrollLeft,
    })
  }
  return path
}

/**
 * Swipe right anywhere on a screen to go back, like iOS, on every screen with
 * a back button (those that call useGoBack). Text fields keep their drags, a
 * sideways scroller (chip rows) scrolls back to its start first, and anything
 * marked data-no-swipe-back is left alone. The page follows the finger over a copy
 * of the screen it goes back to (lib/pageSnapshots), which slides in from a
 * third to the left and brightens, with a soft shadow along the page's edge.
 * Letting go past a third of the width, or with a flick, slides the page off
 * and swaps in the real previous screen; otherwise it springs back.
 * Only transform and opacity change per frame, so the drag stays on the compositor.
 *
 * `content` is the element holding the page; `under` an empty element placed
 * before it, for the layer underneath (styles in globals.css, .swipe-under).
 */
export function useSwipeBack(
  content: React.RefObject<HTMLDivElement | null>,
  under: React.RefObject<HTMLDivElement | null>,
) {
  useEffect(() => {
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (navigator as { standalone?: boolean }).standalone === true
    if (!swipeSupported({ ua: navigator.userAgent, maxTouchPoints: navigator.maxTouchPoints, standalone })) return

    let startX = 0
    let startY = 0
    let dx = 0
    let width = 1
    let intent: ReturnType<typeof dragIntent> = "pending"
    // Recent positions, for the speed when the finger lifts.
    let lastX = 0
    let lastT = 0
    let speed = 0
    let frame = 0
    let settling = false
    let shot: PageSnapshot | undefined
    let layer: HTMLDivElement | null = null
    let dim: HTMLDivElement | null = null
    let shadow: HTMLDivElement | null = null

    const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches

    /** Fill the layer underneath with the previous screen (if a copy exists), the dim and the shadow. */
    const buildUnder = () => {
      const box = under.current
      if (!box) return
      shot = pageSnapshot(previousPath())
      layer = document.createElement("div")
      layer.className = "swipe-under-page"
      if (shot) {
        const scroller = document.createElement("div")
        scroller.className = "swipe-under-scroll"
        scroller.style.top = `${-shot.scrollY}px`
        scroller.append(shot.node)
        layer.append(scroller)
      }
      dim = document.createElement("div")
      dim.className = "swipe-under-dim"
      shadow = document.createElement("div")
      shadow.className = "swipe-shadow"
      box.replaceChildren(layer, dim, shadow)
      box.hidden = false
    }

    const clearUnder = () => {
      const box = under.current
      if (box) {
        box.hidden = true
        box.replaceChildren()
      }
      layer = dim = shadow = null
      shot = undefined
    }

    /** Put every moving part where a drag of `x` px puts it. */
    const place = (x: number) => {
      const p = x / width
      const node = content.current
      if (node) node.style.transform = `translateX(${x}px)`
      if (layer) layer.style.transform = `translateX(${underOffset(p) * 100}%)`
      if (dim) dim.style.opacity = String(1 - p)
      if (shadow) {
        shadow.style.transform = `translateX(${x}px)`
        shadow.style.opacity = String(1 - p)
      }
    }

    const setTransition = (value: string) => {
      for (const n of [content.current, layer, dim, shadow]) if (n) n.style.transition = value
    }

    const paint = () => {
      frame = 0
      place(dx)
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
        const node = content.current
        width = node?.offsetWidth || window.innerWidth
        buildUnder()
        setTransition("none")
      }
      // Ours now: keep the page from scrolling under the finger.
      if (e.cancelable) e.preventDefault()
      dx = Math.min(width, Math.max(0, mx))
      const now = e.timeStamp
      if (now > lastT) speed = speed * 0.2 + ((touch.clientX - lastX) / (now - lastT)) * 0.8
      lastX = touch.clientX
      lastT = now
      if (!frame) frame = requestAnimationFrame(paint)
    }

    /** Animate everything to a drag of `to` px, then run `then`. */
    const settle = (to: number, then: () => void) => {
      const node = content.current
      if (!node || reduced()) {
        place(to)
        return then()
      }
      settling = true
      const ms = settleDuration(to - dx, speed)
      setTransition(`transform ${ms}ms ${EASE}, opacity ${ms}ms ${EASE}`)
      // Two frames: the transition must be in place before the target is set.
      requestAnimationFrame(() => place(to))
      let finished = false
      const finish = () => {
        if (finished) return
        finished = true
        node.removeEventListener("transitionend", onEnd)
        settling = false
        then()
      }
      const onEnd = (e: TransitionEvent) => {
        if (e.target === node && e.propertyName === "transform") finish()
      }
      node.addEventListener("transitionend", onEnd)
      setTimeout(finish, ms + 80)
    }

    const onEnd = () => {
      const node = content.current
      const wasSwipe = intent === "swipe"
      stop()
      if (!wasSwipe || !node) return
      cancelAnimationFrame(frame)
      frame = 0
      const back = currentBack()
      if (!back || !shouldCommit(dx, width, speed)) {
        // Spring back.
        return settle(0, () => {
          setTransition("")
          node.style.transform = ""
          clearUnder()
        })
      }
      if (!shot) {
        // No copy of the previous screen: slide the page off over the real one as it comes in.
        place(dx)
        clearUnder()
        return back.go({ swiped: node })
      }
      // Slide the page off over the copy, then swap in the real screen before the next paint.
      const scrollY = shot.scrollY
      settle(width, () =>
        back.go({
          swiped: node,
          animated: true,
          onCommitted: () => {
            clearUnder()
            window.scrollTo(0, scrollY)
          },
        }),
      )
    }

    // The system took the touch (a call, a notification): never go back on that.
    const onCancel = () => {
      speed = -Infinity
      onEnd()
    }

    // The move listener can't be passive (it stops the scroll), so it is only
    // attached while a touch could still become a swipe, and dropped as soon as
    // the drag turns out to be a scroll.
    const stop = () => {
      document.removeEventListener("touchmove", onMove)
      document.removeEventListener("touchend", onEnd)
      document.removeEventListener("touchcancel", onCancel)
    }

    const onStart = (e: TouchEvent) => {
      const node = content.current
      const touch = e.touches[0]
      if (e.touches.length !== 1 || !touch || !node || !currentBack() || settling) return
      // Not while a sheet or the lock screen is up, or a transition is running.
      const root = document.documentElement
      if (document.querySelector('[aria-modal="true"]') || "locked" in root.dataset || manualBackKind()) return
      if (blocksSwipe(touchedPath(e.target, node))) return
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
  }, [content, under])
}
