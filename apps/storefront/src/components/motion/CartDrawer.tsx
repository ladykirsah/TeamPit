"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { cartCount, cartTotalSatang, useCart } from "@/lib/cart";
import { imgUrl } from "@/lib/img";
import { baht } from "@/lib/format";
import { Icon } from "@/components/Icon";
import { CountUp } from "./CountUp";

/**
 * Computer: after ใส่ตะกร้า the page dims and the cart slides in from the right (380 ms), the newest
 * item rises in and the total counts up — the shopper stays on the product. Closes on ✕, the dimmed
 * page or Esc, sliding out quicker (200 ms). Prices are display-only, like the whole cart.
 */
export function CartDrawer({ onClose }: { onClose: () => void }) {
  const lines = useCart();
  const [leaving, setLeaving] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);
  const close = () => {
    if (leaving) return;
    setLeaving(true);
    setTimeout(onClose, 200);
  };
  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
  const newestFirst = [...lines].reverse();

  return (
    <>
      <div className={leaving ? "ap-ov ap-ov--out" : "ap-ov"} onClick={close} aria-hidden="true" />
      <aside
        className={leaving ? "ap-drawer ap-drawer--out" : "ap-drawer"}
        role="dialog"
        aria-modal="true"
        aria-label="ตะกร้าสินค้า"
      >
        <div className="ap-dr-head">
          <span>ตะกร้า ({cartCount(lines)} ชิ้น)</span>
          <button ref={closeRef} type="button" className="ap-dr-x" onClick={close} aria-label="ปิด">
            <Icon name="close" size={18} />
          </button>
        </div>
        <ul className="ap-dr-list">
          {newestFirst.map((l) => (
            <li key={l.variantId} className="ap-dr-item">
              {l.imageKey ? (
                <img src={imgUrl(l.imageKey)} alt="" />
              ) : (
                <span className="ap-dr-noimg" aria-hidden="true" />
              )}
              <div>
                <p className="ap-dr-name">{l.name}</p>
                <p className="ap-dr-price">
                  {baht(l.priceSatang)} × {l.qty}
                </p>
              </div>
            </li>
          ))}
        </ul>
        <div className="ap-dr-foot">
          <div className="ap-dr-sum">
            <span>รวม</span>
            <CountUp satang={cartTotalSatang(lines)} from={0} />
          </div>
          <Link href="/checkout" className="btn btn-primary btn-block ap-sheen">
            ชำระเงิน
          </Link>
          <Link href="/cart" className="btn btn-block">
            ดูตะกร้า
          </Link>
        </div>
      </aside>
    </>
  );
}
