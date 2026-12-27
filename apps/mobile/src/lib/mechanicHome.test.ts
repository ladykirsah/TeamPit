import { describe, expect, it } from "vitest";
import {
  carPicked,
  daysOffLine,
  EMPTY_FIND,
  homePayMonths,
  inSystem,
  payLabel,
  quickResults,
  withSystem,
} from "./mechanicHome";
import { NO_FILTERS, type Fitment, type ProductRow } from "./productList";
import type { PaymentMonth } from "./staffPage";

const VIOS: Fitment = { carBrand: "Toyota", carModel: "Vios", yearFrom: 2007, yearTo: 2013 };
const row = (over: Partial<ProductRow>): ProductRow =>
  ({
    id: "p",
    productRef: "X",
    name: "x",
    brandName: null,
    typeName: null,
    usageName: null,
    onHand: 1,
    fitments: [],
    ...over,
  }) as ProductRow;
const ROWS = [
  row({
    id: "comp",
    productRef: "9002-0101-00",
    name: "คอมแอร์ Vios",
    usageName: "AC",
    typeName: "Compressor",
    fitments: [VIOS],
  }),
  row({ id: "named", productRef: "7001", name: "ก๊อก 9002", usageName: "AC", typeName: "Valve" }),
  row({
    id: "pump",
    productRef: "5000",
    name: "ปั๊มน้ำ",
    usageName: "Cooling",
    typeName: "Pump",
    fitments: [VIOS],
  }),
];
const ids = (rows: ProductRow[] | null) => rows?.map((r) => r.id);

describe("quickResults", () => {
  it("given nothing typed and no system > then no list", () => {
    expect(quickResults(ROWS, EMPTY_FIND)).toBeNull();
    expect(quickResults(ROWS, { ...EMPTY_FIND, q: "  " })).toBeNull();
  });

  it("given a code > then the product with that code comes first", () => {
    expect(ids(quickResults(ROWS, { ...EMPTY_FIND, q: "9002" }))).toEqual(["comp", "named"]);
  });

  it("given a system, then a part name or a car > then only those", () => {
    const f = { ...NO_FILTERS, usage: "AC" };
    expect(ids(quickResults(ROWS, { q: "", filters: f }))?.sort()).toEqual(["comp", "named"]);
    expect(ids(quickResults(ROWS, { q: "", filters: { ...f, type: "Valve" } }))).toEqual(["named"]);
    expect(ids(quickResults(ROWS, { q: "", filters: { ...f, car: VIOS } }))).toEqual(["comp"]);
  });

  it("given only a part name or only a car > then those, no system needed", () => {
    const only = (over: Partial<typeof NO_FILTERS>) =>
      ids(quickResults(ROWS, { q: "", filters: { ...NO_FILTERS, ...over } }));
    expect(only({ type: "Pump" })).toEqual(["pump"]);
    expect(only({ car: VIOS })?.sort()).toEqual(["comp", "pump"]);
  });

  it("given a code nobody has > then an empty list, not null", () => {
    expect(quickResults(ROWS, { ...EMPTY_FIND, q: "zzz" })).toEqual([]);
  });
});

describe("withSystem", () => {
  it("given another system > then its part name and car are cleared; the same one keeps them", () => {
    const f = { ...NO_FILTERS, usage: "AC", type: "Valve", car: VIOS };
    expect(withSystem(f, "Cooling")).toEqual({ ...NO_FILTERS, usage: "Cooling" });
    expect(withSystem(f, null)).toEqual(NO_FILTERS);
    expect(withSystem(f, "AC")).toEqual(f);
  });

  it("inSystem > given a system > then only its products", () => {
    expect(ids(inSystem(ROWS, "Cooling"))).toEqual(["pump"]);
    expect(ids(inSystem(ROWS, null))).toEqual(["comp", "named", "pump"]);
  });

  it("carPicked > given a car > then its make and model; none > null", () => {
    expect(carPicked(VIOS)).toBe("Toyota Vios");
    expect(carPicked(null)).toBeNull();
  });
});

describe("the ช่าง's own rows", () => {
  it("daysOffLine > given a full and a half day > then 1½ วัน; none > ไม่มี", () => {
    expect(daysOffLine([{ halves: 2 }, { halves: 1 }]).th).toBe("1½ วัน");
    expect(daysOffLine([]).th).toBe("ไม่มี");
  });

  it("payLabel > given a month > then เงินเดือน and the month, no year", () => {
    expect(payLabel("2026-12")).toEqual({ th: "เงินเดือน ธ.ค.", en: "Dec pay" });
  });

  it("homePayMonths > given three months > then this one and the last; no day rate > none", () => {
    const m = (period: string, dayRateSatang: number) =>
      ({ period, dayRateSatang }) as PaymentMonth;
    const paid = [m("2026-12", 50000), m("2026-11", 50000), m("2026-10", 50000)];
    expect(homePayMonths(paid).map((x) => x.period)).toEqual(["2026-12", "2026-11"]);
    expect(homePayMonths([m("2026-12", 0)])).toEqual([]);
  });
});
