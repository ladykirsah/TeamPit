import { describe, expect, it } from "vitest";
import {
  canonicalPlate,
  canonicalProvince,
  carProblem,
  plateKey,
  plateMatches,
  platePieces,
  PROVINCES,
  splitFullPlate,
} from "./plate";

describe("canonicalPlate", () => {
  it("given a car plate typed with no space, extra spaces or a dash > then letters, one space, numbers", () => {
    for (const typed of ["กข1234", "กข 1234", "กข   1234", " กข-1234 ", "กข - 1234"]) {
      expect(canonicalPlate(typed)).toBe("กข 1234");
    }
  });

  it("given a plate that starts with a number > then the number stays with the letters", () => {
    expect(canonicalPlate("1กก1234")).toBe("1กก 1234");
    expect(canonicalPlate("1 กก 1234")).toBe("1กก 1234");
    expect(canonicalPlate("12กข 9")).toBe("12กข 9");
  });

  it("given a truck or bus plate (2 digits, 4 digits) > then it keeps the dash", () => {
    expect(canonicalPlate("701234")).toBe("70-1234");
    expect(canonicalPlate("70 - 1234")).toBe("70-1234");
    expect(canonicalPlate("70-1234")).toBe("70-1234");
  });

  it("given anything else > then it is kept as typed, with only the spaces tidied", () => {
    expect(canonicalPlate("  ป้ายแดง   A 123 ")).toBe("ป้ายแดง A 123");
    expect(canonicalPlate("")).toBe("");
  });
});

describe("plateKey", () => {
  it("gives the same key however the plate was typed", () => {
    expect(plateKey("กข 1234")).toBe("กข1234");
    expect(plateKey(" กข-1234")).toBe("กข1234");
    expect(plateKey("70 - 1234")).toBe("701234");
  });
});

describe("canonicalProvince (plan 13.11)", () => {
  it("given the official name > then it is kept", () => {
    expect(canonicalProvince("เชียงใหม่")).toBe("เชียงใหม่");
    expect(canonicalProvince("  กรุงเทพมหานคร ")).toBe("กรุงเทพมหานคร");
  });

  it("given Bangkok's short names > then they are กรุงเทพมหานคร", () => {
    for (const typed of [
      "กทม",
      "กทม.",
      "กรุงเทพ",
      "กรุงเทพฯ",
      "กรุงเทพ มหานคร",
      "Bangkok",
      "BKK",
    ]) {
      expect(canonicalProvince(typed)).toBe("กรุงเทพมหานคร");
    }
  });

  it("given จ. or จังหวัด in front > then only the province's name stays", () => {
    expect(canonicalProvince("จ.เชียงใหม่")).toBe("เชียงใหม่");
    expect(canonicalProvince("จังหวัด ขอนแก่น")).toBe("ขอนแก่น");
  });

  it("given the common short names > then the official name", () => {
    expect(canonicalProvince("อยุธยา")).toBe("พระนครศรีอยุธยา");
    expect(canonicalProvince("โคราช")).toBe("นครราชสีมา");
  });

  it("given a name not on the list > then it is kept as typed, spaces tidied", () => {
    expect(canonicalProvince("  ป้าย   แดง ")).toBe("ป้าย แดง");
    expect(canonicalProvince("")).toBe("");
  });

  it("has all 77 provinces, each once", () => {
    expect(PROVINCES).toHaveLength(77);
    expect(new Set(PROVINCES).size).toBe(77);
  });
});

describe("plateMatches (owner, 28 Dec 2026: the whole plate finds the car)", () => {
  const car = { plate: "1กก 1234", province: "กรุงเทพมหานคร" };

  it("given the plate and its province typed together > then the car is found", () => {
    for (const typed of [
      "1กก 1234 กรุงเทพมหานคร",
      "1กก1234กรุงเทพมหานคร",
      " 1 กก - 1234   กรุงเทพ ",
      "1กก 1234 กทม",
      "1กก 1234 กรุง",
      "กก 1234 กทม.",
      "1234 กทม",
    ]) {
      expect(plateMatches(car, typed), typed).toBe(true);
    }
    expect(plateMatches({ plate: "70-1234", province: "ตาก" }, "701234 จ.ตาก")).toBe(true);
  });

  it("given only part of the plate > then the car is found, as before", () => {
    for (const typed of ["1234", "1กก", "กก1234", "1กก 1234"]) {
      expect(plateMatches(car, typed), typed).toBe(true);
    }
  });

  it("given another province or another plate > then it is not this car", () => {
    expect(plateMatches(car, "1กก 1234 ตาก")).toBe(false);
    expect(plateMatches(car, "2กก 1234 กทม")).toBe(false);
    expect(plateMatches({ plate: "1กก 1234", province: null }, "1กก 1234 กทม")).toBe(false);
    expect(plateMatches({ plate: null, province: null }, "1234")).toBe(false);
    expect(plateMatches(car, "  ")).toBe(false);
  });

  it("given any one piece, or any mix of them > then each is matched on its own", () => {
    for (const typed of [
      "กก",
      "1กก",
      "1234",
      "กทม",
      "กรุงเทพ",
      "1กก กรุงเทพ",
      "กก กทม",
      "กก กรุง",
      "1234 กรุงเทพ",
      "กรุงเทพ 1234",
      "กทม 1กก 1234",
      "กรุงเทพ มหานคร 1234",
      "1234 จังหวัด กทม",
      "๑กก ๑๒๓๔ กทม",
    ]) {
      expect(plateMatches(car, typed), typed).toBe(true);
    }
  });

  it("given several pieces > then the car must match every one", () => {
    for (const typed of ["2กก กทม", "กข 1234", "1กก 9999", "5678 กทม", "กก ตาก", "กก 1234 ตาก"]) {
      expect(plateMatches(car, typed), typed).toBe(false);
    }
  });

  it("given letters a province also has > then letters before the numbers are the plate's", () => {
    expect(plateMatches(car, "กร 1234")).toBe(false);
    expect(plateMatches({ plate: "2กร 1234", province: "ตาก" }, "กร 1234")).toBe(true);
  });

  it("given the number in front of the letters > then it is not looked for in the last numbers", () => {
    expect(plateMatches(car, "2 กก 1234")).toBe(false);
    expect(plateMatches({ plate: "1กก 9999", province: "ตาก" }, "กก 1 ตาก")).toBe(false);
  });
});

describe("platePieces", () => {
  it("given letters, numbers and a province > then three pieces", () => {
    expect(platePieces("1 กก-1234 กทม")).toEqual([
      { letters: "1กก" },
      { numbers: "1234" },
      { letters: "กทม", province: "กรุงเทพมหานคร" },
    ]);
    expect(platePieces("70-1234")).toEqual([{ numbers: "701234" }]);
    expect(platePieces(" - ")).toEqual([]);
  });
});

describe("splitFullPlate", () => {
  it("given a complete plate and a province > then the two boxes", () => {
    expect(splitFullPlate("1กก1234 กทม")).toEqual({
      plate: "1กก 1234",
      province: "กรุงเทพมหานคร",
    });
    expect(splitFullPlate("70-1234 ตาก")).toEqual({ plate: "70-1234", province: "ตาก" });
  });

  it("given anything less > then nothing is split", () => {
    for (const typed of ["1กก 1234", "1234 กทม", "1กก 1234 กรุง", "1กก", ""]) {
      expect(splitFullPlate(typed), typed).toBeNull();
    }
  });
});

describe("one car (plan 13.11: number, letters, digits and province all match, in order)", () => {
  // The server keeps a car as its canonical plate + canonical province; two are one car when both match.
  const car = (plate: string, province: string) => ({ plate, province });
  const sameCar = (a: ReturnType<typeof car>, b: ReturnType<typeof car>) =>
    canonicalPlate(a.plate) === canonicalPlate(b.plate) &&
    canonicalProvince(a.province) === canonicalProvince(b.province);

  it("given the same four parts typed differently > then it is one car", () => {
    expect(sameCar(car("1กก1234", "กทม"), car("1 กก 1234", "กรุงเทพมหานคร"))).toBe(true);
    expect(sameCar(car("กข-1234", "จ.เชียงใหม่"), car("กข 1234", "เชียงใหม่"))).toBe(true);
  });

  it("given the same plate from two provinces > then two cars", () => {
    expect(sameCar(car("1กก 1234", "กรุงเทพมหานคร"), car("1กก 1234", "เชียงใหม่"))).toBe(false);
  });

  it("given the letters or digits in another order > then two cars", () => {
    expect(sameCar(car("กข 1234", "ขอนแก่น"), car("ขก 1234", "ขอนแก่น"))).toBe(false);
    expect(sameCar(car("กข 1234", "ขอนแก่น"), car("กข 4321", "ขอนแก่น"))).toBe(false);
  });

  it("given one has the leading number and the other not > then two cars", () => {
    expect(sameCar(car("1กก 1234", "ขอนแก่น"), car("กก 1234", "ขอนแก่น"))).toBe(false);
  });
});

describe("carProblem (plan 13.11, owner pick A: a plate needs its province)", () => {
  it("given a plate and a province > then nothing is missing", () => {
    expect(carProblem("กข 1234", "ขอนแก่น")).toBeNull();
  });

  it("given a plate with no province > then the province is required", () => {
    expect(carProblem("กข 1234", "")).toBe("province_required");
    expect(carProblem("กข 1234", "   ")).toBe("province_required");
    expect(carProblem("กข 1234", null)).toBe("province_required");
  });

  it("given no plate at all (a parts sale) > then nothing is missing", () => {
    expect(carProblem("", "")).toBeNull();
    expect(carProblem("  ", null)).toBeNull();
  });
});
