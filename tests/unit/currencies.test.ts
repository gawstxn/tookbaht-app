import { describe, expect, it } from "vitest"
import { formatForeign, formatRate } from "@/lib/currencies"

describe("original amounts of older entries", () => {
  it("formats with the currency's symbol and decimals", () => {
    expect(formatForeign(3000, "JPY")).toBe("¥3,000")
    expect(formatForeign(45000.4, "KRW")).toBe("₩45,000")
    expect(formatForeign(12.5, "EUR")).toBe("€12.50")
    expect(formatForeign(21.4, "USD")).toBe("US$21.40")
  })

  it("shows enough digits of the rate for small currencies", () => {
    expect(formatRate(33.48)).toBe("33.48")
    expect(formatRate(4.5678)).toBe("4.57")
    expect(formatRate(0.21398)).toBe("0.2140")
    expect(formatRate(0.0020123)).toBe("0.002012")
  })
})
