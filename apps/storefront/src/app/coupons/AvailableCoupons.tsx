"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { CouponCard } from "@/components/CouponCard";
import { readCollectedCodes, writeCollectedCodes, type Coupon } from "@/lib/coupons";
import { flyTo, visibleEl } from "@/lib/motion";

/** The shop's live coupons with a "เก็บ" (collect) action per coupon. Collecting adds the code to the shopper's
 *  wallet (localStorage) so it appears on /account/coupons; an already-collected code shows ✓ เก็บแล้ว. */
export function AvailableCoupons({ coupons }: { coupons: Coupon[] }) {
  const [collected, setCollected] = useState<string[]>([]);
  // codes collected on this visit get the stamp (earlier ones just show ✓ เก็บแล้ว)
  const [fresh, setFresh] = useState<string[]>([]);
  useEffect(() => setCollected(readCollectedCodes()), []);

  function collect(code: string, btn: Element) {
    setFresh((f) => [...f, code]);
    const wallet = visibleEl("[data-coupon-wallet]");
    if (wallet) void flyTo(btn, wallet, null, "ap-fly--coupon");
    setCollected((prev) => {
      if (prev.includes(code)) return prev;
      const next = [...prev, code];
      writeCollectedCodes(next);
      return next;
    });
  }

  if (coupons.length === 0) {
    return (
      <div className="card" style={{ padding: 32, textAlign: "center" }}>
        <p style={{ margin: "0 0 6px", fontSize: 16, fontWeight: 600 }}>ตอนนี้ยังไม่มีคูปอง</p>
        <p className="muted" style={{ margin: "0 0 16px" }}>
          มีคูปองใหม่เมื่อไหร่ จะอยู่ที่หน้านี้
        </p>
        <Link href="/products" className="btn btn-primary">
          เลือกซื้อสินค้า
        </Link>
      </div>
    );
  }

  return (
    <>
      <div className="coupon-list">
        {coupons.map((c) => (
          <CouponCard
            key={c.code}
            c={c}
            action={
              collected.includes(c.code) ? (
                <span
                  className={
                    fresh.includes(c.code) ? "coupon-collected ap-stamp" : "coupon-collected"
                  }
                >
                  ✓ เก็บแล้ว
                </span>
              ) : (
                <button
                  type="button"
                  className="btn btn-primary coupon-use"
                  onClick={(e) => collect(c.code, e.currentTarget)}
                >
                  เก็บ
                </button>
              )
            }
          />
        ))}
      </div>
      <div style={{ textAlign: "center", marginTop: 18 }}>
        <Link href="/account/coupons" className="btn btn-text btn-primary" data-coupon-wallet>
          ดูคูปองของฉัน →
        </Link>
      </div>
    </>
  );
}
