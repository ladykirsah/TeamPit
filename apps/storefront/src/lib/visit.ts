"use client";

import { getConsent, visitorId } from "./consent";
import { campaignFrom, type VisitKind } from "./visitEvent";

/**
 * Client half of the detailed journey. Sends nothing unless the visitor said yes to analytics.
 * Fire-and-forget like track(): never throws, never makes the page wait.
 */

const SID_KEY = "ap_sid";
const ARRIVAL_KEY = "ap_arrival";

function sessionId(): string {
  try {
    let id = sessionStorage.getItem(SID_KEY);
    if (!id || !/^[0-9a-f]{16,32}$/.test(id)) {
      id = crypto.randomUUID().replace(/-/g, "").slice(0, 24);
      sessionStorage.setItem(SID_KEY, id);
    }
    return id;
  } catch {
    return "0000000000000000";
  }
}

/** Where this tab session came from: kept from its first page so later events carry it too. */
function arrival(): Record<string, string | null> {
  try {
    const kept = sessionStorage.getItem(ARRIVAL_KEY);
    const camp = campaignFrom(location.search);
    const tagged = Object.values(camp).some(Boolean);
    // A new ad or tagged link mid-session wins; otherwise keep the first page's arrival.
    if (kept && !tagged) return JSON.parse(kept);
    const a = {
      referrer: (kept && JSON.parse(kept).referrer) || document.referrer || null,
      ...camp,
    };
    sessionStorage.setItem(ARRIVAL_KEY, JSON.stringify(a));
    return a;
  } catch {
    return {};
  }
}

/** An old order link carries the customer's phone number; it is never kept with a visit. */
export const withoutPhone = (q: string): string => q.replace(/([?&])phone=[^&]*/g, "$1phone=");

function readable(q: string): string {
  try {
    return decodeURIComponent(q.replace(/\+/g, " "));
  } catch {
    return q;
  }
}

export interface VisitExtra {
  productId?: string | null;
  detail?: string | null;
}

export function visit(kind: VisitKind, extra: VisitExtra = {}): void {
  if (typeof window === "undefined") return;
  try {
    if (!getConsent()?.analytics) return;
    const body = JSON.stringify({
      kind,
      visitorId: visitorId(),
      sessionId: sessionId(),
      path: location.pathname,
      query: readable(withoutPhone(location.search)) || null,
      title: document.title || null,
      productId: extra.productId ?? null,
      detail: extra.detail ?? null,
      screen: `${screen.width}x${screen.height}`,
      lang: navigator.language || null,
      ...arrival(),
    });
    if (navigator.sendBeacon) {
      navigator.sendBeacon("/api/collect", new Blob([body], { type: "application/json" }));
      return;
    }
    void fetch("/api/collect", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body,
      keepalive: true,
    }).catch(() => {});
  } catch {
    // never break a page for a metric
  }
}
