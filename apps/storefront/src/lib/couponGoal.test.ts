import { describe, it, expect } from "vitest";
import { couponGoal, type GoalCoupon } from "./couponGoal";

/**
 * The cart's coupon goal bar (owner approved the motion page, 12 Dec 2026: "apply them all"): the bar
 * fills toward the nearest whole-order coupon the cart has not reached yet, and turns green once one
 * is reached. Only coupons for every product and the order total count — a brand or category coupon
 * cannot be judged from the cart total alone.
 */
const c = (over: Partial<GoalCoupon>): GoalCoupon => ({
  code: "A",
  name: "ลด ฿100",
  minSubtotalSatang: 100_000,
  appliesTo: "order",
  scope: "all",
  ...over,
});

describe("couponGoal", () => {
  it("cart below a coupon's minimum > shows the gap and how full the bar is", () => {
    expect(couponGoal([c({})], 75_000)).toEqual({
      code: "A",
      name: "ลด ฿100",
      gapSatang: 25_000,
      pct: 75,
      reached: false,
    });
  });

  it("several coupons above the cart > aims at the nearest one", () => {
    const g = couponGoal(
      [
        c({ code: "BIG", minSubtotalSatang: 500_000 }),
        c({ code: "SMALL", minSubtotalSatang: 100_000 }),
      ],
      50_000,
    );
    expect(g?.code).toBe("SMALL");
  });

  it("cart at or past every minimum > the biggest reached coupon, green", () => {
    const g = couponGoal(
      [c({ code: "S", minSubtotalSatang: 50_000 }), c({ code: "M", minSubtotalSatang: 100_000 })],
      120_000,
    );
    expect(g).toEqual({ code: "M", name: "ลด ฿100", gapSatang: 0, pct: 100, reached: true });
  });

  it("one reached, a bigger one still ahead > keeps aiming at the next one", () => {
    const g = couponGoal(
      [c({ code: "S", minSubtotalSatang: 50_000 }), c({ code: "M", minSubtotalSatang: 100_000 })],
      60_000,
    );
    expect(g?.code).toBe("M");
    expect(g?.reached).toBe(false);
  });

  it.each([
    ["no minimum", c({ minSubtotalSatang: 0 })],
    ["shipping coupon", c({ appliesTo: "shipping" })],
    ["brand coupon", c({ scope: "brand" })],
  ])("%s > no goal bar", (_label, coupon) => {
    expect(couponGoal([coupon], 10_000)).toBeNull();
  });

  it("empty cart > no goal bar", () => {
    expect(couponGoal([c({})], 0)).toBeNull();
  });
});
