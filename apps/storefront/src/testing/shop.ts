import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";
import type { D1Database } from "@cloudflare/workers-types";

/**
 * Tests only: a whole small AirPlus to run the real route files against. A real SQLite built from
 * every migration with foreign keys ON as in D1, the slice of D1 the routes use (100 bound values at
 * most, one atomic batch), and the pictures and settings stores in memory. The test file supplies
 * the stock keeper and points the Cloudflare context and the sign-in cookie at `shop`.
 */
const migrationsDir = join(
  dirname(fileURLToPath(import.meta.url)),
  "../../../../packages/db/migrations",
);

type Bind = string | number | null;

export class TestShop {
  raw = new DatabaseSync(":memory:");
  token: string | null = null;
  files = new Map<string, string>();
  settings = new Map<string, string>();
  ledger: Record<string, unknown> | null = null;
  /** Set to a word: the next statement holding it fails, as a storage hiccup does. */
  breakOn: string | null = null;

  /** Runs once, right before the next batch is written: what another customer does in between. */
  beforeBatch: (() => Promise<unknown>) | null = null;

  constructor() {
    for (const f of readdirSync(migrationsDir)
      .filter((n) => n.endsWith(".sql"))
      .sort()) {
      this.raw.exec(readFileSync(join(migrationsDir, f), "utf8"));
    }
    this.raw.exec("PRAGMA foreign_keys = ON");
  }

  get db(): D1Database {
    const run = (sql: string, binds: Bind[]) => {
      if (this.breakOn && sql.includes(this.breakOn)) {
        this.breakOn = null;
        throw new Error("D1_ERROR: storage hiccup");
      }
      return { meta: { changes: Number(this.raw.prepare(sql).run(...binds).changes) } };
    };
    const make = (sql: string) => {
      let binds: Bind[] = [];
      const stmt = {
        bind: (...args: Bind[]) => {
          if (args.length > 100) throw new Error("D1_ERROR: too many SQL variables: SQLITE_ERROR");
          binds = args;
          return stmt;
        },
        all: async () => ({ results: this.raw.prepare(sql).all(...binds) }),
        first: async () => this.raw.prepare(sql).get(...binds) ?? null,
        run: async () => run(sql, binds),
        exec: () => run(sql, binds),
      };
      return stmt;
    };
    return {
      prepare: make,
      batch: async (stmts: { exec: () => unknown }[]) => {
        const between = this.beforeBatch;
        this.beforeBatch = null;
        await between?.();
        this.raw.exec("BEGIN");
        try {
          const out = stmts.map((s) => s.exec());
          this.raw.exec("COMMIT");
          return out;
        } catch (err) {
          this.raw.exec("ROLLBACK");
          throw err;
        }
      },
    } as unknown as D1Database;
  }

  /** What the Cloudflare context hands the routes. */
  get env() {
    return {
      DB: this.db,
      KV: { get: async (k: string) => this.settings.get(k) ?? null },
      IMAGES: {
        put: async (k: string, _v: unknown, o?: { httpMetadata?: { contentType?: string } }) =>
          void this.files.set(k, o?.httpMetadata?.contentType ?? ""),
        delete: async (k: string) => void this.files.delete(k),
      },
      ...(this.ledger
        ? { STOCK_LEDGER: { idFromName: (n: string) => n, get: () => this.ledger } }
        : {}),
    };
  }

  rows<T = Record<string, unknown>>(sql: string, ...binds: Bind[]): T[] {
    return this.raw
      .prepare(sql)
      .all(...binds)
      .map((r) => ({ ...r })) as T[];
  }

  one(sql: string, ...binds: Bind[]): unknown {
    const row = this.raw.prepare(sql).get(...binds);
    return row ? Object.values(row)[0] : undefined;
  }

  insert(table: string, row: Record<string, Bind>) {
    const cols = Object.keys(row);
    this.raw
      .prepare(`INSERT INTO ${table} (${cols.join(",")}) VALUES (${cols.map(() => "?").join(",")})`)
      .run(...Object.values(row));
  }

  /** A customer, signed in. */
  customer(id: string, phone: string) {
    const now = Date.now();
    const token = createHash("sha256").update(id).digest("hex");
    this.insert("storefront_customers", {
      id,
      phone,
      name: "สมชาย",
      pdpa_consent_at: now,
      created_at: now,
      updated_at: now,
      customer_code: `C-${id}`,
    });
    this.insert("storefront_sessions", {
      id: `s-${id}`,
      token_hash: createHash("sha256").update(token).digest("hex"),
      customer_id: id,
      created_at: now,
      expires_at: now + 1e9,
      last_seen_at: now,
    });
    this.token = token;
  }

  product(id: string, priceSatang: number, stock: number) {
    const at = Date.now() - 1000;
    this.insert("products", {
      id: `p-${id}`,
      product_ref: `R-${id}`,
      name: `อะไหล่ ${id}`,
      status: "active",
      weight_grams: 1000,
      created_at: at,
    });
    this.insert("product_variants", { id, product_id: `p-${id}`, created_at: at });
    this.insert("pricing_profiles", {
      id: `pr-${id}`,
      product_variant_id: id,
      item_cost_satang: 1000,
      online_price_satang: priceSatang,
      active_from: at,
    });
    this.insert("stock_ledger_entries", {
      id: `st-${id}`,
      product_variant_id: id,
      movement_type: "receive",
      quantity_delta: stock,
      quantity_after: stock,
      source_type: "test",
      created_at: at,
    });
  }

  onHand(id: string) {
    return this.one(
      "SELECT COALESCE(SUM(quantity_delta), 0) FROM stock_ledger_entries WHERE product_variant_id = ?",
      id,
    );
  }

  flashSale(variantId: string, priceSatang: number, cap: number | null) {
    const now = Date.now();
    this.insert("campaigns", {
      id: `g-${variantId}`,
      name: "flash",
      starts_at: now - 1000,
      ends_at: now + 1e8,
      status: "active",
      created_at: now,
    });
    this.insert("campaign_prices", {
      id: `cp-${variantId}`,
      campaign_id: `g-${variantId}`,
      product_variant_id: variantId,
      campaign_price_satang: priceSatang,
      stock_cap: cap,
      created_at: now,
    });
  }

  coupon(code: string, over: Record<string, Bind> = {}) {
    this.insert("coupons", {
      id: `k-${code}`,
      code,
      type: "fixed",
      value: 5000,
      created_at: Date.now(),
      max_uses_per_customer: 1,
      ...over,
    });
  }
}

export const ADDRESS = {
  recipientName: "สมชาย",
  phone: "0811111111",
  addressLine1: "1/2",
  subdistrict: "ลาดยาว",
  district: "จตุจักร",
  province: "กรุงเทพมหานคร",
  postalCode: "10900",
};

export const postJson = (body: unknown) =>
  new Request("https://airplusauto.com/api/x", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });

export function postForm(fields: Record<string, string | Blob>) {
  const form = new FormData();
  for (const [k, v] of Object.entries(fields)) form.append(k, v);
  return new Request("https://airplusauto.com/api/x", { method: "POST", body: form });
}
