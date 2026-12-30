import { describe, expect, it } from "vitest";
import {
  accountName,
  carLine,
  carPath,
  itemsPreview,
  joinPhones,
  lineSub,
  longDate,
  monthBars,
  oldVisitRows,
  openQuote,
  payWord,
  phonesOf,
  plateLine,
  rowDate,
  shortOrderStatus,
  sideLabel,
  visitCards,
} from "./customerPage";

const NOW = new Date(2026, 9, 30, 12, 0).getTime(); // 30 Oct 2026
const day = (y: number, m: number, d: number) => new Date(y, m - 1, d, 10, 0).getTime();

describe("sideLabel", () => {
  it("given the shop's own side > then it is called เด่นแอร์, not หน้าร้าน", () => {
    expect(sideLabel("shop")).toEqual({ th: "เด่นแอร์", en: "Den Air" });
  });
  it("given the AirPlus side > then it keeps its name", () => {
    expect(sideLabel("airplus")).toEqual({ th: "AirPlus", en: "AirPlus" });
  });
});

describe("carPath (plan 13.11: a car is its plate AND its province)", () => {
  it("given a plate and its province > then the car's page carries both", () => {
    expect(carPath("1กก 1234", "เชียงใหม่")).toBe(
      `/customers/${encodeURIComponent("1กก 1234")}?province=${encodeURIComponent("เชียงใหม่")}`,
    );
  });
  it("given a bill > then the bill's page under that car", () => {
    expect(carPath("1กก 1234", "เชียงใหม่", "s-1")).toBe(
      `/customers/${encodeURIComponent("1กก 1234")}/s-1?province=${encodeURIComponent("เชียงใหม่")}`,
    );
  });
  it("given no province (a car saved before 21 Nov 2026) > then the plate alone", () => {
    expect(carPath(" 1กก 1234 ", null)).toBe(`/customers/${encodeURIComponent("1กก 1234")}`);
    expect(carPath("1กก 1234", " ")).toBe(`/customers/${encodeURIComponent("1กก 1234")}`);
  });
});

describe("plateLine", () => {
  it("given a province > then it rides after the plate", () => {
    expect(plateLine(" 1กก 1234 ", "กรุงเทพมหานคร")).toBe("1กก 1234 กรุงเทพมหานคร");
  });
  it("given no province > then the plate alone", () => {
    expect(plateLine("1กก 1234", null)).toBe("1กก 1234");
    expect(plateLine("1กก 1234", "  ")).toBe("1กก 1234");
  });
});

describe("rowDate", () => {
  it("given this year > then day and month", () => {
    expect(rowDate(day(2026, 10, 30), NOW)).toEqual({ th: "30 ต.ค.", en: "30 Oct" });
  });
  it("given an earlier year > then the short Thai year too", () => {
    expect(rowDate(day(2025, 3, 31), NOW)).toEqual({ th: "31 มี.ค. 68", en: "31 Mar 2025" });
  });
  it("given no visit yet > then a dash", () => {
    expect(rowDate(null, NOW)).toEqual({ th: "—", en: "—" });
  });
});

describe("longDate", () => {
  it("given a day > then the full Thai year", () => {
    expect(longDate(day(2026, 8, 12))).toEqual({ th: "12 ส.ค. 2569", en: "12 Aug 2026" });
  });
});

describe("itemsPreview", () => {
  it("given up to 3 items > then all of them", () => {
    expect(itemsPreview(["a", "b", "c"])).toEqual({ shown: ["a", "b", "c"], more: 0 });
  });
  it("given 5 items > then 3 and how many more", () => {
    expect(itemsPreview(["a", "b", "c", "d", "e"])).toEqual({ shown: ["a", "b", "c"], more: 2 });
  });
});

describe("phonesOf / joinPhones", () => {
  it("given the shared phone field > then each number once", () => {
    expect(phonesOf("081-234-5678, 089-555-0142,  ")).toEqual(["081-234-5678", "089-555-0142"]);
    expect(phonesOf(null)).toEqual([]);
  });
  it("given typed phones > then blanks and repeats dropped, joined like ทำบิล", () => {
    expect(joinPhones([" 081 ", "", "089", "081"])).toBe("081, 089");
    expect(joinPhones(["", " "])).toBeNull();
  });
});

describe("lineSub", () => {
  it("given a service > then บริการ, price and quantity", () => {
    expect(
      lineSub({ lineType: "service", brandName: null, unitPriceSatang: 1200_00, quantity: 1 }),
    ).toEqual({ th: "บริการ · ฿1,200 × 1", en: "Service · ฿1,200 × 1" });
  });
  it("given a part with a brand > then the brand first", () => {
    expect(
      lineSub({ lineType: "part", brandName: "Suva", unitPriceSatang: 195_00, quantity: 2 }),
    ).toEqual({ th: "Suva · ฿195 × 2", en: "Suva · ฿195 × 2" });
  });
  it("given a part with no brand > then price and quantity only", () => {
    expect(
      lineSub({ lineType: "part", brandName: null, unitPriceSatang: 50_00, quantity: 3 }),
    ).toEqual({ th: "฿50 × 3", en: "฿50 × 3" });
  });
});

describe("payWord", () => {
  it("given the bill's way of paying > then plain words", () => {
    expect(payWord("promptpay")).toEqual({ th: "โอนพร้อมเพย์", en: "PromptPay transfer" });
    expect(payWord("cash")).toEqual({ th: "เงินสด", en: "Cash" });
    expect(payWord(null)).toBeNull();
  });
});

describe("visitCards", () => {
  it("given bills and old visits > then one card per visit, newest first", () => {
    const cards = visitCards(
      [
        {
          id: "b1",
          saleNumber: "DAS202608-12003",
          createdAt: day(2026, 8, 12),
          lines: [{ description: "ล้างแอร์ทั้งระบบ" }, { description: "น้ำยาแอร์ R134a" }],
        },
      ],
      [
        {
          id: "h1",
          happenedAt: day(2025, 3, 31),
          lines: [
            { description: "ตู้แอร์ · DENSO" },
            { description: "  " },
            { description: "F11", quantity: 5, unit: "ขวด", priceSatang: 100000 },
            { description: "โอริง", quantity: 6 },
          ],
        },
      ],
    );
    expect(cards).toEqual([
      {
        key: "b1",
        at: day(2026, 8, 12),
        number: "DAS202608-12003",
        items: ["ล้างแอร์ทั้งระบบ", "น้ำยาแอร์ R134a"],
        refunded: false,
      },
      {
        key: "h1",
        at: day(2025, 3, 31),
        number: null,
        items: ["ตู้แอร์ · DENSO", "F11 × 5 ขวด", "โอริง × 6"],
        // No price in the old file shows none, never ฿0.
        values: [null, "฿1,000", null],
        refunded: false,
      },
    ]);
  });
  it("given a refunded bill > then its card is marked, and no other", () => {
    const bill = (id: string, saleStatus?: string) => ({
      id,
      saleNumber: id,
      createdAt: 1,
      lines: [],
      ...(saleStatus ? { saleStatus } : {}),
    });
    const cards = visitCards([bill("a", "refunded"), bill("b", "completed"), bill("c")], []);
    expect(cards.map((c) => c.refunded)).toEqual([true, false, false]);
  });
});

describe("oldVisitRows", () => {
  it("given an old visit of more than 3 lines > then every line, with its amount and price", () => {
    const rows = oldVisitRows([
      { description: " ตู้แอร์ " },
      { description: "  " },
      { description: "F11", quantity: 5, unit: "ขวด", priceSatang: 1000_00 },
      { description: "โอริง", quantity: 6 },
      { description: "ไดเออร์", productRef: " 113440-00804D " },
      { description: "ราคารวม", priceSatang: 3800_00, productRef: null },
    ]);
    expect(rows).toEqual([
      { label: "ตู้แอร์" },
      { label: "F11 × 5 ขวด", value: "฿1,000" },
      { label: "โอริง × 6" },
      { label: "ไดเออร์", code: "113440-00804D" },
      // The visit's total stands out, as on a TeamPit bill.
      { label: "ราคารวม", value: "฿3,800", bold: true },
    ]);
  });
  it("given no ราคารวม with a price at the end > then no line stands out", () => {
    const rows = oldVisitRows([
      { description: "ราคารวม", priceSatang: 100_00 },
      { description: "ราคารวม" },
    ]);
    expect(rows.some((r) => r.bold)).toBe(false);
  });
});

describe("openQuote", () => {
  it("given quotations > then the newest, its first item and how many more", () => {
    const q = openQuote([
      {
        id: "q2",
        saleNumber: "QT202610-27001",
        createdAt: day(2026, 10, 27),
        grandTotalSatang: 6850_00,
        lines: [
          { description: "ล้างแอร์ทั้งระบบ" },
          { description: "a" },
          { description: "b" },
          { description: "c" },
        ],
      },
    ]);
    expect(q).toEqual({
      id: "q2",
      number: "QT202610-27001",
      at: day(2026, 10, 27),
      totalSatang: 6850_00,
      first: "ล้างแอร์ทั้งระบบ",
      more: 3,
    });
    expect(openQuote([])).toBeNull();
  });
});

describe("monthBars", () => {
  it("given six months > then Thai month names and each bar's share of the tallest", () => {
    const bars = monthBars([
      { month: "2026-09", count: 20 },
      { month: "2026-10", count: 40 },
    ]);
    expect(bars).toEqual([
      { key: "2026-09", label: { th: "ก.ย.", en: "Sep" }, count: 20, share: 0.5 },
      { key: "2026-10", label: { th: "ต.ค.", en: "Oct" }, count: 40, share: 1 },
    ]);
  });
  it("given no visits at all > then flat bars, not a division by zero", () => {
    expect(monthBars([{ month: "2026-10", count: 0 }])[0]!.share).toBe(0);
  });
});

describe("shortOrderStatus", () => {
  it.each([
    ["new", "กำลังสั่ง", "waiting"],
    ["confirmed", "กำลังสั่ง", "waiting"],
    ["packing", "กำลังสั่ง", "waiting"],
    ["shipped", "กำลังสั่ง", "waiting"],
    ["delivered", "สำเร็จ", "success"],
    ["claim_rejected", "สำเร็จ", "success"],
    ["claim_pending", "เคลม", "danger"],
    ["claimed", "เคลม", "danger"],
    ["cancelled", "ล้มเหลว", "muted"],
    ["expired", "ล้มเหลว", "muted"],
    ["delivery_failed", "ล้มเหลว", "muted"],
  ])("given %s > then %s", (status, th, tone) => {
    const s = shortOrderStatus(status);
    expect(s.word.th).toBe(th);
    expect(s.tone).toBe(tone);
  });
  it("given an unknown status > then กำลังสั่ง, never blank", () => {
    expect(shortOrderStatus(null).word.th).toBe("กำลังสั่ง");
  });
});

describe("accountName", () => {
  it("given a name > then the name", () => {
    expect(accountName({ name: " คุณวิภา ", anonymizedAt: null })).toEqual({
      th: "คุณวิภา",
      en: "คุณวิภา",
    });
  });
  it("given erased or nameless > then the plain reason", () => {
    expect(accountName({ name: "x", anonymizedAt: 1 }).th).toBe("ลบข้อมูลแล้ว");
    expect(accountName({ name: "", anonymizedAt: null }).th).toBe("(ยังไม่มีชื่อ)");
  });
});

describe("carLine", () => {
  it("given the car picked on a bill > then it, before the old vehicle text", () => {
    expect(carLine({ carModel: "Toyota Vigo 2014", vehicle: "Vigo" })).toBe("Toyota Vigo 2014");
  });
  it("given only the old vehicle text > then that", () => {
    expect(carLine({ carModel: "  ", vehicle: " Isuzu D-Max " })).toBe("Isuzu D-Max");
  });
  it("given no car at all > then a dash", () => {
    expect(carLine({ carModel: null, vehicle: null })).toBe("—");
  });
});
