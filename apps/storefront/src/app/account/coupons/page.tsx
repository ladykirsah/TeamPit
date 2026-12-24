import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { myCoupons, webCoupons } from "@/lib/couponCart";
import { couponCard } from "@/lib/coupons";
import { getDb, listHeldCoupons, listWebCouponRows } from "@/lib/db";
import { MyCoupons } from "./MyCoupons";

export const metadata: Metadata = { title: "คูปองของฉัน — AirPlus" };
export const dynamic = "force-dynamic";

/** MY coupons (account tile → here): the coupons this account earned (ลูกค้าใหม่), then the ones
 *  collected from /coupons, ready to copy for checkout. Member-gated like the rest of /account; the
 *  collected codes live on the shopper's phone (see MyCoupons.tsx). */
export default async function MyCouponsPage() {
  const customer = await getSession();
  if (!customer) redirect("/login?next=/account/coupons");

  const db = await getDb();
  const now = Date.now();
  const [held, web] = await Promise.all([
    listHeldCoupons(db, customer.id),
    listWebCouponRows(db, customer.id),
  ]);

  return (
    <div>
      <section className="section" style={{ marginBottom: 16 }}>
        <div className="t-overline" style={{ color: "var(--brand-deep)" }}>
          🎟️ คูปองของฉัน · My coupons
        </div>
        <h1 className="t-h1" style={{ color: "var(--gray-dark)", margin: "6px 0 8px" }}>
          คูปองของฉัน
        </h1>
        <p className="muted" style={{ margin: 0 }}>
          คูปองที่คุณเก็บไว้ · คัดลอกโค้ดแล้วใช้ตอนชำระเงิน
        </p>
      </section>
      <MyCoupons
        held={held ? myCoupons(held.rows, held.joinedAt, now).map(couponCard) : []}
        web={webCoupons(web, now).map(couponCard)}
      />
    </div>
  );
}
