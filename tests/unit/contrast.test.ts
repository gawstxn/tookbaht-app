import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"

const css = readFileSync(new URL("../../app/globals.css", import.meta.url), "utf8")

/** Custom properties declared in the block whose selector is exactly `selector`. */
function block(selector: string): Record<string, string> {
  const start = css.indexOf(`${selector} {`)
  if (start < 0) return {}
  const body = css.slice(start + selector.length + 2, css.indexOf("}", start))
  const vars: Record<string, string> = {}
  for (const m of body.matchAll(/--color-([\w-]+):\s*(#[0-9a-fA-F]{6})/g)) vars[m[1]] = m[2]
  return vars
}

const base = block("@theme")
const dark = block(':root[data-theme="dark"]')
const lime = block(':root[data-accent="lime"]')
const darkLime = block(':root[data-theme="dark"][data-accent="lime"]')
const COMBOS = {
  "purple light": { ...base },
  "purple dark": { ...base, ...dark },
  "lime light": { ...base, ...lime },
  "lime dark": { ...base, ...dark, ...lime, ...darkLime },
}

const lum = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const ratio = (a: string, b: string) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

describe("accent colours stay readable", () => {
  for (const [name, c] of Object.entries(COMBOS)) {
    it(`${name}: text on the accent, accent ink on its tint, accent on the dark cards`, () => {
      expect(ratio(c["accent"], c["on-accent"])).toBeGreaterThanOrEqual(4.5)
      expect(ratio(c["accent-ink"], c["accent-tint"])).toBeGreaterThanOrEqual(4.5)
      expect(ratio(c["accent-on-hero"], c["hero"])).toBeGreaterThanOrEqual(4.5)
    })
  }
  // Lime is the old colour kept by choice: it was always a fill under dark text, never a mark on the page.
  for (const name of ["purple light", "purple dark"] as const) {
    it(`${name}: the accent stands out on the page`, () => {
      const c = COMBOS[name]
      expect(ratio(c["accent"], c["paper"])).toBeGreaterThanOrEqual(3)
    })
  }
})
