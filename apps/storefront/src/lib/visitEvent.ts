/**
 * Full visitor journey (owner, 12 Dec 2026: "track everything we can on every visitor"), recorded
 * ONLY for browsers that said yes to analytics cookies. The anonymous daily count in
 * /api/track keeps running for everyone; this is the detailed layer on top.
 *
 * `/api/collect` is public, so everything a browser sends is narrowed here first.
 */

export const VISIT_KINDS = [
  "page_view",
  "product_view",
  "click",
  "add_to_cart",
  "checkout_start",
  "search",
  "tap",
  "scroll",
  "page_time",
  "consent",
] as const;
export type VisitKind = (typeof VISIT_KINDS)[number];

export interface VisitEventInput {
  kind: VisitKind;
  visitorId: string;
  sessionId: string;
  path: string | null;
  query: string | null;
  title: string | null;
  productId: string | null;
  /** Small free detail: search words, tapped label, scroll %, seconds on page… */
  detail: string | null;
  referrer: string | null;
  utmSource: string | null;
  utmMedium: string | null;
  utmCampaign: string | null;
  utmTerm: string | null;
  utmContent: string | null;
  /** gclid / fbclid / ttclid / ldtag_cl, as "name:value". */
  clickId: string | null;
  screen: string | null;
  lang: string | null;
}

const str = (v: unknown, max: number): string | null =>
  typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null;

/** Order-status links carry ?phone=; the journey never keeps the number (it is not on /privacy). */
const noPhone = (v: string | null): string | null => v && v.replace(/([?&]phone=)[^&]*/gi, "$1-");

const VID = /^[0-9a-f]{32}$/;
const SID = /^[0-9a-f]{16,32}$/;

export function parseVisitBody(body: unknown): VisitEventInput | null {
  if (!body || typeof body !== "object") return null;
  const b = body as Record<string, unknown>;
  if (typeof b.kind !== "string" || !(VISIT_KINDS as readonly string[]).includes(b.kind))
    return null;
  if (typeof b.visitorId !== "string" || !VID.test(b.visitorId)) return null;
  if (typeof b.sessionId !== "string" || !SID.test(b.sessionId)) return null;
  const path = str(b.path, 256);
  return {
    kind: b.kind as VisitKind,
    visitorId: b.visitorId,
    sessionId: b.sessionId,
    path: path && path.startsWith("/") ? path : null,
    query: noPhone(str(b.query, 512)),
    title: str(b.title, 200),
    productId: str(b.productId, 64),
    detail: noPhone(str(b.detail, 300)),
    referrer: noPhone(str(b.referrer, 512)),
    utmSource: str(b.utmSource, 100),
    utmMedium: str(b.utmMedium, 100),
    utmCampaign: str(b.utmCampaign, 150),
    utmTerm: str(b.utmTerm, 150),
    utmContent: str(b.utmContent, 150),
    clickId: str(b.clickId, 300),
    screen: b.screen && /^\d{2,5}x\d{2,5}$/.test(String(b.screen)) ? String(b.screen) : null,
    lang: str(b.lang, 20),
  };
}

export interface Device {
  type: "phone" | "tablet" | "computer";
  os: string;
  browser: string;
}

/** A plain reading of the user-agent. Good enough for "iPhone + Safari", not a fingerprint. */
export function deviceFromUA(ua: string): Device {
  const os = /iPhone|iPod/.test(ua)
    ? "iOS"
    : /iPad/.test(ua) || (/Macintosh/.test(ua) && /Mobile/.test(ua))
      ? "iPadOS"
      : /Android/.test(ua)
        ? "Android"
        : /Windows/.test(ua)
          ? "Windows"
          : /Mac OS X|Macintosh/.test(ua)
            ? "macOS"
            : /Linux/.test(ua)
              ? "Linux"
              : "other";
  const browser = /\bLine\//.test(ua)
    ? "LINE"
    : /FBAN|FBAV|FB_IAB/.test(ua)
      ? "Facebook"
      : /Instagram/.test(ua)
        ? "Instagram"
        : /TikTok|musical_ly|BytedanceWebview/.test(ua)
          ? "TikTok"
          : /SamsungBrowser/.test(ua)
            ? "Samsung"
            : /Edg\//.test(ua)
              ? "Edge"
              : /CriOS|Chrome\//.test(ua)
                ? "Chrome"
                : /FxiOS|Firefox\//.test(ua)
                  ? "Firefox"
                  : /Safari\//.test(ua)
                    ? "Safari"
                    : "other";
  const type =
    os === "iPadOS" || (/Android/.test(ua) && !/Mobile/.test(ua))
      ? "tablet"
      : os === "iOS" || os === "Android" || /Mobile/.test(ua)
        ? "phone"
        : "computer";
  return { type, os, browser };
}

const CLICK_IDS = ["gclid", "gbraid", "wbraid", "fbclid", "ttclid", "ldtag_cl", "msclkid"];

/** UTM tags and the first ad click id found in a page's query string. */
export function campaignFrom(search: string): {
  utmSource: string | null;
  utmMedium: string | null;
  utmCampaign: string | null;
  utmTerm: string | null;
  utmContent: string | null;
  clickId: string | null;
} {
  const q = new URLSearchParams(search);
  const g = (k: string) => q.get(k)?.trim().slice(0, 150) || null;
  const idName = CLICK_IDS.find((k) => q.get(k));
  return {
    utmSource: g("utm_source"),
    utmMedium: g("utm_medium"),
    utmCampaign: g("utm_campaign"),
    utmTerm: g("utm_term"),
    utmContent: g("utm_content"),
    clickId: idName ? `${idName}:${q.get(idName)!.slice(0, 280)}` : null,
  };
}
