/**
 * A page opened from a chat app (LINE, Messenger, Facebook, Instagram) runs in that app's own little
 * browser, which on Android usually cannot give the page the camera: สแกน then showed only
 * "แตะเพื่อให้แอปใช้กล้อง" and its button did nothing (staff's Android phone, 27 Dec 2026).
 */
export type InAppBrowser = "line" | "facebook" | "instagram" | "webview";

/** Which chat app's browser this is, from its user agent; null in Chrome, Safari or the app. */
export function inAppBrowser(ua: string): InAppBrowser | null {
  if (/\bLine\//i.test(ua)) return "line";
  if (/FBAN|FBAV|FB_IAB|FBIOS|Messenger|Orca-Android/i.test(ua)) return "facebook";
  if (/Instagram/i.test(ua)) return "instagram";
  if (/Android/i.test(ua) && /; wv\)/.test(ua)) return "webview";
  return null;
}

/**
 * The link that opens this same page outside the chat app: LINE opens its own pages in the phone's
 * browser when asked with openExternalBrowser=1; on Android any other app hands an intent link to
 * Chrome. null where no link can do it (an iPhone outside LINE): the words say how instead.
 */
export function openOutsideHref(kind: InAppBrowser, href: string, ua: string): string | null {
  if (kind === "line") {
    const url = new URL(href);
    url.searchParams.set("openExternalBrowser", "1");
    return url.toString();
  }
  if (!/Android/i.test(ua)) return null;
  const url = new URL(href);
  const rest = `${url.host}${url.pathname}${url.search}`;
  return `intent://${rest}#Intent;scheme=${url.protocol.replace(":", "")};package=com.android.chrome;end`;
}
