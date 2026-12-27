import { describe, expect, it } from "vitest";
import { carSearchTexts, carWords } from "./carNames";

const m = (name: string, nameTh: string | null = null) => ({ name, nameTh });
const LIST = [
  {
    ...m("Toyota", "โตโยต้า"),
    models: [
      m("Vigo", "วีโก้"),
      m("Vios Gen 1", "วีออส รุ่น 1"),
      m("Vios Gen 2", "วีออส รุ่น 2"),
      m("Yaris", "ยาริส รุ่น 1"),
      m("Yaris Gen 2", "ยาริส รุ่น 2"),
    ],
  },
  {
    ...m("Honda", "ฮอนด้า"),
    models: [
      m("City Gen 3", "ซิตี้ รุ่น 3"),
      m("City ZX", "ซิตี้ ซีเอ็กซ์"),
      m("Civic FD", "ซีวิค FD"),
    ],
  },
  { ...m("Ford", "ฟอร์ด"), models: [m("Focus MK3", "โฟกัส MK3")] },
  {
    ...m("Mazda", "มาสด้า"),
    models: [m("Mazda 2 DE", "มาสด้า 2 DE"), m("Mazda 2 DJ", "มาสด้า 2 DJ")],
  },
  {
    ...m("Mitsubishi", "มิตซูบิชิ"),
    models: [m("Lancer Cedia", "แลนเซฮร์ ซีเดีย"), m("Lancer EX", "แลนเซอร์ อีเอ็กซ์")],
  },
  { ...m("Hino"), models: [m("500 Series", "500 ซีรีส์")] },
];
const th = (text: string | null) => carWords(text, LIST).line.th;

describe("carWords", () => {
  it("given a car on the list > then Thai and English, brand and model apart", () => {
    expect(carWords("Toyota Vigo 2014", LIST)).toEqual({
      brand: { th: "โตโยต้า", en: "Toyota" },
      model: { th: "วีโก้ 2014", en: "Vigo 2014" },
      line: { th: "โตโยต้า วีโก้ 2014", en: "Toyota Vigo 2014" },
    });
  });
  it("given a model with no generation > then the Thai name says none either", () => {
    expect(th("Honda City")).toBe("ฮอนด้า ซิตี้");
    expect(th("Toyota Vios 2010")).toBe("โตโยต้า วีออส 2010");
    expect(th("Ford Focus")).toBe("ฟอร์ด โฟกัส");
    expect(th("Toyota Yaris")).toBe("โตโยต้า ยาริส");
  });
  it("given a generation > then the Thai name says it", () => {
    expect(th("Toyota Vios Gen 2")).toBe("โตโยต้า วีออส รุ่น 2");
    expect(th("Honda City ZX")).toBe("ฮอนด้า ซิตี้ ซีเอ็กซ์");
  });
  it("given a model that repeats its brand > then the line says it once", () => {
    expect(carWords("Mazda Mazda 2 2015", LIST).line).toEqual({
      th: "มาสด้า 2 2015",
      en: "Mazda 2 2015",
    });
  });
  it("given a name changed in the setting > then the car says the new one", () => {
    const list = [
      {
        ...m("Toyota", "โตโยตา"),
        nameEn: "TOYOTA",
        models: [{ ...m("Vigo", "ไฮลักซ์ วีโก้"), nameEn: "Hilux Vigo" }],
      },
    ];
    expect(carWords("Toyota Vigo 2014", list).line).toEqual({
      th: "โตโยตา ไฮลักซ์ วีโก้ 2014",
      en: "TOYOTA Hilux Vigo 2014",
    });
  });
  it("given only a brand > then the brand in Thai", () => {
    expect(carWords("Honda", LIST)).toMatchObject({ brand: { th: "ฮอนด้า" }, model: { th: "" } });
    expect(th("Honda")).toBe("ฮอนด้า");
  });
  it("given a name the list cannot say in Thai > then it stays as saved", () => {
    expect(th("Nissan SUNNY")).toBe("Nissan SUNNY");
    expect(th("Toyota COROLLA")).toBe("โตโยต้า COROLLA");
    expect(th("Mitsubishi Lancer")).toBe("มิตซูบิชิ Lancer");
    expect(th("Hino 500 Series")).toBe("Hino 500 ซีรีส์");
    expect(th("ร็อกกี่ · เก่า")).toBe("ร็อกกี่ · เก่า");
    expect(th(null)).toBe("");
  });
});

describe("carSearchTexts", () => {
  it("given a Thai model or brand > then the saved English name", () => {
    expect(carSearchTexts("วีโก้", LIST)).toEqual(["Toyota Vigo"]);
    expect(carSearchTexts("โตโยต้า วีโก้", LIST)).toEqual(["Toyota Vigo"]);
    expect(carSearchTexts("ฮอนด้า", LIST)).toEqual(["Honda"]);
    expect(carSearchTexts("ซิตี้", LIST)).toEqual(["Honda City"]);
    expect(carSearchTexts("มาสด้า 2", LIST)).toEqual(["Mazda Mazda 2"]);
  });
  it("given an English name changed in the setting, or the end of a name with a dash > then found", () => {
    const list = [
      {
        ...m("Toyota", "โตโยต้า"),
        models: [m("Yaris", "ยาริส"), { ...m("Yaris Eco", "ยาริส"), nameEn: "Yaris Ative" }],
      },
      { ...m("Mercedes-Benz", "เมอร์เซเดส-เบนซ์"), models: [] },
    ];
    expect(carSearchTexts("yaris ative", list)).toEqual(["Toyota Yaris Eco"]);
    expect(carSearchTexts("เบนซ์", list)).toEqual(["Mercedes-Benz"]);
  });
  it("given a plate, a number or a word inside another > then none", () => {
    expect(carSearchTexts("กท 1757", LIST)).toEqual([]);
    expect(carSearchTexts("โก้", LIST)).toEqual([]);
    expect(carSearchTexts("กท", LIST)).toEqual([]);
    expect(carSearchTexts("1757", LIST)).toEqual([]);
  });
});
