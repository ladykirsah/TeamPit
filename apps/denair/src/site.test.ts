import { existsSync, readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { describe, expect, it } from "vitest";
import { JOBS } from "./jobs.ts";
import { QUESTIONS, SHOP } from "./shop.ts";
import { buildSite } from "./site.ts";

const site = buildSite();
const page = (path: string) => {
  const html = site.get(path);
  if (!html) throw new Error(`no page at ${path}`);
  return html;
};
const pages = [...site].filter(([path]) => path.endsWith("index.html"));
const url = (file: string) => `${SHOP.origin}/${file.replace(/index\.html$/, "")}`;
const data = (html: string) =>
  [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)].flatMap(
    (m) => JSON.parse(m[1]!)["@graph"] as Record<string, unknown>[],
  );
/**
 * What a visitor can read: the words of a page, and with `tags` the tags too (their labels). Code,
 * styles and data are left out, and so is any element whose opening tag `skip` picks.
 */
const readable = (html: string, { tags = false, skip = (_tag: string): boolean => false } = {}) => {
  const kept: string[] = [];
  let until = "";
  for (const part of html.split(/(<[^>]*>)/)) {
    if (until) {
      if (part === until) until = "";
      continue;
    }
    const name = /^<([a-z0-9]+)/.exec(part)?.[1];
    if (name === "script" || name === "style" || (name && skip(part))) until = `</${name}>`;
    else if (tags || !part.startsWith("<")) kept.push(part);
  }
  return kept.join("");
};
const thai = /[\u0E00-\u0E7F]/;

describe("Den Air page > addresses", () => {
  it("gives the home page and every job its own address in Thai and in English", () => {
    expect(pages).toHaveLength((1 + JOBS.length) * 2);
    for (const { slug } of JOBS) {
      expect(site.has(`works/${slug}/index.html`)).toBe(true);
      expect(site.has(`en/works/${slug}/index.html`)).toBe(true);
    }
    expect(new Set(JOBS.map((j) => j.slug)).size).toBe(JOBS.length);
  });

  it("opens in Thai at the front address; English only under /en/", () => {
    expect(page("index.html")).toContain('<html lang="th"');
    expect(page("en/index.html")).toContain('<html lang="en"');
  });

  it("every page names itself and its other language for Google", () => {
    for (const [file, html] of pages) {
      const th = url(file.replace(/^en\//, ""));
      const en = url(`en/${file.replace(/^en\//, "")}`);
      expect(html).toContain(`<link rel="canonical" href="${url(file)}">`);
      expect(html).toContain(`<link rel="alternate" hreflang="th" href="${th}">`);
      expect(html).toContain(`<link rel="alternate" hreflang="en" href="${en}">`);
      expect(html).toContain(`<link rel="alternate" hreflang="x-default" href="${th}">`);
      expect(page("sitemap.xml")).toContain(`<loc>${url(file)}</loc>`);
    }
    expect(page("robots.txt")).toContain(`Sitemap: ${SHOP.origin}/sitemap.xml`);
  });

  it("every link inside the site leads to a page or file that exists", () => {
    for (const [, html] of [...pages, ["404.html", page("404.html")]] as [string, string][])
      for (const [, href] of html.matchAll(/(?:href|src)="(\/[^"#]*)(?:#[^"]*)?"/g)) {
        const file = href!.slice(1);
        const found =
          site.has(file) ||
          site.has(`${file}index.html`) ||
          existsSync(new URL(`../public/${file}`, import.meta.url));
        expect(found, href).toBe(true);
      }
  });
});

describe("Den Air page > what Google and AI read", () => {
  it("each page has its own title and description", () => {
    const titles = pages.map(([, h]) => /<title>(.*?)<\/title>/.exec(h)?.[1]);
    const about = pages.map(([, h]) => /name="description" content="(.*?)"/.exec(h)?.[1]);
    expect(new Set(titles).size).toBe(pages.length);
    expect(new Set(about).size).toBe(pages.length);
    for (const [, h] of pages) expect(h.match(/<h1/g)).toHaveLength(1);
  });

  it("the shop details match the owner's facts", () => {
    const shop = data(page("index.html")).find((d) => d["@type"] === "AutoRepair");
    expect(shop).toMatchObject({ telephone: "+66619396144", name: "เด่นแอร์ เซอร์วิส" });
    expect(shop?.openingHoursSpecification).toMatchObject({ opens: "08:30", closes: "17:00" });
    expect(
      (shop?.openingHoursSpecification as { dayOfWeek: string[] } | undefined)?.dayOfWeek,
    ).toHaveLength(7);
  });

  it("questions in the data are the ones on the page", () => {
    for (const file of ["index.html", "en/index.html"]) {
      const html = page(file);
      const faq = data(html).find((d) => d["@type"] === "FAQPage");
      const asked = faq?.mainEntity as { name: string }[];
      expect(asked).toHaveLength(QUESTIONS.length);
      for (const { name } of asked) expect(html).toContain(`<span>${name}</span>`);
    }
  });

  it("dealer names are words, not only pictures", () => {
    for (const brand of SHOP.brands) expect(page("index.html")).toContain(`>${brand}</span>`);
  });
});

describe("Den Air page > the owner's rules", () => {
  it("shows one phone number, 40 years and the free check, with no price", () => {
    for (const [, html] of pages) {
      const text = readable(html);
      for (const [n] of text.matchAll(/0\d{1,2}[ -]\d{3}[ -]\d{3,4}/g)) expect(n).toBe(SHOP.phone);
      expect(text).not.toMatch(/\d\s*(บาท|฿|baht|THB)/i);
    }
    expect(page("index.html")).toContain("ตรวจเช็คฟรีก่อนซ่อม");
    expect(page("en/index.html")).toContain("Free check before repair");
    expect(readable(page("index.html"))).toContain("ประสบการณ์กว่า 40 ปี");
  });

  it("has no made-up company customers", () => {
    for (const [, html] of pages)
      expect(html).not.toMatch(/ตัวอย่าง|ชื่อสมมติ|ลูกค้าบริษัท|Sample/);
  });

  it("English pages have Thai only on the language button and the dealer plate", () => {
    for (const [file, html] of pages.filter(([f]) => f.startsWith("en/"))) {
      const body = readable(html, { tags: true, skip: (tag) => tag.includes(' lang="th"') });
      expect(body, file).toMatch(/<\/main>/); // read to the end
      expect(body, file).not.toMatch(thai);
    }
  });

  it("says the words customers search, in sentences people can read (owner, 27 Dec 2026)", () => {
    const text = readable(page("index.html"));
    for (const phrase of [
      "ซ่อมแอร์รถยนต์ใกล้ฉัน",
      "ร้านแอร์รถยนต์ใกล้ฉัน",
      "ร้านเติมน้ำยาแอร์รถยนต์ ใกล้ฉัน",
      "ติดฟิล์มรถยนต์ใกล้ฉัน",
      "ร้านติดฟิล์มรถยนต์ใกล้ฉัน",
      "ร้านซ่อมแอร์เดนโซ่",
    ])
      expect(text).toContain(phrase);
    // the same words over and over read as spam to Google
    expect(text.match(/ใกล้ฉัน/g)!.length).toBeLessThanOrEqual(5);
  });

  it("every movement stops under Reduce Motion", () => {
    const html = page("index.html");
    expect(html).toContain("prefers-reduced-motion: reduce");
    expect(html).toMatch(/prefers-reduced-motion: no-preference\) \{\s*@view-transition/);
  });
});

describe("Den Air page > /bill, what the bill QR opens (owner, 30 Dec 2026)", () => {
  const KEY = "11111111-1111-4111-8111-111111111111";
  /** Runs bill.js in a page that only has what it uses, and lists what it asked the server. */
  async function open(hash: string, { visible = true, bill = null as object | null } = {}) {
    const asked: string[] = [];
    const parts: Record<string, Record<string, unknown>> = {};
    const part = (id: string) => (parts[id] ??= { hidden: id !== "wait", addEventListener() {} });
    const location = { hostname: "denair.formulal.cc", pathname: "/bill", hash };
    const fetch = async (at: string, init?: { method?: string }) => {
      asked.push(`${init?.method ?? "GET"} ${new URL(at).pathname}`);
      const lost = at.endsWith("/gone");
      return { ok: !lost, json: async () => ({ bill }), blob: async () => new Blob(["x"]) };
    };
    runInNewContext(page("bill.js"), {
      location,
      fetch,
      File,
      Date,
      crypto: { randomUUID: () => KEY },
      history: { replaceState: (_: null, __: string, to: string) => (location.hash = to) },
      navigator: { userAgent: "Android" },
      setInterval: () => 1,
      clearInterval() {},
      setTimeout() {},
      document: {
        getElementById: part,
        addEventListener() {},
        documentElement: {},
        visibilityState: visible ? "visible" : "hidden",
      },
    });
    await new Promise((done) => setTimeout(done, 5));
    const shown = ["wait", "bill", "closed"].filter((id) => !part(id).hidden);
    return { asked, shown, hash: location.hash, parts };
  }

  it("is a page of its own: served, not in Google, not in the sitemap", () => {
    expect(page("bill.html")).toContain('name="robots" content="noindex"');
    expect(page("bill.html")).toContain("กำลังรอบิลจากร้าน");
    expect(page("sitemap.xml")).not.toContain("bill");
  });

  it("given a scan > then it takes the bill, keeps it in its address and offers the picture", async () => {
    const got = await open("", { bill: { code: "abc", lang: "en" } });
    expect(got.asked).toEqual(["POST /bill-qr/open", "GET /bill-qr/picture/abc"]);
    expect(got.shown).toEqual(["bill"]);
    expect(got.hash).toBe("/bill#b.abc.en");
    expect(got.parts.save).toMatchObject({
      textContent: "Save picture",
      href: "https://api.airplusauto.com/bill-qr/picture/abc?download",
    });
  });

  it("given no bill is on the QR yet > then it waits with the same key after a refresh", async () => {
    const got = await open("");
    expect(got.shown).toEqual(["wait"]);
    expect(got.hash).toMatch(new RegExp(`^/bill#w\\.\\d+\\.${KEY}$`));
  });

  it("given its bill > then a refresh shows it again and never asks for another", async () => {
    const got = await open("#b.abc.th");
    expect(got.asked).toEqual(["GET /bill-qr/picture/abc"]);
    expect(got.parts.save!.textContent).toBe("บันทึกรูปภาพ");
  });

  it("given an old tab or a closed bill > then it says so and takes nobody else's bill", async () => {
    const old = await open(`#w.${Date.now() - 11 * 60_000}.${KEY}`);
    expect([old.asked, old.shown]).toEqual([[], ["closed"]]);
    const gone = await open("#b.gone.th");
    expect([gone.asked, gone.shown]).toEqual([["GET /bill-qr/picture/gone"], ["closed"]]);
  });

  it("given nobody is looking at the page > then it does not take a bill", async () => {
    expect((await open("", { visible: false })).asked).toEqual([]);
  });
});

describe("Den Air page > hosting", () => {
  it("answers only at denair.formulal.cc, so TeamPit's address is never touched", () => {
    const text = readFileSync(new URL("../wrangler.jsonc", import.meta.url), "utf8");
    const hosts = [...text.matchAll(/"pattern":\s*"([^"]+)"/g)].map((m) => m[1]);
    expect(hosts).toEqual(["denair.formulal.cc"]);
    expect(text).toContain('"workers_dev": false');
  });
});
