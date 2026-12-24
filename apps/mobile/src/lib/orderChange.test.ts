import { describe, expect, it, vi } from "vitest";
import { changeOrder, loadedOrder, type OrderLoad } from "./orderChange";
import type { OrderDetail } from "./ordersApi";

const detail = (id: string, orderStatus = "to_ship") =>
  ({ order: { id, orderStatus } }) as unknown as OrderDetail;
const ready: OrderLoad = { status: "ready", detail: detail("o1") };

const said = (e: unknown) => (e as Error).message;

describe("loadedOrder", () => {
  it("given the order > then it shows, fresh", () => {
    const next = detail("o1", "in_transit");
    expect(loadedOrder({ ...ready, stale: true }, "o1", { detail: next })).toEqual({
      status: "ready",
      detail: next,
    });
  });
  it("given no such order > then missing", () => {
    expect(loadedOrder(ready, "o1", { detail: null })).toEqual({ status: "missing" });
  });
  it("given the first load fails > then failed", () => {
    expect(loadedOrder({ status: "loading" }, "o1", { failed: "down" })).toEqual({
      status: "failed",
      message: "down",
    });
  });
  it("given the reload after a save fails > then the order stays on screen, marked old", () => {
    expect(loadedOrder(ready, "o1", { failed: "down" })).toEqual({ ...ready, stale: true });
  });
  it("given another order fails to load > then the last order is not shown for it", () => {
    expect(loadedOrder(ready, "o2", { failed: "down" }).status).toBe("failed");
  });
});

describe("changeOrder", () => {
  const page = () => ({ onSaved: vi.fn(), onRefused: vi.fn(), reload: vi.fn() });

  it("given a save > then it is told, the order reloads, and the answer says saved", async () => {
    const p = page();
    expect(await changeOrder(async () => {}, said, p)).toEqual({ saved: true });
    expect(p.onSaved).toHaveBeenCalledTimes(1);
    expect(p.reload).toHaveBeenCalledTimes(1);
  });
  it("given a refusal (the order was cancelled meanwhile) > then the reason and a reload", async () => {
    const p = page();
    const work = async () => Promise.reject(new Error("order is cancelled"));
    expect(await changeOrder(work, said, p)).toEqual({ saved: false, why: "order is cancelled" });
    expect(p.onRefused).toHaveBeenCalledWith("order is cancelled");
    expect(p.onSaved).not.toHaveBeenCalled();
    expect(p.reload).toHaveBeenCalledTimes(1);
  });
});
