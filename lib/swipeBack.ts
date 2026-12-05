/*
 * Swipe right anywhere on a screen to go back (see useSwipeBack in components/SwipeBack.tsx).
 * Pure decisions only, so they can be unit tested: what may take the drag
 * instead, when a drag counts as sideways, and whether letting go finishes it.
 */

/** Movement before deciding whether the drag is sideways or a scroll. */
export const SLOP = 10
/** Fraction of the width past which letting go goes back. */
export const COMMIT_FRACTION = 0.35
/** A flick this fast (px/ms) to the right goes back even when short. */
export const FLICK_SPEED = 0.5
/** ...as long as it travelled at least this far. */
export const FLICK_MIN = 40

/** A drag counts as sideways when it is this many times wider than tall (about 34 degrees or flatter). */
export const SIDEWAYS = 1.5

/** "pending" until the finger moves past SLOP; then "swipe" for a clearly rightward drag, otherwise "scroll". */
export function dragIntent(dx: number, dy: number): "pending" | "swipe" | "scroll" {
  if (Math.hypot(dx, dy) < SLOP) return "pending"
  return dx > 0 && dx > Math.abs(dy) * SIDEWAYS ? "swipe" : "scroll"
}

/**
 * What a touch landed on, from the touched element up to the page: whether
 * any of them keeps a rightward drag for itself instead of going back.
 */
export type TouchedElement = {
  /** A text field: dragging moves the cursor or selects. */
  editable: boolean
  /** Marked data-no-swipe-back. */
  optOut: boolean
  /** Scrolls sideways (overflow-x auto / scroll with more content than room). */
  scrollsX: boolean
  scrollLeft: number
}

/** Like iOS: a sideways scroller takes the drag until it is back at its start, then the swipe goes back. */
export function blocksSwipe(path: readonly TouchedElement[]): boolean {
  return path.some((el) => el.editable || el.optOut || (el.scrollsX && el.scrollLeft > 1))
}

/** Whether letting go after dragging `dx` px of `width`, moving at `speed` px/ms (rightward positive), goes back. */
export function shouldCommit(dx: number, width: number, speed: number): boolean {
  // Flicking back to the left cancels even past the threshold, as on iOS.
  if (speed < -FLICK_SPEED) return false
  if (dx >= width * COMMIT_FRACTION) return true
  return speed >= FLICK_SPEED && dx >= FLICK_MIN
}

/**
 * Whether the app should offer its own swipe. In Safari's browser tabs
 * (not installed to the home screen) Safari already swipes back itself.
 */
export function swipeSupported({
  ua,
  maxTouchPoints,
  standalone,
}: {
  ua: string
  maxTouchPoints: number
  standalone: boolean
}): boolean {
  const ios = /iP(hone|ad|od)/.test(ua) || (/Macintosh/.test(ua) && maxTouchPoints > 1)
  return standalone || !ios
}

/**
 * The screens behind the current one after moving to `path`: popping back to
 * the screen before removes the top, anything else adds one (capped at 50).
 */
export function nextStack(stack: readonly string[], path: string, traversing: boolean): string[] {
  if (stack.at(-1) === path) return [...stack]
  if (traversing && stack.at(-2) === path) return stack.slice(0, -1)
  return [...stack, path].slice(-50)
}

/** Where the screen underneath sits (fraction of the width, negative is left) at drag progress `p` (0–1). */
export const PARALLAX = 0.3
export function underOffset(p: number): number {
  return -PARALLAX * (1 - Math.min(1, Math.max(0, p)))
}

/** How long (ms) the page takes to finish sliding `distance` px after the finger lifts at `speed` px/ms. */
export function settleDuration(distance: number, speed: number): number {
  const v = Math.abs(speed)
  const ms = v > 0.3 ? Math.abs(distance) / v : 300
  return Math.round(Math.min(320, Math.max(160, ms)))
}
