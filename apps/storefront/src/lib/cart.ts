"use client";

import { useSyncExternalStore } from "react";
import { MAX_CART_LINES, MAX_LINE_QTY } from "./couponCart";

/**
 * Client-side cart: localStorage only, no server persistence before checkout (fewest steps —
 * the whole AirPlus bet is a faster checkout than the inw.me-style competitors). Prices are
 * DISPLAY-ONLY here; the checkout API re-reads authoritative prices from D1 and never trusts
 * the client's numbers.
 */
export interface CartLine {
  variantId: string;
  productId: string;
  name: string;
  productRef: string;
  /** Brand label (e.g. "DENSO"), shown as the cart-line pill. Optional: carts saved before this
   *  field existed, and reorder lines, simply omit it — the pill is hidden when absent. */
  brandName?: string | null;
  /** The size bought (e.g. "3/8 เล็ก") for a product with choices. Optional: normal products, and
   *  carts saved before sizes existed, simply omit it. */
  choiceLabel?: string;
  priceSatang: number;
  imageKey: string | null;
  qty: number;
}

const KEY = "airplus.cart.v1";
const EVENT = "airplus:cart";

function readRaw(): CartLine[] {
  if (typeof window === "undefined") return [];
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(KEY) ?? "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (l): l is CartLine =>
        typeof l === "object" &&
        l !== null &&
        typeof (l as CartLine).variantId === "string" &&
        typeof (l as CartLine).qty === "number" &&
        (l as CartLine).qty > 0,
    );
  } catch {
    return [];
  }
}

function write(lines: CartLine[]): void {
  window.localStorage.setItem(KEY, JSON.stringify(lines));
  cache = lines;
  window.dispatchEvent(new Event(EVENT));
}

/**
 * False when the cart already holds as many kinds of items as one order can: the customer is told,
 * and nothing is added (bug hunt, 24 Dec 2026: checkout refused such a cart, after everything).
 */
export function addToCart(line: Omit<CartLine, "qty">, qty = 1): boolean {
  const lines = readRaw();
  const existing = lines.find((l) => l.variantId === line.variantId);
  if (existing) existing.qty = Math.min(MAX_LINE_QTY, existing.qty + qty);
  else if (lines.length >= MAX_CART_LINES) {
    window.alert(`ตะกร้าใส่ได้สูงสุด ${MAX_CART_LINES} รายการ กรุณาสั่งซื้อหรือลบบางรายการก่อน`);
    return false;
  } else lines.push({ ...line, qty: Math.min(MAX_LINE_QTY, qty) });
  write(lines);
  return true;
}

/**
 * ซื้อเลย: the cart holds at least this many, never more on top. Pressing it, going back and pressing
 * it again used to buy two.
 */
export function buyNow(line: Omit<CartLine, "qty">, qty = 1): boolean {
  const inCart = readRaw().find((l) => l.variantId === line.variantId)?.qty ?? 0;
  return inCart >= qty || addToCart(line, qty - inCart);
}

/** qty <= 0 removes the line. */
export function setQty(variantId: string, qty: number): void {
  const lines = readRaw();
  const next =
    qty > 0
      ? lines.map((l) => (l.variantId === variantId ? { ...l, qty } : l))
      : lines.filter((l) => l.variantId !== variantId);
  write(next);
}

export function removeLine(variantId: string): void {
  setQty(variantId, 0);
}

export function clearCart(): void {
  write([]);
}

/** Update display prices from a server re-price (checkout "prices changed"), so the shown line
 *  prices + total match what will actually be charged before the customer re-confirms. */
export function syncCartPrices(prices: { variantId: string; priceSatang: number }[]): void {
  const map = new Map(prices.map((p) => [p.variantId, p.priceSatang]));
  const lines = readRaw();
  let changed = false;
  const next = lines.map((l) => {
    const p = map.get(l.variantId);
    if (p != null && p !== l.priceSatang) {
      changed = true;
      return { ...l, priceSatang: p };
    }
    return l;
  });
  if (changed) write(next);
}

export function cartTotalSatang(lines: CartLine[]): number {
  return lines.reduce((sum, l) => sum + l.priceSatang * l.qty, 0);
}

export function cartCount(lines: CartLine[]): number {
  return lines.reduce((sum, l) => sum + l.qty, 0);
}

/* ---- React subscription (header badge, cart page) ---- */

let cache: CartLine[] = [];
let cacheLoaded = false;
const EMPTY: CartLine[] = [];

function subscribe(onChange: () => void): () => void {
  const handler = () => {
    cache = readRaw();
    onChange();
  };
  window.addEventListener(EVENT, handler);
  window.addEventListener("storage", handler); // cross-tab
  return () => {
    window.removeEventListener(EVENT, handler);
    window.removeEventListener("storage", handler);
  };
}

function getSnapshot(): CartLine[] {
  if (!cacheLoaded) {
    cache = readRaw();
    cacheLoaded = true;
  }
  return cache;
}

/** Live cart lines. Server snapshot is empty (cart is a purely client concept). */
export function useCart(): CartLine[] {
  return useSyncExternalStore(subscribe, getSnapshot, () => EMPTY);
}
