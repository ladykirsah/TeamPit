import { beforeEach, describe, expect, it, vi } from "vitest";
import { addToCart, buyNow, removeLine } from "./cart";

/** An order holds 20 kinds of items, 99 pieces each; a bigger cart could never be ordered (24 Dec 2026). */
const saved = new Map<string, string>();
const said: string[] = [];
const cart = () =>
  JSON.parse(saved.get("airplus.cart.v1") ?? "[]") as { variantId: string; qty: number }[];
const line = (id: string) => ({
  variantId: id,
  productId: id,
  name: id,
  productRef: id,
  priceSatang: 100,
  imageKey: null,
});

beforeEach(() => {
  saved.clear();
  said.length = 0;
  vi.stubGlobal("window", {
    localStorage: {
      getItem: (k: string) => saved.get(k) ?? null,
      setItem: (k: string, v: string) => void saved.set(k, v),
    },
    dispatchEvent: () => true,
    alert: (words: string) => said.push(words),
  });
});

describe("add to cart", () => {
  it("never more than 99 pieces of one item", () => {
    addToCart(line("a"), 60);
    expect(addToCart(line("a"), 60)).toBe(true);
    expect(addToCart(line("b"), 500)).toBe(true);
    expect(cart().map((l) => l.qty)).toEqual([99, 99]);
  });

  it("a 21st kind of item > told the cart is full, the cart stays; one more of a held item is fine", () => {
    for (let i = 0; i < 20; i++) expect(addToCart(line(`v${i}`))).toBe(true);
    expect(addToCart(line("extra"))).toBe(false);
    expect(said).toEqual(["ตะกร้าใส่ได้สูงสุด 20 รายการ กรุณาสั่งซื้อหรือลบบางรายการก่อน"]);
    expect(addToCart(line("v3"))).toBe(true);
    expect(cart()).toHaveLength(20);
    removeLine("v0");
    expect(addToCart(line("extra"))).toBe(true);
  });
});

describe("buy now", () => {
  it("pressed again after going back > still one piece; a bigger number asked for > that many", () => {
    expect(buyNow(line("a"))).toBe(true);
    expect(buyNow(line("a"))).toBe(true);
    expect(cart()[0]!.qty).toBe(1);
    buyNow(line("a"), 3);
    expect(cart()[0]!.qty).toBe(3);
  });
});
