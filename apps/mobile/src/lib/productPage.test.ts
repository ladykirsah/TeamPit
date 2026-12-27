import { describe, expect, it } from "vitest";
import {
  boxText,
  descriptionParts,
  typeTermsPart,
  typeTextOf,
  editedLine,
  galleryKeys,
  leadAndRest,
  priceRows,
  shownPrices,
  weightText,
  type Pricing,
} from "./productPage";

const PRICING: Pricing = {
  itemCostSatang: 240000,
  taxOnCost: 1,
  targetPriceSatang: 345000,
  b2bPriceSatang: 310000,
  onlinePriceSatang: 369000,
  shopeePriceSatang: 400000,
  lazadaPriceSatang: 390000,
  thaimartPriceSatang: 380000,
  onlineCommissionBp: 1200,
};

describe("priceRows", () => {
  it("given someone who sees cost > then ต้นทุน first, as the total with VAT, then the four prices", () => {
    const rows = priceRows(PRICING, true, 1700);
    expect(rows.map((r) => [r.label.th, r.satang])).toEqual([
      ["ต้นทุน", 256800],
      ["เด่นแอร์", 345000],
      ["ช่าง", 310000],
      ["AirPlus", 369000],
      ["Shopee", 400000],
      ["Lazada", 390000],
      ["ThaiMart", 380000],
    ]);
  });

  it("given Lazada and ThaiMart prices > then ⌄ takes each shop's own fees off (6 Dec 2026)", () => {
    // ฿3,900 × 10% = ฿390; ฿3,900 − ฿2,568 − ฿390 = ฿942 · 24%. ThaiMart 5% of ฿3,800 = ฿190 → ฿1,042 · 27%.
    const rows = priceRows(PRICING, true, 1700, { lazada: 1000, thaimart: 500 });
    expect(rows[5]!.lines).toEqual([
      { label: { th: "ค่าคอม Lazada 10%", en: "Lazada fees 10%" }, text: "– ฿390", loss: false },
      { label: { th: "กำไร", en: "Profit" }, text: "฿942 · 24%", loss: false },
    ]);
    expect(rows[6]!.lines).toEqual([
      { label: { th: "ค่าคอม ThaiMart 5%", en: "ThaiMart fees 5%" }, text: "– ฿190", loss: false },
      { label: { th: "กำไร", en: "Profit" }, text: "฿1,042 · 27%", loss: false },
    ]);
  });

  it("given VAT on the cost > then ⌄ shows the item cost and the VAT added", () => {
    expect(priceRows(PRICING, true, 1700)[0]!.lines).toEqual([
      { label: { th: "ต้นทุนสินค้า", en: "Item cost" }, text: "฿2,400", loss: false },
      { label: { th: "VAT 7%", en: "VAT 7%" }, text: "+ ฿168", loss: false },
    ]);
  });

  it("given no VAT on the cost > then the cost has nothing to drop down", () => {
    expect(priceRows({ ...PRICING, taxOnCost: 0 }, true, 1700)[0]).toMatchObject({
      satang: 240000,
      lines: [],
    });
  });

  it("given a counter price > then ⌄ shows its profit over the total cost", () => {
    expect(priceRows(PRICING, true, 1700)[1]!.lines).toEqual([
      { label: { th: "กำไร", en: "Profit" }, text: "฿882 · 26%", loss: false },
    ]);
  });

  it("given the Shopee price > then ⌄ takes the shop's Shopee fees (their total) off first", () => {
    // ค่าคอม Shopee (owner, 5 Nov 2026): 12% + 3% + 2% = 17% of ฿4,000 = ฿680; ฿4,000 − ฿2,568 − ฿680 = ฿752.
    expect(priceRows(PRICING, true, 1700)[4]!.lines).toEqual([
      { label: { th: "ค่าคอม Shopee 17%", en: "Shopee fees 17%" }, text: "– ฿680", loss: false },
      { label: { th: "กำไร", en: "Profit" }, text: "฿752 · 19%", loss: false },
    ]);
  });

  it("given a product's own commission from the old back office > then the shop's total replaces it", () => {
    expect(priceRows({ ...PRICING, onlineCommissionBp: 1200 }, true, 0)[4]!.lines).toEqual([
      { label: { th: "กำไร", en: "Profit" }, text: "฿1,432 · 36%", loss: false },
    ]);
  });

  it("given a price under the cost > then the profit says so as a loss", () => {
    const rows = priceRows({ ...PRICING, b2bPriceSatang: 250000 }, true, 1700);
    expect(rows[2]!.lines).toEqual([
      { label: { th: "ขาดทุน", en: "Loss" }, text: "฿68", loss: true },
    ]);
  });

  it("given a price not set > then nothing to drop down", () => {
    expect(priceRows({ ...PRICING, shopeePriceSatang: 0 }, true, 1700)[4]).toMatchObject({
      satang: 0,
      lines: [],
    });
  });

  it("given someone who may not see cost > then no ต้นทุน row and no ⌄ on the prices", () => {
    const rows = priceRows(PRICING, false, 1700);
    expect(rows.map((r) => r.label.th)).toEqual([
      "เด่นแอร์",
      "ช่าง",
      "AirPlus",
      "Shopee",
      "Lazada",
      "ThaiMart",
    ]);
    expect(rows.every((r) => r.lines.length === 0)).toBe(true);
  });

  it("given a ช่าง > then only the เด่นแอร์ and ช่าง prices", () => {
    const rows = priceRows(PRICING, false, 1700, {}, false);
    expect(rows.map((r) => r.key)).toEqual(["den", "mechanic"]);
    expect(rows.every((r) => r.lines.length === 0)).toBe(true);
    const boxes = [{ key: "den" }, { key: "mechanic" }, { key: "airplus" }, { key: "shopee" }];
    expect(shownPrices(boxes, false)).toEqual(boxes.slice(0, 2));
    expect(shownPrices(boxes, true)).toEqual(boxes);
  });

  it("given no prices at all > then every price with nothing set", () => {
    expect(priceRows(null, false, 1700).map((r) => r.satang)).toEqual([0, 0, 0, 0, 0, 0]);
  });
});

describe("weightText / boxText", () => {
  it("given grams > then kilograms", () => {
    expect(weightText(6800)).toEqual({ th: "6.8 กก.", en: "6.8 kg" });
  });
  it("given no weight > then a dash", () => {
    expect(weightText(0)).toEqual({ th: "—", en: "—" });
  });
  it("given all three sides > then width × length × height in centimetres", () => {
    expect(boxText(300, 250, 255)).toEqual({ th: "30 × 25 × 25.5 ซม.", en: "30 × 25 × 25.5 cm" });
  });
  it("given a side missing > then a dash", () => {
    expect(boxText(300, null, 250)).toEqual({ th: "—", en: "—" });
  });
});

describe("editedLine", () => {
  it("given an edit date > then แก้ไขล่าสุด with the Thai date", () => {
    expect(editedLine(new Date(2026, 9, 26, 9, 0).getTime())).toEqual({
      th: "แก้ไขล่าสุด 26 ต.ค. 2569",
      en: "Last edited 26 Oct 2026",
    });
  });
  it("given none > then no line", () => {
    expect(editedLine(null)).toBeNull();
  });
});

describe("galleryKeys", () => {
  it("given photos > then in their order", () => {
    expect(
      galleryKeys("c.jpg", [
        { id: "2", imageKey: "b.jpg", sortOrder: 1, isCover: 0 },
        { id: "1", imageKey: "a.jpg", sortOrder: 0, isCover: 1 },
      ]),
    ).toEqual(["a.jpg", "b.jpg"]);
  });
  it("given only a cover > then the cover", () => {
    expect(galleryKeys("c.jpg", [])).toEqual(["c.jpg"]);
  });
  it("given nothing > then no photos", () => {
    expect(galleryKeys(null, [])).toEqual([]);
  });
});

describe("leadAndRest (the computer's photos: the first big, the others small)", () => {
  it("given three photos > the first is the big one and the other two follow it", () => {
    expect(leadAndRest(["a", "b", "c"])).toEqual({ lead: "a", rest: ["b", "c"] });
  });

  it("given one photo > it is the big one and nothing is small", () => {
    expect(leadAndRest(["a"])).toEqual({ lead: "a", rest: [] });
  });

  it("given no photos > there is no big photo (that square becomes เพิ่มรูป)", () => {
    expect(leadAndRest([])).toEqual({ lead: null, rest: [] });
  });
});

describe("descriptionParts", () => {
  it("given own text and its type's text > then both, the type's named", () => {
    expect(descriptionParts(" ของแท้ ", " ทดสอบแรงดัน ", "แผงแอร์ คอยล์ร้อน")).toEqual({
      own: "ของแท้",
      fromType: "ทดสอบแรงดัน",
      typeLabel: {
        th: "ลิงก์อัตโนมัติ · จากประเภท แผงแอร์ คอยล์ร้อน",
        en: "Auto link · from the type แผงแอร์ คอยล์ร้อน",
      },
    });
  });
  it("given only the type's text > then no own text, no dash", () => {
    expect(descriptionParts(null, "ทดสอบแรงดัน", "Condenser").own).toBeNull();
  });
  it("given a type without text > then only the own text", () => {
    expect(descriptionParts("ของแท้", "  ", "Condenser")).toEqual({
      own: "ของแท้",
      fromType: null,
      typeLabel: null,
    });
  });
  it("given ลิงก์อัตโนมัติ off > then only the own text, even when the type has text", () => {
    expect(descriptionParts("ของแท้", "ทดสอบแรงดัน", "Condenser", false)).toEqual({
      own: "ของแท้",
      fromType: null,
      typeLabel: null,
    });
  });
  it("given neither > then nothing", () => {
    expect(descriptionParts("", undefined, null)).toEqual({
      own: null,
      fromType: null,
      typeLabel: null,
    });
  });
});

describe("typeTermsPart", () => {
  it("given the type's เงื่อนไข > then the text, named by its type", () => {
    expect(typeTermsPart(" ภายใน 3 เดือน ", "ชุดหน้าคลัช")).toEqual({
      text: "ภายใน 3 เดือน",
      label: {
        th: "เงื่อนไข · จากประเภท ชุดหน้าคลัช",
        en: "Conditions · from the type ชุดหน้าคลัช",
      },
    });
  });
  it("given none, or an older server > then nothing", () => {
    expect(typeTermsPart("  ", "ชุดหน้าคลัช")).toBeNull();
    expect(typeTermsPart(undefined, null)).toBeNull();
  });
});

describe("typeTextOf", () => {
  const TYPES = [
    { name: "Condenser", description: " ทดสอบแรงดัน " },
    { name: "Dryer", description: null },
  ];
  it("given the picked type > then its text, trimmed", () => {
    expect(typeTextOf(TYPES, "Condenser")).toBe("ทดสอบแรงดัน");
  });
  it("given a type without text, no type, or no list > then null", () => {
    expect(typeTextOf(TYPES, "Dryer")).toBeNull();
    expect(typeTextOf(TYPES, null)).toBeNull();
    expect(typeTextOf(undefined, "Condenser")).toBeNull();
  });
});
