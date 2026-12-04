import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { ACCENT_BOOT_SCRIPT, ACCENT_STORAGE_KEY, accentPref, setAccentPref } from "@/lib/accent"

let store: Record<string, string>
let html: { dataset: Record<string, string> }

beforeEach(() => {
  store = {}
  html = { dataset: {} }
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => store[k] ?? null,
    setItem: (k: string, v: string) => void (store[k] = v),
  })
  vi.stubGlobal("document", { documentElement: html })
})
afterEach(() => vi.unstubAllGlobals())

describe("accent colour", () => {
  it("is purple unless lime was picked on this device", () => {
    expect(accentPref()).toBe("purple")
    store[ACCENT_STORAGE_KEY] = "lime"
    expect(accentPref()).toBe("lime")
    store[ACCENT_STORAGE_KEY] = "garbage"
    expect(accentPref()).toBe("purple")
  })

  it("remembers the pick and switches the page", () => {
    setAccentPref("lime")
    expect(store[ACCENT_STORAGE_KEY]).toBe("lime")
    expect(html.dataset.accent).toBe("lime")
    setAccentPref("purple")
    expect(html.dataset.accent).toBe("purple")
  })

  it("sets the colour before the first paint", () => {
    store[ACCENT_STORAGE_KEY] = "lime"
    new Function(ACCENT_BOOT_SCRIPT)()
    expect(html.dataset.accent).toBe("lime")
  })
})
