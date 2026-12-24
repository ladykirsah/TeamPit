import { beforeAll, describe, expect, it } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";
import type { D1Database } from "@cloudflare/workers-types";
import { getProduct, listCatalog, sitemapProducts } from "./db";

/** Search, car fitment and what may be listed, against a real sqlite built from the migrations. */
const migrationsDir = join(
  dirname(fileURLToPath(import.meta.url)),
  "../../../../packages/db/migrations",
);
const raw = new DatabaseSync(":memory:");
const db = {
  prepare(sql: string) {
    let binds: never[] = [];
    // what D1 itself refuses
    if (/\bLIKE\b/.test(sql)) throw new Error("LIKE pattern too complex");
    const stmt = {
      bind(...b: unknown[]) {
        binds = b as never[];
        return stmt;
      },
      all: async () => ({ results: raw.prepare(sql).all(...binds) }),
      first: async () => raw.prepare(sql).get(...binds) ?? null,
    };
    return stmt;
  },
} as unknown as D1Database;

const run = (sql: string, ...b: unknown[]) => raw.prepare(sql).run(...(b as never[]));
type Fit = [string | null, string | null, number | null, number | null];
function product(id: string, name: string, type: string, fits: Fit[], price = 50000, stock = 2) {
  run(
    `INSERT INTO products (id, name, product_ref, type_id, brand_id, status, created_at) VALUES (?, ?, ?, ?, 'b-x', 'active', 1)`,
    id,
    name,
    `9000-${id}-00`,
    type,
  );
  run(`INSERT INTO product_variants (id, product_id, created_at) VALUES (?, ?, 1)`, `${id}-v`, id);
  run(
    `INSERT INTO pricing_profiles (id, product_variant_id, online_price_satang, active_from) VALUES (?, ?, ?, 1)`,
    `${id}-pr`,
    `${id}-v`,
    price,
  );
  if (stock)
    run(
      `INSERT INTO stock_ledger_entries (id, product_variant_id, movement_type, quantity_delta, quantity_after, created_at) VALUES (?, ?, 'receive', ?, ?, 1)`,
      `${id}-s`,
      `${id}-v`,
      stock,
      stock,
    );
  fits.forEach((f, i) =>
    run(
      `INSERT INTO product_fitments (id, product_id, car_brand, car_model, year_from, year_to, created_at) VALUES (?, ?, ?, ?, ?, ?, 1)`,
      `${id}-f${i}`,
      id,
      ...f,
    ),
  );
}

beforeAll(() => {
  for (const f of readdirSync(migrationsDir)
    .filter((n) => n.endsWith(".sql"))
    .sort())
    raw.exec(readFileSync(join(migrationsDir, f), "utf8"));
  run(`DELETE FROM car_models`);
  run(`DELETE FROM car_brands`);
  run(
    `INSERT INTO product_types (id, name, name_th, name_en, created_at) VALUES ('t-ev', 'Evap', 'คอยล์เย็นทดสอบ', 'Evaporator', 1), ('t-oil', 'Oil', 'น้ำมันทดสอบ', NULL, 1)`,
  );
  run(
    `INSERT INTO brands (id, name, name_th, created_at) VALUES ('b-x', 'Cool Gear', 'คูลเกียร์', 1)`,
  );
  run(
    `INSERT INTO car_brands (id, name, name_th, created_at) VALUES ('c-t', 'Toyota', 'โตโยต้า', 1), ('c-i', 'Isuzu', 'อีซูซุ', 1)`,
  );
  run(
    `INSERT INTO car_models (id, name, name_th, car_brand_id, created_at) VALUES ('m-v', 'Vios', 'วีออส', 'c-t', 1), ('m-d', 'D-Max', 'ดีแม็กซ์', 'c-i', 1)`,
  );
  product("0001", "Part A", "t-ev", [["Toyota", "Vios", 2002, 2007]]);
  product("0002", "Part B", "t-ev", [["Toyota", "Vios", 2007, 2013]]);
  product("0003", "Part C", "t-ev", [["Isuzu", "D-Max", 2012, null]]);
  product("0004", "Oil 100%", "t-oil", []);
  product("0005", "Every Toyota", "t-oil", [["Toyota", null, null, null]]);
  product("0006", "No price", "t-ev", [["Toyota", "Vios", 2002, 2007]], 0);
  product("0007", "Sold out", "t-ev", [["Toyota", "Vios", 2002, 2007]], 90000, 0);
});

const ids = async (o: Parameters<typeof listCatalog>[1]) =>
  (await listCatalog(db, o)).map((i) => i.productId).sort();

describe("search", () => {
  it("a part and a car in any order, in Thai or English", async () => {
    expect(await ids({ q: "คอยล์เย็นทดสอบ vios" })).toEqual(["0001", "0002"]);
    expect(await ids({ q: "Isuzu evaporator" })).toEqual(["0003"]);
    expect(await ids({ q: "ดีแม็กซ์" })).toEqual(["0003"]);
  });
  it("Thai typed without spaces, however long, is found and never fails", async () => {
    expect(await ids({ q: "คอยล์เย็นทดสอบรถยนต์โตโยต้าวีออส" })).toEqual(["0001", "0002"]);
  });
  it("dashes and case do not matter", async () => {
    expect(await ids({ q: "dmax" })).toEqual(["0003"]);
    expect(await ids({ q: "9000000300" })).toEqual(["0003"]);
  });
  it("% is a letter, not a wildcard", async () => {
    expect(await ids({ q: "%" })).toEqual(["0004"]);
  });
  it("a year narrows to the era of that car, in ค.ศ. or พ.ศ.", async () => {
    expect(await ids({ q: "vios 2004" })).toEqual(["0001"]);
    expect(await ids({ q: "วีออส 2553" })).toEqual(["0002"]);
  });
  it("a word found nowhere finds nothing", async () => {
    expect(await ids({ q: "vios zzz" })).toEqual([]);
  });
});

describe("my car", () => {
  it("year not known: only the picked era, not the generation beside it", async () => {
    const car = { carBrand: "Toyota", carModel: "Vios" };
    expect(await ids({ ...car, yearFrom: 2002, yearTo: 2007 })).toEqual(["0001", "0005"]);
    expect(await ids({ ...car, yearFrom: 2007, yearTo: 2013 })).toEqual(["0002", "0005"]);
  });
  it("a part for every model of a make fits each of them", async () => {
    expect(await ids({ carBrand: "Toyota", carModel: "Vios", year: 2010 })).toEqual([
      "0002",
      "0005",
    ]);
    expect(await ids({ carBrand: "Isuzu" })).toEqual(["0003"]);
  });
});

describe("what the shop shows", () => {
  it("a product with no price or no stock is on no list", async () => {
    const all = await ids({});
    expect(all).not.toContain("0006");
    expect(all).not.toContain("0007");
    expect((await sitemapProducts(db)).map((p) => p.productId)).not.toContain("0006");
  });
  it("a sold-out product keeps its own page, marked as none left", async () => {
    expect(await getProduct(db, "0007")).toMatchObject({ onHand: 0, priceSatang: 90000 });
  });
  it("a product with no price has no page", async () => {
    expect(await getProduct(db, "0006")).toBeNull();
  });
});
