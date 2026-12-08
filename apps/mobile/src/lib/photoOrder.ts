/**
 * Dragging a product's pictures into a new order, as on Shopee Seller Centre (owner 8 Dec 2026):
 * the picture you hold moves to the spot under your finger or pointer and the others shift over.
 */

/** The list with the item at `from` moved to `to` (both clamped into the list). */
export function moveItem<T>(items: readonly T[], from: number, to: number): T[] {
  const out = [...items];
  if (from < 0 || from >= out.length) return out;
  const at = Math.max(0, Math.min(to, out.length - 1));
  const [held] = out.splice(from, 1);
  out.splice(at, 0, held as T);
  return out;
}

export interface Slot {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Which picture spot a point is over, or -1 between and outside them. */
export function slotAt(slots: readonly (Slot | null)[], x: number, y: number): number {
  return slots.findIndex(
    (s) => !!s && x >= s.x && x <= s.x + s.width && y >= s.y && y <= s.y + s.height,
  );
}

/** True when the saved pictures, in their new order, are not the stored order. */
export function orderChanged(stored: readonly string[], now: readonly string[]): boolean {
  return stored.length !== now.length || stored.some((id, i) => id !== now[i]);
}
