import type { BillShop } from "./billShop";
import {
  JOB_STATUSES,
  isClosedJob,
  plateMatches,
  splitFullPlate,
  type JobStatus,
  type Warranty,
} from "@l-shopee/core";
import type { Phrase } from "@l-shopee/shared/lang";
import { plainDigits, typedNumber, typedSatang } from "./amount";
import type { DocView } from "@/ui/pos/BillDoc";
import { joinDayTime } from "./bannerPage";
import { reprintBill } from "./billReprint";
import { yearsWords } from "./carFitmentPage";
import { joinPhones } from "./customerPage";
import type { CarDetail } from "./customersApi";
import { clockTime, dayTitle, shortDate, startOfDay } from "./orderList";
import { partLine, type ProductRow } from "./posApi";
import { billPaperText, parseMileage } from "./posBill";
import {
  JobRefusal,
  type Job,
  type JobCounts,
  type JobLine,
  type JobSummary,
  type JobTab,
  type LineChange,
  type NewLine,
  type OpenJob,
} from "./repairApi";
import { rowSizeCode } from "./sizeLine";

/**
 * งานซ่อม (owner, 27 Dec 2026: "yes we need this"): the words and rules of the board, เปิดงาน and
 * the job page. The server keeps the job itself; no screen code here.
 */

// ── The steps ────────────────────────────────────────────────────────────────

export const STATUS_LABEL: Record<JobStatus, Phrase> = {
  in: { th: "เข้าใหม่", en: "New" },
  check: { th: "ตรวจเช็ค", en: "Checking" },
  estimate: { th: "ประเมินราคา", en: "Price sent" },
  agreed: { th: "ลูกค้าตกลงราคา", en: "Price agreed" },
  waiting_parts: { th: "รออะไหล่", en: "Waiting for parts" },
  working: { th: "กำลังซ่อม", en: "Repairing" },
  ready: { th: "พร้อมรับรถ", en: "Ready to collect" },
  paid: { th: "ชำระเงินแล้ว", en: "Paid" },
  cancelled: { th: "ยกเลิก", en: "Cancelled" },
};

/** The one orange button of each step: the move it makes, or the bill. */
export interface MainAction {
  label: Phrase;
  does: { to: JobStatus } | "bill";
}

/** The price is agreed in person, so one press starts the work (owner, 27 Dec 2026). */
const START: MainAction = {
  label: { th: "ตกลงซ่อม", en: "Agree to repair" },
  does: { to: "working" },
};
const SEE_BILL: MainAction = { label: { th: "ดูบิล", en: "See the bill" }, does: "bill" };

const MAIN: Partial<Record<JobStatus, MainAction>> = {
  in: { label: { th: "เริ่มตรวจเช็ค", en: "Start checking" }, does: { to: "check" } },
  check: START,
  estimate: START,
  agreed: START,
  waiting_parts: { label: { th: "อะไหล่ครบแล้ว", en: "Parts are here" }, does: { to: "working" } },
  working: { label: { th: "ซ่อมเสร็จ", en: "Repair done" }, does: { to: "ready" } },
  ready: SEE_BILL,
  paid: SEE_BILL,
};

export const mainAction = (status: JobStatus): MainAction | null => MAIN[status] ?? null;

/** The strip under the plate: short words, รออะไหล่ and กำลังซ่อม being one place on it. */
export const PATH: readonly Phrase[] = [
  { th: "เข้าใหม่", en: "New" },
  { th: "ตรวจเช็ค", en: "Check" },
  { th: "ซ่อม", en: "Repair" },
  { th: "รับรถ", en: "Ready" },
];

/** One status per place on the strip, so ย้อนกลับ can name the step. */
const STEPS: readonly JobStatus[] = ["in", "check", "working", "ready"];

/** Statuses shown at another's place: the work is one step, and two steps are no longer used. */
const SHOWN_AT: Partial<Record<JobStatus, JobStatus>> = {
  waiting_parts: "working",
  estimate: "check",
  agreed: "check",
};

/** Where a job stands on the strip; a closed one is off it. */
export function pathStep(status: JobStatus): number | null {
  if (isClosedJob(status)) return null;
  return STEPS.indexOf(SHOWN_AT[status] ?? status);
}

/** The steps ย้อนกลับ can go to, nearest first. */
export const backSteps = (status: JobStatus): JobStatus[] =>
  STEPS.slice(0, pathStep(status) ?? 0).reverse();

export type JobTone = "primary" | "waiting" | "toShip" | "success" | "textFaint";

const TONES: Partial<Record<JobStatus, JobTone>> = {
  waiting_parts: "waiting",
  working: "toShip",
  ready: "success",
  paid: "success",
  cancelled: "textFaint",
};

/** The status dot's theme colour. */
export const jobTone = (status: JobStatus): JobTone => TONES[status] ?? "primary";

const withTail = (p: Phrase, th: string, en: string): Phrase => ({
  th: `${p.th} ${th}`,
  en: `${p.en} ${en}`,
});

/** "ถึง 28 ธ.ค. 14:00": when a waiting part should arrive. */
export function untilText(at: number): Phrase {
  const day = shortDate(at);
  return { th: `ถึง ${day.th} ${clockTime(at)}`, en: `until ${day.en} ${clockTime(at)}` };
}

/** The words beside the dot: รออะไหล่ says until when, a closed job says the day. */
export function statusText(
  status: JobStatus,
  at: { waitUntil?: number | null; closedAt?: number | null },
): Phrase {
  const label = STATUS_LABEL[status];
  if (status === "waiting_parts" && at.waitUntil != null) {
    const until = untilText(at.waitUntil);
    return withTail(label, until.th, until.en);
  }
  if (isClosedJob(status) && at.closedAt != null) {
    const day = shortDate(at.closedAt);
    return withTail(label, day.th, day.en);
  }
  return label;
}

/** What may still change: the lines until the bill is issued, the rest until the job is closed. */
export function jobsUi(status: JobStatus): { lines: boolean; people: boolean; open: boolean } {
  const open = !isClosedJob(status);
  return { lines: open && status !== "ready", people: open, open };
}

// ── The board ────────────────────────────────────────────────────────────────

export const JOB_TABS: readonly { key: JobTab; label: Phrase }[] = [
  { key: "open", label: { th: "ยังไม่เสร็จ", en: "Not finished" } },
  // The two unused steps have no tab; a job left there still shows under ยังไม่เสร็จ.
  ...JOB_STATUSES.filter((s) => s !== "estimate" && s !== "agreed").map((key) => ({
    key,
    label: STATUS_LABEL[key],
  })),
];

export function tabCounts(counts: JobCounts): Record<JobTab, number> {
  const each = Object.fromEntries(JOB_STATUSES.map((s) => [s, counts[s] ?? 0])) as Record<
    JobStatus,
    number
  >;
  const open = JOB_STATUSES.filter((s) => !isClosedJob(s)).reduce((n, s) => n + each[s], 0);
  return { open, ...each };
}

/** The day each car came in, in the order the jobs already come. */
export function jobSections(
  jobs: readonly JobSummary[],
  now: number,
): { title: Phrase; rows: JobSummary[] }[] {
  const days = new Map<number, JobSummary[]>();
  for (const j of jobs) {
    const day = startOfDay(j.createdAt);
    days.set(day, [...(days.get(day) ?? []), j]);
  }
  return [...days].map(([day, rows]) => ({ title: dayTitle(day, now), rows }));
}

const squash = (text: string) => plainDigits(text).replace(/\s/g, "").toLowerCase();

/** By letters, numbers or province, in any mix, or by job number; spaces and Thai digits don't matter. */
export function searchJobs(jobs: readonly JobSummary[], typed: string): JobSummary[] {
  const q = squash(typed);
  if (!q) return [];
  return jobs.filter(
    (j) =>
      plateMatches({ plate: j.licensePlate, province: j.plateProvince }, plainDigits(typed)) ||
      squash(j.jobNumber).includes(q),
  );
}

// ── เปิดงาน ──────────────────────────────────────────────────────────────────

export interface OpenForm {
  plate: string;
  province: string;
  car: string;
  mileage: string;
  problem: string;
  phone: string;
  mechanics: string[];
  /** What the shop's records filled in for this plate. */
  filled: { province: string; car: string; phone: string };
}

const NOTHING_FILLED = { province: "", car: "", phone: "" };

export const emptyOpenForm = (mechanics: string[]): OpenForm => ({
  plate: "",
  province: "",
  car: "",
  mileage: "",
  problem: "",
  phone: "",
  mechanics,
  filled: NOTHING_FILLED,
});

const NOT_A_NUMBER: Phrase = { th: "ใส่เป็นตัวเลข", en: "Type a number" };
const ONE_OR_MORE: Phrase = { th: "ใส่จำนวน 1 ขึ้นไป", en: "1 or more" };
const NO_PRICE: Phrase = { th: "ใส่ราคา", en: "Enter a price" };

export function openProblems(
  f: OpenForm,
): Partial<Record<"plate" | "province" | "mileage", Phrase>> {
  return {
    ...(f.plate.trim() ? {} : { plate: { th: "ใส่ทะเบียนรถ", en: "Enter the plate" } }),
    ...(f.province.trim() ? {} : { province: { th: "ใส่จังหวัด", en: "Enter the province" } }),
    ...(f.mileage.trim() && parseMileage(f.mileage) === null ? { mileage: NOT_A_NUMBER } : {}),
  };
}

export const openBody = (f: OpenForm): OpenJob => ({
  licensePlate: f.plate.trim(),
  plateProvince: f.province.trim(),
  vehicle: f.car.trim() || null,
  mileageKm: parseMileage(f.mileage),
  problem: f.problem.trim() || null,
  phone: f.phone.trim() || null,
  mechanicIds: f.mechanics,
});

/** The shop knows this plate: fill what is still empty, unless the plate was changed meanwhile. */
export function carFound(
  f: OpenForm,
  plate: string,
  found: { province: string; car: string | null; phones: readonly string[] },
): OpenForm {
  if (f.plate !== plate) return f;
  const filled = {
    province: found.province,
    car: found.car ?? "",
    phone: found.phones.join(", "),
  };
  return {
    ...f,
    province: f.province || filled.province,
    car: f.car || filled.car,
    phone: f.phone || filled.phone,
    filled,
  };
}

/** Another plate: what the last car filled in goes with it; what was typed stays. */
export function withPlate(f: OpenForm, plate: string): OpenForm {
  const kept = (box: keyof OpenForm["filled"]) => (f[box] === f.filled[box] ? "" : f[box]);
  return {
    ...f,
    plate,
    province: kept("province"),
    car: kept("car"),
    phone: kept("phone"),
    filled: NOTHING_FILLED,
  };
}

/** The whole plate typed in ทะเบียน goes to its two boxes; anything else stays as typed. */
export function withFullPlate(f: OpenForm): OpenForm {
  const full = splitFullPlate(f.plate);
  return full ? { ...f, ...full } : f;
}

// ── รายการ ───────────────────────────────────────────────────────────────────

/** The longest name the server keeps on a line. */
const MAX_NAME = 200;

/** A product onto the job, named as its bill will print it. */
export function partToAdd(p: ProductRow): NewLine {
  const name = billPaperText(partLine(p, "customer", ""), "customer");
  return {
    lineType: "part",
    productVariantId: p.variantId,
    description: Array.from(name).slice(0, MAX_NAME).join(""),
    quantity: 1,
    unitPriceSatang: p.offlinePriceSatang,
  };
}

const joined = (...parts: (string | null | undefined)[]) =>
  parts
    .map((p) => p?.trim())
    .filter(Boolean)
    .join(" ");

/**
 * A part on the pick list: "ตู้แอร์ DENSO · Toyota Vigo 2005–2014" (owner's pattern, 27 Dec 2026).
 * A part that fits several cars names the job's own when it is one of them, else the first.
 */
export function partName(p: ProductRow, jobCar: string | null): Phrase {
  const what = joined(p.typeNameTh?.trim() || p.typeName, p.brandName) || p.name;
  const car = jobCar?.trim().toLowerCase() ?? "";
  const fits = p.fitments ?? [];
  const own = fits.find((f) => {
    const name = joined(f.carBrand, f.carModel).toLowerCase();
    return f.carModel && (car === name || car.startsWith(`${name} `));
  });
  const fit = own ?? fits[0];
  if (!fit) return { th: what, en: what };
  const years = yearsWords(fit.yearFrom ?? null, fit.yearTo ?? null);
  const line = (y: string) =>
    [what, joined(fit.carBrand, fit.carModel, y)].filter(Boolean).join(" · ");
  return { th: line(years.th), en: line(years.en) };
}

const priceProblem = (typed: string): Phrase => (typed.trim() ? NOT_A_NUMBER : NO_PRICE);

/** A part or service typed by hand. */
export function typedLine(
  lineType: "part" | "service",
  name: string,
  price: string,
): { line: NewLine } | { problem: { name?: Phrase; price?: Phrase } } {
  const description = name.trim();
  const unitPriceSatang = typedSatang(price);
  if (!description) return { problem: { name: { th: "ใส่ชื่อ", en: "Enter a name" } } };
  if (unitPriceSatang === null) return { problem: { price: priceProblem(price) } };
  return { line: { lineType, productVariantId: null, description, quantity: 1, unitPriceSatang } };
}

export interface LineBoxes {
  price: string;
  quantity: string;
  discount: string;
}

export const lineBoxes = (l: JobLine): LineBoxes => ({
  price: String(l.unitPriceSatang / 100),
  quantity: String(l.quantity),
  discount: l.discountSatang ? String(l.discountSatang / 100) : "",
});

/** แก้รายการ: only what changed, or what is wrong under each box. */
export function lineChange(
  l: JobLine,
  boxes: LineBoxes,
): { change: LineChange } | { problem: Partial<Record<keyof LineBoxes, Phrase>> } {
  const price = typedSatang(boxes.price);
  const quantity = typedNumber(boxes.quantity);
  const discount = boxes.discount.trim() ? typedSatang(boxes.discount) : 0;
  const quantityOk = quantity !== null && Number.isInteger(quantity) && quantity >= 1;
  if (price === null || !quantityOk || discount === null) {
    return {
      problem: {
        ...(price === null ? { price: priceProblem(boxes.price) } : {}),
        ...(quantityOk ? {} : { quantity: ONE_OR_MORE }),
        ...(discount === null ? { discount: NOT_A_NUMBER } : {}),
      },
    };
  }
  if (discount > price * quantity) {
    return { problem: { discount: { th: "ส่วนลดมากกว่าราคา", en: "More than the price" } } };
  }
  return {
    change: {
      ...(price === l.unitPriceSatang ? {} : { unitPriceSatang: price }),
      ...(quantity === l.quantity ? {} : { quantity }),
      ...(discount === l.discountSatang ? {} : { discountSatang: discount }),
    },
  };
}

/** The lines still on the job, in the order they were added. */
export const liveLines = (lines: readonly JobLine[]): JobLine[] =>
  lines.filter((l) => l.state !== "removed");

/** The parts the job waits for. */
export const waitingLines = (lines: readonly JobLine[]): JobLine[] =>
  lines.filter((l) => l.state === "waiting");

export const lineTotal = (l: JobLine): number => l.unitPriceSatang * l.quantity - l.discountSatang;

/** When a waiting part arrives: a day and a time together, or neither. */
export function arrivalAt(
  day: number | null,
  minutes: number | null,
): { at: number | null } | { problem: Phrase } {
  if (day === null && minutes === null) return { at: null };
  if (day === null) return { problem: { th: "ใส่วันที่", en: "Enter the date" } };
  if (minutes === null) return { problem: { th: "ใส่เวลา", en: "Enter the time" } };
  return { at: joinDayTime(day, minutes) };
}

/** A line keeps only its product's id; the photo, code and stock come from the product list. */
export function linePhotoAndCode(
  l: JobLine,
  products: readonly ProductRow[],
): { imageKey: string | null; code: string | null; onHand: number | null } {
  const p = l.productVariantId && products.find((x) => x.variantId === l.productVariantId);
  if (!p) return { imageKey: null, code: null, onHand: null };
  return { imageKey: p.imageKey, code: rowSizeCode(p).code, onHand: p.onHand };
}

/**
 * Parts for a job: every word typed must be in the name, type, code or brand. Sold-out parts show
 * too (unlike ทำบิล), after the ones in stock, but can't be picked.
 */
export function searchAllParts(list: readonly ProductRow[], typed: string): ProductRow[] {
  const words = typed.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const hits = list.filter((p) => {
    if (!p.variantId) return false;
    const text = [p.name, p.typeNameTh, p.productRef, p.brandName, p.optionValue, p.code]
      .join(" ")
      .toLowerCase();
    return words.every((w) => text.includes(w));
  });
  return [...hits.filter((p) => p.onHand > 0), ...hits.filter((p) => p.onHand <= 0)];
}

// ── ดูประวัติ ────────────────────────────────────────────────────────────────

/** Has this car been here before? A bill or an old visit counts; this job's own bill does not. */
export const hasRecord = (car: CarDetail, ownSaleId: string | null): boolean =>
  car.legacy.length > 0 || car.history.some((s) => s.id !== ownSaleId);

// ── รับประกัน ────────────────────────────────────────────────────────────────

const UNIT: Record<Warranty["unit"], Phrase> = {
  month: { th: "เดือน", en: "months" },
  day: { th: "วัน", en: "days" },
};
const MAX_PERIOD: Record<Warranty["unit"], number> = { month: 120, day: 3650 };

export const warrantyText = (w: Pick<Warranty, "count" | "unit">): Phrase => ({
  th: `${w.count} ${UNIT[w.unit].th}`,
  en: `${w.count} ${UNIT[w.unit].en}`,
});

export function warrantyInput(f: {
  count: string;
  unit: Warranty["unit"];
  note: string;
  onBill: boolean;
}): { warranty: Warranty } | { problem: Phrase } {
  const count = typedNumber(f.count);
  if (count === null || !Number.isInteger(count) || count < 1) return { problem: ONE_OR_MORE };
  const max = MAX_PERIOD[f.unit];
  if (count > max) {
    const most = warrantyText({ count: max, unit: f.unit });
    return { problem: { th: `ไม่เกิน ${most.th}`, en: `${most.en} at most` } };
  }
  return { warranty: { count, unit: f.unit, note: f.note.trim() || null, onBill: f.onBill } };
}

// ── The bill ─────────────────────────────────────────────────────────────────

/** The job's bill on the shop's own paper: an invoice until it is paid, then the cash bill. */
export function jobBill(
  job: Job,
  customerName: string | null,
  phones: readonly string[],
  paper: { shop: BillShop; lang: "th" | "en" },
): DocView {
  const lines = liveLines(job.lines);
  const w = job.warranty?.onBill ? job.warranty : null;
  const period = w && warrantyText(w)[paper.lang];
  const warranty = period && `${paper.lang === "th" ? "รับประกัน" : "Warranty"} ${period}`;
  const doc = reprintBill(
    {
      id: job.id,
      saleNumber: job.jobNumber,
      stage: "bill",
      createdAt: job.closedAt ?? job.billIssuedAt ?? job.updatedAt,
      subtotalSatang: 0,
      discountTotalSatang: lines.reduce((sum, l) => sum + l.discountSatang, 0),
      taxTotalSatang: 0,
      grandTotalSatang: job.totalSatang,
      notes: [warranty, w?.note].filter(Boolean).join(" · "),
      vehicle: job.vehicle,
      mileageKm: job.mileageKm,
      buyerName: null,
      paymentMethod: job.paymentMethod,
      lines: lines.map((l) => ({ ...l, productRef: null, brandName: null })),
    },
    {
      licensePlate: job.licensePlate,
      plateProvince: job.plateProvince,
      customerName,
      phone: joinPhones(phones),
      carModel: null,
      notes: null,
    },
    paper,
  );
  if (job.status !== "paid") return { ...doc, print: { ...doc.print, style: "invoice" } };
  // ผู้รับเงิน on a cash bill: whoever marked it paid (owner, 30 Dec 2026).
  const taker = job.events?.findLast((e) => e.kind === "paid")?.userName;
  return { ...doc, receivedBy: (job.paymentMethod === "cash" && taker?.trim()) || "" };
}

// ── What a refusal says ──────────────────────────────────────────────────────

const TRY_AGAIN: Phrase = { th: "ลองอีกครั้ง", en: "Try again" };
const CLOSED: Phrase = { th: "งานนี้ปิดแล้ว", en: "This job is closed" };
const CHANGED: Phrase = {
  th: "งานนี้เพิ่งถูกแก้จากที่อื่น",
  en: "This job was just changed elsewhere",
};

const SAID: Record<string, Phrase> = {
  closed: CLOSED,
  same: CHANGED,
  skip: CHANGED,
  not_waiting: CHANGED,
  not_ready: CHANGED,
  line_closed: CHANGED,
  line_not_found: CHANGED,
  already_linked: CHANGED,
  expected_only_waiting: CHANGED,
  bill_issued: { th: "ออกบิลแล้ว ย้อนกลับก่อนแก้", en: "The bill is out; go back a step first" },
  nothing_on_bill: { th: "เพิ่มสินค้าหรือบริการก่อน", en: "Add a part or service first" },
  lines_not_taken: { th: "ยังมีอะไหล่ที่รออยู่", en: "Some parts are still waiting" },
  quantity_locked: { th: "แก้จำนวนไม่ได้ ลบแล้วเพิ่มใหม่", en: "Remove it, then add it again" },
  no_such_product: { th: "สินค้านี้ถูกลบไปแล้ว", en: "This product was deleted" },
  no_such_staff: { th: "ช่างคนนี้ไม่อยู่ในระบบแล้ว", en: "This person is no longer here" },
  too_many_mechanics: { th: "ใส่ช่างได้ไม่เกิน 10 คน", en: "10 people at most" },
  text_too_long: { th: "ข้อความยาวเกินไป", en: "The text is too long" },
  warranty_note_too_long: { th: "ข้อความยาวเกินไป", en: "The text is too long" },
  reason_required: { th: "ใส่เหตุผล", en: "Enter the reason" },
  photo_type: { th: "ใช้รูปแบบนี้ไม่ได้", en: "This picture type can't be used" },
  photo_too_big: { th: "รูปใหญ่เกินไป", en: "The picture is too big" },
  too_many_photos: { th: "ใส่รูปได้ไม่เกิน 40 รูป", en: "40 pictures at most" },
  super_admin_only: { th: "เจ้าของร้านเท่านั้นที่ทำได้", en: "Only the owner can do this" },
  not_found: { th: "ไม่พบงานนี้", en: "This job was not found" },
};

/** Why something on a job did not happen, in plain words; never the server's own code. */
export function jobTrouble(e: unknown): Phrase {
  if (e instanceof TypeError) return { th: "ไม่มีเน็ต ลองอีกครั้ง", en: "No internet · try again" };
  if (!(e instanceof JobRefusal)) return TRY_AGAIN;
  if (e.parts.length === 0) return SAID[e.code] ?? TRY_AGAIN;
  const names = (reason: string) =>
    e.parts
      .filter((p) => p.reason === reason)
      .map((p) => p.description)
      .join(", ");
  const unlinked = names("not_linked");
  const out = names("not_in_stock");
  const both = (a: string, b: string) => [a, b].filter(Boolean).join(" · ");
  return {
    th: both(unlinked && `เลือกสินค้าในระบบก่อน: ${unlinked}`, out && `ยังไม่มีในสต็อก: ${out}`),
    en: both(unlinked && `Pick the product first: ${unlinked}`, out && `Not in stock: ${out}`),
  };
}
