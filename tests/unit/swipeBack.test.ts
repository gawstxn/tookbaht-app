import { describe, expect, it } from "vitest"
import {
  dragIntent,
  nextStack,
  settleDuration,
  shouldCommit,
  blocksSwipe,
  swipeSupported,
  underOffset,
} from "@/lib/swipeBack"

describe("blocksSwipe", () => {
  const plain = { editable: false, optOut: false, scrollsX: false, scrollLeft: 0 }
  it("lets ordinary content go back", () => {
    expect(blocksSwipe([plain, plain])).toBe(false)
  })
  it("leaves text fields and opted-out elements alone", () => {
    expect(blocksSwipe([{ ...plain, editable: true }, plain])).toBe(true)
    expect(blocksSwipe([plain, { ...plain, optOut: true }])).toBe(true)
  })
  it("lets a sideways scroller scroll back first, then goes back from its start", () => {
    expect(blocksSwipe([plain, { ...plain, scrollsX: true, scrollLeft: 120 }])).toBe(true)
    expect(blocksSwipe([plain, { ...plain, scrollsX: true, scrollLeft: 0 }])).toBe(false)
  })
})

describe("dragIntent", () => {
  it("waits until the finger has moved a little", () => {
    expect(dragIntent(3, 4)).toBe("pending")
  })
  it("treats mostly-rightward drags as a swipe", () => {
    expect(dragIntent(15, 5)).toBe("swipe")
  })
  it("leaves vertical, diagonal and leftward drags to scrolling", () => {
    expect(dragIntent(5, 20)).toBe("scroll")
    expect(dragIntent(14, 12)).toBe("scroll")
    expect(dragIntent(-15, 0)).toBe("scroll")
  })
})

describe("shouldCommit", () => {
  it("goes back past a third of the width", () => {
    expect(shouldCommit(160, 414, 0)).toBe(true)
    expect(shouldCommit(100, 414, 0)).toBe(false)
  })
  it("goes back on a quick flick", () => {
    expect(shouldCommit(60, 414, 0.8)).toBe(true)
    expect(shouldCommit(20, 414, 0.8)).toBe(false)
  })
  it("cancels when flicked back left", () => {
    expect(shouldCommit(300, 414, -0.8)).toBe(false)
  })
})

describe("swipeSupported", () => {
  const iphone = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15"
  it("is on in the installed app", () => {
    expect(swipeSupported({ ua: iphone, maxTouchPoints: 5, standalone: true })).toBe(true)
  })
  it("is off in Safari tabs, which swipe back themselves", () => {
    expect(swipeSupported({ ua: iphone, maxTouchPoints: 5, standalone: false })).toBe(false)
    expect(
      swipeSupported({ ua: "Mozilla/5.0 (Macintosh; Intel Mac OS X)", maxTouchPoints: 5, standalone: false }),
    ).toBe(false)
  })
  it("is on elsewhere", () => {
    expect(swipeSupported({ ua: "Mozilla/5.0 (Linux; Android 14)", maxTouchPoints: 5, standalone: false })).toBe(true)
  })
})

describe("nextStack", () => {
  it("adds screens as you go deeper", () => {
    expect(nextStack(["/"], "/accounts", false)).toEqual(["/", "/accounts"])
  })
  it("drops the top when popping back to the screen before", () => {
    expect(nextStack(["/", "/accounts", "/cashflow"], "/accounts", true)).toEqual(["/", "/accounts"])
  })
  it("treats a link to the screen before as a new screen", () => {
    expect(nextStack(["/", "/accounts"], "/", false)).toEqual(["/", "/accounts", "/"])
  })
  it("ignores staying on the same screen", () => {
    expect(nextStack(["/", "/accounts"], "/accounts", true)).toEqual(["/", "/accounts"])
  })
  it("keeps at most 50 screens", () => {
    const long = Array.from({ length: 50 }, (_, i) => `/p${i}`)
    expect(nextStack(long, "/next", false)).toHaveLength(50)
  })
})

describe("underOffset", () => {
  it("starts a third to the left and ends in place", () => {
    expect(underOffset(0)).toBeCloseTo(-0.3)
    expect(underOffset(0.5)).toBeCloseTo(-0.15)
    expect(underOffset(1)).toBeCloseTo(0)
    expect(underOffset(2)).toBeCloseTo(0)
  })
})

describe("settleDuration", () => {
  it("follows a fast finger, within limits", () => {
    expect(settleDuration(200, 1)).toBe(200)
    expect(settleDuration(400, 4)).toBe(160)
    expect(settleDuration(400, 0.1)).toBe(300)
    expect(settleDuration(1000, 0.5)).toBe(320)
  })
})
