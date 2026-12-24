"use client";

import { useEffect, useState } from "react";
import { baht } from "@/lib/format";
import { couponGoal, type GoalCoupon } from "@/lib/couponGoal";
import { Icon } from "@/components/Icon";

let cache: Promise<GoalCoupon[]> | null = null;
function loadCoupons(): Promise<GoalCoupon[]> {
  cache ??= fetch("/api/coupons")
    .then((r) => (r.ok ? (r.json() as Promise<{ coupons: GoalCoupon[] }>) : { coupons: [] }))
    .then((d) => d.coupons ?? [])
    .catch(() => []);
  return cache;
}

/**
 * Cart: a bar that fills toward the nearest whole-order coupon (อีก ฿250 ใช้คูปอง … ได้) and turns
 * green once it is reached. Shows nothing when the shop has no such coupon. Display only — the
 * coupon itself is applied at checkout.
 */
export function CouponGoal({
  subtotalSatang,
  style,
}: {
  subtotalSatang: number;
  style?: React.CSSProperties;
}) {
  const [coupons, setCoupons] = useState<GoalCoupon[] | null>(null);
  useEffect(() => {
    let live = true;
    void loadCoupons().then((c) => live && setCoupons(c));
    return () => {
      live = false;
    };
  }, []);
  const g = coupons ? couponGoal(coupons, subtotalSatang) : null;
  if (!g) return null;
  return (
    <div className={g.reached ? "ap-goal ap-goal--won" : "ap-goal"} role="status" style={style}>
      <p className="ap-goal-t">
        {g.reached ? (
          <>
            <Icon name="check" size={16} />
            ใช้คูปอง {g.name} ได้แล้ว ใส่โค้ด {g.code} ตอนชำระเงิน
          </>
        ) : (
          <>
            อีก <b>{baht(g.gapSatang)}</b> ใช้คูปอง {g.name} ได้
          </>
        )}
      </p>
      <div className="ap-goal-trk" aria-hidden="true">
        <div className="ap-goal-fill" style={{ width: `${g.pct}%` }} />
      </div>
    </div>
  );
}
