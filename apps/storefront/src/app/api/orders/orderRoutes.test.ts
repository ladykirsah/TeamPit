import { beforeEach, describe, expect, it, vi } from "vitest";
import { postForm, postJson, TestShop } from "../../../testing/shop";

/**
 * The website's order, slip, claim, coupon and shipping routes, run against a real database (bug
 * hunt, 24 Dec 2026): what a customer can press twice, in two tabs, or with an odd file.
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

const route = async (load: Promise<{ POST: (req: Request) => Promise<Response> }>) =>
  (await load).POST;
const changePayment = await route(import("./change-payment/route"));
const claim = await route(import("./claim/route"));
const cancel = await route(import("./cancel/route"));
const refundBank = await route(import("./refund-bank/route"));
const refundSlip = await route(import("./refund-slip/route"));
const slip = await route(import("../payments/slip/route"));
const quote = await route(import("../shipping/quote/route"));
const couponCheck = await route(import("../coupons/check/route"));
const otpSend = await route(import("../auth/otp/send/route"));
const otpVerify = await route(import("../auth/otp/verify/route"));
const { GET: lookup } = await import("./lookup/route");
const { bestSellers, listCatalog } = await import("../../../lib/db");

const PHONE = "0811111111";
const errorOf = async (res: Response) => ((await res.json()) as { error?: string }).error;

let shop: TestShop;
beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  shop = new TestShop();
  at.shop = shop;
  shop.customer("c1", PHONE);
  shop.product("a", 100_000, 10);
});

function order(ref: string, orderStatus: string, paymentStatus: string, over = {}) {
  shop.insert("sales_orders", {
    id: ref,
    channel: "airplus",
    external_order_id: ref,
    order_status: orderStatus,
    payment_status: paymentStatus,
    grand_total_satang: 100_000,
    order_created_at: Date.now(),
    imported_at: Date.now(),
    import_source: "api",
    storefront_customer_id: "c1",
    ...over,
  });
  shop.insert("sales_order_lines", {
    id: `l-${ref}`,
    sales_order_id: ref,
    product_variant_id: "a",
    quantity: 1,
    unit_price_satang: 100_000,
    unit_cost_satang: 1000,
    line_total_satang: 100_000,
    created_at: Date.now(),
  });
}
const payment = (ref: string) =>
  shop.insert("payments", {
    id: `pay-${ref}`,
    method_label: ref,
    promptpay_id: "",
    amount_satang: 100_000,
    status: "pending",
    created_at: Date.now(),
    sales_order_id: ref,
  });

describe("a refused COD order > switch to transfer", () => {
  const press = () => changePayment(postJson({ ref: "AP-1", phone: PHONE }));
  const paymentRows = () => shop.one("SELECT COUNT(*) FROM payments");

  it("an open order > one payment to pay into, waiting for the transfer", async () => {
    order("AP-1", "new", "cod_denied");
    expect((await press()).status).toBe(200);
    expect(paymentRows()).toBe(1);
    expect(shop.one("SELECT payment_status FROM sales_orders")).toBe("pending");
  });

  it("the order was cancelled > never brought back for payment", async () => {
    order("AP-1", "cancelled", "cod_denied");
    expect((await press()).status).toBe(409);
    expect([paymentRows(), shop.one("SELECT payment_status FROM sales_orders")]).toEqual([
      0,
      "cod_denied",
    ]);
  });

  it("pressed twice at once > still one payment", async () => {
    order("AP-1", "new", "cod_denied");
    shop.beforeBatch = press;
    expect((await press()).status).toBe(409);
    expect([paymentRows(), shop.one("SELECT COUNT(*) FROM order_status_history")]).toEqual([1, 1]);
  });
});

describe("claim", () => {
  const jpg = (bytes = 10, type = "image/jpeg") => new File([new Uint8Array(bytes)], "a", { type });
  const file = (over: Record<string, string | Blob> = {}) =>
    claim(
      postForm({
        ref: "AP-1",
        phone: PHONE,
        reason: "ไม่เย็น",
        resolution: "exchange",
        photos: jpg(),
        ...over,
      }),
    );
  const claims = () => shop.one("SELECT COUNT(*) FROM order_claims");

  it("a delivered order > one claim with its photo", async () => {
    order("AP-1", "delivered", "paid");
    expect((await file()).status).toBe(200);
    expect([claims(), shop.files.size]).toEqual([1, 1]);
  });

  it("sent twice at once > one claim, and the second one's photo and address are not kept", async () => {
    order("AP-1", "delivered", "paid");
    shop.beforeBatch = () => file();
    const second = await file({
      addressChoice: "new",
      recipientName: "ก",
      addressPhone: PHONE,
      addressLine1: "1",
      subdistrict: "ก",
      district: "ข",
      province: "ค",
      postalCode: "10900",
    });
    expect([second.status, claims(), shop.files.size]).toEqual([409, 1, 1]);
    expect(shop.one("SELECT COUNT(*) FROM addresses")).toBe(0);
  });

  it("the money already went back > no claim", async () => {
    order("AP-1", "delivered", "refunded", { refunded_at: Date.now() });
    expect((await file()).status).toBe(409);
    expect(claims()).toBe(0);
  });

  it.each(["mechanic_rejected", "shipped", "done", "cancelled"])(
    "the last claim ended as %s > a new one can be sent",
    async (state) => {
      order("AP-1", "claimed", "paid");
      shop.insert("order_claims", {
        id: "old",
        sales_order_id: "AP-1",
        kind: "defect",
        state,
        created_at: 1,
        updated_at: 1,
      });
      expect((await file()).status).toBe(200);
    },
  );

  it.each([
    ["a photo that is a web page", { photos: jpg(10, "text/html") }],
    ["a photo that is a drawing with code", { photos: jpg(10, "image/svg+xml") }],
    ["a huge photo", { photos: jpg(21 * 1024 * 1024) }],
    ["a video that is not one", { video: jpg(10, "text/html") }],
  ])("%s > told so, nothing kept", async (_what, over) => {
    order("AP-1", "delivered", "paid");
    const res = await file(over);
    expect([res.status, claims(), shop.files.size]).toEqual([400, 0, 0]);
    expect(await errorOf(res)).toMatch(/[ก-๙]/);
  });
});

describe("bank slip, checked by the shop", () => {
  const QR = "0041000600000101030140225202412240000000000001234567895102TH9104ABCD";
  const send = (ref: string, over: Record<string, string | Blob> = {}) =>
    slip(
      postForm({
        ref,
        phone: PHONE,
        qrData: QR,
        slip: new File(["x"], "s", { type: "image/jpeg" }),
        ...over,
      }),
    );
  beforeEach(() => {
    for (const ref of ["AP-1", "AP-2"]) {
      order(ref, "new", "pending");
      payment(ref);
    }
  });

  it("the same slip for a second order > refused, and pointed to LINE", async () => {
    expect((await send("AP-1")).status).toBe(200);
    const second = await send("AP-2");
    expect(second.status).toBe(409);
    expect(await errorOf(second)).toContain("LINE OA");
    expect(shop.one("SELECT payment_status FROM sales_orders WHERE id = 'AP-2'")).toBe("pending");
    expect(shop.files.size).toBe(1);
  });

  it.each(["pending", "expired"])(
    "its first order no longer holds the money (%s) > the slip is free for the next order",
    async (status) => {
      await send("AP-1");
      shop.raw.exec(`UPDATE sales_orders SET payment_status = '${status}' WHERE id = 'AP-1'`);
      expect((await send("AP-2")).status).toBe(200);
    },
  );

  it("the same slip again for the same order > accepted", async () => {
    await send("AP-1");
    expect((await send("AP-1")).status).toBe(200);
  });

  it("an older payment's plain-text note > read past, not an error", async () => {
    shop.raw.exec("UPDATE payments SET note = 'โอนแล้ว' WHERE id = 'pay-AP-2'");
    expect((await send("AP-1")).status).toBe(200);
  });

  it.each([
    ["a web page", new File(["x"], "s", { type: "text/html" })],
    ["a huge picture", new File([new Uint8Array(21 * 1024 * 1024)], "s", { type: "image/png" })],
  ])("%s > told so, nothing kept", async (_what, file) => {
    expect((await send("AP-1", { slip: file })).status).toBe(400);
    expect(shop.files.size).toBe(0);
  });
});

it("best sellers > a cancelled or expired order sold nothing", async () => {
  shop.product("b", 50_000, 10);
  for (const [i, status] of ["cancelled", "expired", "cancelled"].entries())
    order(`AP-${i}`, status, "pending");
  order("AP-9", "delivered", "paid");
  shop.raw.exec("UPDATE sales_order_lines SET product_variant_id = 'b' WHERE id = 'l-AP-9'");
  // The rest of the shelf is filled with other products, which show no sales number.
  expect((await bestSellers(shop.db)).map((p) => [p.productId, p.monthlySales])).toEqual([
    ["p-b", 1],
    ["p-a", null],
  ]);
  expect((await listCatalog(shop.db, { sort: "best" })).map((p) => p.productId)).toEqual([
    "p-b",
    "p-a",
  ]);
});

describe("more kinds of items than an order can hold", () => {
  const lines = Array.from({ length: 120 }, (_, i) => ({ variantId: `v${i}`, qty: 1 }));
  it("shipping and coupon > told the limit, not a system error", async () => {
    const ship = await quote(postJson({ lines, postcode: "10900" }));
    expect([ship.status, await errorOf(ship)]).toEqual([400, "รายการสินค้าต้องมี 1-20 รายการ"]);
    shop.coupon("SAVE");
    const check = await couponCheck(postJson({ code: "SAVE", lines, postcode: "10900" }));
    expect([check.status, await check.json()]).toEqual([
      400,
      { valid: false, message: "รายการสินค้าต้องมี 1-20 รายการ" },
    ]);
  });
});

describe("a request that is not what the page sends", () => {
  it.each([
    ["change payment", changePayment],
    ["cancel", cancel],
    ["refund account", refundBank],
    ["refund slip", refundSlip],
    ["coupon", couponCheck],
    ["send code", otpSend],
    ["check code", otpVerify],
    ["claim", claim],
  ])("%s > a bad request, not a system error", async (_what, post) => {
    for (const body of [null, 5, [], { phone: 5, code: 5, ref: 5 }]) {
      const { status } = await post(postJson(body));
      expect([400, 404]).toContain(status);
    }
  });
});

it("track an order > the phone typed as +66", async () => {
  order("AP-1", "new", "cod");
  const url = `https://airplusauto.com/api/orders/lookup?ref=AP-1&phone=${encodeURIComponent("+66 81 111 1111")}`;
  expect((await lookup(new Request(url))).status).toBe(200);
});

describe("order tracking", () => {
  const look = (query: string) =>
    lookup(new Request(`https://airplusauto.com/api/orders/lookup?${query}`));

  it("a signed-in customer needs only the order number, in any case", async () => {
    order("AP-MINE", "packing", "paid");
    const res = await look("ref=ap-mine");
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ ref: "AP-MINE", phone: PHONE });
  });

  it("someone else's order stays hidden without its phone number", async () => {
    const me = shop.token;
    shop.customer("c2", "0822222222"); // signs c2 in
    shop.token = me;
    order("AP-THEIRS", "packing", "paid", { storefront_customer_id: "c2" });
    expect((await look("ref=AP-THEIRS")).status).toBe(404);
  });

  it("not signed in and no phone number: asked for it", async () => {
    order("AP-MINE", "packing", "paid");
    shop.token = "";
    expect((await look("ref=AP-MINE")).status).toBe(400);
  });
});

describe("the account for a refund", () => {
  const send = (accountNo: string) =>
    refundBank(
      postJson({
        ref: "AP-BACK",
        phone: PHONE,
        bankName: "กสิกรไทย",
        accountNo,
        accountName: "ลูกค้า",
      }),
    );
  it("a number too short to be an account is refused, a real one with dashes is kept", async () => {
    order("AP-BACK", "delivery_failed", "paid");
    expect((await send("12345")).status).toBe(400);
    expect((await send("123-4-56789-0")).status).toBe(200);
  });
});
