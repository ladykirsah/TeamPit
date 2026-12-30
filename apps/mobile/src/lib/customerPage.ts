import type { Phrase } from "@l-shopee/shared";
import type { OldLineView } from "./customersApi";
import { formatBaht } from "./money";

/**
 * ลูกค้า (owner approved the drawing, canvas v151, 30 Oct 2026): the words and order of what the
 * customer pages show. Pure, so the rules the owner set are tested here, not in the screens.
 */

export const MONTHS_TH = [
  "ม.ค.",
  "ก.พ.",
  "มี.ค.",
  "เม.ย.",
  "พ.ค.",
  "มิ.ย.",
  "ก.ค.",
  "ส.ค.",
  "ก.ย.",
  "ต.ค.",
  "พ.ย.",
  "ธ.ค.",
];
export const MONTHS_EN = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];
const BUDDHIST_YEARS = 543;
const DASH: Phrase = { th: "—", en: "—" };
export const MAX_ITEMS = 3;

const same = (text: string): Phrase => ({ th: text, en: text });

const SIDE_LABELS: Record<"shop" | "airplus", Phrase> = {
  shop: { th: "เด่นแอร์", en: "Den Air" },
  airplus: same("AirPlus"),
};

/** The two tabs of ลูกค้า: Den Air's own cars, then AirPlus accounts (owner, 31 Oct 2026: not หน้าร้าน). */
export function sideLabel(side: "shop" | "airplus"): Phrase {
  return SIDE_LABELS[side];
}

/**
 * A car's page, or one of its bills (plan 13.11): a car is its plate AND its province, so the
 * link carries both. A car saved before 21 Nov 2026 may have no province: the plate alone.
 */
export function carPath(plate: string, province: string | null, billId?: string): string {
  const bill = billId ? `/${encodeURIComponent(billId)}` : "";
  const page = `/customers/${encodeURIComponent(plate.trim())}${bill}`;
  const p = province?.trim();
  return p ? `${page}?province=${encodeURIComponent(p)}` : page;
}

/** The province always rides with the plate (owner: "city is the part of plate"). */
export function plateLine(plate: string, province: string | null): string {
  const p = province?.trim();
  return p ? `${plate.trim()} ${p}` : plate.trim();
}

/** A car row's รถ: the car picked on a bill, else the old vehicle text, else a dash. */
export function carLine(car: { carModel: string | null; vehicle: string | null }): string {
  return car.carModel?.trim() || car.vehicle?.trim() || "—";
}

/** A list row's date: "30 ต.ค." this year, "31 มี.ค. 68" before it, "—" when never. */
export function rowDate(ms: number | null, now: number): Phrase {
  if (ms === null) return DASH;
  const d = new Date(ms);
  const day = `${d.getDate()} `;
  if (d.getFullYear() === new Date(now).getFullYear()) {
    return { th: day + MONTHS_TH[d.getMonth()], en: day + MONTHS_EN[d.getMonth()] };
  }
  const be = String(d.getFullYear() + BUDDHIST_YEARS).slice(-2);
  return {
    th: `${day}${MONTHS_TH[d.getMonth()]} ${be}`,
    en: `${day}${MONTHS_EN[d.getMonth()]} ${d.getFullYear()}`,
  };
}

/** "12 ส.ค. 2569": a visit's or an order's date on its card. */
export function longDate(ms: number): Phrase {
  const d = new Date(ms);
  return {
    th: `${d.getDate()} ${MONTHS_TH[d.getMonth()]} ${d.getFullYear() + BUDDHIST_YEARS}`,
    en: `${d.getDate()} ${MONTHS_EN[d.getMonth()]} ${d.getFullYear()}`,
  };
}

/** At most 3 items on a card, then "และอีก N รายการ" (owner: no one item stands for the visit). */
export function itemsPreview(items: readonly string[]): { shown: string[]; more: number } {
  return { shown: items.slice(0, MAX_ITEMS), more: Math.max(0, items.length - MAX_ITEMS) };
}

/** A car's phones share one field, comma-separated — the way ทำบิล saves them. */
export function phonesOf(phone: string | null): string[] {
  return [
    ...new Set(
      (phone ?? "")
        .split(",")
        .map((p) => p.trim())
        .filter(Boolean),
    ),
  ];
}

export function joinPhones(phones: readonly string[]): string | null {
  const list = [...new Set(phones.map((p) => p.trim()).filter(Boolean))];
  return list.length > 0 ? list.join(", ") : null;
}

export interface BillLineView {
  lineType: string;
  brandName: string | null;
  unitPriceSatang: number;
  quantity: number;
}

/** The grey line under a bill item: "Suva · ฿195 × 2", or "บริการ · ฿1,200 × 1". */
export function lineSub(l: BillLineView): Phrase {
  const each = `${formatBaht(l.unitPriceSatang)} × ${l.quantity}`;
  if (l.lineType === "service") return { th: `บริการ · ${each}`, en: `Service · ${each}` };
  return same(l.brandName?.trim() ? `${l.brandName.trim()} · ${each}` : each);
}

/** How a bill was paid, in plain words; ทำบิล records cash or PromptPay. */
export function payWord(method: string | null): Phrase | null {
  if (!method) return null;
  if (method === "cash") return { th: "เงินสด", en: "Cash" };
  if (method === "promptpay") return { th: "โอนพร้อมเพย์", en: "PromptPay transfer" };
  return same(method);
}

export interface VisitCard {
  /** The bill's or old visit's id: its card opens that visit's page. */
  key: string;
  at: number;
  /** The bill number; null for a visit from the old paper/Excel history. */
  number: string | null;
  items: string[];
  /** Beside each item, the price an old visit wrote for it; null where it wrote none. */
  values?: (string | null)[];
  /** The bill's money went back: its card says คืนเงินแล้ว. */
  refunded: boolean;
}

interface BillIn {
  id: string;
  saleNumber: string | null;
  createdAt: number;
  saleStatus?: string | null;
  lines: readonly { description: string }[];
}
interface LegacyIn {
  id: string;
  happenedAt: number;
  lines: readonly OldLineView[];
}

const descriptions = (lines: readonly { description: string }[]) =>
  lines.map((l) => l.description.trim()).filter(Boolean);

/** "F11 × 5 ขวด": an old visit's item with how many were used. */
const oldItem = (l: LegacyIn["lines"][number]) =>
  l.quantity
    ? [l.description.trim(), "×", l.quantity, l.unit].filter(Boolean).join(" ")
    : l.description.trim();

/** An old visit's lines, and its own total: the last line, when it is ราคารวม with a price. */
export function oldVisitLines(all: readonly OldLineView[]): {
  items: OldLineView[];
  total: OldLineView | null;
} {
  const lines = all.filter((l) => l.description.trim());
  const last = lines.at(-1);
  // ราคารวม is the line the old files' import wrote for a bill with one price for the whole visit.
  const written = last?.description.trim() === "ราคารวม" && last.priceSatang !== undefined;
  return written ? { items: lines.slice(0, -1), total: last } : { items: lines, total: null };
}

export interface OldVisitRow {
  label: string;
  code?: string;
  value?: string;
  /** The visit's total: the page shows it in its own frame under the lines. */
  total?: boolean;
}

/** An old visit's page: every line, with its product ID and price where the old bill has them. */
export function oldVisitRows(lines: readonly OldLineView[]): OldVisitRow[] {
  const row = (l: OldLineView): OldVisitRow => ({
    label: oldItem(l),
    ...(l.productRef?.trim() ? { code: l.productRef.trim() } : {}),
    ...(l.priceSatang === undefined ? {} : { value: formatBaht(l.priceSatang) }),
  });
  const { items, total } = oldVisitLines(lines);
  return [...items.map(row), ...(total ? [{ ...row(total), total: true }] : [])];
}

/** ประวัติการใช้บริการ: one card per visit — Kira bills and old visits together, newest first. */
export function visitCards(bills: readonly BillIn[], legacy: readonly LegacyIn[]): VisitCard[] {
  return [
    ...bills.map((b) => ({
      key: b.id,
      at: b.createdAt,
      number: b.saleNumber,
      items: descriptions(b.lines),
      refunded: b.saleStatus === "refunded",
    })),
    ...legacy.map((e) => {
      const rows = oldVisitRows(e.lines);
      return {
        key: e.id,
        at: e.happenedAt,
        number: null,
        items: rows.map((l) => l.label),
        values: rows.map((l) => l.value ?? null),
        refunded: false,
      };
    }),
  ].sort((a, b) => b.at - a.at);
}

export interface QuoteCard {
  id: string;
  number: string | null;
  at: number;
  totalSatang: number;
  first: string;
  more: number;
}

/** ใบเสนอราคาที่ยังค้าง: the newest open quotation, as one card. */
export function openQuote(
  quotes: readonly (BillIn & { grandTotalSatang: number })[],
): QuoteCard | null {
  const q = [...quotes].sort((a, b) => b.createdAt - a.createdAt)[0];
  if (!q) return null;
  const items = descriptions(q.lines);
  return {
    id: q.id,
    number: q.saleNumber,
    at: q.createdAt,
    totalSatang: q.grandTotalSatang,
    first: items[0] ?? "",
    more: Math.max(0, items.length - 1),
  };
}

export interface MonthCount {
  month: string;
  count: number;
}

/** The summary card's six bars: each month's name and its height against the tallest. */
export function monthBars(
  months: readonly MonthCount[],
): { key: string; label: Phrase; count: number; share: number }[] {
  const top = Math.max(0, ...months.map((m) => m.count));
  return months.map((m) => {
    const index = Number(m.month.slice(5, 7)) - 1;
    return {
      key: m.month,
      label: { th: MONTHS_TH[index] ?? m.month, en: MONTHS_EN[index] ?? m.month },
      count: m.count,
      share: top > 0 ? m.count / top : 0,
    };
  });
}

export type StatusTone = "waiting" | "success" | "danger" | "muted";

const ORDER_WORDS: Record<string, { word: Phrase; tone: StatusTone }> = {
  going: { word: { th: "กำลังสั่ง", en: "In progress" }, tone: "waiting" },
  done: { word: { th: "สำเร็จ", en: "Done" }, tone: "success" },
  claim: { word: { th: "เคลม", en: "Claim" }, tone: "danger" },
  failed: { word: { th: "ล้มเหลว", en: "Failed" }, tone: "muted" },
};
const STATUS_GROUP: Record<string, keyof typeof ORDER_WORDS> = {
  delivered: "done",
  // A rejected claim leaves the order itself completed.
  claim_rejected: "done",
  claim_pending: "claim",
  claimed: "claim",
  cancelled: "failed",
  expired: "failed",
  delivery_failed: "failed",
};

/** The owner's four short words for every order status (canvas v150). */
export function shortOrderStatus(status: string | null): { word: Phrase; tone: StatusTone } {
  return ORDER_WORDS[STATUS_GROUP[status ?? ""] ?? "going"]!;
}

/** An AirPlus account's name on the list: the name, or why there is none. */
export function accountName(a: { name: string | null; anonymizedAt: number | null }): Phrase {
  if (a.anonymizedAt !== null) return { th: "ลบข้อมูลแล้ว", en: "Data erased" };
  const name = a.name?.trim();
  return name ? same(name) : { th: "(ยังไม่มีชื่อ)", en: "(No name yet)" };
}
