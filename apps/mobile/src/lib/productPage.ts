import type { Phrase } from "@l-shopee/shared/lang";
import { longDate } from "./customerPage";
import { formatBaht } from "./money";
import { percentText } from "./shopeeFees";

/**
 * What หน้าสินค้า shows (canvas v194): one ราคา list — ต้นทุน first as the total, then the four prices
 * — where each ⌄ drops the sum or the profit; then the part's sizes and when it was last edited.
 * The money rules are the web back office's (apps/admin/src/lib/pricing.ts). No screen code here.
 */

export interface Pricing {
  itemCostSatang: number;
  /** 1 = the cost carries 7% VAT on top. */
  taxOnCost: number;
  /** The เด่นแอร์ counter price. */
  targetPriceSatang: number;
  /** ช่าง. */
  b2bPriceSatang: number;
  /** AirPlus. */
  onlinePriceSatang: number;
  shopeePriceSatang: number;
  /** Lazada and ThaiMart (6 Dec 2026); a record from before them may not carry them. */
  lazadaPriceSatang?: number;
  thaimartPriceSatang?: number;
  /** Shopee's fee in hundredths of a percent; taken off the Shopee price only. */
  onlineCommissionBp: number;
}

export interface PriceLine {
  label: Phrase;
  text: string;
  /** Red words: a price below the cost (the guide's only red text besides errors). */
  loss: boolean;
}

export interface PriceRow {
  key: "cost" | "den" | "mechanic" | "airplus" | "shopee" | "lazada" | "thaimart";
  label: Phrase;
  satang: number;
  /** What ⌄ drops down; empty = no ⌄. */
  lines: PriceLine[];
}

export interface GalleryImage {
  id: string;
  imageKey: string;
  sortOrder: number;
  isCover: number;
}

const VAT_RATE = 0.07;

export function totalCostSatang(costSatang: number, taxOnCost: boolean): number {
  return taxOnCost ? Math.round(costSatang * (1 + VAT_RATE)) : costSatang;
}

function profitLines(price: number, cost: number, feeBp: number, shop: string): PriceLine[] {
  if (price <= 0) return [];
  const fee = Math.round((price * feeBp) / 10000);
  const profit = price - cost - fee;
  const feeLine: PriceLine[] =
    fee > 0
      ? [
          {
            // That shop's total fees (ข้อมูลร้าน · ค่าคอม Shopee / Lazada / ThaiMart).
            label: {
              th: `ค่าคอม ${shop} ${percentText(feeBp)}`,
              en: `${shop} fees ${percentText(feeBp)}`,
            },
            text: `– ${formatBaht(fee)}`,
            loss: false,
          },
        ]
      : [];
  if (profit < 0) {
    return [
      ...feeLine,
      { label: { th: "ขาดทุน", en: "Loss" }, text: formatBaht(-profit), loss: true },
    ];
  }
  const margin = Math.round((profit / price) * 100);
  return [
    ...feeLine,
    {
      label: { th: "กำไร", en: "Profit" },
      text: `${formatBaht(profit)} · ${margin}%`,
      loss: false,
    },
  ];
}

/**
 * The ราคา list. `shopeeFeeBp` is the shop's total Shopee fees (owner, 5 Nov 2026): it replaces the
 * per-product commission the old back office kept in `pricing.onlineCommissionBp`, which is not read.
 */
export function priceRows(
  pricing: Pricing | null,
  seesCost: boolean,
  shopeeFeeBp: number,
  /** ค่าคอม Lazada and ค่าคอม ThaiMart, each shop's total (6 Dec 2026). */
  otherFeeBp: { lazada?: number; thaimart?: number } = {},
  seesOnlinePrices = true,
): PriceRow[] {
  const p = pricing ?? {
    itemCostSatang: 0,
    taxOnCost: 0,
    targetPriceSatang: 0,
    b2bPriceSatang: 0,
    onlinePriceSatang: 0,
    shopeePriceSatang: 0,
    onlineCommissionBp: 0,
  };
  const cost = totalCostSatang(p.itemCostSatang, p.taxOnCost === 1);
  const price = (key: PriceRow["key"], label: Phrase, satang: number, feeBp = 0): PriceRow => ({
    key,
    label,
    satang,
    lines: seesCost ? profitLines(satang, cost, feeBp, label.en) : [],
  });
  const own = [
    price("den", { th: "เด่นแอร์", en: "Den Air" }, p.targetPriceSatang),
    price("mechanic", { th: "ช่าง", en: "Mechanic" }, p.b2bPriceSatang),
  ];
  const online = [
    price("airplus", { th: "AirPlus", en: "AirPlus" }, p.onlinePriceSatang),
    price("shopee", { th: "Shopee", en: "Shopee" }, p.shopeePriceSatang, shopeeFeeBp),
    price("lazada", { th: "Lazada", en: "Lazada" }, p.lazadaPriceSatang ?? 0, otherFeeBp.lazada),
    price(
      "thaimart",
      { th: "ThaiMart", en: "ThaiMart" },
      p.thaimartPriceSatang ?? 0,
      otherFeeBp.thaimart,
    ),
  ];
  const prices = seesOnlinePrices ? [...own, ...online] : own;
  if (!seesCost) return prices;
  const costLines: PriceLine[] =
    p.taxOnCost === 1
      ? [
          {
            label: { th: "ต้นทุนสินค้า", en: "Item cost" },
            text: formatBaht(p.itemCostSatang),
            loss: false,
          },
          {
            label: { th: "VAT 7%", en: "VAT 7%" },
            text: `+ ${formatBaht(cost - p.itemCostSatang)}`,
            loss: false,
          },
        ]
      : [];
  return [
    { key: "cost", label: { th: "ต้นทุน", en: "Cost" }, satang: cost, lines: costLines },
    ...prices,
  ];
}

const DASH: Phrase = { th: "—", en: "—" };
const cm = (mm: number) => Math.round(mm) / 10;

/** The price boxes this person sees: a ช่าง gets the shop's own two. */
export const shownPrices = <P extends { key: string }>(
  prices: readonly P[],
  seesOnlinePrices: boolean,
): readonly P[] =>
  seesOnlinePrices ? prices : prices.filter((p) => p.key === "den" || p.key === "mechanic");

export function weightText(grams: number): Phrase {
  if (!grams) return DASH;
  const kg = Math.round(grams / 100) / 10;
  return { th: `${kg} กก.`, en: `${kg} kg` };
}

/** Width × length × height, as the web back office prints it. */
export function boxText(
  widthMm: number | null,
  lengthMm: number | null,
  heightMm: number | null,
): Phrase {
  if (!widthMm || !lengthMm || !heightMm) return DASH;
  const sides = `${cm(widthMm)} × ${cm(lengthMm)} × ${cm(heightMm)}`;
  return { th: `${sides} ซม.`, en: `${sides} cm` };
}

export function editedLine(updatedAt: number | null): Phrase | null {
  if (updatedAt == null) return null;
  const d = longDate(updatedAt);
  return { th: `แก้ไขล่าสุด ${d.th}`, en: `Last edited ${d.en}` };
}

/**
 * รายละเอียดสินค้า (owner, 7 Dec 2026: "auto link, manual edit"): the product's own text (แก้เอง) and,
 * while ลิงก์อัตโนมัติ is on, its type's คำอธิบาย from ตั้งค่าอะไหล่ › เกี่ยวกับสินค้าประเภทนี้ under it,
 * as AirPlus shows them. The type's text is named by its type; either part may be missing.
 */
export function descriptionParts(
  own: string | null | undefined,
  typeText: string | null | undefined,
  typeName: string | null | undefined,
  linked = true,
): { own: string | null; fromType: string | null; typeLabel: Phrase | null } {
  const mine = own?.trim() || null;
  const fromType = (linked && typeText?.trim()) || null;
  const name = typeName?.trim() ?? "";
  return {
    own: mine,
    fromType,
    typeLabel: fromType
      ? {
          th: `ลิงก์อัตโนมัติ · จากประเภท ${name}`.trim(),
          en: `Auto link · from the type ${name}`.trim(),
        }
      : null,
  };
}

/** เงื่อนไข under รายละเอียด: the type's, whatever ลิงก์อัตโนมัติ says, as on AirPlus. None → null. */
export function typeTermsPart(
  terms: string | null | undefined,
  typeName: string | null | undefined,
): { text: string; label: Phrase } | null {
  const text = terms?.trim();
  if (!text) return null;
  const name = typeName?.trim() ?? "";
  return {
    text,
    label: {
      th: `เงื่อนไข · จากประเภท ${name}`.trim(),
      en: `Conditions · from the type ${name}`.trim(),
    },
  };
}

/** The selected type's คำอธิบาย on the form (its picker's list carries it); none → null. */
export function typeTextOf(
  types: readonly { name: string; description?: string | null }[] | undefined,
  typeName: string | null,
): string | null {
  if (!typeName) return null;
  return types?.find((t) => t.name === typeName)?.description?.trim() || null;
}

/** The photos in their order; a product from before the gallery has only its cover. */
export function galleryKeys(cover: string | null, images: readonly GalleryImage[]): string[] {
  if (images.length > 0)
    return [...images].sort((a, b) => a.sortOrder - b.sortOrder).map((i) => i.imageKey);
  return cover ? [cover] : [];
}

/**
 * A computer's product page and form (A2, owner 5 Nov 2026): the first photo big beside the name,
 * the others small under it. No photos: no big one (the form puts เพิ่มรูป in that square).
 */
export function leadAndRest<T>(items: readonly T[]): { lead: T | null; rest: T[] } {
  const [lead = null, ...rest] = items;
  return { lead, rest };
}
