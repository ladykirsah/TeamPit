/**
 * The cart's coupon goal bar: which whole-order coupon the cart is heading for, how far it still is,
 * and how full the bar is. Only coupons for every product on the order total are judged here — a
 * brand / category / car coupon depends on which lines are in the cart, which the checkout already
 * checks properly. Display only; /api/checkout decides what is really discounted.
 */
export interface GoalCoupon {
  code: string;
  name: string;
  minSubtotalSatang: number;
  appliesTo: "order" | "shipping";
  scope: string;
}

export interface CouponGoal {
  code: string;
  name: string;
  /** what the cart still needs, 0 once reached */
  gapSatang: number;
  /** 0–100, how full the bar is */
  pct: number;
  reached: boolean;
}

export function couponGoal(
  coupons: readonly GoalCoupon[],
  subtotalSatang: number,
): CouponGoal | null {
  if (subtotalSatang <= 0) return null;
  const usable = coupons
    .filter((c) => c.appliesTo === "order" && c.scope === "all" && c.minSubtotalSatang > 0)
    .sort((a, b) => a.minSubtotalSatang - b.minSubtotalSatang);
  const next = usable.find((c) => c.minSubtotalSatang > subtotalSatang);
  if (next) {
    return {
      code: next.code,
      name: next.name,
      gapSatang: next.minSubtotalSatang - subtotalSatang,
      pct: Math.floor((subtotalSatang / next.minSubtotalSatang) * 100),
      reached: false,
    };
  }
  const best = usable.at(-1);
  if (!best) return null;
  return { code: best.code, name: best.name, gapSatang: 0, pct: 100, reached: true };
}
