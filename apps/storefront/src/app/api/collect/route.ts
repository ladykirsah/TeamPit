import { getDb } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { CONSENT_COOKIE, VISITOR_COOKIE, parseConsent, readCookie } from "@/lib/consent";
import { deviceFromUA, parseVisitBody } from "@/lib/visitEvent";

/**
 * POST /api/collect — the detailed visitor journey, for browsers that said yes to analytics.
 *
 * Always 204, like /api/track: the caller is a beacon and a failed metric must never break a page.
 * Two server-side gates on top of the body check: the ap_consent cookie must say analytics = yes,
 * and the visitor id in the body must be the one in the ap_vid cookie (so a script elsewhere
 * cannot write rows under someone else's id).
 */
const noContent = () => new Response(null, { status: 204 });

export async function POST(req: Request): Promise<Response> {
  try {
    const cookie = req.headers.get("cookie");
    const consent = parseConsent(readCookie(cookie, CONSENT_COOKIE));
    if (!consent?.analytics) return noContent();

    const event = parseVisitBody(await req.json().catch(() => null));
    if (!event || event.visitorId !== readCookie(cookie, VISITOR_COOKIE)) return noContent();

    const device = deviceFromUA(req.headers.get("user-agent") ?? "");
    type Geo = { country?: string; region?: string; city?: string };
    const ctx = (await import("@opennextjs/cloudflare")).getCloudflareContext() as { cf?: Geo };
    const geo: Geo = ctx.cf ?? {};
    const customer = await getSession().catch(() => null);

    const db = await getDb();
    await db
      .prepare(
        `INSERT INTO storefront_visits (id, occurred_at, kind, visitor_id, session_id, customer_id, path, query,
          title, product_id, detail, referrer, utm_source, utm_medium, utm_campaign, utm_term, utm_content,
          click_id, device, os, browser, screen, lang, country, region, city)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        crypto.randomUUID(),
        Date.now(),
        event.kind,
        event.visitorId,
        event.sessionId,
        customer?.id ?? null,
        event.path,
        event.query,
        event.title,
        event.productId,
        event.detail,
        event.referrer,
        event.utmSource,
        event.utmMedium,
        event.utmCampaign,
        event.utmTerm,
        event.utmContent,
        event.clickId,
        device.type,
        device.os,
        device.browser,
        event.screen,
        event.lang,
        geo.country ?? null,
        geo.region ?? null,
        geo.city ?? null,
      )
      .run();
    return noContent();
  } catch (err) {
    console.error("POST /api/collect failed", err);
    return noContent();
  }
}
