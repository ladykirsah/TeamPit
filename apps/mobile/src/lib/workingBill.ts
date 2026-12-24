import type { CarFill } from "./carFill";
import { emptyBill, type BillState } from "./posBill";
import { PREF } from "./prefNames";

/**
 * The bill being made, kept on this phone as it is typed, so tapping "มีเวอร์ชันใหม่", a reload or a
 * closed app does not lose it. One per staff member; it goes when the bill is issued, on a new bill,
 * and when they sign out.
 */
export interface WorkingBill {
  bill: BillState;
  draftId: string | null;
  quoteNumber: string | null;
  print: { style: "receipt" | "invoice"; lang: "th" | "en"; date: number | null };
  /** A try whose answer never came: issuing again under the same id is never a second sale. */
  attempt: IssueAttempt | null;
  /** The boxes the plate filled in, so the next car still clears them after a reload. */
  fill: CarFill | null;
}

/** One bill being issued: its id stays across taps; its number is dropped after a clash. */
export interface IssueAttempt {
  uuid: string;
  number: string | null;
}

/** The phone's safe storage takes only letters, digits and . - _ in a name. */
export const workingBillKey = (staffId: string): string =>
  `${PREF.posWorking}_${staffId.replace(/[^\w.-]/g, "_")}`;

/** Whether there is anything on it worth keeping. */
export function worthKeeping(b: BillState): boolean {
  const typed = [b.plate, b.province, b.customerName, b.car, b.mileage, b.mechanicName, b.note];
  return b.lines.length > 0 || [...typed, ...b.phones].some((s) => s.trim() !== "");
}

/** What to save; null (= remove it) for an empty bill. */
export const saveWorkingBill = (w: WorkingBill): string | null =>
  worthKeeping(w.bill) ? JSON.stringify(w) : null;

const isText = (x: unknown): x is string => typeof x === "string";

/** The saved bill, or null when there is none or it cannot be read. */
export function readWorkingBill(raw: string | null): WorkingBill | null {
  if (!raw) return null;
  try {
    const w = JSON.parse(raw) as Partial<WorkingBill> | null;
    const b = w?.bill;
    if (!w || !b || !Array.isArray(b.lines) || !Array.isArray(b.phones)) return null;
    // A box this version has and the one that saved it did not starts empty.
    const bill: BillState = { ...emptyBill(), ...b };
    const lines = bill.lines.every(
      (l) => isText(l?.key) && isText(l.name) && l.quantity >= 1 && Number.isFinite(l.priceSatang),
    );
    if (!lines || !isText(bill.plate) || !isText(bill.discount?.value)) return null;
    const a = w.attempt;
    return {
      bill,
      draftId: w.draftId ?? null,
      quoteNumber: w.quoteNumber ?? null,
      print: { style: "receipt", lang: "th", date: null, ...w.print },
      attempt: a && isText(a.uuid) ? { uuid: a.uuid, number: a.number ?? null } : null,
      fill: isText(w.fill?.plate) && w.fill.boxes ? w.fill : null,
    };
  } catch {
    return null;
  }
}
