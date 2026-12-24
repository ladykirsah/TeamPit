import type { OrderDetail } from "./ordersApi";

export type OrderLoad =
  | { status: "loading" }
  | { status: "failed"; message: string }
  | { status: "missing" }
  /** `stale`: the last reload failed, so this is the order as it was before. */
  | { status: "ready"; detail: OrderDetail; stale?: boolean };

export type Loaded = { detail: OrderDetail | null } | { failed: string };

/** What the page shows after a load. A failed reload keeps the order that is already on screen. */
export function loadedOrder(prev: OrderLoad, id: string, got: Loaded): OrderLoad {
  if ("failed" in got) {
    return prev.status === "ready" && prev.detail.order.id === id
      ? { ...prev, stale: true }
      : { status: "failed", message: got.failed };
  }
  return got.detail ? { status: "ready", detail: got.detail } : { status: "missing" };
}

export type ChangeAnswer = { saved: true } | { saved: false; why: string };

/**
 * One change to an order: say it is done, or why not. Either way the order is read again — a refusal
 * often means someone else changed it first (the customer cancelled, the deadline passed).
 */
export async function changeOrder(
  work: () => Promise<void>,
  say: (e: unknown) => string,
  page: { onSaved: () => void; onRefused: (why: string) => void; reload: () => void },
): Promise<ChangeAnswer> {
  let answer: ChangeAnswer = { saved: true };
  try {
    await work();
    page.onSaved();
  } catch (e) {
    const why = say(e);
    page.onRefused(why);
    answer = { saved: false, why };
  }
  page.reload();
  return answer;
}
