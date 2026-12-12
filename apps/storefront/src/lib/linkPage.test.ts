import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, it, expect } from "vitest";
import {
  LINK_PAGE_BIO,
  LINK_PAGE_META,
  LINK_PAGE_SHARE_IMAGE,
  LINK_PAGE_SHARE_SQUARE,
  storeHomeMetadata,
  linkPageMetadata,
  LINK_SECTIONS,
  LINK_TILES,
  STORE_HOME_META,
  STORE_PROMISES,
  WEB_GO_LABEL,
  tileFor,
} from "./linkPage";
import { LINE_OA_URL } from "./links";

/**
 * airplusauto.com/ is AirPlus's link page (owner's plan A, 1 Dec 2026; canvas board 13 v3, approved 1 Dec).
 * Two parts: ซื้ออะไหล่ (the store, Thaimart, Shopee, LINE) and บริการซ่อม (Facebook, the shop on the map).
 * The store home moved to /home.
 */
const PUBLIC = join(__dirname, "../../public");

describe("link page · the two parts", () => {
  it("link page > its parts > ซื้ออะไหล่ first, then บริการซ่อม", () => {
    expect(LINK_SECTIONS.map((s) => s.label)).toEqual(["ซื้ออะไหล่", "บริการซ่อม"]);
  });

  it("link page > ซื้ออะไหล่ > the store's big tile, Thaimart and Shopee side by side, then LINE", () => {
    expect(LINK_SECTIONS[0]?.tiles).toEqual(["web", "thaimart", "shopee", "line"]);
  });

  it("link page > บริการซ่อม > the repair shop's Facebook page, then the shop on the map", () => {
    expect(LINK_SECTIONS[1]?.tiles).toEqual(["facebook", "map"]);
  });

  it("link page > every tile > sits in exactly one part", () => {
    const placed = LINK_SECTIONS.flatMap((s) => s.tiles).sort();
    expect(placed).toEqual(LINK_TILES.map((t) => t.key).sort());
  });

  it("link page > every picture it shows > is a real file the site serves", () => {
    const pictures = LINK_SECTIONS.flatMap((s) => [s.banner, ...(s.header ? [s.header] : [])]);
    expect(pictures.length).toBe(3);
    for (const p of pictures) {
      expect(existsSync(join(PUBLIC, p.src)), p.src).toBe(true);
      expect(p.alt.length, p.src).toBeGreaterThan(0);
    }
  });
});

describe("link page · the tiles", () => {
  it("link page > the store's big tile > opens the store home at /home, inside the site, with the เข้าร้าน button", () => {
    const web = tileFor("web");
    expect(web.href).toBe("/home");
    expect(web.external).toBe(false);
    expect(web.name).toBe("เข้าร้าน AirPlus");
    expect(web.sub).toBe("ร้านค้าออนไลน์ · airplusauto.com");
    expect(WEB_GO_LABEL).toBe("เข้าร้าน");
  });

  it("link page > the big tile > repeats only the store's own promises from its home trust strip", () => {
    expect(STORE_PROMISES).toEqual([
      "ของแท้ 100%",
      "แพ็คส่งภายใน 1–2 วันทำการ",
      "จ่าย PromptPay · โอน · เก็บเงินปลายทาง",
    ]);
  });

  it("link page > Thaimart > the owner's Thaimart shop, spelled as its logo, opened in a new tab", () => {
    const thai = tileFor("thaimart");
    expect(thai.name).toBe("Thaimart");
    expect(thai.sub).toBe("AirPlus Auto");
    expect(thai.href).toBe("https://thaimart.com/s/airplus-auto-i-U16c");
    expect(thai.external).toBe(true);
  });

  it("link page > Shopee, LINE, Facebook and the shop map > the owner's own addresses and words", () => {
    expect(tileFor("shopee")).toMatchObject({
      sub: "air.plus.auto",
      href: "https://shopee.co.th/air.plus.auto",
    });
    expect(tileFor("line")).toMatchObject({ sub: "ถามเรื่องอะไหล่", href: LINE_OA_URL });
    expect(tileFor("facebook")).toMatchObject({
      sub: "Den Air Services",
      href: "https://www.facebook.com/profile.php?id=100063697504009",
    });
    expect(tileFor("map")).toMatchObject({
      name: "Den Air Service",
      sub: "สุรินทร์ · นำทาง",
      href: "https://maps.google.com/?cid=2977899125166133170",
    });
  });

  it("link page > every tile but the store's > leaves for another site in a new tab", () => {
    for (const t of LINK_TILES.filter((t) => t.key !== "web")) {
      expect(t.external, t.key).toBe(true);
      expect(t.href, t.key).toMatch(/^https:\/\//);
    }
  });

  it("link page > every word and link > no phone number (only if the owner asks)", () => {
    const all = JSON.stringify({ LINK_TILES, LINK_SECTIONS, LINK_PAGE_BIO, LINK_PAGE_META });
    // a Thai number like 063 926 1445, not the digits inside a link id
    const phone = /tel:|\+66|(?<!\d)0\d{1,2}[\s-]?\d{3}[\s-]?\d{4}(?!\d)/;
    expect("โทร 063 926 1445").toMatch(phone);
    expect(all).not.toMatch(phone);
  });
});

describe("link page · the words under the headline", () => {
  it("link page > the description > the owner's own words (1 Dec 2026)", () => {
    expect(LINK_PAGE_BIO).toBe(
      "แอร์พลัส ออโต้ แหล่งรวมอะไหล่รถยนต์ ทั้งรถเล็กและรถใหญ่ มีหลายเกรด หลายราคา ทั้งแบรนด์ทั่วไป Denso และ Cool Gear มีหน้าร้านจริง พร้อมทีมช่างให้คำปรึกษา",
    );
  });
});

describe("link page · what Google reads (SEO + AEO, 1 Dec 2026)", () => {
  it("link page > the Google title > the Thai and English name, the parts and the repair shop", () => {
    expect(LINK_PAGE_META.title).toBe(
      "แอร์พลัส AirPlus อะไหล่แอร์รถยนต์ของแท้ · ร้านซ่อมแอร์ Den Air สุรินทร์",
    );
  });

  it("link page > the Google description > the owner's own words, with every place to buy", () => {
    expect(LINK_PAGE_META.description).toBe(
      "แอร์พลัส ออโต้ แหล่งรวมอะไหล่รถยนต์ รถเล็กและรถใหญ่ หลายเกรด หลายราคา Denso และ Cool Gear สั่งที่เว็บ Shopee หรือ Thaimart ถามทาง LINE มีหน้าร้านจริงและทีมช่าง Den Air Service สุรินทร์",
    );
    for (const place of ["Shopee", "Thaimart", "LINE", "Den Air Service"]) {
      expect(LINK_PAGE_META.description, place).toContain(place);
    }
  });

  it("link page > shared in LINE or Facebook > the card headline is the owner's words; the Google title stays", () => {
    const meta = linkPageMetadata();
    expect(meta.title).toBe(LINK_PAGE_META.title);
    expect(meta.openGraph?.title).toBe("No.1 เรื่องแอร์รถยนต์ ทั้งซ่อมและขายอะไหล่");
    expect(meta.twitter?.title).toBe("No.1 เรื่องแอร์รถยนต์ ทั้งซ่อมและขายอะไหล่");
  });

  it("store home > shared in LINE or Facebook > the card headline is the owner's words; the Google title stays", () => {
    const meta = storeHomeMetadata();
    expect(meta.title).toBe(STORE_HOME_META.title);
    expect(meta.openGraph?.title).toBe("AirPlus ขายอะไหล่แอร์รถยนต์ทุกชนิด แท้ ส่งไว");
    expect(meta.twitter?.title).toBe("AirPlus ขายอะไหล่แอร์รถยนต์ทุกชนิด แท้ ส่งไว");
  });

  it("share pictures > the owner's two designs only > wide 1200×630 and square 630×630, real files", () => {
    expect(
      [LINK_PAGE_SHARE_IMAGE, LINK_PAGE_SHARE_SQUARE].map((i) => [i.url, i.width, i.height]),
    ).toEqual([
      ["/links/share.jpg", 1200, 630],
      ["/links/share-square.jpg", 630, 630],
    ]);
    expect(existsSync(join(PUBLIC, LINK_PAGE_SHARE_SQUARE.url))).toBe(true);
    expect(LINK_PAGE_SHARE_SQUARE.alt).toContain("AirPlus");
  });

  it("intro page and store home > shared anywhere > both carry the wide design, then the square design", () => {
    for (const meta of [linkPageMetadata(), storeHomeMetadata()]) {
      expect(meta.openGraph?.images).toEqual([LINK_PAGE_SHARE_IMAGE, LINK_PAGE_SHARE_SQUARE]);
      expect(meta.twitter?.images).toEqual([LINK_PAGE_SHARE_IMAGE.url]);
    }
  });

  it("link page > its title and description > differ from the store home's", () => {
    expect(STORE_HOME_META.title).toContain("AirPlus");
    expect(LINK_PAGE_META.title).not.toBe(STORE_HOME_META.title);
    expect(LINK_PAGE_META.description).not.toBe(STORE_HOME_META.description);
  });

  it("link page > the share picture > the owner's own 1200×630 picture, a real file", () => {
    expect(LINK_PAGE_SHARE_IMAGE).toMatchObject({
      url: "/links/share.jpg",
      width: 1200,
      height: 630,
    });
    expect(LINK_PAGE_SHARE_IMAGE.alt).toContain("AirPlus");
    expect(existsSync(join(PUBLIC, LINK_PAGE_SHARE_IMAGE.url))).toBe(true);
  });

  it("link page > shared in LINE or Facebook > shows the big share picture, the same words and the site name", () => {
    const meta = linkPageMetadata();
    expect(meta.title).toBe(LINK_PAGE_META.title);
    expect(meta.description).toBe(LINK_PAGE_META.description);
    expect(meta.alternates?.canonical).toBe("/");
    expect(meta.openGraph).toMatchObject({
      description: LINK_PAGE_META.description,
      siteName: "AirPlus",
      locale: "th_TH",
      type: "website",
      url: "/",
    });
    expect(meta.twitter).toMatchObject({
      card: "summary_large_image",
      images: [LINK_PAGE_SHARE_IMAGE.url],
    });
  });

  it("store home > shared in LINE or Facebook > the owner's own share picture, the same as the intro page", () => {
    const meta = storeHomeMetadata();
    expect(meta.title).toBe(STORE_HOME_META.title);
    expect(meta.alternates?.canonical).toBe("/home");
    expect(meta.openGraph).toMatchObject({
      description: STORE_HOME_META.description,
      siteName: "AirPlus",
      locale: "th_TH",
      type: "website",
      url: "/home",
    });
    expect(meta.twitter).toMatchObject({
      card: "summary_large_image",
      images: [LINK_PAGE_SHARE_IMAGE.url],
    });
  });
});
