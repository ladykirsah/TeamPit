/**
 * Cookie consent (owner, 12 Dec 2026): a banner on the first visit, then "track everything we can"
 * for visitors who say yes. Thai PDPA: nothing beyond the anonymous daily count (see /api/track)
 * runs until the visitor taps a choice.
 *
 * The choice lives in one first-party cookie so the server can read it too (`/api/collect` refuses
 * events from a browser that has not said yes to analytics). Format: `v1.a1.m0.<epoch-ms>`.
 * It is kept 12 months, then the banner asks again.
 */

export const CONSENT_COOKIE = "ap_consent";
export const VISITOR_COOKIE = "ap_vid";
export const CONSENT_MAX_AGE = 365 * 24 * 60 * 60; // seconds
/** Fired on window whenever the visitor saves a choice, so trackers can start or stop at once. */
export const CONSENT_EVENT = "ap-consent";
/** Fired by the "ตั้งค่าคุกกี้" links to reopen the settings sheet. */
export const CONSENT_OPEN_EVENT = "ap-consent-open";

export interface Consent {
  analytics: boolean;
  marketing: boolean;
  /** When the choice was made, epoch ms. */
  at: number;
}

export function serializeConsent(c: Consent): string {
  return `v1.a${c.analytics ? 1 : 0}.m${c.marketing ? 1 : 0}.${Math.floor(c.at)}`;
}

/** null = no valid choice yet (show the banner). Anything malformed counts as no choice. */
export function parseConsent(value: string | null | undefined): Consent | null {
  if (!value) return null;
  const m = /^v1\.a([01])\.m([01])\.(\d{1,15})$/.exec(value.trim());
  if (!m) return null;
  return { analytics: m[1] === "1", marketing: m[2] === "1", at: Number(m[3]) };
}

/** The value of one cookie out of a Cookie header / document.cookie string. */
export function readCookie(header: string | null | undefined, name: string): string | null {
  if (!header) return null;
  for (const part of header.split(";")) {
    const i = part.indexOf("=");
    if (i < 0) continue;
    if (part.slice(0, i).trim() === name) {
      try {
        return decodeURIComponent(part.slice(i + 1).trim());
      } catch {
        return null;
      }
    }
  }
  return null;
}

/** A visitor id we issued: 32 hex characters, nothing else is accepted from a browser. */
export function isVisitorId(v: string | null | undefined): v is string {
  return typeof v === "string" && /^[0-9a-f]{32}$/.test(v);
}

// ---- browser half -------------------------------------------------------------------------------

function setCookie(name: string, value: string, maxAge: number): void {
  const secure =
    typeof location !== "undefined" && location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${name}=${encodeURIComponent(value)}; Max-Age=${maxAge}; Path=/; SameSite=Lax${secure}`;
}

export function getConsent(): Consent | null {
  if (typeof document === "undefined") return null;
  return parseConsent(readCookie(document.cookie, CONSENT_COOKIE));
}

export function saveConsent(analytics: boolean, marketing: boolean): Consent {
  const c: Consent = { analytics, marketing, at: Date.now() };
  setCookie(CONSENT_COOKIE, serializeConsent(c), CONSENT_MAX_AGE);
  if (!analytics) setCookie(VISITOR_COOKIE, "", 0); // a "no" forgets the id we gave them
  window.dispatchEvent(new CustomEvent(CONSENT_EVENT, { detail: c }));
  return c;
}

/** The visitor id, made on first use. Only ever called after analytics consent. */
export function visitorId(): string {
  const have = readCookie(document.cookie, VISITOR_COOKIE);
  if (isVisitorId(have)) {
    setCookie(VISITOR_COOKIE, have, CONSENT_MAX_AGE);
    return have;
  }
  const id = crypto.randomUUID().replace(/-/g, "");
  setCookie(VISITOR_COOKIE, id, CONSENT_MAX_AGE);
  return id;
}

export function openConsentSettings(): void {
  window.dispatchEvent(new Event(CONSENT_OPEN_EVENT));
}
