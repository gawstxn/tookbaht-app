import { describe, expect, it } from "vitest"
import { FEATURES } from "@/lib/features"
import { OFFLINE_PAGES } from "@/lib/offlineScreens"

describe("screens kept offline", () => {
  it("keeps every tab and every screen the Features tab lists", () => {
    for (const path of ["/", "/features", "/calendar", "/profile", "/settings", ...FEATURES.map((f) => f.route)])
      expect(OFFLINE_PAGES).toContain(path)
  })
})
