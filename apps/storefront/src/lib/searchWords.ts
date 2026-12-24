/**
 * What a shopper typed, as words the catalogue can be searched by. Each word must match somewhere on
 * the product (name, code, brand, category, or a car it fits), so "ตู้แอร์ Vigo" finds the Vigo's ตู้แอร์.
 *
 * Thai is typed without spaces ("ตู้แอร์โตโยต้า"), so a Thai run is cut at the words the shop itself
 * knows: its categories, brands, car makes and models. Matching ignores case, spaces and dashes
 * ("dmax" = "D-Max", "900001010" = a code typed without its dashes).
 */
export interface SearchTerm {
  text: string;
  /** a car make or model, as opposed to a part, brand or category */
  car: boolean;
}

export interface SearchWords {
  words: string[];
  /** the ones naming a car, so a year is checked against that car */
  carWords: string[];
  /** a car year, already in ค.ศ. */
  year: { typed: string; ce: number } | null;
}

const MAX_WORDS = 6;
const MAX_WORD = 40;
const THAI_RUN = /[\u0E00-\u0E7F]+|[^\u0E00-\u0E7F]+/g;
const IS_THAI = /[\u0E00-\u0E7F]/;
/** Words that say nothing about which part: dropped as long as something else was typed. */
const FILLER = new Set(
  "รถ รถยนต์ อะไหล่ อะไหล่รถ อะไหล่รถยนต์ สำหรับ ของ รุ่น ยี่ห้อ ปี ใส่ ใส่กับ กับ และ พร้อม ราคา แท้ ของแท้".split(
    " ",
  ),
);
const BE_OFFSET = 543;

/** Lower case, no spaces or dashes; the database side does the same (see `searchNorm`). */
export function searchKey(s: string): string {
  // "เเ" (two เ) is a common way to mistype แ
  return s
    .toLowerCase()
    .replace(/เเ/g, "แ")
    .replace(/[\s-]+/g, "");
}

function carYear(word: string): number | null {
  if (!/^\d{4}$/.test(word)) return null;
  const n = Number(word);
  if (n >= 1980 && n <= 2099) return n;
  const ce = n - BE_OFFSET;
  return ce >= 1980 && ce <= 2099 ? ce : null;
}

/** Cut a Thai run at the shop's own words, longest first; what is left between them stays a word. */
function cutThai(run: string, terms: readonly string[]): string[] {
  const out: string[] = [];
  let rest = "";
  const flush = () => {
    if (rest) out.push(rest);
    rest = "";
  };
  for (let i = 0; i < run.length;) {
    const hit = terms.find((t) => run.startsWith(t, i));
    if (hit) {
      flush();
      out.push(hit);
      i += hit.length;
    } else {
      rest += run[i];
      i += 1;
    }
  }
  flush();
  return out;
}

export function parseSearch(q: string, terms: readonly SearchTerm[]): SearchWords {
  const thaiTerms = [
    ...new Set([...terms.map((t) => searchKey(t.text)).filter((t) => IS_THAI.test(t)), ...FILLER]),
  ]
    .filter((t) => t.length > 1)
    .sort((a, b) => b.length - a.length);
  const pieces = q
    .split(/\s+/)
    .flatMap((chunk) => searchKey(chunk).match(THAI_RUN) ?? [])
    .flatMap((run) => (IS_THAI.test(run) ? cutThai(run, thaiTerms) : [run]))
    .map((w) => [...w].slice(0, MAX_WORD).join(""));
  const typed = [...new Set(pieces)];
  const meaningful = typed.filter((w) => !FILLER.has(w));
  const all = (meaningful.length > 0 ? meaningful : typed).slice(0, MAX_WORDS);

  const yearWord = all.find((w) => carYear(w) !== null);
  const words = all.filter((w) => w !== yearWord);
  const cars = terms.filter((t) => t.car).map((t) => searchKey(t.text));
  return {
    words,
    carWords: words.filter((w) => w.length > 1 && cars.some((c) => c.includes(w))),
    year: yearWord ? { typed: yearWord, ce: carYear(yearWord)! } : null,
  };
}

/** The same folding in SQL, for a column or an expression. */
export const searchNorm = (sql: string): string =>
  `REPLACE(REPLACE(REPLACE(LOWER(${sql}), ' ', ''), '-', ''), 'เเ', 'แ')`;
