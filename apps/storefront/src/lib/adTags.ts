"use client";

import { AD_IDS } from "./adIds";
import { getConsent, type Consent } from "./consent";

/**
 * Third-party tags (GA4, Google Ads, Meta Pixel, LINE Tag, TikTok Pixel), loaded only after the
 * matching consent and only when an ID is set in adIds.ts. Google tags use Consent Mode v2: the
 * default is "denied" and the visitor's choice updates it.
 */

type Fn = (...args: unknown[]) => void;
type W = Window & {
  dataLayer?: unknown[];
  gtag?: Fn;
  fbq?: Fn & { queue?: unknown[]; callMethod?: Fn; loaded?: boolean; version?: string; push?: Fn };
  _lt?: Fn & { q?: unknown[] };
  ttq?: Record<string, unknown> & { page?: Fn; track?: Fn };
};

const loaded = new Set<string>();

function script(src: string): void {
  if (loaded.has(src)) return;
  loaded.add(src);
  const s = document.createElement("script");
  s.async = true;
  s.src = src;
  document.head.appendChild(s);
}

function googleConsent(c: Consent): Record<string, string> {
  const g = (b: boolean) => (b ? "granted" : "denied");
  return {
    analytics_storage: g(c.analytics),
    ad_storage: g(c.marketing),
    ad_user_data: g(c.marketing),
    ad_personalization: g(c.marketing),
  };
}

/** Start (or update) every tag the visitor's choice allows. Safe to call many times. */
export function startAdTags(c: Consent | null = getConsent()): void {
  if (typeof window === "undefined" || !c) return;
  const w = window as W;

  const wantGa = AD_IDS.ga4 && c.analytics;
  const wantAds = AD_IDS.googleAds && c.marketing;
  if (wantGa || wantAds || w.gtag) {
    if (!w.gtag) {
      w.dataLayer = w.dataLayer || [];
      w.gtag = function () {
        // eslint-disable-next-line prefer-rest-params
        w.dataLayer!.push(arguments);
      };
      w.gtag("consent", "default", {
        analytics_storage: "denied",
        ad_storage: "denied",
        ad_user_data: "denied",
        ad_personalization: "denied",
      });
      w.gtag("js", new Date());
    }
    w.gtag("consent", "update", googleConsent(c));
    const first = (wantGa ? AD_IDS.ga4 : "") || (wantAds ? AD_IDS.googleAds : "");
    if (first) script(`https://www.googletagmanager.com/gtag/js?id=${first}`);
    if (wantGa && !loaded.has("cfg:ga")) {
      loaded.add("cfg:ga");
      w.gtag("config", AD_IDS.ga4, { send_page_view: false });
    }
    if (wantAds && !loaded.has("cfg:ads")) {
      loaded.add("cfg:ads");
      w.gtag("config", AD_IDS.googleAds);
    }
  }

  if (!c.marketing) return;

  if (AD_IDS.metaPixel && !w.fbq) {
    const f = function (...a: unknown[]) {
      if (f.callMethod) f.callMethod(...a);
      else f.queue!.push(a);
    } as NonNullable<W["fbq"]>;
    f.push = f;
    f.loaded = true;
    f.version = "2.0";
    f.queue = [];
    w.fbq = f;
    script("https://connect.facebook.net/en_US/fbevents.js");
    w.fbq("init", AD_IDS.metaPixel);
  }

  if (AD_IDS.lineTag && !w._lt) {
    const lt = function (...a: unknown[]) {
      lt.q!.push(a);
    } as NonNullable<W["_lt"]>;
    lt.q = [];
    w._lt = lt;
    script("https://d.line-scdn.net/n/line_tag/public/release/v1/lt.js");
    w._lt("init", { customerType: "lap", tagId: AD_IDS.lineTag });
  }

  if (AD_IDS.tiktokPixel && !w.ttq) {
    const q: unknown[] = [];
    const ttq: NonNullable<W["ttq"]> = { _q: q };
    for (const m of ["page", "track", "identify"]) ttq[m] = (...a: unknown[]) => q.push([m, ...a]);
    w.ttq = ttq;
    script(`https://analytics.tiktok.com/i18n/pixel/events.js?sdkid=${AD_IDS.tiktokPixel}&lib=ttq`);
  }
}

export type AdEvent = "page_view" | "product_view" | "search" | "add_to_cart" | "checkout_start";

/** One shop event, sent to each tag that is running, in that tag's own words. */
export function adEvent(
  kind: AdEvent,
  opts: { productId?: string | null; search?: string } = {},
): void {
  if (typeof window === "undefined") return;
  try {
    const c = getConsent();
    if (!c) return;
    const w = window as W;
    const id = opts.productId ?? undefined;
    const ga: Record<AdEvent, string> = {
      page_view: "page_view",
      product_view: "view_item",
      search: "search",
      add_to_cart: "add_to_cart",
      checkout_start: "begin_checkout",
    };
    if (w.gtag && c.analytics) {
      w.gtag("event", ga[kind], {
        ...(id ? { items: [{ item_id: id }] } : {}),
        ...(opts.search ? { search_term: opts.search } : {}),
      });
    }
    if (!c.marketing) return;
    const meta: Record<AdEvent, string> = {
      page_view: "PageView",
      product_view: "ViewContent",
      search: "Search",
      add_to_cart: "AddToCart",
      checkout_start: "InitiateCheckout",
    };
    w.fbq?.("track", meta[kind], id ? { content_ids: [id], content_type: "product" } : {});
    const line: Record<AdEvent, string> = {
      page_view: "PageView",
      product_view: "ViewItemDetail",
      search: "Search",
      add_to_cart: "AddToCart",
      checkout_start: "InitiateCheckout",
    };
    w._lt?.("send", "cv", { type: line[kind] }, [AD_IDS.lineTag]);
    if (kind === "page_view") w.ttq?.page?.();
    else {
      const tt: Record<AdEvent, string> = {
        page_view: "",
        product_view: "ViewContent",
        search: "Search",
        add_to_cart: "AddToCart",
        checkout_start: "InitiateCheckout",
      };
      w.ttq?.track?.(tt[kind], id ? { content_id: id } : {});
    }
  } catch {
    // never break a page for a metric
  }
}
