import { PREF, movePrefs } from "@/lib/prefNames";

/**
 * The web build of prefs.ts. Language, theme and the session token go in localStorage.
 *
 * The token used to live in memory only, so every page refresh signed the owner out (owner,
 * 6 Dec 2026: "make the login stay longer"). Kept in localStorage it survives refreshes and closing
 * the browser; the API still checks it on every launch, renews it for 2 days on use, and signing out
 * removes it. Accepted risk: a script running on the page could read it.
 */
export async function readPref(key: string): Promise<string | null> {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export async function writePref(key: string, value: string | null): Promise<void> {
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
  } catch {
    // Private mode or blocked storage: the choice is simply not remembered.
  }
}

/** Moves values saved under the old kira_ names to their teampit_ names; run once, before any read. */
export const migratePrefs = () =>
  movePrefs({
    get: async (k) => window.localStorage.getItem(k),
    set: async (k, v) => window.localStorage.setItem(k, v),
    remove: async (k) => window.localStorage.removeItem(k),
  });

export const readToken = () => readPref(PREF.staff);
export const writeToken = (token: string | null) => writePref(PREF.staff, token);
