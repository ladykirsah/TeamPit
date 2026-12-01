import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, it, expect } from "vitest";
import {
  LINK_PAGE_BIO,
  LINK_PAGE_META,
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

describe("link page · what Google reads", () => {
  it("link page > its title and description > keep the store's words, and differ from the store home's", () => {
    expect(LINK_PAGE_META.title).toContain("อะไหล่แอร์รถยนต์");
    expect(LINK_PAGE_META.description).toContain("Shopee");
    expect(STORE_HOME_META.title).toContain("AirPlus");
    expect(LINK_PAGE_META.title).not.toBe(STORE_HOME_META.title);
    expect(LINK_PAGE_META.description).not.toBe(STORE_HOME_META.description);
  });
});
