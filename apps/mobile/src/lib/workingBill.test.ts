import { describe, expect, it } from "vitest";
import { emptyBill } from "./posBill";
import { serviceLine } from "./posApi";
import { readWorkingBill, saveWorkingBill, workingBillKey, type WorkingBill } from "./workingBill";

const working = (over: Partial<WorkingBill["bill"]> = {}): WorkingBill => ({
  bill: { ...emptyBill(), ...over },
  draftId: "d1",
  quoteNumber: null,
  print: { style: "invoice", lang: "en", date: 5 },
  attempt: { uuid: "u1", number: "DAS202612-24001" },
  fill: null,
});

describe("the bill being made", () => {
  it("given a page reloaded for a new version > the whole bill comes back", () => {
    const w = working({
      plate: "1กก 1234",
      lines: [serviceLine({ name: "ล้างแอร์", priceSatang: 50_000 }, "k1")],
    });
    expect(readWorkingBill(saveWorkingBill(w))).toEqual(w);
  });

  it("given boxes the plate filled in > they are remembered, so the next car clears them", () => {
    const fill = { plate: "1กก 1234", province: "กรุงเทพมหานคร", boxes: { customerName: "สมชาย" } };
    const w = { ...working({ plate: "1กก 1234" }), fill };
    expect(readWorkingBill(saveWorkingBill(w))?.fill).toEqual(fill);
  });

  it("given a bill kept by an older version, without them > it still comes back", () => {
    const { fill: _none, ...old } = working({ plate: "1กก 1234" });
    expect(readWorkingBill(JSON.stringify(old))?.fill).toBeNull();
  });

  it("given an empty bill > nothing is kept", () => {
    expect(saveWorkingBill(working())).toBeNull();
  });

  it("given broken or foreign text > no bill, and the page still opens", () => {
    for (const raw of [
      null,
      "",
      "{",
      "[]",
      "null",
      '{"bill":{}}',
      '{"bill":{"lines":[1],"phones":[]}}',
    ]) {
      expect(readWorkingBill(raw)).toBeNull();
    }
  });

  it("given two staff on one phone > each has their own, under a name the phone accepts", () => {
    expect(workingBillKey("a")).not.toBe(workingBillKey("b"));
    expect(workingBillKey("a:b/c")).toMatch(/^[\w.-]+$/);
  });
});
