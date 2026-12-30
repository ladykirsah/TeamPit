import { describe, expect, it, vi } from "vitest";
import {
  addOffer,
  askOffer,
  BillQr,
  dropOffer,
  EMPTY_QR,
  LIVE_MS,
  openQr,
  PICTURE_MS,
  purgeBillPictures,
  SILENT_MS,
  viewOf,
  type QrState,
} from "./billQr";
import worker, { type Env } from "./index";
import { createStaffSession } from "./staffSession";
import { asD1, memoryBucket, memoryKv, migratedDb } from "./testing/realDb";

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

/** Owner, 30 Dec 2026: one QR; the first phone to open it gets the bill, then it is empty again. */

const T0 = Date.UTC(2026, 11, 30, 6, 0);
const bill = (n: number, lang: "th" | "en" = "th") => ({
  id: `b${n}`,
  label: `${n}กข 1234`,
  code: `code${n}`,
  lang,
});
const on = (...bills: ReturnType<typeof bill>[]) =>
  bills.reduce<QrState>((qr, b) => addOffer(qr, b, T0), EMPTY_QR);

describe("the bill QR's rules", () => {
  it("given an empty QR > then a bill goes on at once, for 3 minutes", () => {
    expect(viewOf(on(bill(1)), "b1", T0)).toEqual({ state: "live", secondsLeft: 180 });
    expect(viewOf(on(bill(1)), "b1", T0 + 15_000)).toEqual({ state: "live", secondsLeft: 165 });
  });

  it("given a customer opens it > then that phone gets the bill and the next phone gets nothing", () => {
    const first = openQr(on(bill(1)), "phone-a", T0 + 1000);
    expect(first.bill).toEqual({ code: "code1", lang: "th" });
    expect(viewOf(first.qr, "b1", T0 + 1000)).toEqual({ state: "opened" });
    expect(openQr(first.qr, "phone-b", T0 + 1100).bill).toBeNull();
  });

  it("given the reply was lost > then the same page asking again gets the same bill, never the next", () => {
    const first = openQr(on(bill(1), bill(2)), "phone-a", T0 + 1000);
    const again = openQr(first.qr, "phone-a", T0 + 2000);
    expect(again.bill).toEqual({ code: "code1", lang: "th" });
    expect(openQr(again.qr, "phone-b", T0 + 3000).bill).toEqual({ code: "code2", lang: "th" });
  });

  it("given a bill is on > then a second one says whose it waits for, and goes on by itself", () => {
    const qr = on(bill(1), bill(2));
    expect(viewOf(qr, "b2", T0)).toEqual({ state: "waiting", other: "1กข 1234" });
    const opened = openQr(qr, "phone-a", T0 + 5000).qr;
    expect(viewOf(opened, "b2", T0 + 5000)).toEqual({ state: "live", secondsLeft: 180 });
  });

  it("given nobody opened it for 3 minutes > then it comes off and the waiting one goes on", () => {
    let qr = on(bill(1), bill(2));
    for (let s = 10; s < 180; s += 10) qr = askOffer(qr, "b2", T0 + s * 1000).qr;
    const { qr: next, view } = askOffer(qr, "b2", T0 + LIVE_MS);
    expect(view).toEqual({ state: "live", secondsLeft: 180 });
    expect(viewOf(next, "b1", T0 + LIVE_MS)).toEqual({ state: "gone" });
    expect(openQr(on(bill(1)), "late", T0 + LIVE_MS).bill).toBeNull();
  });

  it("given the waiting staff phone went quiet > then its bill loses its place", () => {
    const later = T0 + SILENT_MS + 1;
    expect(askOffer(on(bill(1), bill(2)), "b1", later).qr.offers.map((o) => o.id)).toEqual(["b1"]);
    // The bill on the QR stays its 3 minutes, even with the staff phone asleep.
    expect(openQr(on(bill(1)), "phone-a", later).bill).toEqual({ code: "code1", lang: "th" });
  });

  it("given ปิด > then the bill comes off and the next one goes on", () => {
    const { qr, code } = dropOffer(on(bill(1), bill(2)), "b1", T0 + 1000);
    expect(code).toBe("code1");
    expect(viewOf(qr, "b1", T0 + 1000)).toEqual({ state: "gone" });
    expect(viewOf(qr, "b2", T0 + 1000)).toEqual({ state: "live", secondsLeft: 180 });
    expect(dropOffer(qr, "b1", T0 + 1000).code).toBeNull();
  });
});

// ── Through the server ───────────────────────────────────────────────────────────────────────────

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
const KEY = (n: number) => `0000000${n}-0000-4000-8000-000000000000`;

async function shop() {
  const raw = migratedDb();
  raw
    .prepare(
      "INSERT INTO users (id, name, name_th, email, role, status, created_at) VALUES ('m1', 'เอ', 'ช่างเอ', NULL, 'mechanic', 'active', 0)",
    )
    .run();
  const db = asD1(raw);
  const { bucket, objects } = memoryBucket();
  const store = new Map<string, unknown>();
  const storage = {
    get: async (k: string) => structuredClone(store.get(k)),
    put: async (k: string, v: unknown) => void store.set(k, structuredClone(v)),
  };
  const env = { DB: db, KV: memoryKv().kv, IMAGES: bucket } as unknown as Env;
  const qr = new BillQr({ storage } as never, env);
  env.BILL_QR = { idFromName: (n: string) => n, get: () => qr } as never;
  const { token } = await createStaffSession(db, "m1", Date.now());
  const call = async (path: string, init: RequestInit = {}, staff = true) =>
    worker.fetch!(
      new Request(`https://api.test${path}`, {
        ...init,
        headers: { ...(staff ? { "x-staff-session": token } : {}), ...init.headers },
      }) as never,
      env,
      {} as ExecutionContext,
    );
  const put = (n = 1, lang = "th") =>
    call(`/bill-qr?label=${encodeURIComponent(`${n}กข`)}&lang=${lang}&name=JB${n}.png`, {
      method: "POST",
      body: PNG,
    });
  const open = async (n: number) =>
    (await (
      await call("/bill-qr/open", { method: "POST", body: JSON.stringify({ key: KEY(n) }) }, false)
    ).json()) as { bill: { code: string; lang: string } | null };
  return { call, put, open, objects, bucket };
}

describe("the bill QR through the server", () => {
  it("staff put a bill on, the customer opens and saves it without signing in, staff see it", async () => {
    const { call, put, open } = await shop();
    expect((await open(1)).bill).toBeNull();
    const added = (await (await put(1, "en")).json()) as { id: string; state: string };
    expect(added).toMatchObject({ state: "live", secondsLeft: 180 });
    const { bill } = await open(2);
    expect(bill).toMatchObject({ lang: "en" });
    expect((await open(3)).bill).toBeNull();
    expect(await (await call(`/bill-qr/${added.id}`)).json()).toEqual({ state: "opened" });

    const picture = await call(`/bill-qr/picture/${bill!.code}`, {}, false);
    expect(picture.status).toBe(200);
    expect(picture.headers.get("content-type")).toBe("image/png");
    expect(picture.headers.get("cache-control")).toContain("no-store");
    expect(new Uint8Array(await picture.arrayBuffer())).toEqual(PNG);
    const saved = await call(`/bill-qr/picture/${bill!.code}?download`, {}, false);
    expect(saved.headers.get("content-disposition")).toBe('attachment; filename="JB1.png"');
  });

  it("only signed-in staff put a bill on, ask about it or take it off", async () => {
    const { call, put } = await shop();
    const { id } = (await (await put()).json()) as { id: string };
    const none = [
      await call("/bill-qr", { method: "POST", body: PNG }, false),
      await call(`/bill-qr/${id}`, {}, false),
      await call(`/bill-qr/${id}`, { method: "DELETE" }, false),
    ];
    expect(none.map((r) => r.status)).toEqual([401, 401, 401]);
  });

  it("ปิด takes the bill off and deletes its picture", async () => {
    const { call, put, open, objects } = await shop();
    const { id } = (await (await put()).json()) as { id: string };
    expect(objects.size).toBe(1);
    expect((await call(`/bill-qr/${id}`, { method: "DELETE" })).status).toBe(200);
    expect(objects.size).toBe(0);
    expect((await open(1)).bill).toBeNull();
    // After the customer has it, their picture stays.
    const next = (await (await put(2)).json()) as { id: string };
    await open(2);
    await call(`/bill-qr/${next.id}`, { method: "DELETE" });
    expect(objects.size).toBe(1);
  });

  it("refuses what is not a PNG, a page key it did not make, and a guessed address", async () => {
    const { call, open } = await shop();
    expect((await call("/bill-qr", { method: "POST", body: "<svg/>" })).status).toBe(400);
    const odd = { method: "POST", body: JSON.stringify({ key: "x" }) };
    expect((await call("/bill-qr/open", odd, false)).status).toBe(400);
    for (const code of ["0".repeat(32), "..%2Fbackups", "x"])
      expect((await call(`/bill-qr/picture/${code}`, {}, false)).status).toBe(404);
    expect((await open(1)).bill).toBeNull();
  });

  it("the customer's page closes after 1 day, and the night deletes the picture", async () => {
    const { call, put, open, objects, bucket } = await shop();
    await put();
    const { bill } = await open(1);
    objects.set("products/a.png", { bytes: PNG, contentType: "image/png", uploaded: new Date(0) });
    const kept = [...objects].find(([k]) => k.startsWith("bill-qr/"))![1];
    expect(await purgeBillPictures(bucket, Date.now())).toBe(0);
    kept.uploaded = new Date(Date.now() - PICTURE_MS - 1000);
    expect((await call(`/bill-qr/picture/${bill!.code}`, {}, false)).status).toBe(404);
    expect(await purgeBillPictures(bucket, Date.now())).toBe(1);
    expect([...objects.keys()]).toEqual(["products/a.png"]);
  });
});
