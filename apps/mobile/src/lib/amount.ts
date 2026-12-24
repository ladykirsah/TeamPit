/**
 * One way to read a number a person typed, for every price, discount and mileage box: Thai digits
 * (๑๒๐), spaces (1 500), commas and ฿ all read as the number meant. Anything else is a mistake the
 * page shows, never a guess.
 */

/** "๑๒" → "12": Thai digits as 0-9, the rest as typed. */
export const plainDigits = (text: string): string =>
  text.replace(/[๐-๙]/g, (d) => String(d.charCodeAt(0) - "๐".charCodeAt(0)));

/** "๑,๕๐๐ ฿" → "1500": Thai digits as 0-9, without spaces, commas or ฿. */
export const plainNumber = (text: string): string => plainDigits(text).replace(/[\s,฿]/g, "");

/** A typed number of 0 or more. Empty is null; anything that is not a number is NaN. */
export function typedNumber(text: string): number | null {
  const raw = plainNumber(text);
  if (!raw) return null;
  return /^(\d+\.?\d*|\.\d+)$/.test(raw) ? Number(raw) : Number.NaN;
}

/** Typed baht → satang. Null when the box is empty or holds something that is not a price. */
export function typedSatang(text: string): number | null {
  const baht = typedNumber(text);
  return baht === null || Number.isNaN(baht) ? null : Math.round(baht * 100);
}
