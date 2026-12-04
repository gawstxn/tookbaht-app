import type { IconName } from "@/components/ui/Icon"

/** Every screen the Features tab lists; also the ids home shortcuts are saved as (profiles.settings.shortcuts). */
export type FeatureId =
  "tx" | "acc" | "cats" | "subs" | "cash" | "check" | "goals" | "stats" | "year" | "tax" | "ious" | "trip"
export type FeatureGroup = "daily" | "monthly" | "plan" | "friends"
export type FeatureTone = "ink" | "income" | "expense" | "transfer" | "warn"

export interface Feature {
  id: FeatureId
  group: FeatureGroup
  route: string
  icon: IconName
  tone: FeatureTone
}

/** In the order the Features tab shows them; copy is under features.<id> in the locales. */
export const FEATURES: Feature[] = [
  { id: "tx", group: "daily", route: "/transactions", icon: "list", tone: "ink" },
  { id: "acc", group: "daily", route: "/accounts", icon: "card", tone: "transfer" },
  { id: "cats", group: "daily", route: "/categories", icon: "tag", tone: "ink" },
  { id: "subs", group: "monthly", route: "/subscriptions", icon: "repeat", tone: "expense" },
  { id: "cash", group: "monthly", route: "/cashflow", icon: "trend", tone: "income" },
  { id: "check", group: "monthly", route: "/accounts/check", icon: "check", tone: "income" },
  { id: "goals", group: "plan", route: "/goals", icon: "target", tone: "warn" },
  { id: "stats", group: "plan", route: "/insights", icon: "chart", tone: "transfer" },
  { id: "year", group: "plan", route: "/insights/year", icon: "calendar", tone: "ink" },
  { id: "tax", group: "plan", route: "/tax", icon: "percent", tone: "warn" },
  { id: "ious", group: "friends", route: "/ious", icon: "users", tone: "income" },
  { id: "trip", group: "friends", route: "/tags", icon: "globe", tone: "transfer" },
]
export const FEATURE_GROUPS: FeatureGroup[] = ["daily", "monthly", "plan", "friends"]

/** The circle behind a feature's icon. */
export const FEATURE_TONE: Record<FeatureTone, { fg: string; bg: string }> = {
  ink: { fg: "var(--color-ink)", bg: "var(--color-chip)" },
  income: { fg: "var(--color-income)", bg: "var(--color-income-tint)" },
  expense: { fg: "var(--color-expense)", bg: "var(--color-expense-tint)" },
  transfer: { fg: "var(--color-transfer)", bg: "var(--color-transfer-tint)" },
  warn: { fg: "var(--color-warn-ink)", bg: "var(--color-warn-tint)" },
}

export const DEFAULT_SHORTCUTS: FeatureId[] = ["tx", "acc", "subs", "goals", "stats", "cash", "ious", "trip"]
/** Two rows of four on Home; the database refuses more (profiles_settings_shortcuts). */
export const MAX_SHORTCUTS = 8

const byId = new Map(FEATURES.map((f) => [f.id, f]))
export const featureById = (id: FeatureId): Feature => byId.get(id)!

/**
 * The saved shortcuts, cleaned: the defaults when none were ever saved, an empty list when the user removed
 * them all, and without ids a later version dropped.
 */
export function shortcutIds(saved: unknown): FeatureId[] {
  if (!Array.isArray(saved)) return DEFAULT_SHORTCUTS
  const ids = saved.filter((id): id is FeatureId => byId.has(id as FeatureId))
  return [...new Set(ids)].slice(0, MAX_SHORTCUTS)
}

/** Remove the shortcut if it is there, else add it at the end while there is room. */
export function toggleShortcut(ids: FeatureId[], id: FeatureId): FeatureId[] {
  if (ids.includes(id)) return ids.filter((x) => x !== id)
  return ids.length < MAX_SHORTCUTS ? [...ids, id] : ids
}

/** Features whose text (name and description, in the user's language) holds the query, ignoring case. */
export function searchFeatures(query: string, text: (f: Feature) => string): Feature[] {
  const q = query.trim().toLowerCase()
  return q ? FEATURES.filter((f) => text(f).toLowerCase().includes(q)) : FEATURES
}
