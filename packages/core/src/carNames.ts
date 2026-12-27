/**
 * A customer's car is stored as one text ("Toyota Vigo 2014"): the brand's and the model's own names
 * on the shop's car list (รุ่นรถที่ใช้ได้), which never change. The Thai and English shown come from
 * that setting each time, so a name changed there changes on every customer's car.
 */

export interface CarListName {
  name: string;
  nameTh?: string | null;
  nameEn?: string | null;
}
export interface CarListBrand extends CarListName {
  models: readonly CarListName[];
}

interface Said {
  th: string;
  en: string;
}
export interface CarWords {
  /** The brand on the list, or null when the text starts with none of them. */
  brand: Said | null;
  model: Said;
  /** Both on one line, a brand the model repeats said once ("Mazda 2", not "Mazda Mazda 2"). */
  line: Said;
}

const words = (s: string) => s.trim().split(/\s+/).filter(Boolean);
const lower = (s: string) => s.trim().toLowerCase();

type Lang = "th" | "en";
/** What the setting calls it in one language; "" when it has no Thai name. */
const nameIn = (n: CarListName, lang: Lang) =>
  (lang === "th" ? n.nameTh?.trim() : n.nameEn?.trim() || n.name.trim()) ?? "";

/**
 * The setting's words for the first `count` words of a model's own name. A generation that is left
 * out ("City" of "City Gen 3" / "ซิตี้ รุ่น 3") is left out of what is said too.
 */
function saidWords(model: CarListName, count: number, lang: Lang): string[] {
  const said = words(nameIn(model, lang));
  const own = words(model.name);
  const leftOut = own.slice(count).map(lower);
  const saysGeneration = own.slice(0, count).some((w, i) => i > 0 && /^(gen|g\d)/i.test(w));
  const end = said.findIndex(
    (w, i) =>
      i > 0 &&
      ((!saysGeneration && w === "รุ่น" && /^\d/.test(said[i + 1] ?? "")) ||
        leftOut.includes(lower(w))),
  );
  return end < 0 ? said : said.slice(0, end);
}

function sharedStart(lists: string[][]): string[] {
  const [first = [], ...rest] = lists;
  const end = first.findIndex((w, i) => rest.some((l) => l[i] !== w));
  return end < 0 ? first : first.slice(0, end);
}

/** The model, or the family several models share, as the setting says it; null when it cannot. */
function modelIn(brand: CarListBrand, name: string, lang: Lang): string | null {
  const count = words(name).length;
  const exact = brand.models.find((m) => lower(m.name) === lower(name));
  const family = exact
    ? [exact]
    : brand.models.filter((m) => lower(m.name).startsWith(`${lower(name)} `));
  const said = family.filter((m) => nameIn(m, lang)).map((m) => saidWords(m, count, lang));
  return sharedStart(said).join(" ") || null;
}

/** The longest start of the text that the list knows; what follows it (a year) stays as it is. */
function modelText(brand: CarListBrand, rest: string[], lang: Lang): string {
  for (let n = rest.length; n > 0; n--) {
    const known = modelIn(brand, rest.slice(0, n).join(" "), lang);
    if (known) return [known, ...rest.slice(n)].join(" ");
  }
  return rest.join(" ");
}

/** "มาสด้า" + "มาสด้า 2" is said once. */
const oneLine = (brand: string, model: string) =>
  lower(model).startsWith(`${lower(brand)} `) ? model : [brand, model].filter(Boolean).join(" ");

export function carWords(
  text: string | null | undefined,
  brands: readonly CarListBrand[],
): CarWords {
  const car = words(text ?? "").join(" ");
  const brand = [...brands]
    .sort((a, b) => b.name.length - a.name.length)
    .find((b) => b.name.trim() && `${lower(car)} `.startsWith(`${lower(b.name)} `));
  if (!brand) return { brand: null, model: { th: car, en: car }, line: { th: car, en: car } };
  const brandEn = nameIn(brand, "en");
  const brandTh = nameIn(brand, "th") || brandEn;
  const rest = words(car.slice(brand.name.trim().length));
  const model = { th: modelText(brand, rest, "th"), en: modelText(brand, rest, "en") };
  return {
    brand: { th: brandTh, en: brandEn },
    model,
    line: { th: oneLine(brandTh, model.th), en: oneLine(brandEn, model.en) },
  };
}

const MIN_SEARCH = 3;

/**
 * The saved texts that a search means by the setting's Thai or English name: "วีโก้" is "Toyota Vigo",
 * and "เบนซ์" is "Mercedes-Benz". A car matches
 * one when its text is it or starts with it and a space. Short searches are plates, not cars.
 */
export function carSearchTexts(typed: string, brands: readonly CarListBrand[]): string[] {
  const q = words(typed).join(" ").toLowerCase();
  if (q.length < MIN_SEARCH || !/[a-z\u0E00-\u0E7F]/.test(q)) return [];
  const found = new Set<string>();
  for (const b of brands) {
    const texts = new Set([b.name.trim()]);
    for (const m of b.models) {
      const name = words(m.name);
      name.forEach((_, i) => texts.add(`${b.name.trim()} ${name.slice(0, i + 1).join(" ")}`));
    }
    for (const text of texts) {
      const { brand, model, line } = carWords(text, [b]);
      const said = ` ${brand!.th} ${model.th} | ${line.th} | ${line.en}`.toLowerCase();
      if (said.includes(` ${q}`) || said.includes(`-${q}`)) found.add(text);
    }
  }
  // "Toyota" already covers "Toyota Vigo".
  return [...found].filter((t) => ![...found].some((o) => o !== t && t.startsWith(`${o} `)));
}
