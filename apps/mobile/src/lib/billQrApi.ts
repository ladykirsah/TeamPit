import { failure, session } from "./scanApi";
import type { FetchFn } from "./signIn";

/**
 * ให้ลูกค้าสแกน QR (owner, 30 Dec 2026): the bill's picture goes on the shop's one bill QR, the first
 * phone to open it takes it, and the QR is empty again.
 */

/**
 * What every bill QR says, on the staff phone and on the printed card. It never changes.
 * openExternalBrowser=1 makes LINE's scanner open it in the phone's own browser, where saving works.
 */
export const BILL_QR_URL = "https://denair.formulal.cc/bill?openExternalBrowser=1";

export type BillQrState =
  /** On the QR now, for this many more seconds. */
  | { state: "live"; secondsLeft: number }
  /** Another bill is on the QR; `other` says whose. This one goes on by itself after it. */
  | { state: "waiting"; other: string }
  /** The customer has it. */
  | { state: "opened" }
  /** Its time ran out, or it was taken off. */
  | { state: "gone" };

const SHOWN = new Set(["live", "waiting", "opened"]);

async function read(res: Response, why: string): Promise<BillQrState & { id?: string }> {
  if (!res.ok) throw await failure(res, why);
  const body = (await res.json()) as BillQrState & { id?: string };
  return SHOWN.has(body.state) ? body : { state: "gone" };
}

/** Puts the bill's picture on the QR. `label` is the car's plate: another phone's wait names it. */
export async function putBillOnQr(
  fetchFn: FetchFn,
  base: string,
  token: string,
  bill: { png: Blob; label: string; lang: "th" | "en"; fileName: string },
): Promise<{ id: string; now: BillQrState }> {
  const q = new URLSearchParams({ label: bill.label, lang: bill.lang, name: bill.fileName });
  const res = await fetchFn(`${base}/bill-qr?${q}`, {
    method: "POST",
    headers: { ...session(token), "content-type": "image/png" },
    body: bill.png,
  });
  const { id, ...now } = await read(res, "The bill was not put on the QR");
  return { id: id ?? "", now };
}

export async function readBillQr(
  fetchFn: FetchFn,
  base: string,
  token: string,
  id: string,
): Promise<BillQrState> {
  const res = await fetchFn(`${base}/bill-qr/${encodeURIComponent(id)}`, {
    headers: session(token),
  });
  return read(res, "The bill QR was not read");
}

/** ปิด: the bill comes off the QR. */
export async function takeBillOffQr(
  fetchFn: FetchFn,
  base: string,
  token: string,
  id: string,
): Promise<void> {
  const res = await fetchFn(`${base}/bill-qr/${encodeURIComponent(id)}`, {
    method: "DELETE",
    headers: session(token),
  });
  if (!res.ok) throw await failure(res, "The bill was not taken off the QR");
}

/** 165 → 2:45 */
export function minutesLeft(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
