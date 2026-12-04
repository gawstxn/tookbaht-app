import { describe, expect, it } from "vitest"
import { dragIntent, shouldCommit, startsAtEdge, swipeSupported } from "@/lib/swipeBack"

describe("startsAtEdge", () => {
  it("accepts touches near the left edge of the app column", () => {
    expect(startsAtEdge(0, 0)).toBe(true)
    expect(startsAtEdge(20, 0)).toBe(true)
    expect(startsAtEdge(120, 100)).toBe(true)
  })
  it("rejects touches further in or outside the column", () => {
    expect(startsAtEdge(60, 0)).toBe(false)
    expect(startsAtEdge(50, 100)).toBe(false)
  })
})

describe("dragIntent", () => {
  it("waits until the finger has moved a little", () => {
    expect(dragIntent(3, 4)).toBe("pending")
  })
  it("treats mostly-rightward drags as a swipe", () => {
    expect(dragIntent(15, 5)).toBe("swipe")
  })
  it("leaves vertical and leftward drags to scrolling", () => {
    expect(dragIntent(5, 20)).toBe("scroll")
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
