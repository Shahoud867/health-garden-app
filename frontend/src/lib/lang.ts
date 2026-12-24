import type { Lang } from "../types"

/**
 * The chosen language survives a reload (N25). The device's own choice wins;
 * a new device with no saved choice takes the language saved on the profile.
 * localStorage can throw in some private modes, so every access is guarded.
 */
const KEY = "hg_lang"

export function savedLang(): Lang | null {
  try {
    const v = localStorage.getItem(KEY)
    return v === "ur" || v === "en" ? v : null
  } catch {
    return null
  }
}

export function saveLang(lang: Lang): void {
  try {
    localStorage.setItem(KEY, lang)
  } catch {
    // Not saved on this device; the profile copy still applies after sign-in.
  }
}

/** Sets the page direction and language attributes for screen readers and RTL. */
export function applyLang(lang: Lang): void {
  document.documentElement.dir = lang === "ur" ? "rtl" : "ltr"
  document.documentElement.lang = lang
}
