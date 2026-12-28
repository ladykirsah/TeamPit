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

/**
 * What a search for a whole plate asks for (owner, 28 Dec 2026: plate and province typed together
 * found nothing, because they are saved apart): the plate without its spaces, and its province,
 * which may be only begun ("กรุง"). Null when nothing follows the numbers, or when only one or two
 * numbers come before the letters, which is a plate still being typed ("1กก").
 */
export function fullPlateSearch(typed: string): { plate: string; province: string } | null {
  const { plate: numbers, words } = cutAfterNumbers(typed);
  const plate = plateKey(numbers).toLowerCase();
  const province = canonicalProvince(words);
  return plate && province && !/^\d{1,2}$/.test(plate) ? { plate, province } : null;
}

/** Whether a car is what was typed: part of its plate, or its plate and then its province. */
export function plateMatches(
  car: { plate: string | null; province: string | null },
  typed: string,
): boolean {
  const saved = plateKey(car.plate ?? "").toLowerCase();
  const key = plateKey(typed).toLowerCase();
  if (!saved || !key) return false;
  if (saved.includes(key)) return true;
  const full = fullPlateSearch(typed);
  return (
    full !== null &&
    saved.includes(full.plate) &&
    canonicalProvince(car.province ?? "").startsWith(full.province)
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
