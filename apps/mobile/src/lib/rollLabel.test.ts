import { describe, expect, it } from "vitest";
import type { LabelText } from "./barcodeLabel";
import { barLeftMm, barMm, fitMm, rollRows, rowBaselines, siteQr } from "./rollLabel";

const text = (cars: number, size: string | null = null): LabelText => ({
  kind: "ตู้แอร์ คอยล์เย็น",
  brand: "Cool Gear",
  code: "DI446610-19504W",
  size,
  cars: Array.from({ length: cars }, (_, i) => ({ model: `รุ่น ${i + 1}`, years: "2011-2019" })),
});

describe("barMm", () => {
  it("given the shop's usual 15-letter code (189 bars) > then 0.25 mm, two dots at 203 dpi", () => {
    expect(barMm(189)).toBe(0.25);
  });

  it("given a short code > then three dots, still inside the clear space each side", () => {
    expect(barMm(134)).toBe(0.375);
    expect(134 * barMm(134)).toBeLessThanOrEqual(60 - 2 * 10 * 0.375 + 1e-9);
  });

  it("given a code too long for two dots > then it shrinks to stay on the label", () => {
    expect(300 * barMm(300)).toBeLessThan(60);
  });
});

describe("barLeftMm", () => {
  it("given any code > then the bars start on a printer dot, so none is half a dot", () => {
    for (const modules of [134, 135, 189, 200]) {
      const dots = barLeftMm(modules) / 0.125;
      expect(dots).toBeCloseTo(Math.round(dots), 9);
    }
    expect(barLeftMm(189)).toBe(6.375);
  });
});

describe("fitMm", () => {
  it("given words that fit > then the size asked for", () => {
    expect(fitMm("กรองน้ำมันเครื่อง", 2.24, 17.4)).toBe(2.24);
    expect(fitMm("ดีแม็ก บลู พาวเวอร์", 2.6, 23)).toBe(2.6);
  });

  it("given words too long for their room > then smaller, never bigger", () => {
    const long = fitMm("คอมเพรสเซอร์แอร์รถยนต์ พร้อมคลัตช์", 2.24, 17.4);
    expect(long).toBeLessThan(2.24);
    expect(long).toBeGreaterThan(1);
  });

  it("given Thai marks above and below > then they take no width", () => {
    expect(fitMm("ก้".repeat(13), 2.24, 17.4)).toBe(fitMm("ก".repeat(13), 2.24, 17.4));
  });
});

describe("rowBaselines", () => {
  it("given two cars > then the owner's own two lines", () => {
    const [a, b] = rowBaselines(2);
    expect(a).toBeCloseTo(27.53, 1);
    expect(b).toBeCloseTo(31.01, 1);
  });

  it("given five cars > then all between the line and the label's end, evenly apart", () => {
    const rows = rowBaselines(5);
    expect(rows).toHaveLength(5);
    expect(rows[0]! - 2.6).toBeGreaterThan(18.25);
    expect(rows[4]!).toBeLessThan(38.5);
    expect(rows[1]! - rows[0]!).toBeCloseTo(rows[4]! - rows[3]!, 5);
  });
});

describe("rollRows", () => {
  it("given cars > then one row each, at most five", () => {
    expect(rollRows(text(2))).toHaveLength(2);
    expect(rollRows(text(7))).toHaveLength(5);
  });

  it("given a product size > then it takes the first row, without years, five rows in all", () => {
    const rows = rollRows(text(5, "1/2 กลาง"));
    expect(rows[0]).toEqual({ model: "ขนาด 1/2 กลาง", years: "" });
    expect(rows).toHaveLength(5);
  });

  it("given no cars > then no rows", () => {
    expect(rollRows(text(0))).toEqual([]);
  });
});

describe("siteQr", () => {
  it("given the shop's website > then the small 25-square code from the owner's drawing", () => {
    expect(siteQr()).toHaveLength(25);
  });
});
