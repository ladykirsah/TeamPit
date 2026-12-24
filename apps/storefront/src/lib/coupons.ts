/**
 * What a coupon card says, and the shopper's "collected" wallet.
 *
 * Two pages use this: /coupons lists the coupons the shop put on the website (แสดงบนเว็บ in TeamPit),
 * /account/coupons shows the ones collected plus those the account earned. The wallet is codes kept on
 * the shopper's own phone (localStorage); a code the shop no longer offers is simply not shown.
 */
import { baht, shortThaiDate } from "./format";
import type { MyCoupon, WebCoupon } from "./couponCart";

export type CouponKind = "money" | "ship";

export interface Coupon {
  kind: CouponKind; // money = ฿/% off (coral) · ship = free/discounted shipping (green)
  value: string; // "฿100" | "10%" | "ส่งฟรี" | "-฿30"
  title: string;
  cond: string;
  code: string;
  /** "ใช้ได้ถึง 31 ธ.ค. 2026" */
  expiry: string;
}

/** A coupon set in TeamPit, in the words of the website's card. */
export function couponCard(c: WebCoupon | MyCoupon): Coupon {
  const ship = c.appliesTo === "shipping";
  const percent = c.type === "percent" ? c.value / 100 : null; // basis points
  const amount = percent === null ? baht(c.value) : `${percent}%`;
  const everything = c.forLine.th === "สำหรับทุกออเดอร์";
  const endsAt = "expiresAt" in c ? c.expiresAt : c.endsAt;
  return {
    kind: ship ? "ship" : "money",
    value: !ship ? amount : percent !== null && percent >= 100 ? "ส่งฟรี" : `-${amount}`,
    title: c.name,
    cond: [
      c.minSubtotalSatang > 0 ? `เมื่อซื้อครบ ${baht(c.minSubtotalSatang)}` : "ไม่มีขั้นต่ำ",
      percent !== null && c.maxDiscountSatang ? `ลดสูงสุด ${baht(c.maxDiscountSatang)}` : null,
      everything ? null : c.forLine.th,
    ]
      .filter(Boolean)
      .join(" · "),
    code: c.code,
    // the last day it works: a coupon that ends at midnight ends with the day before
    expiry: endsAt == null ? "ไม่มีวันหมดอายุ" : `ใช้ได้ถึง ${shortThaiDate(endsAt - 1)}`,
  };
}

const STORE_KEY = "airplus.collectedCoupons";

/** Codes the shopper has collected (client-only wallet). Safe to call in the browser only. */
export function readCollectedCodes(): string[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORE_KEY) ?? "[]") as unknown;
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export function writeCollectedCodes(codes: string[]): void {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(codes));
  } catch {
    /* storage unavailable (private mode / disabled) — collecting just won't persist */
  }
}

/** Robust copy: async Clipboard API, then an execCommand fallback for blocked contexts. */
export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* fall through to the legacy path */
  }
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}
