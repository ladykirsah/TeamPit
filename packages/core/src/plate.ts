import { PROVINCES } from "./provinces";

export { PROVINCES };

/**
 * A car's plate, saved one way (bug hunt 15 Nov 2026, plan 8.5): "กข1234", "กข  1234" and
 * "กข-1234" were three different cars, so one car's bills and history split.
 *
 * - A car plate: an optional number, Thai letters, one space, numbers ("1กก 1234", "กข 1234").
 * - A truck or bus plate: two digits, a dash, four digits ("70-1234").
 * - Anything else is kept as typed, with its spaces tidied.
 */

const CAR = /^(\d{0,2})\s*([ก-ฮ]{1,3})[\s-]*(\d{1,4})$/;
const TRUCK = /^(\d{2})[\s-]*(\d{4})$/;

export function canonicalPlate(raw: string): string {
  const tidy = raw.trim().replace(/\s+/g, " ");
  const car = CAR.exec(tidy);
  if (car) return `${car[1]}${car[2]} ${car[3]}`;
  const truck = TRUCK.exec(tidy);
  if (truck) return `${truck[1]}-${truck[2]}`;
  return tidy;
}

/** The plate with every space and dash removed, for matching however it was typed. */
export function plateKey(raw: string): string {
  return raw.replace(/[\s-]+/g, "");
}

/**
 * Short names people type for a province, mapped to the official one. Bangkok has the most; the
 * rest are the two everyone uses instead of the official name.
 */
const PROVINCE_ALIASES: Record<string, string> = {
  กทม: "กรุงเทพมหานคร",
  "กทม.": "กรุงเทพมหานคร",
  กรุงเทพ: "กรุงเทพมหานคร",
  กรุงเทพฯ: "กรุงเทพมหานคร",
  "กรุงเทพ มหานคร": "กรุงเทพมหานคร",
  bangkok: "กรุงเทพมหานคร",
  bkk: "กรุงเทพมหานคร",
  อยุธยา: "พระนครศรีอยุธยา",
  โคราช: "นครราชสีมา",
};

const OFFICIAL = new Set(PROVINCES);

/**
 * The province on a plate, saved one way (plan 13.11): its official name when it is one of the 77
 * or a known short name ("กทม" → "กรุงเทพมหานคร"), with any "จ." / "จังหวัด" in front dropped.
 * Anything else is kept as typed, spaces tidied — the pick list on ทำบิล comes with Stage 12.
 */
export function canonicalProvince(raw: string): string {
  const tidy = raw
    .trim()
    .replace(/\s+/g, " ")
    .replace(/^(จังหวัด|จ\.)\s*/, "");
  if (OFFICIAL.has(tidy)) return tidy;
  return PROVINCE_ALIASES[tidy.toLowerCase()] ?? tidy;
}

/** Cut after the last number: "1กก 1234 กรุงเทพ" is "1กก 1234" and "กรุงเทพ". */
function cutAfterNumbers(typed: string): { plate: string; words: string } {
  let end = typed.length;
  while (end > 0 && !/\d/.test(typed[end - 1]!)) end--;
  return { plate: typed.slice(0, end), words: typed.slice(end).replace(/^[\s-]+/, "") };
}

/** Where the text before its closing numbers ends; -1 when it is all numbers. */
function lastLetter(text: string): number {
  let at = text.length - 1;
  while (at >= 0 && /\d/.test(text[at]!)) at--;
  return at;
}

/** One piece of a plate search: where it may be found. The car must match every piece. */
export interface PlatePiece {
  /** In the letters, with their number in front ("1กก"). */
  letters?: string;
  /** In the numbers after the letters; a truck's plate is all numbers. */
  numbers?: string;
  /** In the province, by its official name. */
  province?: string;
}

/** The letters of a plate still joined to their number, all numbers, or any other word. */
const PIECE = /(?<!\d)\d{1,2}[ก-ฮ]{1,3}(?![ก-๎])|\d+|[^\s\d]+/g;
const LETTERS = /^\d{0,2}[ก-ฮ]{1,3}$/;

/** Words that may be one province: "กรุงเทพ มหานคร", "จังหวัด ตาก", "สมุทร ปราการ". */
function provinceOf(words: readonly string[]): string | null {
  for (const joined of [words.join(" "), words.join("")]) {
    const name = canonicalProvince(joined);
    if (OFFICIAL.has(name)) return name;
  }
  return null;
}

/**
 * A plate search, cut into its pieces (owner, 28 Dec 2026: the plate and province are saved apart,
 * "but when we search they match separately": xx, 1234, province). Letters typed first with
 * something after them are the plate's own, so "กร 1234" is not every กรุงเทพ car with 1234; any
 * other word may be the plate's letters or the province.
 */
export function platePieces(typed: string): PlatePiece[] {
  const tidy = typed
    .replace(/[๐-๙]/g, (d) => String(d.charCodeAt(0) - 0x0e50))
    .toLowerCase()
    .replace(/[\s-]+/g, " ")
    .trim()
    // "1 กก 1234" is "1กก 1234".
    .replace(/(^| )(\d{1,2}) (?=[ก-ฮ]{1,3} ?\d)/g, "$1$2");
  const found = tidy.match(PIECE) ?? [];
  const pieces: PlatePiece[] = [];
  for (let at = 0; at < found.length;) {
    const isNumber = /^\d+$/.test(found[at]!);
    let end = at + 1;
    if (!isNumber && LETTERS.test(found[at]!) && !provinceOf([found[at]!])) {
      if (/^\d/.test(found[at]!) || (at === 0 && found.length > 1)) {
        pieces.push({ letters: found[at]! });
        at = end;
        continue;
      }
    }
    while (end < found.length && /^\d+$/.test(found[end]!) === isNumber) end++;
    const run = found.slice(at, end);
    at = end;
    if (isNumber) {
      pieces.push({ numbers: run.join("") });
      continue;
    }
    const whole = run.length > 1 ? provinceOf(run) : null;
    if (whole) {
      pieces.push({ province: whole });
      continue;
    }
    for (const word of run) {
      if (/^\d/.test(word)) pieces.push({ letters: word });
      else if (canonicalProvince(word)) {
        pieces.push({ letters: word, province: canonicalProvince(word) });
      }
    }
  }
  return pieces;
}

/** Whether a car is what was typed: part of its plate, or every piece of it on its own. */
export function plateMatches(
  car: { plate: string | null; province: string | null },
  typed: string,
): boolean {
  const saved = plateKey(car.plate ?? "").toLowerCase();
  const key = plateKey(typed).toLowerCase();
  if (!saved || !key) return false;
  if (saved.includes(key)) return true;
  const letters = saved.slice(0, lastLetter(saved) + 1);
  const numbers = saved.slice(letters.length);
  const province = canonicalProvince(car.province ?? "");
  const pieces = platePieces(typed);
  const has = (text: string, piece?: string) => piece !== undefined && text.includes(piece);
  return (
    pieces.length > 0 &&
    pieces.every(
      (p) => has(letters, p.letters) || has(numbers, p.numbers) || has(province, p.province),
    )
  );
}

/**
 * A whole plate typed in the ทะเบียน box, as its two boxes: "1กก1234 กทม" is 1กก 1234 and
 * กรุงเทพมหานคร. Null unless it is a complete plate and one of the 77 provinces.
 */
export function splitFullPlate(typed: string): { plate: string; province: string } | null {
  const { plate: numbers, words } = cutAfterNumbers(typed);
  const plate = canonicalPlate(numbers);
  const province = canonicalProvince(words);
  return (CAR.test(plate) || TRUCK.test(plate)) && OFFICIAL.has(province)
    ? { plate, province }
    : null;
}

/**
 * A plate needs its province (owner's pick A, 21 Nov 2026), or one car could become two. No plate
 * at all is fine: a parts sale has no car.
 */
export function carProblem(plate: string, province: string | null): "province_required" | null {
  if (!plate.trim()) return null;
  return (province ?? "").trim() ? null : "province_required";
}
