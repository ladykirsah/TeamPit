import { describe, expect, it } from "vitest";
import { saveTrouble } from "./saveTrouble";

const said = (message: string) => saveTrouble(new Error(message));

describe("saveTrouble", () => {
  it("given no internet > then it says so", () => {
    expect(saveTrouble(new TypeError("Failed to fetch")).th).toBe("ไม่มีเน็ต ลองอีกครั้ง");
  });

  it.each([
    ["this product is already in the campaign", "สินค้านี้อยู่ในแคมเปญแล้ว"],
    ["product variant not found", "มีสินค้าที่ถูกลบไปแล้ว เอาออกก่อนบันทึก"],
    ["endsAt must be after startsAt", "เวลาสิ้นสุดต้องอยู่หลังเวลาเริ่ม"],
    ["coupon code AIR10 already exists", "มีโค้ดนี้อยู่แล้ว ใช้โค้ดอื่น"],
    ["coupon has 3 redemption(s)", "มีคนใช้คูปองนี้แล้ว"],
    ["name is required", "ยังไม่ได้ใส่ชื่อ"],
    ["title is required", "ยังไม่ได้ใส่ชื่อ"],
    ["targetUrl must be an https:// link", "ลิงก์ต้องขึ้นต้นด้วย https://"],
    ["banner not found", "รายการนี้ถูกลบไปแล้ว"],
    ["not_found", "รายการนี้ถูกลบไปแล้ว"],
    ["forbidden", "บัญชีนี้ทำรายการนี้ไม่ได้"],
    ["pick at least one target for this scope", "ยังไม่ได้เลือกว่าใช้กับอะไร"],
    ["signupTo must be after signupFrom", "วันสมัครสิ้นสุดต้องอยู่หลังวันเริ่ม"],
    ["campaign price must be lower than the normal price", "ราคาลดต้องต่ำกว่าราคาปกติ"],
  ])("given the server's %s > then plain Thai", (message, th) => {
    expect(said(message).th).toBe(th);
  });

  it("given a Thai sentence from the server > then it is shown as it is", () => {
    expect(said("ราคาลดต้องต่ำกว่าราคาปกติ").th).toBe("ราคาลดต้องต่ำกว่าราคาปกติ");
  });

  it("given English no one has put into Thai, or nothing > then try again", () => {
    for (const e of [new Error("Coupon was not saved (HTTP 500)"), new Error(""), "x"]) {
      expect(saveTrouble(e)).toEqual({ th: "ลองอีกครั้ง", en: "Try again" });
    }
  });
});
