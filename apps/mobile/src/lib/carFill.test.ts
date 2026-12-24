import { describe, expect, it } from "vitest";
import { clearCar, fillCar, otherCar } from "./carFill";
import { emptyBill } from "./posBill";

const somchai = { name: "สมชาย", phones: ["0811"], car: "Toyota Vios" };

describe("the customer a plate fills in", () => {
  it("given the next car's plate > the last car's customer goes", () => {
    const { bill, fill } = fillCar({ ...emptyBill(), plate: "1กก1" }, "1กก1", "กรุงเทพ", somchai);
    expect(bill).toMatchObject({ customerName: "สมชาย", phones: ["0811"], car: "Toyota Vios" });

    expect(otherCar(fill, "9ฮฮ9", "")).toBe(true);
    expect(clearCar({ ...bill, plate: "9ฮฮ9" }, fill)).toEqual({ ...emptyBill(), plate: "9ฮฮ9" });
  });

  it("given boxes staff typed > a lookup never writes over them, and they stay for the next plate", () => {
    const typed = { ...emptyBill(), plate: "1กก1", customerName: "คุณเอ", phones: ["0899"] };
    const { bill, fill } = fillCar(typed, "1กก1", "กรุงเทพ", somchai);
    expect(bill).toMatchObject({ customerName: "คุณเอ", phones: ["0899"], car: "Toyota Vios" });
    expect(clearCar(bill, fill)).toMatchObject({
      customerName: "คุณเอ",
      phones: ["0899"],
      car: "",
    });
  });

  it("given a filled box staff then corrected > the correction stays", () => {
    const { bill, fill } = fillCar(emptyBill(), "1กก1", "กรุงเทพ", somchai);
    expect(clearCar({ ...bill, customerName: "สมชาย ใจดี" }, fill).customerName).toBe("สมชาย ใจดี");
  });

  it("given the same plate in another province > another car; the same car typed again > not", () => {
    const { fill } = fillCar(emptyBill(), "1กก 1", "กรุงเทพ", somchai);
    expect(otherCar(fill, "1กก1", "ชลบุรี")).toBe(true);
    expect(otherCar(fill, "1กก1", "กรุงเทพ")).toBe(false);
    expect(otherCar(null, "1กก1", "กรุงเทพ")).toBe(false);
  });
});
