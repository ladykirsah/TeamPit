import { describe, expect, it } from "vitest";
import { parseSearch, searchKey, type SearchTerm } from "./searchWords";

const TERMS: SearchTerm[] = [
  { text: "ตู้แอร์", car: false },
  { text: "คอมเพรสเซอร์", car: false },
  { text: "Cool Gear", car: false },
  { text: "โตโยต้า", car: true },
  { text: "Toyota", car: true },
  { text: "Hilux Vigo", car: true },
  { text: "D-Max", car: true },
  { text: "อีซูซุ", car: true },
];
const words = (q: string) => parseSearch(q, TERMS).words;

describe("parseSearch", () => {
  it("given a part and a car > each is its own word", () => {
    expect(words("ตู้แอร์ Vigo")).toEqual(["ตู้แอร์", "vigo"]);
  });
  it("given Thai typed without spaces > cuts it at the shop's own words", () => {
    expect(words("ตู้แอร์โตโยต้า")).toEqual(["ตู้แอร์", "โตโยต้า"]);
    expect(words("ตู้แอร์รถยนต์สำหรับอีซูซุdmax")).toEqual(["ตู้แอร์", "อีซูซุ", "dmax"]);
  });
  it("keeps an unknown Thai word whole", () => {
    expect(words("แผงร้อน อีซูซุ")).toEqual(["แผงร้อน", "อีซูซุ"]);
  });
  it("folds case, dashes and the เเ typo", () => {
    expect(words("D-MAX")).toEqual(["dmax"]);
    expect(words("9000-0101-00")).toEqual(["9000010100"]);
    expect(searchKey("เเอร์")).toBe("แอร์");
  });
  it("only filler typed > still searches it", () => {
    expect(words("อะไหล่รถยนต์")).toEqual(["อะไหล่รถยนต์"]);
  });
  it("a year is read in ค.ศ. or พ.ศ., and the car words beside it are known", () => {
    expect(parseSearch("vigo 2010", TERMS)).toEqual({
      words: ["vigo"],
      carWords: ["vigo"],
      year: { typed: "2010", ce: 2010 },
    });
    expect(parseSearch("ตู้แอร์ปี2553", TERMS)).toMatchObject({
      words: ["ตู้แอร์"],
      carWords: [],
      year: { ce: 2010 },
    });
  });
  it("very long typing is cut to a few short words", () => {
    const r = parseSearch(Array.from({ length: 40 }, (_, i) => `w${i}`).join(" "), []);
    expect(r.words).toHaveLength(6);
    expect(parseSearch("ก".repeat(500), []).words[0]).toHaveLength(40);
  });
  it("empty or only spaces and dashes > no words", () => {
    expect(parseSearch("  - ", TERMS)).toEqual({ words: [], carWords: [], year: null });
  });
});
