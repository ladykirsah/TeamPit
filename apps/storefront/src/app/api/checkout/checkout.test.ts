import { beforeEach, describe, expect, it, vi } from "vitest";
import { ADDRESS, postJson, TestShop } from "../../../testing/shop";

/**
 * Checkout, run for real: the route file against a real database (bug hunt, 24 Dec 2026). Its shape
 * was tested before, never its behaviour, so a coupon order that always failed went unseen.
 */
const at = vi.hoisted(() => ({ shop: null as unknown }));
vi.mock("cloudflare:workers", () => ({ DurableObject: class {} }));
vi.mock("@opennextjs/cloudflare", () => ({
  getCloudflareContext: async () => ({ env: (at.shop as TestShop).env }),
}));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: () => ({ value: (at.shop as TestShop).token }),
    set() {},
    delete() {},
  }),
}));

// The shop's real stock keeper. A path in a variable: the website's type check stays its own.
const api = "../../../../../api/src/index";
const { applyOnlineSaleToDb, cancelOrderInDb } = (await import(/* @vite-ignore */ api)) as Record<
  string,
  (...args: unknown[]) => Promise<unknown>
>;
const { POST } = await import("./route");

const order = (over: Record<string, unknown> = {}) => ({
  idempotencyRef: "AP-TEST0001",
  address: ADDRESS,
  paymentMethod: "cod",
  lines: [{ variantId: "a", qty: 1 }],
  ...over,
});
const send = async (body: unknown) => {
  const res = await POST(postJson(body));
  return { status: res.status, body: (await res.json()) as Record<string, unknown> };
};

let shop: TestShop;
beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
  shop = new TestShop();
  at.shop = shop;
  shop.customer("c1", "0811111111");
  shop.product("a", 100_000, 10);
  shop.product("b", 50_000, 10);
  shop.ledger = {
    applyOnlineSale: (id: string, lines: unknown) => applyOnlineSaleToDb!(shop.db, id, lines),
    cancelOrder: (id: string, input: unknown, who: unknown) =>
      cancelOrderInDb!(shop.db, id, input, who),
  };
});

describe("checkout > with a coupon", () => {
  it("places the order, takes the discount and counts the use", async () => {
    shop.coupon("SAVE");
    const { status, body } = await send(order({ couponCode: "SAVE" }));
    expect([status, body.discountSatang, body.couponCode]).toEqual([200, 5000, "SAVE"]);
    expect(shop.one("SELECT COUNT(*) FROM coupon_redemptions")).toBe(1);
    expect(shop.onHand("a")).toBe(9);
  });

  it("two orders racing for the last use > the second makes no order and gives its flash pieces back", async () => {
    shop.coupon("ONCE", { max_uses: 1, max_uses_per_customer: 5 });
    shop.flashSale("b", 40_000, 5);
    const lines = [
      { variantId: "a", qty: 1 },
      { variantId: "b", qty: 2 },
    ];
    const rival = order({ couponCode: "ONCE", lines, idempotencyRef: "AP-TEST0002" });
    shop.beforeBatch = async () => expect((await send(rival)).status).toBe(200);
    const { status, body } = await send(order({ couponCode: "ONCE", lines }));
    expect([status, body.error]).toEqual([409, "คูปองถูกใช้ครบจำนวนแล้ว"]);
    expect(shop.one("SELECT COUNT(*) FROM sales_orders")).toBe(1);
    expect(shop.one("SELECT sold_count FROM campaign_prices")).toBe(2);
  });
});

it("checkout > any failure while saving gives the flash pieces back", async () => {
  shop.flashSale("b", 40_000, 5);
  shop.breakOn = "INSERT INTO sales_order_lines";
  const { status } = await send(order({ lines: [{ variantId: "b", qty: 2 }] }));
  expect(status).toBe(500);
  expect(shop.one("SELECT sold_count FROM campaign_prices")).toBe(0);
});

describe.each(["cod", "transfer", "promptpay"])("checkout > the last piece, paid by %s", (pay) => {
  it("two at once > one order, the other is told and takes nothing", async () => {
    shop.product("last", 20_000, 1);
    shop.coupon("SAVE", { max_uses_per_customer: 9 });
    const lines = [
      { variantId: "a", qty: 2 },
      { variantId: "last", qty: 1 },
    ];
    const base = { paymentMethod: pay, lines, couponCode: "SAVE" };
    const rival = order({ ...base, idempotencyRef: "AP-TEST0002" });
    shop.beforeBatch = async () => expect((await send(rival)).status).toBe(200);
    const { status, body: lost } = await send(order(base));
    expect(status).toBe(409);
    expect(lost).toEqual({
      error: "สินค้าไม่พอ: อะไหล่ last (เหลือ 0 ชิ้น)",
      reason: "order_closed",
    });
    expect([shop.onHand("a"), shop.onHand("last")]).toEqual([8, 0]);
    expect(
      shop.rows("SELECT order_status AS s, cancel_reason AS r FROM sales_orders ORDER BY s"),
    ).toEqual([
      { s: "cancelled", r: "out_of_stock" },
      { s: "new", r: null },
    ]);
    expect(shop.one("SELECT COUNT(*) FROM coupon_redemptions")).toBe(1);
    expect(
      Number(shop.one("SELECT credit_score FROM storefront_customers") ?? 0),
    ).toBeGreaterThanOrEqual(0);
  });
});

it("checkout > the stock keeper cannot be reached > the order still stands", async () => {
  shop.ledger = {
    applyOnlineSale: async () => ({
      applied: false,
      conflicts: [{ productVariantId: "a", requested: 1, available: 0 }],
    }),
    cancelOrder: async () => {
      throw new Error("unreachable");
    },
  };
  expect((await send(order())).status).toBe(200);
});

it("checkout > cancelled, but the keeper's answer was lost > never told as a success", async () => {
  shop.ledger = {
    applyOnlineSale: async () => ({
      applied: false,
      conflicts: [{ productVariantId: "a", requested: 1, available: 0 }],
    }),
    cancelOrder: async () => {
      shop.raw.exec("UPDATE sales_orders SET order_status = 'cancelled'");
      throw new Error("reply lost");
    },
  };
  const { status, body } = await send(order());
  expect([status, body.reason]).toEqual([409, "order_closed"]);
});

describe("checkout > never more than the total on the button", () => {
  it("a higher total > nothing is saved and the new numbers come back", async () => {
    const { status, body } = await send(order({ expectedTotalSatang: 100_000 }));
    expect([status, body.reason, body.subtotalSatang, body.discountSatang]).toEqual([
      409,
      "total_changed",
      100_000,
      0,
    ]);
    expect(body.shippingSatang).toBeGreaterThan(0);
    expect(shop.one("SELECT COUNT(*) FROM sales_orders")).toBe(0);
    const total = 100_000 + Number(body.shippingSatang);
    expect((await send(order({ expectedTotalSatang: total }))).status).toBe(200);
  });

  it("a page opened before this check sends no total > ordered as before", async () => {
    expect((await send(order())).status).toBe(200);
  });
});

describe("checkout > sent again with the same order number", () => {
  it("the same order > the first one's answer, one order", async () => {
    const first = await send(order({ paymentMethod: "promptpay" }));
    const again = await send(order({ paymentMethod: "promptpay" }));
    expect(again).toEqual(first);
    expect([shop.one("SELECT COUNT(*) FROM sales_orders"), shop.onHand("a")]).toEqual([1, 9]);
  });

  it.each([
    ["another quantity", { lines: [{ variantId: "a", qty: 3 }] }],
    ["another way to pay", { paymentMethod: "promptpay" }],
    ["another address", { address: { ...ADDRESS, addressLine1: "99" } }],
  ])("%s > told the first order exists", async (_what, change) => {
    await send(order());
    const { status, body } = await send(order(change));
    expect([status, body.reason, body.orderRef]).toEqual([409, "order_exists", "AP-TEST0001"]);
    expect(body.error).toContain("AP-TEST0001");
    expect(shop.one("SELECT COUNT(*) FROM sales_orders")).toBe(1);
  });

  it("the first one was cancelled > never a success, and no stock is taken again", async () => {
    await send(order());
    await cancelOrderInDb!(shop.db, shop.one("SELECT id FROM sales_orders"), { reason: "other" });
    const { status, body } = await send(order());
    expect([status, body.reason, shop.onHand("a")]).toEqual([409, "order_closed", 10]);
  });
});
