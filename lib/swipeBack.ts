/*
 * Edge swipe to go back (see useSwipeBack in components/AppShell.tsx).
 * Pure decisions only, so they can be unit tested: where a swipe may start,
 * when a drag counts as sideways, and whether letting go finishes it.
 */

/** A swipe starts within this many px of the left edge of the app. */
export const EDGE = 28
/** Movement before deciding whether the drag is sideways or a scroll. */
export const SLOP = 10
/** Fraction of the width past which letting go goes back. */
export const COMMIT_FRACTION = 0.35
/** A flick this fast (px/ms) to the right goes back even when short. */
export const FLICK_SPEED = 0.5
/** ...as long as it travelled at least this far. */
export const FLICK_MIN = 40

/** True when a touch at `x` (viewport px) starts in the left edge of an app column that begins at `left`. */
export function startsAtEdge(x: number, left: number): boolean {
  return x >= left && x - left <= EDGE
}

/** "pending" until the finger moves past SLOP; then "swipe" for a mostly-rightward drag, otherwise "scroll". */
export function dragIntent(dx: number, dy: number): "pending" | "swipe" | "scroll" {
  if (Math.hypot(dx, dy) < SLOP) return "pending"
  return dx > 0 && dx > Math.abs(dy) ? "swipe" : "scroll"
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
