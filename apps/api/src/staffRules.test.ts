import { describe, expect, it, vi } from "vitest";
import { hashPassword, pinLookup, recoveryLookup } from "@l-shopee/core";
import { createStaffSession } from "./staffSession";
import { asD1, memoryBucket, migratedDb } from "./testing/realDb";

vi.mock("cloudflare:workers", () => ({ DurableObject: class {} }));
const { default: worker } = await import("./index");
type Env = import("./index").Env;

/**
 * Staff, sign-in and pay rules found by the deep check of 24 Dec 2026. Everything goes through the
 * Worker's own routes, against a real SQLite built from the real migrations.
 */

const ctx = {
  waitUntil: () => undefined,
  passThroughOnException: () => undefined,
} as unknown as ExecutionContext;
const PEPPER = "pepper";
const PASSWORD = "correct-horse";
const JPEG = { "content-type": "image/jpeg" };

async function shop() {
  const raw = migratedDb();
  const db = asD1(raw);
  const { objects, bucket } = memoryBucket();
  const env = {
    DB: db,
    IMAGES: bucket,
    STAFF_PIN_PEPPER: PEPPER,
    STAFF_SECRET_KEY: "ab".repeat(32),
  } as unknown as Env;
  const person = (id: string, role: string, name: string, extra: Record<string, unknown> = {}) => {
    const row = {
      id,
      name,
      name_th: name,
      email: `${id}@shop.test`,
      role,
      status: "active",
      created_at: 0,
      ...extra,
    };
    raw
      .prepare(
        `INSERT INTO users (${Object.keys(row).join(", ")}) VALUES (${Object.keys(row)
          .map(() => "?")
          .join(", ")})`,
      )
      .run(...(Object.values(row) as never[]));
  };
  person("boss", "super_admin", "เจ้าของ");
  const tokenFor = async (id: string) => (await createStaffSession(db, id, Date.now())).token;
  const boss = await tokenFor("boss");
  const send = async (
    method: string,
    path: string,
    body?: unknown,
    opts: { token?: string; headers?: Record<string, string> } = {},
  ) => {
    const isBytes = body instanceof Uint8Array;
    const res = await worker.fetch!(
      new Request(`https://x${path}`, {
        method,
        headers: {
          "cf-connecting-ip": "192.0.2.1",
          "X-Staff-Session": opts.token ?? boss,
          ...(isBytes ? {} : { "content-type": "application/json" }),
          ...opts.headers,
        },
        body: body === undefined ? undefined : isBytes ? (body as never) : JSON.stringify(body),
      }) as never,
      env,
      ctx,
    );
    const answer = (await res.json().catch(() => null)) as Record<string, never>;
    return { status: res.status, body: answer as Record<string, any> }; // eslint-disable-line @typescript-eslint/no-explicit-any
  };
  const history = () =>
    raw
      .prepare("SELECT kind, detail FROM staff_activity ORDER BY rowid")
      .all()
      .map((r) => ({ ...r })) as { kind: string; detail: string | null }[];
  return { raw, db, env, objects, person, tokenFor, boss, send, history };
}
type Shop = Awaited<ReturnType<typeof shop>>;

async function withPassword(s: Shop, id: string) {
  const h = await hashPassword(PASSWORD, { iterations: 1000 });
  s.raw
    .prepare(
      "UPDATE users SET password_hash = ?, password_salt = ?, password_iterations = ? WHERE id = ?",
    )
    .run(h.hash, h.salt, h.iterations, id);
}
async function withPin(s: Shop, id: string, pin: string) {
  const h = await hashPassword(pin, { iterations: 1000 });
  s.raw
    .prepare(
      "UPDATE users SET pin_hash = ?, pin_salt = ?, pin_iterations = ?, pin_lookup = ?, pin_cipher = 'c', pin_set_at = 1 WHERE id = ?",
    )
    .run(h.hash, h.salt, h.iterations, await pinLookup(pin, PEPPER), id);
}
const userRow = (s: Shop, id: string) =>
  s.raw.prepare("SELECT * FROM users WHERE id = ?").get(id) as Record<string, unknown>;

describe("sign-in > a burst sent all at once", () => {
  it("given 40 wrong passwords at the same moment from one address > then only 20 are looked at", async () => {
    const s = await shop();
    const answers = await Promise.all(
      Array.from({ length: 40 }, (_, i) =>
        s.send("POST", "/staff/login", { email: `nobody${i}@shop.test`, password: "x" }),
      ),
    );
    expect(answers.filter((a) => a.status === 401)).toHaveLength(20);
    expect(answers.filter((a) => a.status === 429)).toHaveLength(20);
  });

  it("given 12 emergency keys at the same moment > then only 5 are looked at", async () => {
    const s = await shop();
    const answers = await Promise.all(
      Array.from({ length: 12 }, (_, i) =>
        s.send("POST", "/staff/login-recovery", { key: `guess-${i}` }),
      ),
    );
    expect(answers.filter((a) => a.status === 401)).toHaveLength(5);
  });

  it("given 8 wrong passwords for one person at the same moment > then the account locks, with one history line", async () => {
    const s = await shop();
    s.person("m1", "mechanic", "เอก");
    await withPassword(s, "m1");
    await Promise.all(
      Array.from({ length: 8 }, () =>
        s.send("POST", "/staff/login", { email: "m1@shop.test", password: "wrong" }),
      ),
    );
    expect(Number(userRow(s, "m1").locked_until)).toBeGreaterThan(Date.now());
    expect(s.history().filter((h) => h.kind === "locked")).toHaveLength(1);
    const right = await s.send("POST", "/staff/login", {
      email: "m1@shop.test",
      password: PASSWORD,
    });
    expect(right).toMatchObject({ status: 401, body: { reason: "locked" } });
  });

  it("given the right password checked while wrong ones lock the account > then no session is opened", async () => {
    const s = await shop();
    s.person("m1", "mechanic", "เอก");
    await withPassword(s, "m1");
    // The lock lands after the row was read and before the answer: the last write decides.
    const real = s.db.prepare.bind(s.db);
    s.env.DB = {
      ...s.db,
      prepare: (sql: string) => {
        if (/^\s*UPDATE users SET failed_attempts = 0/.test(sql)) {
          s.raw.prepare("UPDATE users SET locked_until = ? WHERE id = 'm1'").run(Date.now() + 1e6);
        }
        return real(sql);
      },
    } as never;
    const res = await s.send("POST", "/staff/login", {
      email: "m1@shop.test",
      password: PASSWORD,
    });
    expect(res).toMatchObject({ status: 401, body: { reason: "locked" } });
    expect(
      s.raw.prepare("SELECT COUNT(*) AS n FROM staff_sessions WHERE user_id = 'm1'").get(),
    ).toMatchObject({ n: 0 });
  });
});

describe("wrong kinds of value > a refusal, never a server error", () => {
  it.each([
    ["/staff/login", { email: 123, password: "x" }],
    ["/staff/login", { email: "boss@shop.test", password: 123 }],
    ["/staff/login-pin", { pin: 123456 }],
    ["/staff/login-pin", { pin: { a: 1 } }],
    ["/staff/login-recovery", { key: 12345 }],
  ])("%s given %j > then 401", async (path, body) => {
    const s = await shop();
    expect((await s.send("POST", path, body)).status).toBe(401);
  });

  it.each([
    ["POST", "/staff/me/password", { password: 12345678 }],
    ["POST", "/staff/me/pin", { pin: 481920 }],
    ["POST", "/staff/me/recovery-key", { key: 12345 }],
    ["POST", "/staff/m1/password", { password: 12345678 }],
    ["POST", "/staff/m1/pin", { pin: { a: 1 } }],
    ["POST", "/staff/me/day-off", { day: "2026-10-05", halves: 2, reason: { a: 1 } }],
    ["POST", "/staff/me/day-off", { day: 5, halves: 2 }],
    ["PATCH", "/staff/m1/profile", { phone: 812345678 }],
    ["PATCH", "/staff/m1/profile", { nameTh: { a: 1 } }],
    ["PATCH", "/staff/m1/profile", { startedOn: "yesterday" }],
    ["PATCH", "/staff/m1/profile", { startedOn: 1.5 }],
    ["PATCH", "/staff/m1/profile", { startedOn: 9e15 }],
    ["POST", "/staff", { nameTh: "ก", phone: "1", role: "mechanic", email: "a@b.c", password: 1 }],
    [
      "POST",
      "/staff/m1/advances",
      { period: "2026-10", givenOn: "2026-10-05", amountSatang: 100, method: "cash", note: 5 },
    ],
  ])("%s %s given %j > then 400", async (method, path, body) => {
    const s = await shop();
    s.person("m1", "mechanic", "เอก");
    expect((await s.send(method, path, body)).status).toBe(400);
  });

  it("given a start date the old back office saved badly > then the pay history still opens", async () => {
    const s = await shop();
    s.person("m1", "mechanic", "เอก", { day_rate_satang: 50000, started_on: 9e15 });
    expect((await s.send("GET", "/staff/m1/payments?month=2026-10")).status).toBe(200);
    expect((await s.send("GET", "/staff/salary?month=2026-10")).status).toBe(200);
    expect((await s.send("GET", "/staff/m1/payments?month=nonsense")).status).toBe(400);
  });
});

describe("paying a month twice", () => {
  const PAID = "/staff/m1/salary-paid?period=2026-10&method=";

  it("given it was paid > then the second try is refused, the first payment and its slip stay, and no picture is left behind", async () => {
    const s = await shop();
    s.person("m1", "mechanic", "เอก", { day_rate_satang: 50000 });
    const slip = new Uint8Array([1, 2, 3]);
    expect((await s.send("POST", `${PAID}transfer`, slip, { headers: JPEG })).status).toBe(200);
    const first = s.raw.prepare("SELECT * FROM staff_payslips").get();
    const again = await s.send("POST", `${PAID}transfer`, slip, { headers: JPEG });
    expect(again).toMatchObject({
      status: 409,
      body: { error: "that month has already been paid" },
    });
    expect((await s.send("POST", `${PAID}cash`)).status).toBe(409);
    expect(s.raw.prepare("SELECT * FROM staff_payslips").get()).toEqual(first);
    expect(s.objects.size).toBe(1);
    expect(s.history().filter((h) => h.kind === "salary_paid")).toHaveLength(1);
  });

  it("given two phones pay at the same moment > then one is saved and the other refused", async () => {
    const s = await shop();
    s.person("m1", "mechanic", "เอก", { day_rate_satang: 50000 });
    const both = await Promise.all([s.send("POST", `${PAID}cash`), s.send("POST", `${PAID}cash`)]);
    expect(both.map((b) => b.status).sort()).toEqual([200, 409]);
    expect(s.history().filter((h) => h.kind === "salary_paid")).toHaveLength(1);
  });

  it("given a transfer slip that is an SVG or over 20 MB > then refused, nothing stored", async () => {
    const s = await shop();
    s.person("m1", "mechanic", "เอก", { day_rate_satang: 50000 });
    const svg = { headers: { "content-type": "image/svg+xml" } };
    const small = new Uint8Array([1]);
    const big = new Uint8Array(20 * 1024 * 1024 + 1);
    const slipPath = "/staff/m1/advance-slip?period=2026-10";
    expect((await s.send("POST", `${PAID}transfer`, small, svg)).status).toBe(400);
    expect((await s.send("POST", `${PAID}transfer`, big, { headers: JPEG })).status).toBe(400);
    expect((await s.send("POST", slipPath, small, svg)).status).toBe(400);
    expect((await s.send("POST", slipPath, big, { headers: JPEG })).status).toBe(400);
    expect(s.objects.size).toBe(0);
  });
});

describe("deleting a person", () => {
  async function left() {
    const s = await shop();
    s.person("m1", "mechanic", "เอก", {
      day_rate_satang: 50000,
      full_name_th: "เอก ใจดี",
      full_name_en: "Ek Jaidee",
      phone: "0800000000",
      emergency_name: "แม่",
      emergency_relation: "แม่",
      emergency_phone: "0811111111",
      photo_key: "staff-photo/m1/a.jpg",
      password_set_at: 1,
      recovery_hash: "h",
      recovery_salt: "s",
      recovery_iterations: 1,
      recovery_lookup: await recoveryLookup("old-key", PEPPER),
      recovery_set_at: 1,
    });
    await withPin(s, "m1", "481920");
    s.objects.set("staff-photo/m1/a.jpg", { bytes: new Uint8Array(1), contentType: "image/jpeg" });
    const paid = await s.send("POST", "/staff/m1/salary-paid?period=2026-10&method=cash");
    expect(paid.status).toBe(200);
    expect((await s.send("DELETE", "/staff/m1")).status).toBe(200);
    return s;
  }

  it("given they are deleted > then only their names stay; email, readable PIN, emergency key and photo are gone", async () => {
    const s = await left();
    const row = userRow(s, "m1");
    expect(row).toMatchObject({
      name_th: "เอก",
      full_name_th: "เอก ใจดี",
      full_name_en: "Ek Jaidee",
    });
    const cleared = Object.keys(row).filter((c) =>
      /^(email|phone|photo_key|emergency_|pin_|password_|recovery_|bank_)/.test(c),
    );
    expect(cleared.length).toBeGreaterThan(18);
    expect(cleared.filter((c) => row[c] !== null)).toEqual([]);
    expect(s.objects.has("staff-photo/m1/a.jpg")).toBe(false);
  });

  it("given a month they were paid > then it still counts in that month's salary, and other months don't list them", async () => {
    const s = await left();
    const october = (await s.send("GET", "/staff/salary?month=2026-10")).body;
    expect(october.rows).toEqual([
      expect.objectContaining({ userId: "m1", amountSatang: 31 * 50000 }),
    ]);
    expect(october.totalSatang).toBe(31 * 50000);
    expect((await s.send("GET", "/staff/salary?month=2026-11")).body.rows).toEqual([]);
  });

  it("given they are deleted > then they can't be switched back on or given a password", async () => {
    const s = await left();
    expect((await s.send("PATCH", "/staff/m1", { status: "active" })).status).toBe(404);
    expect((await s.send("POST", "/staff/m1/password", { password: PASSWORD })).status).toBe(404);
    expect(userRow(s, "m1")).toMatchObject({ status: "disabled", password_hash: null });
  });
});

describe("changing your own password or PIN", () => {
  it.each([
    ["/staff/me/password", { password: "a-new-password" }],
    ["/staff/me/pin", { pin: "481920" }],
  ])("%s > then other devices are signed out and this one stays", async (path, body) => {
    const s = await shop();
    s.person("m1", "mechanic", "เอก");
    const here = await s.tokenFor("m1");
    const lost = await s.tokenFor("m1");
    expect((await s.send("POST", path, body, { token: here })).status).toBe(200);
    expect((await s.send("GET", "/staff/me", undefined, { token: here })).status).toBe(200);
    expect((await s.send("GET", "/staff/me", undefined, { token: lost })).status).toBe(401);
    expect((await s.send("GET", "/staff/me")).status, "other people stay signed in").toBe(200);
  });
});

describe("the first month's pay", () => {
  // Started 16 October 2026: 16 days left in October, start day included.
  const START = Date.UTC(2026, 9, 16);
  async function newcomer() {
    const s = await shop();
    // The shop has been paying in the app since August.
    s.raw
      .prepare(
        "INSERT INTO staff_advances (id, user_id, period, given_on, amount_satang, method, created_at) VALUES ('a0', 'boss', '2026-08', '2026-08-05', 100, 'cash', 0)",
      )
      .run();
    s.person("m1", "mechanic", "เอก", { day_rate_satang: 50000, started_on: START });
    return s;
  }

  it("given a start in the middle of the month > then days count from that day, and days off before it take nothing", async () => {
    const s = await newcomer();
    for (const [id, day] of [
      ["d1", "2026-10-02"],
      ["d2", "2026-10-20"],
    ]) {
      s.raw
        .prepare(
          "INSERT INTO staff_days_off (id, user_id, day, halves, created_at) VALUES (?, 'm1', ?, 2, 0)",
        )
        .run(id!, day!);
    }
    const run = (await s.send("GET", "/staff/salary?month=2026-10")).body;
    expect(run.rows).toEqual([
      expect.objectContaining({
        userId: "m1",
        offHalves: 2,
        workingHalves: 30,
        amountSatang: 750000,
      }),
    ]);
    const history = (await s.send("GET", "/staff/m1/payments?month=2026-10")).body;
    expect(history.payments).toEqual([
      expect.objectContaining({ period: "2026-10", workingHalves: 30, earnedSatang: 750000 }),
    ]);
    const paid = await s.send("POST", "/staff/m1/salary-paid?period=2026-10&method=cash");
    expect(paid.body.earnedSatang).toBe(750000);
    expect(
      s.raw.prepare("SELECT days_in_month AS d, off_halves AS o FROM staff_payslips").get(),
    ).toMatchObject({ d: 16, o: 2 });
    const after = (await s.send("GET", "/staff/m1/payments?month=2026-10")).body;
    expect(after.payments[0]).toMatchObject({ daysInMonth: 16, paidAt: expect.any(Number) });
  });

  it("given a month before they started > then it isn't listed as owed and can't be paid", async () => {
    const s = await newcomer();
    expect((await s.send("GET", "/staff/salary?month=2026-09")).body.rows).toEqual([]);
    expect((await s.send("GET", "/staff/m1/payments?month=2026-09")).body.payments).toEqual([]);
    const paid = await s.send("POST", "/staff/m1/salary-paid?period=2026-09&method=cash");
    expect(paid.status).toBe(400);
  });

  it("given an early month that WAS paid, or has an advance > then it stays on the record", async () => {
    const s = await newcomer();
    s.raw
      .prepare(
        "INSERT INTO staff_payslips (id, user_id, period, day_rate_satang, days_in_month, off_halves, working_halves, amount_satang, paid_at, created_at) VALUES ('p1', 'm1', '2026-08', 50000, 31, 0, 62, 1550000, 5, 5)",
      )
      .run();
    const august = (await s.send("GET", "/staff/salary?month=2026-08")).body;
    expect(august.totalSatang).toBe(1550000);
    const history = (await s.send("GET", "/staff/m1/payments?month=2026-10")).body;
    expect(history.payments.map((p: { period: string }) => p.period)).toEqual([
      "2026-10",
      "2026-08",
    ]);
  });
});

describe("the owner's history", () => {
  it("given a person is added, given a role, switched off and on, given a password and deleted > then each is written with their name", async () => {
    const s = await shop();
    const added = await s.send("POST", "/staff", {
      nameTh: "เอก",
      phone: "0800000000",
      role: "mechanic",
      pin: "481920",
    });
    const id = added.body.id as unknown as string;
    await s.send("PATCH", `/staff/${id}`, { role: "admin" });
    await s.send("PATCH", `/staff/${id}`, { status: "disabled" });
    await s.send("PATCH", `/staff/${id}`, { status: "active" });
    await s.send("PATCH", `/staff/${id}`, { status: "active" });
    await s.send("POST", `/staff/${id}/password`, { password: PASSWORD });
    await s.send("DELETE", `/staff/${id}`);
    expect(s.history()).toEqual([
      { kind: "staff_added", detail: "เอก" },
      { kind: "role_changed", detail: "เอก · admin" },
      { kind: "staff_off", detail: "เอก" },
      { kind: "staff_on", detail: "เอก" },
      { kind: "password_reset", detail: "เอก" },
      { kind: "staff_deleted", detail: "เอก" },
    ]);
  });

  it("given the owner records or edits someone's day off > then the line says whose; your own doesn't repeat your name", async () => {
    const s = await shop();
    s.person("m1", "mechanic", "เอก");
    const theirs = await s.tokenFor("m1");
    await s.send("POST", "/staff/m1/day-off", { day: "2026-10-05", halves: 2 });
    const { id } = s.raw.prepare("SELECT id FROM staff_days_off").get() as { id: string };
    await s.send("PATCH", `/staff/days-off/${id}`, { day: "2026-10-06", halves: 1 });
    await s.send("POST", "/staff/me/day-off", { day: "2026-10-07", halves: 2 }, { token: theirs });
    expect(s.history().map((h) => h.detail)).toEqual([
      "2026-10-05 · เต็มวัน · เอก",
      "2026-10-06 · ครึ่งวัน · เอก",
      "2026-10-07 · เต็มวัน",
    ]);
  });

  it("given 03:00 in Bangkok on the 1st > then the line is in the new month, not the old one", async () => {
    const s = await shop();
    const at = Date.UTC(2026, 9, 31, 20, 0); // 1 November 03:00 in Bangkok
    s.raw
      .prepare(
        "INSERT INTO staff_activity (id, user_id, kind, created_at) VALUES ('h', 'boss', 'pin_changed', ?)",
      )
      .run(at);
    expect((await s.send("GET", "/staff/activity?month=2026-11")).body.activity).toHaveLength(1);
    expect((await s.send("GET", "/staff/activity?month=2026-10")).body.activity).toHaveLength(0);
  });

  it("given a busy month > then more than 200 lines come back, and a cut list says so", async () => {
    const s = await shop();
    const add = (n: number, from: number) => {
      for (let i = 0; i < n; i++) {
        s.raw
          .prepare(
            "INSERT INTO staff_activity (id, user_id, kind, created_at) VALUES (?, 'boss', 'pin_changed', ?)",
          )
          .run(`h${from + i}`, Date.UTC(2026, 9, 5) + from + i);
      }
    };
    add(300, 0);
    expect((await s.send("GET", "/staff/activity?month=2026-10")).body).toMatchObject({
      more: false,
      activity: expect.objectContaining({ length: 300 }),
    });
    add(300, 300);
    const cut = (await s.send("GET", "/staff/activity?month=2026-10")).body;
    expect(cut.more).toBe(true);
    expect(cut.activity).toHaveLength(500);
    expect(cut.activity[0].id, "the newest are the ones kept").toBe("h599");
  });
});

describe("days off", () => {
  it.each(["2026-02-31", "2026-13-01", "2026-00-10", "0000-00-00"])(
    "given %s > then refused; there is no such day",
    async (day) => {
      const s = await shop();
      expect((await s.send("POST", "/staff/me/day-off", { day, halves: 2 })).status).toBe(400);
    },
  );

  it("given the month was paid > then a day off can't be added to, moved in, moved out of or deleted from it", async () => {
    const s = await shop();
    s.person("m1", "mechanic", "เอก", { day_rate_satang: 50000 });
    await s.send("POST", "/staff/m1/day-off", { day: "2026-10-05", halves: 2 });
    await s.send("POST", "/staff/m1/day-off", { day: "2026-11-05", halves: 2 });
    await s.send("POST", "/staff/m1/salary-paid?period=2026-10&method=cash");
    const ids = (
      s.raw.prepare("SELECT id FROM staff_days_off ORDER BY day").all() as { id: string }[]
    ).map((r) => r.id);
    const [october, november] = ids;
    const before = s.raw.prepare("SELECT * FROM staff_days_off ORDER BY day").all();
    const tries = [
      await s.send("POST", "/staff/m1/day-off", { day: "2026-10-06", halves: 2 }),
      await s.send("POST", "/staff/m1/day-off", { day: "2026-10-05", halves: 1 }),
      await s.send("PATCH", `/staff/days-off/${october}`, { day: "2026-11-06", halves: 2 }),
      await s.send("PATCH", `/staff/days-off/${november}`, { day: "2026-10-06", halves: 2 }),
      await s.send("DELETE", `/staff/days-off/${october}`),
    ];
    for (const t of tries) {
      expect(t).toMatchObject({ status: 409, body: { error: "that month has already been paid" } });
    }
    expect(s.raw.prepare("SELECT * FROM staff_days_off ORDER BY day").all()).toEqual(before);
    expect(
      (await s.send("PATCH", `/staff/days-off/${november}`, { day: "2026-11-05", halves: 1 }))
        .status,
    ).toBe(200);
  });
});

describe("the owner sets someone's PIN", () => {
  it("given the account was locked > then the new PIN works at once", async () => {
    const s = await shop();
    s.person("m1", "mechanic", "เอก", {
      failed_attempts: 3,
      locked_until: Date.now() + 1e7,
      last_failed_at: Date.now(),
    });
    expect((await s.send("POST", "/staff/m1/pin", { pin: "481920" })).status).toBe(200);
    expect((await s.send("POST", "/staff/login-pin", { pin: "481920" })).status).toBe(200);
  });
});

describe("an advance sent twice", () => {
  const ID = "7d6c1f0e-3b0a-4f0e-9d5a-1c2b3a4d5e6f";
  const ADVANCE = {
    id: ID,
    period: "2026-10",
    givenOn: "2026-10-05",
    amountSatang: 100000,
    method: "cash",
  };
  async function open() {
    const s = await shop();
    s.person("m1", "mechanic", "เอก", { day_rate_satang: 50000 });
    s.person("m2", "mechanic", "โท", { day_rate_satang: 50000 });
    return s;
  }
  const rows = (s: Shop) =>
    s.raw
      .prepare("SELECT id FROM staff_advances")
      .all()
      .map((r) => r.id);

  it("given the same form again > then it answers saved, with one advance and one history line", async () => {
    const s = await open();
    const both = await Promise.all([
      s.send("POST", "/staff/m1/advances", ADVANCE),
      s.send("POST", "/staff/m1/advances", ADVANCE),
    ]);
    expect(both.map((r) => r.status)).toEqual([200, 200]);
    // Even once the month is paid, a repeat is a repeat.
    await s.send("POST", "/staff/m1/salary-paid?period=2026-10&method=cash");
    expect(await s.send("POST", "/staff/m1/advances", ADVANCE)).toEqual({
      status: 200,
      body: { ok: true },
    });
    // Another amount under the same id is not that advance: saying "saved" would hide the mistake.
    const changed = await s.send("POST", "/staff/m1/advances", { ...ADVANCE, amountSatang: 5 });
    expect(changed).toMatchObject({
      status: 409,
      body: { error: "that advance has already been saved" },
    });
    expect(rows(s)).toEqual([ID]);
    expect(s.history().filter((h) => h.kind === "advance_recorded")).toHaveLength(1);
  });

  it("given no id > then it is saved as before; given a bad one, or another person's > then refused", async () => {
    const s = await open();
    expect((await s.send("POST", "/staff/m1/advances", { ...ADVANCE, id: undefined })).status).toBe(
      200,
    );
    expect((await s.send("POST", "/staff/m1/advances", { ...ADVANCE, id: "1" })).status).toBe(400);
    expect((await s.send("POST", "/staff/m1/advances", ADVANCE)).status).toBe(200);
    expect((await s.send("POST", "/staff/m2/advances", ADVANCE)).status).toBe(409);
    expect(rows(s)).toHaveLength(2);
  });

  it("given a day that doesn't exist > then refused", async () => {
    const s = await open();
    expect(
      (await s.send("POST", "/staff/m1/advances", { ...ADVANCE, givenOn: "2026-02-31" })).status,
    ).toBe(400);
  });
});

describe("GET /staff/names (งานซ่อม's ช่าง picker)", () => {
  it("given a mechanic asking > then active people come back as id and name only, mechanics first", async () => {
    const s = await shop();
    s.person("m1", "mechanic", "เอก", { phone: "0800000000", day_rate_satang: 50000 });
    s.person("a1", "admin", "แม่");
    s.person("m2", "mechanic", "เก่า", { status: "inactive" });
    s.person("m3", "mechanic", "ลบ", { deleted_at: 1 });
    const res = await s.send("GET", "/staff/names", undefined, { token: await s.tokenFor("m1") });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      people: [
        { id: "m1", name: "เอก" },
        { id: "boss", name: "เจ้าของ" },
        { id: "a1", name: "แม่" },
      ],
    });
  });

  it("given nobody signed in > then refused", async () => {
    const s = await shop();
    expect((await s.send("GET", "/staff/names", undefined, { token: "no" })).status).toBe(401);
  });
});
