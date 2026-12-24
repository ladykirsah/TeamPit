import type { Metadata } from "next";
import { getSession } from "@/lib/auth";
import { webCoupons } from "@/lib/couponCart";
import { couponCard } from "@/lib/coupons";
import { getDb, listWebCouponRows } from "@/lib/db";
import { AvailableCoupons } from "./AvailableCoupons";

export const metadata: Metadata = { title: "คูปองส่วนลด — AirPlus" };
export const dynamic = "force-dynamic";

/** Coupon CATALOG (home shortcut → here): every coupon the shop put on the website that works now, each with a "เก็บ" action that
 *  saves it to the shopper's wallet (/account/coupons). See lib/coupons.ts + AvailableCoupons.tsx. */
export default async function CouponsPage() {
  const customer = await getSession();
  const rows = await listWebCouponRows(await getDb(), customer?.id ?? null);
  const coupons = webCoupons(rows, Date.now()).map(couponCard);

  return (
    <div>
      <section className="section" style={{ marginBottom: 16 }}>
        <div className="t-overline" style={{ color: "var(--brand-deep)" }}>
          🎟️ คูปอง · Coupons
        </div>
        <h1 className="t-h1" style={{ color: "var(--gray-dark)", margin: "6px 0 8px" }}>
          คูปองส่วนลด
        </h1>
        <p className="muted" style={{ margin: 0 }}>
          เก็บคูปองที่ต้องการ แล้วใช้ตอนชำระเงิน · ดูคูปองที่เก็บไว้ได้ในหน้า “คูปองของฉัน”
        </p>
      </section>
      <AvailableCoupons coupons={coupons} />
    </div>
  );
}
