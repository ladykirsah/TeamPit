import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, it, expect } from "vitest";
import { localBusinessJsonLd, SHOP } from "./business";
import { LINK_PAGE_BIO, tileFor } from "./linkPage";
import { LINE_OA_URL } from "./links";
import { SITE_ORIGIN } from "./seo";

describe("localBusinessJsonLd > schema.org LocalBusiness from the SHOP NAP", () => {
  const ld = localBusinessJsonLd();

  it("is an AutoPartsStore with the shop name, url and E.164 phone", () => {
    expect(ld["@context"]).toBe("https://schema.org");
    expect(ld["@type"]).toBe("AutoPartsStore");
    expect(ld.name).toBe("AirPlus");
    expect(ld.telephone).toBe(SHOP.telephone);
    expect(String(ld.telephone).startsWith("+66")).toBe(true);
    expect(ld.url).toBe(SHOP.url);
  });

  it("carries a PostalAddress with region, postcode and country", () => {
    const addr = ld.address as Record<string, unknown>;
    expect(addr["@type"]).toBe("PostalAddress");
    expect(addr.addressRegion).toBe("Surin");
    expect(addr.postalCode).toBe("32140");
    expect(addr.addressCountry).toBe("TH");
  });

  it("carries opening hours (08:30–17:00) every day", () => {
    const spec = (ld.openingHoursSpecification as Record<string, unknown>[])[0];
    expect(spec.opens).toBe("08:30");
    expect(spec.closes).toBe("17:00");
    expect(spec.dayOfWeek).toHaveLength(7);
  });

  it("lists the LINE OA in sameAs and never emits null/undefined", () => {
    expect(ld.sameAs).toContain(LINE_OA_URL);
    expect(JSON.stringify(ld)).not.toContain("null");
    expect(JSON.stringify(ld)).not.toContain("undefined");
  });
});

/**
 * AEO (owner, 1 Dec 2026: "can you do SEO and AEO here on the new built page?"): Google and AI answer
 * engines should know AirPlus's channels are one business. Google's rule: the data must be true and match
 * what the page shows (developers.google.com/search/docs/appearance/ai-features).
 */
describe("localBusinessJsonLd > one business everywhere (SEO + AEO, 1 Dec 2026)", () => {
  const ld = localBusinessJsonLd();

  it("business data > sameAs > the link page's own channels: LINE, Shopee, Thaimart and the Facebook page", () => {
    expect(ld.sameAs).toEqual([
      LINE_OA_URL,
      tileFor("shopee").href,
      tileFor("thaimart").href,
      tileFor("facebook").href,
    ]);
  });

  it("business data > its Thai name > แอร์พลัส ออโต้, as the owner writes it", () => {
    expect(ld.alternateName).toBe("แอร์พลัส ออโต้");
  });

  it("business data > its words > the owner's description, the same words the page shows", () => {
    expect(ld.description).toBe(LINK_PAGE_BIO);
  });

  it("business data > its logo > the orange Air+Plus letters, at a full address the site serves", () => {
    expect(ld.logo).toBe(`${SITE_ORIGIN}/logo/airplus-wordmark.png`);
    expect(existsSync(join(__dirname, "../../public/logo/airplus-wordmark.png"))).toBe(true);
  });

  it("business data > the shop on the map > the same Google Maps listing the map tile opens", () => {
    expect(ld.hasMap).toBe(tileFor("map").href);
  });
});
