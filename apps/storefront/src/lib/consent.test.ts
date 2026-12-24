import { describe, expect, it } from "vitest";
import { isVisitorId, parseConsent, readCookie, serializeConsent } from "./consent";

describe("consent cookie", () => {
  it("round-trips", () => {
    const c = { analytics: true, marketing: false, at: 1765500000000 };
    expect(serializeConsent(c)).toBe("v1.a1.m0.1765500000000");
    expect(parseConsent(serializeConsent(c))).toEqual(c);
  });
  it("treats anything malformed as no choice", () => {
    for (const v of [null, "", "yes", "v1.a2.m0.1", "v2.a1.m1.1", "v1.a1.m1.", "v1.a1.m1.1x"]) {
      expect(parseConsent(v)).toBeNull();
    }
  });
  it("reads one cookie from a header", () => {
    expect(readCookie("a=1; ap_consent=v1.a1.m1.5; b=2", "ap_consent")).toBe("v1.a1.m1.5");
    expect(readCookie("ap_consent2=x", "ap_consent")).toBeNull();
    expect(readCookie(null, "x")).toBeNull();
  });
  it("accepts only our visitor ids", () => {
    expect(isVisitorId("0123456789abcdef0123456789abcdef")).toBe(true);
    expect(isVisitorId("0123")).toBe(false);
    expect(isVisitorId("0123456789ABCDEF0123456789ABCDEF")).toBe(false);
    expect(isVisitorId("'; DROP TABLE x;--0123456789abcd")).toBe(false);
  });
});
