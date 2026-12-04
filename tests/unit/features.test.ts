import { describe, expect, it } from "vitest"
import en from "@/lib/locales/en"
import th from "@/lib/locales/th"
import {
  DEFAULT_SHORTCUTS,
  FEATURES,
  MAX_SHORTCUTS,
  searchFeatures,
  shortcutIds,
  toggleShortcut,
  type Feature,
} from "@/lib/features"

const thName = (f: Feature) => `${th.features[f.id].name} ${th.features[f.id].desc}`

describe("shortcuts", () => {
  it("falls back to the defaults only when nothing was ever saved", () => {
    expect(shortcutIds(undefined)).toEqual(DEFAULT_SHORTCUTS)
    expect(shortcutIds("x")).toEqual(DEFAULT_SHORTCUTS)
    expect(shortcutIds([])).toEqual([])
  })

  it("drops unknown and repeated ids and keeps at most eight", () => {
    expect(shortcutIds(["tax", "nope", "tax", "tx"])).toEqual(["tax", "tx"])
    expect(shortcutIds(FEATURES.map((f) => f.id))).toHaveLength(MAX_SHORTCUTS)
  })

  it("adds a shortcut while there is room and removes one that is there", () => {
    expect(toggleShortcut(DEFAULT_SHORTCUTS, "tax")).toEqual(DEFAULT_SHORTCUTS)
    expect(toggleShortcut(["tx"], "tx")).toEqual([])
    expect(toggleShortcut(["tx"], "tax")).toEqual(["tx", "tax"])
  })
})

describe("features", () => {
  it("finds a feature by part of its name or description", () => {
    expect(searchFeatures("ภาษ", thName).map((f) => f.id)).toEqual(["tax"])
    expect(searchFeatures("  ", thName)).toHaveLength(FEATURES.length)
    expect(
      searchFeatures("BANK", (f) => `${en.features[f.id].name} ${en.features[f.id].desc}`).map((f) => f.id),
    ).toContain("check")
  })

  it("has a name, a short name and a description in both languages", () => {
    for (const f of FEATURES)
      for (const lang of [th, en]) {
        const copy = lang.features[f.id]
        expect([copy.name, copy.short, copy.desc].every(Boolean)).toBe(true)
      }
  })
})
