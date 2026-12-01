import { describe, it, expect } from "vitest";
import { escapeXml, CORE_PAGES, AIRPLUS_ABOUT, AIRPLUS_CHANNELS } from "./discovery";
import { LINK_PAGE_BIO, tileFor } from "./linkPage";

describe("escapeXml", () => {
  it("escapes the five XML special characters", () => {
    expect(escapeXml("Toyota & Honda")).toBe("Toyota &amp; Honda");
    expect(escapeXml("<x>")).toBe("&lt;x&gt;");
    expect(escapeXml("\"q\" 'a'")).toBe("&quot;q&quot; &apos;a&apos;");
  });

  it("escapes every occurrence (global), left to right", () => {
    expect(escapeXml("a&b&c")).toBe("a&amp;b&amp;c");
  });

  it("does not double-escape an ampersand", () => {
    expect(escapeXml("A & B")).toBe("A &amp; B");
    expect(escapeXml("A &amp; B")).toBe("A &amp;amp; B");
  });

  it("leaves ordinary text (incl. Thai) and slashes untouched", () => {
    expect(escapeXml("ตู้แอร์ Vigo / Fortuner")).toBe("ตู้แอร์ Vigo / Fortuner");
    expect(escapeXml("")).toBe("");
  });
});

describe("CORE_PAGES (public discovery)", () => {
  it("lists only absolute, in-site paths", () => {
    for (const p of CORE_PAGES) {
      expect(p.path.startsWith("/"), p.path).toBe(true);
      expect(p.path).not.toContain("://");
      expect(p.title.length).toBeGreaterThan(0);
    }
  });

  it("CORE_PAGES > given plan A (1 Dec 2026) > lists the link page at the root and the store home at /home", () => {
    const paths = CORE_PAGES.map((p) => p.path);
    expect(paths).toContain("/");
    expect(paths).toContain("/home");
    expect(CORE_PAGES.find((p) => p.path === "/home")?.title).toMatch(/store/i);
  });

  it("never exposes authenticated or transient routes to crawlers/agents", () => {
    for (const p of CORE_PAGES) {
      expect(p.path, p.path).not.toMatch(/^\/(account|checkout|cart)(\/|$)/);
    }
  });
});

describe("llms.txt > where AirPlus sells and fixes (AEO, 1 Dec 2026)", () => {
  it("AI guide > the channels > the store, Thaimart, Shopee, LINE, the repair shop's Facebook and its map, with their real links", () => {
    expect(AIRPLUS_CHANNELS.map((c) => c.url)).toEqual([
      "/home",
      tileFor("thaimart").href,
      tileFor("shopee").href,
      tileFor("line").href,
      tileFor("facebook").href,
      tileFor("map").href,
    ]);
    for (const c of AIRPLUS_CHANNELS) expect(c.label.length, c.url).toBeGreaterThan(0);
  });

  it("AI guide > what AirPlus is > the owner's own description", () => {
    expect(AIRPLUS_ABOUT).toBe(LINK_PAGE_BIO);
  });

  it("AI guide > the link page's line > names Thaimart and the repair shop too", () => {
    const title = CORE_PAGES.find((p) => p.path === "/")?.title ?? "";
    expect(title).toContain("Thaimart");
    expect(title).toMatch(/repair/i);
  });
});
