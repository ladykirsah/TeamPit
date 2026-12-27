import type { Phrase } from "@l-shopee/shared/lang";
import { NO_FILTERS, visibleRows, type ProductFilters, type ProductRow } from "./productList";
import { daysWord, monthLabel, type PaymentMonth } from "./staffPage";

/**
 * หน้าหลัก for a ช่าง (owner, 27 Dec 2026): their days off and pay, then a quick product search by
 * รหัสสินค้า, or ระบบ first and then ชื่ออะไหล่ or รถ. Words and rules only.
 */

/** "1½ วัน" this month, or ไม่มี. A late start (0 halves) is on the list but takes no day. */
export function daysOffLine(days: readonly { halves: number }[]): Phrase {
  const halves = days.reduce((sum, d) => sum + d.halves, 0);
  return halves === 0 ? { th: "ไม่มี", en: "None" } : daysWord(halves);
}

const MONTHS_SHOWN = 2;

/** This month and the last one (paid on the 5th); none for someone not paid by the day. */
export const homePayMonths = (months: readonly PaymentMonth[]): PaymentMonth[] =>
  months.filter((m) => m.dayRateSatang > 0).slice(0, MONTHS_SHOWN);

/** "เงินเดือน ธ.ค.": no year, since only this month and the last one show. */
export function payLabel(period: string): Phrase {
  const month = monthLabel(period);
  const bare = (text: string) => text.replace(/ \d+$/, "");
  return { th: `เงินเดือน ${bare(month.th)}`, en: `${bare(month.en)} pay` };
}

export interface QuickFind {
  q: string;
  filters: ProductFilters;
}

export const EMPTY_FIND: QuickFind = { q: "", filters: NO_FILTERS };

/** ชื่ออะไหล่ and รถ belong to the system: another system, or none, clears them. */
export const withSystem = (f: ProductFilters, usage: string | null): ProductFilters =>
  usage === f.usage ? f : { ...NO_FILTERS, usage };

/** The rows of the chosen system (all of them before one is picked): what ชื่ออะไหล่ and รถ count and offer. */
export const inSystem = (rows: readonly ProductRow[], usage: string | null): ProductRow[] =>
  usage == null ? [...rows] : rows.filter((r) => r.usageName === usage);

/** "Toyota Vios", the car as the form shows it. */
export const carPicked = (car: ProductFilters["car"]): string | null =>
  car && [car.carBrand, car.carModel].filter(Boolean).join(" ");

/** Null until one of the boxes is filled: the page doesn't open on the whole list. */
export function quickResults(rows: readonly ProductRow[], find: QuickFind): ProductRow[] | null {
  const { usage, type, car } = find.filters;
  if (!find.q.trim() && usage == null && type == null && car == null) return null;
  const found = visibleRows(rows, { tab: "all", q: find.q, filters: find.filters, sort: "name" });
  const code = find.q.trim().toLowerCase();
  if (!code) return found;
  // รหัสสินค้า is the main way in: products whose code matches come before those whose name does.
  const byCode = (r: ProductRow) =>
    [r.productRef, r.code].some((c) => (c ?? "").toLowerCase().includes(code));
  return [...found.filter(byCode), ...found.filter((r) => !byCode(r))];
}

export const foundLine = (n: number): Phrase => ({ th: `พบ ${n} รายการ`, en: `${n} found` });
