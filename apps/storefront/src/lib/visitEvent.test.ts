import { describe, expect, it } from "vitest";
import { campaignFrom, deviceFromUA, parseVisitBody } from "./visitEvent";

const ok = {
  kind: "page_view",
  visitorId: "0123456789abcdef0123456789abcdef",
  sessionId: "0123456789abcdef",
  path: "/products/x",
  query: "?q=ตู้แอร์",
  screen: "393x852",
};

describe("parseVisitBody", () => {
  it("keeps a good event", () => {
    const e = parseVisitBody(ok)!;
    expect(e.kind).toBe("page_view");
    expect(e.query).toBe("?q=ตู้แอร์");
    expect(e.screen).toBe("393x852");
  });
  it("refuses unknown kinds and bad ids", () => {
    expect(parseVisitBody({ ...ok, kind: "hack" })).toBeNull();
    expect(parseVisitBody({ ...ok, visitorId: "x" })).toBeNull();
    expect(parseVisitBody({ ...ok, sessionId: "zz" })).toBeNull();
    expect(parseVisitBody(null)).toBeNull();
  });
  it("drops a path that is not ours and a bad screen", () => {
    const e = parseVisitBody({ ...ok, path: "https://evil.test/", screen: "big" })!;
    expect(e.path).toBeNull();
    expect(e.screen).toBeNull();
  });
  it("cuts long text", () => {
    expect(parseVisitBody({ ...ok, detail: "a".repeat(999) })!.detail!.length).toBe(300);
  });
});

describe("deviceFromUA", () => {
  it("reads an iPhone in LINE", () => {
    const d = deviceFromUA(
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Safari Line/14.0",
    );
    expect(d).toEqual({ type: "phone", os: "iOS", browser: "LINE" });
  });
  it("reads Android Chrome and a Mac", () => {
    expect(
      deviceFromUA(
        "Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36",
      ),
    ).toEqual({ type: "phone", os: "Android", browser: "Chrome" });
    expect(
      deviceFromUA(
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15",
      ),
    ).toEqual({ type: "computer", os: "macOS", browser: "Safari" });
  });
});

describe("campaignFrom", () => {
  it("reads UTM tags and the first click id", () => {
    const c = campaignFrom("?utm_source=facebook&utm_medium=cpc&utm_campaign=dec&fbclid=ABC");
    expect(c.utmSource).toBe("facebook");
    expect(c.utmCampaign).toBe("dec");
    expect(c.clickId).toBe("fbclid:ABC");
  });
  it("is empty without tags", () => {
    expect(campaignFrom("").clickId).toBeNull();
  });
});

describe("parseVisitBody > given an order link that carries the customer's phone", () => {
  it("then the number is never kept in the query, the tapped link or the referrer", () => {
    const link = "/orders?ref=AP-1234&phone=0812345678";
    const e = parseVisitBody({
      kind: "tap",
      visitorId: "a".repeat(32),
      sessionId: "b".repeat(24),
      path: "/orders",
      query: "?ref=AP-1234&phone=+66 81 234 5678&utm_source=line",
      detail: `ดูสถานะ → ${link}`,
      referrer: `https://airplusauto.com${link}`,
    });
    expect(e?.query).toBe("?ref=AP-1234&phone=-&utm_source=line");
    expect(e?.detail).toBe("ดูสถานะ → /orders?ref=AP-1234&phone=-");
    expect(e?.referrer).toBe("https://airplusauto.com/orders?ref=AP-1234&phone=-");
  });
});
