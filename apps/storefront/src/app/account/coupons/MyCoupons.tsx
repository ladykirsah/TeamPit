"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { CouponCard } from "@/components/CouponCard";
import { UseCodeButton } from "@/components/UseCodeButton";
import { readCollectedCodes, writeCollectedCodes, type Coupon } from "@/lib/coupons";

/** The coupons the account earned, then the ones collected on /coupons (the localStorage wallet), each
 *  with "ใช้โค้ด" (copy); a collected one can be removed. Empty → the nudge to /coupons. */
export function MyCoupons({ held, web }: { held: Coupon[]; web: Coupon[] }) {
  const [codes, setCodes] = useState<string[] | null>(null); // null = not yet read (avoids SSR flash)
  useEffect(() => setCodes(readCollectedCodes()), []);

  function remove(code: string) {
    setCodes((prev) => {
      const next = (prev ?? []).filter((c) => c !== code);
      writeCollectedCodes(next);
      return next;
    });
  }

  if (codes === null) return null;

  const collected = web.filter((c) => codes.includes(c.code));

  if (held.length + collected.length === 0) {
    return (
      <div className="card" style={{ padding: 32, textAlign: "center" }}>
        <p style={{ margin: "0 0 6px", fontSize: 16, fontWeight: 600 }}>ยังไม่มีคูปองที่เก็บไว้</p>
        <p className="muted" style={{ margin: "0 0 16px" }}>
          เก็บคูปองส่วนลดไว้ที่นี่ แล้วหยิบมาใช้ตอนชำระเงินได้เลย
        </p>
        <Link href="/coupons" className="btn btn-primary">
          ไปเก็บคูปอง →
        </Link>
      </div>
    );
  }

  return (
    <div className="coupon-list">
      {held.map((c) => (
        <CouponCard key={c.code} c={c} action={<UseCodeButton code={c.code} />} />
      ))}
      {collected.map((c) => (
        <CouponCard
          key={c.code}
          c={c}
          action={
            <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
              <button
                type="button"
                className="btn btn-text btn-default btn-s"
                onClick={() => remove(c.code)}
              >
                ลบ
              </button>
              <UseCodeButton code={c.code} />
            </span>
          }
        />
      ))}
    </div>
  );
}
