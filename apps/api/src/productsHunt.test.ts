import { describe, it, expect, vi } from "vitest";
import { asD1, memoryBucket, memoryKv, migratedDb } from "./testing/realDb";
import { createStaffSession } from "./staffSession";
import { setUpChoices } from "./productChoices";
import { insightsFor } from "./insights";

/**
 * Products, coupons, flash sales and ภาพรวม: the bugs of the 24 Dec 2026 hunt. Every test goes
 * through the Worker's own routes on a real SQLite built from the real migrations.
 */

vi.mock("cloudflare:workers", () => ({
  DurableObject: class {
    ctx: unknown;
    env: unknown;
    constructor(ctx: unknown, env: unknown) {
      this.ctx = ctx;
      this.env = env;
    }
  },
}));
const { default: worker } = await import("./index");
type Env = import("./index").Env;

type Role = "super_admin" | "admin";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Json = any;

async function shop() {
  const raw = migratedDb();
  const db = asD1(raw);
  const { objects, bucket } = memoryBucket();
  const { kv } = memoryKv();
  const env = { DB: db, IMAGES: bucket, KV: kv } as unknown as Env;
  const token: Record<string, string> = {};
  for (const role of ["super_admin", "admin"] as Role[]) {
    raw
      .prepare(
        `INSERT INTO users (id, name, email, role, status, created_at) VALUES (?, ?, ?, ?, 'active', 1)`,
      )
      .run(role, role, `${role}@x`, role);
    token[role] = (await createStaffSession(db, role, Date.now())).token;
  }
  const call = async (method: string, path: string, body?: unknown, role: Role = "super_admin") => {
    const image = body instanceof Uint8Array;
    const res = await worker.fetch!(
      new Request(`https://x${path}`, {
        method,
        headers: {
          "X-Staff-Session": token[role]!,
          "content-type": image ? "image/png" : "application/json",
        },
        body: body === undefined ? undefined : image ? (body as BodyInit) : JSON.stringify(body),
      }) as never,
      env,
      { waitUntil() {}, passThroughOnException() {} } as never,
    );
    const text = await res.text();
    return { status: res.status, body: (text ? JSON.parse(text) : null) as Json };
  };
  const detail = async (id: string) => (await call("GET", `/products/${id}`)).body;
  const scan = async (code: string) => (await call("GET", `/products/by-barcode/${code}`)).body;
  return { raw, db, call, detail, scan, objects };
}

const PRICES = {
  itemCostSatang: 100,
  targetPriceSatang: 1000,
  onlinePriceSatang: 1000,
  shopeePriceSatang: 0,
  lazadaPriceSatang: 0,
  thaimartPriceSatang: 0,
  b2bPriceSatang: 900,
  onlineCommissionBp: 0,
  taxOnCost: false,
};
const full = (code: string, more: object = {}) => ({
  productRef: code,
  barcode: code,
  name: `${code} name`,
  status: "active",
  shopeeListed: false,
  fitments: [],
  pricing: PRICES,
  ...more,
});
const picture = () => new Uint8Array([1]);

describe("a code belongs to one part", () => {
  it("renaming a product frees its old code, and scanning finds the new owner", async () => {
    const s = await shop();
    const a = (await s.call("POST", "/products/full", full("CL-SPC"))).body.productId;
    await s.call("POST", "/products/full", { ...full("CL-SPC-3P"), id: a });
    const b = await s.call("POST", "/products/full", full("CL-SPC"));
    expect(b.status).toBe(201);
    expect((await s.scan("CL-SPC")).productId).toBe(b.body.productId);
    expect((await s.scan("CL-SPC-3P")).productId).toBe(a);
  });

  it("a renamed product's printed labels still scan until another product takes the code", async () => {
    const s = await shop();
    const a = (await s.call("POST", "/products/full", full("CL-SPC"))).body.productId;
    await s.call("POST", "/products/full", { ...full("CL-SPC-3P"), id: a });
    expect((await s.scan("CL-SPC")).productId).toBe(a);
  });

  it("a draft does not keep a code it only had while it was being typed", async () => {
    const s = await shop();
    const draft = { ...full("CL-SPC"), status: "draft" };
    const a = (await s.call("POST", "/products/full", draft)).body.productId;
    await s.call("POST", "/products/full", { ...full("CL-SPC-3P"), id: a });
    expect((await s.scan("CL-SPC"))?.productId).toBeUndefined();
  });

  it("takes over a code left behind by a rename from before this fix", async () => {
    const s = await shop();
    const a = (await s.call("POST", "/products/full", full("NEW-A"))).body;
    s.raw
      .prepare(
        `INSERT INTO barcodes (id, product_variant_id, barcode_value, is_primary, is_internal_generated, created_at)
         VALUES ('left', ?, 'OLD-A', 1, 0, 1)`,
      )
      .run(a.variantId);
    expect(
      (await s.call("GET", "/products/identifier-check?kind=ref&value=OLD-A")).body.match,
    ).toBeNull();
    const b = (await s.call("POST", "/products/full", full("OLD-A"))).body;
    expect((await s.scan("OLD-A")).productId).toBe(b.productId);
  });

  it("a pair damaged by a rename before this fix scans to the product that has the code now", async () => {
    const s = await shop();
    const a = (await s.call("POST", "/products/full", full("CL-NEW"))).body;
    await s.call("POST", "/products/full", full("CL"));
    s.raw
      .prepare("UPDATE barcodes SET product_variant_id = ? WHERE barcode_value = 'CL'")
      .run(a.variantId);
    expect((await s.scan("CL")).productRef).toBe("CL");
  });

  it("a box barcode that was the main code stays the product's own after a save", async () => {
    const s = await shop();
    const a = (await s.call("POST", "/products/full", { ...full("BOX-1"), barcode: "8850009" }))
      .body.productId;
    await s.call("POST", "/products/full", { ...full("BOX-1"), id: a, barcode: "BOX-1" });
    expect((await s.scan("8850009")).productId).toBe(a);
    expect((await s.call("POST", "/products/full", full("8850009"))).status).toBe(409);
  });

  it("keeps an extra box barcode through a save and a rename", async () => {
    const s = await shop();
    const a = (await s.call("POST", "/products/full", full("P-1"))).body.productId;
    await s.call("POST", `/products/${a}/barcode`, { barcodeValue: "8850001" });
    await s.call("POST", "/products/full", { ...full("P-2"), id: a });
    expect((await s.scan("8850001")).productId).toBe(a);
  });

  it("refuses a code that is another product's size, and the check says whose it is", async () => {
    const s = await shop();
    const a = (await s.call("POST", "/products/full", full("OR-1"))).body.productId;
    await setUpChoices(s.db, a, "ขนาด", ["S", "M"]);
    await s.call("POST", `/products/${a}/choices`, { value: "L", code: "OR-L", pricing: PRICES });
    const check = await s.call("GET", "/products/identifier-check?kind=ref&value=OR-L");
    expect(check.body.match).toEqual({
      id: a,
      name: "OR-1 name",
      productRef: "OR-1",
      status: "active",
    });
    const b = await s.call("POST", "/products/full", full("OR-L"));
    expect([b.status, b.body.error]).toEqual([409, "code_taken"]);
  });

  it("renaming to another product's code is a clear refusal", async () => {
    const s = await shop();
    await s.call("POST", "/products/full", full("A"));
    const b = (await s.call("POST", "/products/full", full("B"))).body.productId;
    const out = await s.call("POST", "/products/full", { ...full("A"), id: b });
    expect([out.status, out.body.error]).toEqual([409, "code_taken"]);
  });
});

describe("adding a product", () => {
  const newId = "6f1c1c1e-0a0b-4c0d-8e0f-000000000001";

  it("never writes over a finished product that has the code", async () => {
    const s = await shop();
    const a = (await s.call("POST", "/products/full", full("A"))).body.productId;
    const cheap = full("A", { status: "paused", pricing: { ...PRICES, targetPriceSatang: 1 } });
    for (const role of ["admin", "super_admin"] as Role[]) {
      const out = await s.call("POST", "/products/full", cheap, role);
      expect([out.status, out.body.error]).toEqual([409, "code_taken"]);
    }
    const d = await s.detail(a);
    expect([d.product.status, d.pricing.targetPriceSatang]).toEqual(["active", 1000]);
  });

  it("a repeat with the same newId is the same product", async () => {
    const s = await shop();
    const first = await s.call("POST", "/products/full", { ...full("A"), newId });
    const again = await s.call("POST", "/products/full", { ...full("A", { name: "x" }), newId });
    expect([first.status, again.status]).toEqual([201, 200]);
    expect([first.body.productId, again.body.productId]).toEqual([newId, newId]);
    expect((await s.detail(newId)).product.name).toBe("x");
    expect((await s.call("POST", "/products/full", { ...full("B"), newId: "x" })).status).toBe(400);
  });

  it("a draft still saves itself as the code is typed", async () => {
    const s = await shop();
    const d = (await s.call("POST", "/products/full", full("CL", { status: "draft" }))).body;
    const recovered = await s.call("POST", "/products/full", full("CL", { status: "draft" }));
    expect(recovered.body.productId).toBe(d.productId);
    await s.call("POST", "/products/full", { ...full("CL-3P"), id: d.productId });
    expect((await s.scan("CL")).error).toBeTruthy();
    expect((await s.scan("CL-3P")).productId).toBe(d.productId);
  });

  it("the owner's price rule also covers a save without an id", async () => {
    const s = await shop();
    await s.call("POST", "/products/full", full("D", { status: "draft" }));
    const out = await s.call(
      "POST",
      "/products/full",
      full("D", { status: "draft", pricing: { ...PRICES, targetPriceSatang: 1 } }),
      "admin",
    );
    expect([out.status, out.body.reason]).toEqual([403, "price_is_owners"]);
  });
});

describe("a page left open", () => {
  it("cannot undo a change made since, whichever door made it", async () => {
    const s = await shop();
    const a = (await s.call("POST", "/products/full", full("A"))).body.productId;
    const doors: [string, string, unknown?][] = [
      ["POST", `/products/${a}/pause`],
      ["POST", `/products/${a}/resume`],
      ["POST", `/products/${a}/shopee/list`],
      ["PUT", `/products/${a}/pricing`, { ...PRICES, onlinePriceSatang: 2000 }],
      ["POST", `/products/${a}/options`, { name: "ขนาด", values: ["S"] }],
    ];
    for (const [method, path, body] of doors) {
      const { updatedAt } = (await s.detail(a)).product;
      const change = await s.call(method, path, body);
      expect(change.body.updatedAt, path).toBeGreaterThan(updatedAt);
      const stale = await s.call("POST", "/products/full", { ...full("A"), id: a, updatedAt });
      expect([stale.status, stale.body.error], path).toEqual([409, "changed_since_opened"]);
      expect((await s.detail(a)).product.updatedAt).toBe(change.body.updatedAt);
    }
  });

  it("saves when nothing changed, and answers the next updatedAt", async () => {
    const s = await shop();
    const a = (await s.call("POST", "/products/full", full("A"))).body.productId;
    const { updatedAt } = (await s.detail(a)).product;
    const one = await s.call("POST", "/products/full", { ...full("A"), id: a, updatedAt });
    expect(one.status).toBe(200);
    const next = { ...full("A"), id: a, updatedAt: one.body.updatedAt };
    expect((await s.call("POST", "/products/full", next)).status).toBe(200);
    // An app from before this sends none, and saves as it always did.
    expect((await s.call("POST", "/products/full", { ...full("A"), id: a })).status).toBe(200);
  });

  it("a size's own changes count too", async () => {
    const s = await shop();
    const a = (await s.call("POST", "/products/full", full("A"))).body.productId;
    await setUpChoices(s.db, a, "ขนาด", ["S"]);
    const add = await s.call("POST", `/products/${a}/choices`, {
      value: "M",
      code: "A-M",
      pricing: PRICES,
    });
    const edit = await s.call("PUT", `/products/${a}/choices/${add.body.variantId}`, {
      value: "M2",
      code: "A-M",
      pricing: PRICES,
    });
    const gone = await s.call("DELETE", `/products/${a}/choices/${add.body.variantId}`);
    expect(edit.body.updatedAt).toBeGreaterThan(add.body.updatedAt);
    expect(gone.body.updatedAt).toBeGreaterThan(edit.body.updatedAt);
    expect((await s.detail(a)).product.updatedAt).toBe(gone.body.updatedAt);
  });
});

describe("bad values", () => {
  it("are a clear refusal and store nothing", async () => {
    const s = await shop();
    const a = (await s.call("POST", "/products/full", full("A"))).body.productId;
    const bad = [
      { status: "banana" },
      { pricing: { ...PRICES, targetPriceSatang: -500 } },
      { pricing: { ...PRICES, targetPriceSatang: "abc" } },
      { pricing: { ...PRICES, onlineCommissionBp: 10_001 } },
      { pricing: { targetPriceSatang: 100 } },
    ];
    for (const b of bad) {
      const out = await s.call("POST", "/products/full", { ...full("A"), id: a, ...b });
      expect(out.status, JSON.stringify(b)).toBe(400);
    }
    expect((await s.call("PUT", `/products/${a}/pricing`, { targetPriceSatang: -1 })).status).toBe(
      400,
    );
    expect((await s.detail(a)).pricing.targetPriceSatang).toBe(1000);
    expect((await s.call("POST", "/products/full", { ...full("Z"), id: "gone" })).status).toBe(404);
  });

  it("a price save that leaves Lazada and ThaiMart out keeps them", async () => {
    const s = await shop();
    const prices = { ...PRICES, lazadaPriceSatang: 700, thaimartPriceSatang: 800 };
    const a = (await s.call("POST", "/products/full", full("A", { pricing: prices }))).body
      .productId;
    const { lazadaPriceSatang: _l, thaimartPriceSatang: _t, ...rest } = prices;
    await s.call("PUT", `/products/${a}/pricing`, rest);
    const { pricing } = await s.detail(a);
    expect([pricing.lazadaPriceSatang, pricing.thaimartPriceSatang]).toEqual([700, 800]);
  });
});

describe("a part on a repair job", () => {
  it("is in use: its size and its product are refused with the reason", async () => {
    const s = await shop();
    const a = (await s.call("POST", "/products/full", full("P"))).body.productId;
    await setUpChoices(s.db, a, "ขนาด", ["S"]);
    const v = (
      await s.call("POST", `/products/${a}/choices`, { value: "L", code: "P-L", pricing: PRICES })
    ).body.variantId;
    s.raw.exec(`
      INSERT INTO repair_jobs (id, job_number, status, license_plate, created_at, updated_at)
        VALUES ('j', 'JB1', 'estimate', 'กก1', 1, 1);
      INSERT INTO repair_job_lines (id, job_id, line_type, product_variant_id, description, quantity,
                                    unit_price_satang, state, position, created_at, updated_at)
        VALUES ('l', 'j', 'part', '${v}', 'x', 1, 1, 'estimate', 0, 1, 1);`);
    expect((await s.detail(a)).choices.map((c: Json) => c.inUse)).toEqual([false, true]);
    const size = await s.call("DELETE", `/products/${a}/choices/${v}`);
    expect([size.status, size.body.reason]).toEqual([409, "in_use"]);
    const product = await s.call("DELETE", `/products/${a}`);
    expect([product.status, product.body.reason]).toEqual([409, "has_history"]);
  });
});

describe("pictures", () => {
  it("a new one goes last, so the main picture stays", async () => {
    const s = await shop();
    const a = (await s.call("POST", "/products/full", full("P"))).body.productId;
    const up = async () => (await s.call("POST", `/products/${a}/images`, picture())).body;
    const made = [await up(), await up(), await up(), await up()];
    expect(made.map((m) => m.isCover)).toEqual([true, false, false, false]);
    for (const m of made.slice(0, 3)) await s.call("DELETE", `/products/${a}/images/${m.id}`);
    const added = await up();
    const d = await s.detail(a);
    expect(d.images.map((i: Json) => i.id)).toEqual([made[3]!.id, added.id]);
    expect([d.product.imageKey, added.isCover]).toEqual([made[3]!.imageKey, false]);
  });

  it("stops at ten without leaving a file behind", async () => {
    const s = await shop();
    const a = (await s.call("POST", "/products/full", full("P"))).body.productId;
    for (let i = 0; i < 10; i++) await s.call("POST", `/products/${a}/images`, picture());
    expect((await s.call("POST", `/products/${a}/images`, picture())).status).toBe(400);
    expect(s.objects.size).toBe(10);
  });

  it("files go with the product, the size, and the photo they replaced", async () => {
    const s = await shop();
    const a = (await s.call("POST", "/products/full", full("P"))).body.productId;
    await setUpChoices(s.db, a, "ขนาด", ["S"]);
    const v = (
      await s.call("POST", `/products/${a}/choices`, { value: "L", code: "P-L", pricing: PRICES })
    ).body.variantId;
    await s.call("POST", `/products/${a}/images`, picture());
    await s.call("POST", `/products/${a}/choices/${v}/image`, picture());
    await s.call("POST", `/products/${a}/choices/${v}/image`, picture());
    expect(s.objects.size).toBe(2);
    expect((await s.call("POST", `/products/${a}/choices/nope/image`, picture())).status).toBe(404);
    expect(s.objects.size).toBe(2);
    await s.call("DELETE", `/products/${a}/choices/${v}`);
    expect(s.objects.size).toBe(1);
    await s.call("DELETE", `/products/${a}`);
    expect(s.objects.size).toBe(0);
  });

  it("keeps a file another row still shows", async () => {
    const s = await shop();
    const a = (await s.call("POST", "/products/full", full("A"))).body.productId;
    const b = (await s.call("POST", "/products/full", full("B"))).body.productId;
    const { imageKey } = (await s.call("POST", `/products/${a}/images`, picture())).body;
    s.raw.prepare("UPDATE products SET image_key = ? WHERE id = ?").run(imageKey, b);
    await s.call("DELETE", `/products/${a}`);
    expect(s.objects.has(imageKey)).toBe(true);
  });

  it("a new shop logo and a deleted category take the old file away", async () => {
    const s = await shop();
    await s.call("POST", "/shop-info/airplus/logo", picture());
    await s.call("POST", "/shop-info/airplus/logo", picture());
    expect(s.objects.size).toBe(1);
    const t = (await s.call("POST", "/attributes/type", { name: "T" })).body.id;
    s.objects.set("taxonomy/t.png", { bytes: picture(), contentType: "image/png" });
    s.raw.prepare("UPDATE product_types SET image_key = 'taxonomy/t.png' WHERE id = ?").run(t);
    expect((await s.call("DELETE", `/attributes/type/${t}`)).status).toBe(200);
    expect(s.objects.has("taxonomy/t.png")).toBe(false);
  });
});

describe("an expense's slip", () => {
  it("a new one takes the old file away", async () => {
    const s = await shop();
    s.raw
      .exec(`INSERT INTO expenses (id, channel, conversion, amount_satang, occurred_at, created_at)
                VALUES ('e', 'onsite', 'x', 100, 1, 1)`);
    for (let i = 0; i < 2; i++) {
      expect((await s.call("PUT", "/finance/expenses/e/slip", picture())).status).toBe(200);
    }
    expect(s.objects.size).toBe(1);
  });
});

describe("coupons", () => {
  const make = (s: Awaited<ReturnType<typeof shop>>, targets: string[]) =>
    s.call("POST", "/coupons", {
      code: "DEN10",
      name: "x",
      type: "percent",
      value: 1000,
      scope: "brand",
      targets,
    });

  it("one limited to a brand can be deleted", async () => {
    const s = await shop();
    const c = (await make(s, ["b1"])).body.id;
    expect((await s.call("DELETE", `/coupons/${c}`)).status).toBe(200);
    expect(s.raw.prepare("SELECT COUNT(*) AS n FROM coupon_targets").get()).toEqual({ n: 0 });
  });

  it("a brand a coupon is for cannot be deleted under it", async () => {
    const s = await shop();
    const brand = (await s.call("POST", "/attributes/brand", { name: "Zeta" })).body.id;
    const c = (await make(s, [brand])).body.id;
    const out = await s.call("DELETE", `/attributes/brand/${brand}`);
    expect([out.status, out.body.count]).toEqual([409, 1]);
    await s.call("DELETE", `/coupons/${c}`);
    expect((await s.call("DELETE", `/attributes/brand/${brand}`)).status).toBe(200);
  });
});

describe("groups", () => {
  it("deleting one of two ends the group", async () => {
    const s = await shop();
    const a = (await s.call("POST", "/products/full", full("A"))).body.productId;
    const b = (await s.call("POST", "/products/full", full("B"))).body.productId;
    await s.call("POST", `/products/${a}/group`, { productIds: [b] });
    await s.call("DELETE", `/products/${b}`);
    expect((await s.detail(a)).group).toEqual([]);
  });
});

describe("flash sales", () => {
  const sale = (variants: string[], price: number) => ({
    name: "x",
    startsAt: 1,
    endsAt: 2,
    prices: variants.map((productVariantId) => ({ productVariantId, campaignPriceSatang: price })),
  });

  it("takes more than 100 products", async () => {
    const s = await shop();
    const ids: string[] = [];
    for (let i = 0; i < 101; i++) {
      ids.push((await s.call("POST", "/products/full", full(`Q${i}`))).body.variantId);
    }
    expect((await s.call("POST", "/campaigns", sale(ids, 500))).status).toBe(201);
  });

  it("refuses a price that is not below the normal one, on every way in", async () => {
    const s = await shop();
    const v = (await s.call("POST", "/products/full", full("A"))).body.variantId;
    const w = (await s.call("POST", "/products/full", full("B"))).body.variantId;
    const high = await s.call("POST", "/campaigns", sale([v], 1000));
    expect([high.status, high.body.reason]).toEqual([400, "price_too_high"]);
    const c = (await s.call("POST", "/campaigns", sale([v], 999))).body.id;
    const id = (s.raw.prepare("SELECT id FROM campaign_prices").get() as { id: string }).id;
    const edit = (prices: object) => s.call("PATCH", `/campaigns/${c}`, { prices });
    const up = await edit({ update: [{ id, campaignPriceSatang: 1000, stockCap: null }] });
    const add = await edit({
      add: [{ productVariantId: w, campaignPriceSatang: 5000, stockCap: null }],
    });
    const one = await s.call("POST", `/campaigns/${c}/prices`, {
      productVariantId: w,
      campaignPriceSatang: 5000,
    });
    expect([up.status, add.status, one.status]).toEqual([400, 400, 400]);
    // The normal price dropped under a running sale: changing only the limit still saves.
    s.raw.prepare("UPDATE pricing_profiles SET online_price_satang = 500").run();
    const cap = await edit({ update: [{ id, campaignPriceSatang: 999, stockCap: 3 }] });
    expect(cap.status).toBe(200);
  });
});

describe("ภาพรวม", () => {
  it("counts sales as การเงิน does: goods after the coupon, nothing once refunded", async () => {
    const s = await shop();
    const v = (await s.call("POST", "/products/full", full("A"))).body.variantId;
    const now = Date.now();
    const order = (id: string, refund: number | null) => {
      s.raw
        .prepare(
          `INSERT INTO sales_orders (id, channel, external_order_id, order_status, payment_status,
             subtotal_satang, discount_total_satang, tax_total_satang, fee_total_satang,
             shipping_fee_satang, grand_total_satang, order_created_at, imported_at, import_source,
             profit_satang, refund_satang)
           VALUES (?, 'airplus', ?, 'delivered', 'paid', 100000, 10000, 0, 0, 5000, 95000, ?, ?, 'api', 1, ?)`,
        )
        .run(id, id, now - 1000, now - 1000, refund);
      s.raw
        .prepare(
          `INSERT INTO sales_order_lines (id, sales_order_id, product_variant_id, quantity,
             unit_price_satang, unit_cost_satang, line_total_satang, created_at)
           VALUES (?, ?, ?, 1, 100000, 50000, 100000, 1)`,
        )
        .run(`l-${id}`, id, v);
    };
    order("kept", null);
    order("refunded", 95000);
    const out = await insightsFor(s.db, "realtime", now);
    expect(out.totals.orders).toBe(2);
    expect([out.totals.salesSatang, out.totals.units]).toEqual([90000, 1]);
    expect(out.products.map((p) => [p.salesSatang, p.units])).toEqual([[100000, 1]]);
  });
});

describe("the product page's reads", () => {
  it("do not grow with the number of sizes", async () => {
    const count = async (sizes: number) => {
      const s = await shop();
      const a = (await s.call("POST", "/products/full", full("A"))).body.productId;
      await setUpChoices(
        s.db,
        a,
        "ขนาด",
        Array.from({ length: sizes }, (_, i) => `S${i}`),
      );
      const spy = vi.spyOn(s.db, "prepare");
      await s.detail(a);
      return spy.mock.calls.length;
    };
    expect(await count(12)).toBe(await count(1));
  });
});
