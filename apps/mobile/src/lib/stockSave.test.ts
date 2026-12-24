import { describe, expect, it } from "vitest";
import { newStockMoves } from "./productAdd";
import { twoNumberMoves } from "./productEdit";
import { stockSaver, type StockCalls } from "./stockSave";

/** A shop that counts each request id once, and can lose its answer to the next call of a kind. */
function shop(start = { onHand: 0, held: 0 }) {
  const stock = { ...start };
  const seen = new Set<string>();
  const lose = { count: false, hold: false };
  let ids = 0;
  let reloads = 0;
  const answer = (kind: "count" | "hold", id: string, move: () => boolean) => {
    const applied = seen.has(id) || move();
    if (applied) seen.add(id);
    if (lose[kind]) {
      lose[kind] = false;
      throw new TypeError("Load failed");
    }
    return applied ? { applied } : { applied, reason: "มีไม่พอ" };
  };
  const calls: StockCalls = {
    count: async (move, id) =>
      answer("count", id, () => {
        stock.onHand =
          "countedOnHand" in move ? move.countedOnHand : stock.onHand + move.quantityDelta;
        return true;
      }),
    hold: async (line, id) =>
      answer("hold", id, () => {
        const out = line.takeAway - line.bringBack;
        if (out > stock.onHand) return false;
        stock.onHand -= out;
        stock.held += out;
        return true;
      }),
    reload: async () => {
      reloads += 1;
      return { ...stock };
    },
    newId: () => `r${++ids}`,
  };
  return { stock, lose, calls, reloads: () => reloads };
}

const saver = (s: ReturnType<typeof shop>, before: { onHand: number; held: number }) =>
  stockSaver({
    calls: s.calls,
    before,
    plan: (from, typed) => twoNumberMoves("v1", from, typed, "test"),
  });

describe("the stock numbers, saved again after a failure", () => {
  it("given a lost answer to either move > tapping again ends on exactly what was typed", async () => {
    for (const kind of ["count", "hold"] as const) {
      const s = shop({ onHand: 5, held: 0 });
      const stock = saver(s, s.stock);
      s.lose[kind] = true;
      await expect(stock.save({ sellable: 4, held: 2 })).rejects.toThrow();
      expect(await stock.save({ sellable: 4, held: 2 })).toEqual([]);
      expect(s.stock).toEqual({ onHand: 4, held: 2 });
    }
  });

  it("given a new product's first stock and a lost answer > counted once", async () => {
    for (const kind of ["count", "hold"] as const) {
      const s = shop();
      const stock = stockSaver({
        calls: s.calls,
        before: { onHand: 0, held: 0 },
        plan: (from, typed) => newStockMoves("v1", from, typed),
      });
      s.lose[kind] = true;
      await expect(stock.save({ sellable: 4, held: 1 })).rejects.toThrow();
      await stock.save({ sellable: 4, held: 1 });
      expect(s.stock).toEqual({ onHand: 4, held: 1 });
      // A later step failed and the number was changed before the next tap: the change counts too.
      await stock.save({ sellable: 6, held: 1 });
      expect(s.stock).toEqual({ onHand: 6, held: 1 });
    }
  });

  it("given both moves in and only a photo failed > tapping again moves nothing", async () => {
    const s = shop({ onHand: 5, held: 0 });
    const stock = saver(s, s.stock);
    await stock.save({ sellable: 3, held: 2 });
    s.stock.onHand = 1; // two were sold before the second tap
    await stock.save({ sellable: 3, held: 2 });
    expect(s.stock).toEqual({ onHand: 1, held: 2 });
    expect(s.reloads()).toBe(0);
  });

  it("given a lost answer and then other numbers > the stock is read first", async () => {
    const s = shop({ onHand: 5, held: 0 });
    const stock = saver(s, s.stock);
    s.lose.hold = true;
    await expect(stock.save({ sellable: 3, held: 2 })).rejects.toThrow();
    await stock.save({ sellable: 3, held: 1 });
    expect(s.reloads()).toBe(1);
    expect(s.stock).toEqual({ onHand: 3, held: 1 });
  });

  it("given the server refuses a move > its reason comes back, and the next try reads the stock", async () => {
    const s = shop({ onHand: 1, held: 0 });
    const stock = saver(s, { onHand: 5, held: 0 });
    expect(await stock.save({ sellable: 3, held: 2 })).toEqual(["มีไม่พอ"]);
    expect(await stock.save({ sellable: 3, held: 2 })).toEqual([]);
    expect(s.stock).toEqual({ onHand: 3, held: 2 });
  });

  it("given the count is already what was typed > saved, not refused", async () => {
    const s = shop({ onHand: 3, held: 0 });
    s.calls.count = async () => ({ applied: false, reason: "no change (on hand 3)" });
    expect(await saver(s, { onHand: 5, held: 0 }).save({ sellable: 3, held: 0 })).toEqual([]);
  });
});
