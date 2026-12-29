import qrcode from "qrcode-generator";
import { MAX_CAR_LINES, type LabelText } from "./barcodeLabel";

/**
 * The label for a label printer, 60 mm wide, from the owner's own drawing (29 Dec 2026). Two
 * versions: "full" (60 × 40 mm) and "plain", the same label from the line under the bars down, so
 * without code and barcode (60 × 22 mm). Every number is in mm, measured from their file; the gaps
 * are part of the design, so left-over space stays space. No screen code here.
 */
export const ROLL = {
  width: 60,
  /** What "plain" leaves off the top of the full label. */
  plainTop: 18,
  code: { size: 4, base: 5.8, room: 54 },
  bars: { top: 8.5, height: 7.125 },
  /** Lines are one dot of a 203 dpi printer, on its 0.125 mm grid. */
  line: 0.125,
  lineLeft: 2,
  lineRight: 58,
  lineY: 18.125,
  splitX: 20.25,
  splitEnd: 38.5,
  shelfY: 26.25,
  kind: { x: 2.3, base: 21.53, size: 2.24, room: 17.4 },
  brand: { x: 2.3, base: 24.65, size: 2.26, room: 17.4 },
  qr: { x: 2.4, y: 28.1, side: 9.9 },
  /** The logo and the shop's name, both turned upright, as tall as the QR. */
  mark: { x: 13.7, y: 27.9, width: 5.6, height: 10.4 },
  model: { x: 23.6, size: 2.6, room: 23 },
  years: { right: 56.7, size: 1.98 },
  /** The car rows' middle (between the first and last baselines) and the step from row to row. */
  rowMiddle: 29.27,
  rowStep: 3.48,
} as const;

/** Den Air's website, which the label's QR opens. */
const SITE = "https://denair.formulal.cc";

/** One dot of a 203 dpi label printer. Bars must be whole dots, or some print wider than others. */
const DOT_MM = 0.125;
/** Clear paper a scanner needs each side of the bars, counted in thin bars. */
const QUIET_BARS = 10;

/** How wide the thinnest bar is: three dots when the code is short, else two (the owner's drawing). */
export function barMm(modules: number): number {
  for (const dots of [3, 2]) {
    const mm = dots * DOT_MM;
    if ((modules + 2 * QUIET_BARS) * mm <= ROLL.width) return mm;
  }
  return ROLL.width / (modules + 2 * QUIET_BARS);
}

/** Where the bars start: centred, on the nearest printer dot. */
export function barLeftMm(modules: number): number {
  const spare = ROLL.width - modules * barMm(modules);
  return Math.round(spare / 2 / DOT_MM) * DOT_MM;
}

/** Thai marks that sit above or below a letter and take no width of their own. */
const THAI_MARK = /[\u0E31\u0E34-\u0E3A\u0E47-\u0E4E]/;

/** About how wide a letter is, in font sizes: generous, so a guess never runs into the next column. */
function letterEm(ch: string): number {
  if (THAI_MARK.test(ch)) return 0;
  if (ch === " ") return 0.3;
  return /[A-Z0-9]/.test(ch) ? 0.68 : 0.58;
}

/** The font size that keeps `text` on one line in `room` mm: the size drawn, or smaller. */
export function fitMm(text: string, size: number, room: number): number {
  const ems = [...text].reduce((sum, ch) => sum + letterEm(ch), 0);
  return ems * size > room ? room / ems : size;
}

/** Each row's baseline: the block stays in the middle of its box, one car or five. */
export function rowBaselines(rows: number): number[] {
  return Array.from(
    { length: rows },
    (_, i) => ROLL.rowMiddle + (i - (rows - 1) / 2) * ROLL.rowStep,
  );
}

/** The rows on the right: a size first when the product has one, then its cars, five at most. */
export function rollRows(text: LabelText): { model: string; years: string }[] {
  const size = text.size ? [{ model: `ขนาด ${text.size}`, years: "" }] : [];
  return [...size, ...text.cars].slice(0, MAX_CAR_LINES);
}

export function siteQr(): boolean[][] {
  const qr = qrcode(0, "M");
  qr.addData(SITE);
  qr.make();
  const n = qr.getModuleCount();
  return Array.from({ length: n }, (_, r) => Array.from({ length: n }, (_, c) => qr.isDark(r, c)));
}
