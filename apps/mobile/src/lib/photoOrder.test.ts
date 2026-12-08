import { describe, expect, it } from "vitest";
import { moveItem, orderChanged, slotAt } from "./photoOrder";

describe("moveItem", () => {
  it("4th picture dragged to the front > it leads, the others shift right", () => {
    expect(moveItem(["a", "b", "c", "d"], 3, 0)).toEqual(["d", "a", "b", "c"]);
  });
  it("box photo first dragged to 4th > as on Seller Centre", () => {
    expect(moveItem(["box", "1", "2", "3", "4"], 0, 3)).toEqual(["1", "2", "3", "box", "4"]);
  });
  it("same spot or outside the list > unchanged, never loses a picture", () => {
    expect(moveItem(["a", "b"], 1, 1)).toEqual(["a", "b"]);
    expect(moveItem(["a", "b"], 5, 0)).toEqual(["a", "b"]);
    expect(moveItem(["a", "b", "c"], 0, 99)).toEqual(["b", "c", "a"]);
  });
});

describe("slotAt", () => {
  const slots = [
    { x: 0, y: 0, width: 300, height: 300 },
    { x: 0, y: 310, width: 72, height: 72 },
    null,
    { x: 82, y: 310, width: 72, height: 72 },
  ];
  it("over the big picture > 0; over a small one > its spot", () => {
    expect(slotAt(slots, 150, 150)).toBe(0);
    expect(slotAt(slots, 100, 330)).toBe(3);
  });
  it("in the gap between pictures > -1", () => {
    expect(slotAt(slots, 77, 330)).toBe(-1);
  });
});

describe("orderChanged", () => {
  it("same ids same order > false; moved > true", () => {
    expect(orderChanged(["a", "b"], ["a", "b"])).toBe(false);
    expect(orderChanged(["a", "b"], ["b", "a"])).toBe(true);
    expect(orderChanged(["a", "b"], ["a", "b", "c"])).toBe(true);
  });
});
