/** The app's main colour, picked per device like the theme: purple by default, or the original lime. */
export type Accent = "purple" | "lime"
export const ACCENT_STORAGE_KEY = "tookbaht-accent"

/**
 * Runs inline in <head> before first paint (with the theme's boot script) so a
 * lime user never sees a purple flash. Keep it dependency-free; it is serialised into the page.
 */
export const ACCENT_BOOT_SCRIPT = `(function(){try{document.documentElement.dataset.accent=localStorage.getItem("${ACCENT_STORAGE_KEY}")==="lime"?"lime":"purple"}catch(e){}})()`

export function accentPref(): Accent {
  try {
    return localStorage.getItem(ACCENT_STORAGE_KEY) === "lime" ? "lime" : "purple"
  } catch {
    return "purple"
  }
}

export function setAccentPref(accent: Accent) {
  try {
    localStorage.setItem(ACCENT_STORAGE_KEY, accent)
  } catch {
    // Not persisted; still switch for this session.
  }
  document.documentElement.dataset.accent = accent
}
