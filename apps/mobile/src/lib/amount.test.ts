import { describe, expect, it } from "vitest";
import { typedNumber, typedSatang } from "./amount";

describe("typedNumber", () => {
  it("given Thai digits, spaces, commas or ฿ > reads the number meant", () => {
    expect(typedNumber("๑๒๐")).toBe(120);
    expect(typedNumber("1 500")).toBe(1500);
    expect(typedNumber("1,500.50")).toBe(1500.5);
    expect(typedNumber(" ฿ 90 ")).toBe(90);
    expect(typedNumber("90.")).toBe(90);
  });
  it("given nothing typed > null, and given anything else > not a number", () => {
    expect(typedNumber("  ")).toBeNull();
    for (const bad of ["12o", "abc", "1.2.3", "-5", "10%"]) expect(typedNumber(bad)).toBeNaN();
  });
});

describe("typedSatang", () => {
  it("given a price > satang; given an empty box or a mistake > null, never a guess", () => {
    expect(typedSatang("๑,๒๐๐")).toBe(120000);
    expect(typedSatang("0")).toBe(0);
    expect(typedSatang("")).toBeNull();
    expect(typedSatang("1500 บาท")).toBeNull();
  });
});
