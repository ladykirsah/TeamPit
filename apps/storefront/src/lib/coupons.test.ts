import { describe, expect, it } from "vitest";
import type { MyCoupon, WebCoupon } from "./couponCart";
import { couponCard } from "./coupons";

const base: WebCoupon = {
  code: "AIR100",
  name: "ลด ฿100",
  type: "fixed",
  value: 10000,
  minSubtotalSatang: 100000,
  maxDiscountSatang: null,
  appliesTo: "order",
  scope: "all",
  targets: [],
  forLine: { th: "สำหรับทุกออเดอร์", en: "For every order" },
  usesLeft: 1,
  endsAt: Date.parse("2027-01-01T00:00:00+07:00"),
};

describe("couponCard", () => {
  it("baht off with a minimum > the card says both, and the last day it works", () => {
    expect(couponCard(base)).toEqual({
      kind: "money",
      value: "฿100",
      title: "ลด ฿100",
      cond: "เมื่อซื้อครบ ฿1,000",
      code: "AIR100",
      expiry: "ใช้ได้ถึง 31 ธ.ค. 2026",
    });
  });
  it("percent with a cap, only for some products, no end date", () => {
    const c = couponCard({
      ...base,
      type: "percent",
      value: 1000,
      minSubtotalSatang: 0,
      maxDiscountSatang: 50000,
      forLine: { th: "สำหรับสินค้า DENSO", en: "For DENSO products" },
      endsAt: null,
    });
    expect(c.value).toBe("10%");
    expect(c.cond).toBe("ไม่มีขั้นต่ำ · ลดสูงสุด ฿500 · สำหรับสินค้า DENSO");
    expect(c.expiry).toBe("ไม่มีวันหมดอายุ");
  });
  it("delivery coupons > green, ส่งฟรี for all of it, the amount otherwise", () => {
    const ship = { ...base, appliesTo: "shipping" as const };
    expect(couponCard({ ...ship, value: 3000 })).toMatchObject({ kind: "ship", value: "-฿30" });
    expect(couponCard({ ...ship, type: "percent", value: 10000 }).value).toBe("ส่งฟรี");
  });
  it("a coupon the account earned > its own last day", () => {
    const { endsAt: _, ...rest } = base;
    const mine: MyCoupon = { ...rest, expiresAt: Date.parse("2027-06-02T00:00:00+07:00") };
    expect(couponCard(mine).expiry).toBe("ใช้ได้ถึง 1 มิ.ย. 2027");
  });
});
