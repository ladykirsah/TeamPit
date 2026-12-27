import { afterEach, describe, expect, it, vi } from "vitest";
import type { DatabaseSync } from "node:sqlite";
import { asD1, memoryBucket, migratedDb } from "./testing/realDb";
import { createStaffSession } from "./staffSession";
import worker, {
  applyAdjustmentToDb,
  applyHoldToDb,
  applySyncToDb,
  cancelOrderInDb,
  clearPayments,
  expireUnpaidOrders,
  getCustomerDetail,
  getOrderDetail,
  importShopeeOrders,
  listOpenDrafts,
  listPayments,
  markShopeeSynced,
  recordClaimRefund,
  recordRefund,
  refundSaleToDb,
  reviewOrderPayment,
  saveDraftToDb,
  shopeeSyncWorklist,
  StockLedger,
  transitionClaim,
  updateOrder,
  type Env,
} from "./index";

vi.mock("cloudflare:workers", () => ({
  DurableObject: class {
    constructor(
      public ctx: unknown,
      public env: unknown,
    ) {}
  },
}));

/**
 * Bug hunt 24 Dec 2026: orders, stock, bills and payments. Every case below failed on the code of
 * that day, against the real schema and with D1's own 100-value limit.
 */

const T = 1_790_000_000_000;
const CAR = ["กข 1234", "กรุงเทพมหานคร"] as const;
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

function shop() {
  const raw = migratedDb();
  raw.exec(`
    INSERT INTO products (id, name, product_ref, status, created_at) VALUES ('p', 'P', 'P1', 'active', 1);
    INSERT INTO product_variants (id, product_id, sku, created_at) VALUES ('v', 'p', 'P1', 1);
    INSERT INTO stock_ledger_entries (id, product_variant_id, movement_type, quantity_delta, quantity_after, created_at)
      VALUES ('l0', 'v', 'opening_balance', 10, 10, 1);
    INSERT INTO users (id, name, email, role, status, created_at) VALUES
      ('boss', 'Boss', 'boss@shop.test', 'super_admin', 'active', 0),
      ('chang', 'ช่างเอ', NULL, 'mechanic', 'active', 0);`);
  return { raw, db: asD1(raw) };
}

function order(
  raw: DatabaseSync,
  id: string,
  orderStatus: string,
  paymentStatus: string,
  o: { at?: number; slip?: string; cancelReason?: string; took?: boolean } = {},
) {
  raw
    .prepare(
      `INSERT INTO sales_orders (id, channel, external_order_id, order_status, payment_status,
         grand_total_satang, order_created_at, imported_at, slip_image_key, cancel_reason)
       VALUES (?, 'airplus', ?, ?, ?, 10000, ?, ?, ?, ?)`,
    )
    .run(
      id,
      `AP-${id}`,
      orderStatus,
      paymentStatus,
      o.at ?? T,
      T,
      o.slip ?? null,
      o.cancelReason ?? null,
    );
  raw
    .prepare(
      `INSERT INTO sales_order_lines (id, sales_order_id, product_variant_id, quantity,
         unit_price_satang, unit_cost_satang, line_total_satang, created_at)
       VALUES (?, ?, 'v', 2, 5000, 1000, 10000, 1)`,
    )
    .run(`line-${id}`, id);
  if (o.took)
    raw
      .prepare(
        `INSERT INTO stock_ledger_entries (id, product_variant_id, movement_type, quantity_delta,
           quantity_after, source_type, source_id, created_at)
         VALUES (?, 'v', 'online_sale', -2, 8, 'sales_order', ?, 2)`,
      )
      .run(`took-${id}`, id);
}

const onHand = (raw: DatabaseSync) =>
  Number(
    (
      raw.prepare("SELECT SUM(quantity_delta) AS n FROM stock_ledger_entries").get() as {
        n: number;
      }
    ).n,
  );
const statusOf = (raw: DatabaseSync, id: string) => {
  const r = raw
    .prepare("SELECT order_status AS o, payment_status AS p FROM sales_orders WHERE id = ?")
    .get(id) as { o: string; p: string };
  return `${r.o}/${r.p}`;
};
const steps = (raw: DatabaseSync, id: string) =>
  raw
    .prepare("SELECT event FROM order_status_history WHERE order_id = ? ORDER BY created_at")
    .all(id)
    .map((r) => (r as { event: string }).event);

const bill = (n: number, extra: Record<string, unknown> = {}) => ({
  clientUuid: uuid(n),
  saleNumber: `DAS202612-24${String(n).padStart(3, "0")}`,
  licensePlate: CAR[0],
  plateProvince: CAR[1],
  lines: [
    { productVariantId: "v", lineType: "part" as const, quantity: 1, unitPriceSatang: 10000 },
  ],
  ...extra,
});

afterEach(() => vi.useRealTimers());

describe("lists past D1's 100-value limit", () => {
  it("given 101 quotations for one car > then the drafts list and the car's page still open", async () => {
    const { db } = shop();
    for (let i = 0; i < 101; i++)
      await saveDraftToDb(db, {
        draftId: `d${i}`,
        stage: "quotation",
        saleNumber: `QT${i}`,
        licensePlate: CAR[0],
        plateProvince: CAR[1],
        lines: [{ lineType: "service", description: "x", quantity: 1, unitPriceSatang: 100 }],
      } as Parameters<typeof saveDraftToDb>[1]);
    const drafts = (await listOpenDrafts(db)) as { lines: unknown[] }[];
    expect(drafts).toHaveLength(101);
    expect(drafts.every((d) => d.lines.length === 1)).toBe(true);
    const car = (await getCustomerDetail(db, ...CAR)) as { quotations: { lines: unknown[] }[] };
    expect(car.quotations).toHaveLength(101);
    expect(car.quotations.every((q) => q.lines.length === 1)).toBe(true);
  });

  it("given a Shopee file of 101 orders > then it is imported", async () => {
    const { db } = shop();
    const csv = `id\n${Array.from({ length: 101 }, (_, i) => `O${i}`).join("\n")}`;
    expect((await importShopeeOrders(db, csv, { external_order_id: "id" })).imported).toBe(101);
  });

  it("given the bills list > then each bill reads only its own lines, by index", () => {
    const { raw } = shop();
    const plan = raw
      .prepare(
        `EXPLAIN QUERY PLAN SELECT s.id, (SELECT SUM(gross_profit_satang) FROM onsite_sale_lines
           WHERE onsite_sale_id = s.id) FROM onsite_sales s WHERE s.stage = 'bill'
         ORDER BY s.created_at DESC`,
      )
      .all()
      .map((r) => (r as { detail: string }).detail)
      .join("\n");
    expect(plan).toContain("onsite_sale_lines_sale_idx");
    expect(plan).toContain("onsite_sales_stage_created_idx");
  });
});

describe("ล้างที่ทำแล้ว on the Shopee list", () => {
  const list = async (env: Env) =>
    (
      (await (await shopeeSyncWorklist(env)).json()) as {
        items: { productId: string; deltaSinceSync: number; lastChangedAt: number }[];
      }
    ).items;

  it("given a sale after the page loaded > then clearing what the page showed leaves the new change", async () => {
    const { raw, db } = shop();
    const env = { DB: db } as unknown as Env;
    raw.exec("UPDATE products SET shopee_listed = 1, shopee_synced_at = 5");
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(T);
    const adj = { productVariantId: "v", movementType: "write_off" };
    await applyAdjustmentToDb(db, { ...adj, quantityDelta: -1 });
    const [shown] = await list(env);
    vi.setSystemTime(T + 1000);
    await applyAdjustmentToDb(db, { ...adj, quantityDelta: -3 });
    await markShopeeSynced(env, [{ id: "p", lastChangedAt: shown!.lastChangedAt }], T + 2000);
    expect((await list(env)).map((i) => i.deltaSinceSync)).toEqual([-3]);
    // An older page never moves the mark backwards.
    await markShopeeSynced(env, ["p"], T + 3000);
    await markShopeeSynced(env, [{ id: "p", lastChangedAt: T }], T + 4000);
    expect(await list(env)).toEqual([]);
  });

  it("given 100 products ticked > then all are cleared", async () => {
    const { db } = shop();
    const ids = Array.from({ length: 150 }, (_, i) => `x${i}`);
    expect((await markShopeeSynced({ DB: db } as unknown as Env, ids, T)).status).toBe(200);
  });
});

describe("expiring an unpaid order", () => {
  it("given the database fails in the middle > then the next sweep finishes it and the stock returns", async () => {
    const { raw, db } = shop();
    order(raw, "a", "new", "pending", { at: 1, took: true });
    const batch = db.batch.bind(db);
    db.batch = (() => Promise.reject(new Error("D1_ERROR: network"))) as typeof db.batch;
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await expireUnpaidOrders(db, T)).toBe(0);
    err.mockRestore();
    expect(statusOf(raw, "a")).toBe("new/pending");
    db.batch = batch;
    expect(await expireUnpaidOrders(db, T + 1)).toBe(1);
    expect(statusOf(raw, "a")).toBe("expired/expired");
    expect(onHand(raw)).toBe(10);
    expect(steps(raw, "a")).toEqual(["expired"]);
  });
});

describe("updateOrder", () => {
  it("given the order was cancelled elsewhere > then the open page cannot ship it", async () => {
    const { raw, db } = shop();
    order(raw, "a", "new", "paid", { slip: "k", took: true });
    await cancelOrderInDb(db, "a", { reason: "other" }, null, T + 1);
    const drop = { carrier: "Flash", trackingNo: "T1", shippingRealSatang: 4000 };
    expect(await updateOrder(db, "a", { ...drop, orderStatus: "shipped" })).toMatchObject({
      ok: false,
      code: 409,
    });
    expect(await updateOrder(db, "a", drop)).toMatchObject({ ok: false, code: 409 });
    expect(statusOf(raw, "a")).toBe("cancelled/paid");
  });

  it("given an expired order > then no save brings it back, and no save expires one by hand", async () => {
    const { raw, db } = shop();
    order(raw, "a", "expired", "expired");
    order(raw, "b", "new", "pending");
    expect((await updateOrder(db, "a", { orderStatus: "packing" })).ok).toBe(false);
    expect((await updateOrder(db, "b", { orderStatus: "expired" })).ok).toBe(false);
    expect((await updateOrder(db, "a", { staffNote: "โทรแล้ว" })).ok).toBe(true);
  });

  /** Runs `meanwhile` right after updateOrder has read the order. */
  const interrupted = (db: D1Database, meanwhile: () => Promise<unknown>) => {
    let done = false;
    return {
      batch: db.batch.bind(db),
      prepare: (sql: string) => {
        const real = db.prepare(sql) as unknown as Record<string, unknown> & {
          first: () => Promise<unknown>;
          bind: (...a: unknown[]) => unknown;
        };
        const first = real.first.bind(real);
        real.first = async () => {
          const row = await first();
          if (!done && sql.includes("staff_note AS staffNote")) {
            done = true;
            await meanwhile();
          }
          return row;
        };
        return real;
      },
    } as unknown as D1Database;
  };

  it("given the slip is approved during a note save > then the approval stays", async () => {
    const { raw, db } = shop();
    order(raw, "a", "new", "verifying", { slip: "k" });
    const racing = interrupted(db, () => reviewOrderPayment(db, "a", "confirm", null));
    expect((await updateOrder(racing, "a", { staffNote: "hi" })).ok).toBe(true);
    expect(statusOf(raw, "a")).toBe("new/paid");
  });

  it("given the order is cancelled while it is being shipped > then the shipping is refused", async () => {
    const { raw, db } = shop();
    order(raw, "a", "new", "paid", { slip: "k", took: true });
    const racing = interrupted(db, () => cancelOrderInDb(db, "a", { reason: "other" }, null, T));
    expect(await updateOrder(racing, "a", { orderStatus: "shipped" })).toMatchObject({
      ok: false,
      code: 409,
    });
    expect(statusOf(raw, "a")).toBe("cancelled/paid");
    expect(steps(raw, "a")).toEqual(["cancelled"]);
  });
});

describe("refunds", () => {
  it("given a bounced parcel whose stock was never taken > then none is made up", async () => {
    const { raw, db } = shop();
    order(raw, "a", "delivery_failed", "paid", { slip: "k" });
    order(raw, "b", "delivery_failed", "paid", { slip: "k", took: true });
    expect((await recordRefund(db, "a", "s1")).ok).toBe(true);
    expect(onHand(raw)).toBe(8);
    expect((await recordRefund(db, "b", "s2")).ok).toBe(true);
    expect(onHand(raw)).toBe(10);
  });

  const claim = (raw: DatabaseSync) => {
    order(raw, "a", "claimed", "paid");
    raw.exec(`INSERT INTO order_claims (id, sales_order_id, kind, state, resolution, created_at, updated_at)
      VALUES ('c', 'a', 'defect', 'mechanic_approved', 'refund', 1, 1)`);
  };
  const claimState = (raw: DatabaseSync) =>
    (raw.prepare("SELECT state FROM order_claims").get() as { state: string }).state;

  it("given the database fails during a claim refund > then nothing is half done and a retry works", async () => {
    const { raw, db } = shop();
    claim(raw);
    raw.exec(
      `CREATE TRIGGER blip BEFORE UPDATE ON order_claims BEGIN SELECT RAISE(ABORT, 'blip'); END`,
    );
    await expect(recordClaimRefund(db, "c", "s1")).rejects.toThrow("blip");
    expect(statusOf(raw, "a")).toBe("claimed/paid");
    raw.exec("DROP TRIGGER blip");
    expect((await recordClaimRefund(db, "c", "s2", "boss@shop.test", T)).ok).toBe(true);
    expect([claimState(raw), statusOf(raw, "a"), steps(raw, "a")]).toEqual([
      "done",
      "claimed/refunded",
      ["refunded"],
    ]);
    expect((await recordClaimRefund(db, "c", "s3")).code).toBe(409);
  });

  it("given a refund claim with no refund recorded > then it cannot simply be closed", async () => {
    const { raw, db } = shop();
    claim(raw);
    expect((await transitionClaim(db, "c", "done", "mech")).ok).toBe(false);
    // One left open by the old half-done refund can be closed.
    raw.exec("UPDATE sales_orders SET refunded_at = 1, payment_status = 'refunded'");
    expect((await transitionClaim(db, "c", "done", "mech")).ok).toBe(true);
  });

  it("given a refunded counter bill > then the car's page is told", async () => {
    const { raw, db } = shop();
    await applySyncToDb(db, [bill(1)]);
    const { id } = raw.prepare("SELECT id FROM onsite_sales").get() as { id: string };
    await refundSaleToDb(db, id);
    const car = (await getCustomerDetail(db, ...CAR)) as { history: { saleStatus: string }[] };
    expect(car.history[0]!.saleStatus).toBe("refunded");
  });
});

describe("the customer's สำเร็จ / ไม่สำเร็จ count", () => {
  it("given cancels for the shop's reasons and one the customer asked for > then only that one counts", async () => {
    const { raw, db } = shop();
    raw.exec(`INSERT INTO storefront_customers (id, name, phone, created_at, updated_at)
      VALUES ('sc', 'n', '0811111111', 1, 1)`);
    order(raw, "a", "cancelled", "pending", { cancelReason: "out_of_stock" });
    order(raw, "b", "cancelled", "refunded", { cancelReason: "customer_request" });
    order(raw, "c", "cancelled", "pending", { cancelReason: "unreachable" });
    order(raw, "d", "delivered", "paid");
    raw.exec("UPDATE sales_orders SET storefront_customer_id = 'sc'");
    expect((await getOrderDetail(db, "a"))!.customer).toMatchObject({
      orderCount: 4,
      completeCount: 1,
      incompleteCount: 1,
    });
  });
});

describe("การชำระเงิน", () => {
  it("given an AirPlus order not paid yet > then it is not listed, nor cleared", async () => {
    const { raw, db } = shop();
    order(raw, "a", "new", "pending");
    raw.exec(`INSERT INTO payments (id, method_label, promptpay_id, amount_satang, status, created_at, sales_order_id)
      VALUES ('wait', 'AirPlus', '', 10000, 'pending', ${T}, 'a'),
             ('done', 'KBank', '1', 5000, 'approved', ${T}, NULL)`);
    expect((await listPayments(db)).map((p) => p.id)).toEqual(["done"]);
    expect(await clearPayments(db, ["wait"])).toEqual({ cleared: 0 });
    expect(await clearPayments(db)).toEqual({ cleared: 1 });
  });
});

describe("a bill made offline", () => {
  const dated = async (issuedAt: unknown) => {
    const { raw, db } = shop();
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(T);
    await applySyncToDb(db, [bill(1, { issuedAt })] as Parameters<typeof applySyncToDb>[1]);
    const at = (sql: string) => Number((raw.prepare(sql).get() as { at: number }).at);
    return [
      at("SELECT created_at AS at FROM onsite_sales") - T,
      at("SELECT created_at AS at FROM stock_ledger_entries WHERE id <> 'l0'") - T,
    ];
  };
  const DAY = 86_400_000;

  it("given it was made two days ago > then the bill keeps its day; the stock moves now", async () => {
    expect(await dated(T - 2 * DAY)).toEqual([-2 * DAY, 0]);
  });
  it.each([
    ["in the future", T + 60_000],
    ["over 7 days old", T - 8 * DAY],
    ["not a time", "x"],
  ])("given a time %s > then the server's own time is used", async (_name, issuedAt) => {
    expect(await dated(issuedAt)).toEqual([0, 0]);
  });
});

describe("the same stock change sent twice", () => {
  it("given one requestId > then stock moves once", async () => {
    const { raw, db } = shop();
    const adj = {
      productVariantId: "v",
      quantityDelta: 3,
      movementType: "receive",
      requestId: uuid(1),
    };
    expect(await applyAdjustmentToDb(db, adj)).toEqual({
      variantId: "v",
      quantityAfter: 13,
      applied: true,
    });
    expect(await applyAdjustmentToDb(db, adj)).toMatchObject({
      quantityAfter: 13,
      applied: true,
      duplicate: true,
    });
    const line = [{ productVariantId: "v", takeAway: 2, bringBack: 0 }];
    await applyHoldToDb(db, line, uuid(2));
    expect(await applyHoldToDb(db, line, uuid(2))).toEqual([
      { variantId: "v", applied: true, duplicate: true, sellableAfter: 11, heldAfter: 2 },
    ]);
    expect(onHand(raw)).toBe(11);
  });
});

// ── Through the Worker ────────────────────────────────────────────────────────────────────────

const ctx = {} as ExecutionContext;

async function server(more: Record<string, unknown> = {}) {
  const { raw, db } = shop();
  const base = { DB: db, ...more } as unknown as Env;
  const ledger = new (StockLedger as unknown as new (c: unknown, e: Env) => StockLedger)(
    {
      id: { name: "default" },
      blockConcurrencyWhile: <R>(f: () => Promise<R>) => f(),
    },
    base,
  );
  const env = {
    ...base,
    STOCK_LEDGER: { idFromName: () => "id", get: () => ledger },
  } as unknown as Env;
  const tokens = {
    boss: (await createStaffSession(db, "boss", Date.now())).token,
    chang: (await createStaffSession(db, "chang", Date.now())).token,
  };
  const call = (
    method: string,
    path: string,
    body?: unknown,
    who: keyof typeof tokens | null = "boss",
    headers: Record<string, string> = {},
  ) =>
    worker.fetch!(
      new Request(`https://api.test${path}`, {
        method,
        headers: { ...(who ? { "x-staff-session": tokens[who] } : {}), ...headers },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      }) as Parameters<NonNullable<typeof worker.fetch>>[0],
      env,
      ctx,
    ) as Promise<Response>;
  const count = (table: string) =>
    Number((raw.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as { n: number }).n);
  return { raw, db, env, call, count };
}

describe("the same save sent twice", () => {
  const pay = { methodLabel: "KBank", promptpayId: "081", amountSatang: 5000, saleNumber: "DAS1" };
  const spend = { channel: "onsite", conversion: "ค่าน้ำ", amountSatang: 100, occurredAt: T };

  it.each([
    ["payments", "/payments", pay, "payment", pay.amountSatang],
    // An expense corrected on the form after a lost reply: the corrected amount is the one kept.
    ["expenses", "/finance/expenses", spend, "expense", 999],
  ])(
    "given one id on %s > then one row, holding the right amount",
    async (table, path, body, key, kept) => {
      const { call, count } = await server();
      const first = await call("POST", path, { ...body, id: uuid(7) });
      expect([200, 201]).toContain(first.status);
      const again = await call("POST", path, { ...body, id: uuid(7), amountSatang: 999 });
      expect(again.status).toBe(200);
      expect(((await again.json()) as Record<string, unknown>)[key]).toMatchObject({
        id: uuid(7),
        amountSatang: kept,
      });
      expect(count(table)).toBe(1);
      expect((await call("POST", path, { ...body, id: "x" })).status).toBe(400);
      await call("POST", path, body);
      await call("POST", path, body);
      expect(count(table)).toBe(3);
    },
  );

  it("given a requestId on /stock/adjust and /stock/hold > then each moves stock once", async () => {
    const { raw, call } = await server();
    const adjust = { productVariantId: "v", quantityDelta: 1, requestId: uuid(1) };
    const hold = {
      lines: [{ productVariantId: "v", takeAway: 4, bringBack: 0 }],
      requestId: uuid(2),
    };
    for (let i = 0; i < 2; i++) {
      expect((await call("POST", "/stock/adjust", adjust)).status).toBe(200);
      expect((await call("POST", "/stock/hold", hold)).status).toBe(200);
    }
    expect(onHand(raw)).toBe(7);
    expect((await call("POST", "/stock/adjust", { ...adjust, requestId: "x" })).status).toBe(400);
    expect((await call("POST", "/stock/hold", { ...hold, requestId: 5 })).status).toBe(400);
  });

  it("given the Shopee list's new and old body > then both clear", async () => {
    const { raw, call } = await server();
    raw.exec("UPDATE products SET shopee_listed = 1");
    const mark = () =>
      (raw.prepare("SELECT shopee_synced_at AS at FROM products").get() as { at: number }).at;
    await call("POST", "/stock/shopee-synced", { items: [{ id: "p", lastChangedAt: 77 }] });
    expect(mark()).toBe(77);
    await call("POST", "/stock/shopee-synced", { productIds: ["p"] });
    expect(mark()).toBeGreaterThan(77);
  });
});

describe("the audit record", () => {
  it("given a person who signs in by PIN and has no email > then the row says who", async () => {
    const { raw, call } = await server();
    // A ช่าง opens no orders since 27 Dec 2026; an admin without an email still signs in by PIN.
    raw.exec("UPDATE users SET role = 'admin' WHERE id = 'chang'");
    order(raw, "a", "new", "pending");
    await call("PATCH", "/orders/a", { orderStatus: "confirmed" }, "chang");
    expect(raw.prepare("SELECT user_id AS u, actor_email AS e FROM audit_logs").get()).toEqual({
      u: "chang",
      e: null,
    });
    expect(raw.prepare("SELECT actor_email AS who FROM order_status_history").get()).toEqual({
      who: "ช่างเอ",
    });
  });

  it("given a stranger asking only for a picture's headers > then no row, and the headers come", async () => {
    const { bucket } = memoryBucket();
    await bucket.put("products/a.png", new ArrayBuffer(3), {
      httpMetadata: { contentType: "image/png" },
    });
    const { call, count } = await server({ IMAGES: bucket });
    const res = await call("HEAD", "/img/products/a.png", undefined, null);
    expect([res.status, res.headers.get("content-type")]).toEqual([200, "image/png"]);
    expect((await call("HEAD", "/img/backups/x.json", undefined, null)).status).toBe(404);
    expect(count("audit_logs")).toBe(0);
  });
});

describe("replies", () => {
  it("given two addresses at the same moment > then each reply names its own", async () => {
    const { call } = await server();
    const from = (origin: string) =>
      call("GET", "/payments", undefined, "boss", { Origin: origin });
    const [a, b] = ["https://teampit.formulal.cc", "https://admin.airplusauto.com"];
    const replies = await Promise.all([from(a!), from(b!), from(a!)]);
    expect(replies.map((r) => r.headers.get("access-control-allow-origin"))).toEqual([a, b, a]);
  });

  it("given a broken address or an empty body > then 400, not a server error", async () => {
    const { call } = await server();
    expect((await call("GET", "/storefront-customers/%E0")).status).toBe(400);
    expect((await call("POST", "/finance/expenses", null)).status).toBe(400);
    expect((await call("POST", "/payments", 5)).status).toBe(400);
  });
});

describe("the nightly jobs", () => {
  it("given the backup fails > then unpaid orders still expire, and the run is marked failed", async () => {
    const broken = {
      put: () => Promise.reject(new Error("R2 down")),
      delete: async () => {},
    };
    const { raw, env } = await server({ IMAGES: broken, BACKUPS: broken });
    order(raw, "a", "new", "pending", { at: 1, took: true });
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(
      worker.scheduled!({ scheduledTime: T } as ScheduledController, env, ctx),
    ).rejects.toThrow("nightly jobs failed");
    err.mockRestore();
    expect(statusOf(raw, "a")).toBe("expired/expired");
  });
});
