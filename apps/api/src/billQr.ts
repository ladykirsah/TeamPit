import { DurableObject } from "cloudflare:workers";
import type { Env } from "./index";

/**
 * The bill QR (owner, 30 Dec 2026: "how about customer scan QR code i get bill save? one QR, because
 * only one scan at a time"). One printed QR per shop that never changes. Staff put a paid bill's
 * picture on it; the first phone to open it gets that bill, and the QR is empty again.
 */

/** A bill comes off the QR by itself after this long. */
export const LIVE_MS = 3 * 60_000;
/** A waiting bill whose staff phone stopped asking this long ago (closed, asleep) loses its place. */
export const SILENT_MS = 30_000;
/** How long the staff phone can still read "opened", and the same customer page ask again. */
const OPENED_MS = 10 * 60_000;
/** The customer's page, and the picture behind it, last this long. */
export const PICTURE_MS = 24 * 60 * 60_000;

type Lang = "th" | "en";

interface Offer {
  id: string;
  /** Whose bill: the car's plate, shown on another staff phone that waits. */
  label: string;
  /** The picture's name in the bucket; nobody can guess it, and only the opening phone is told. */
  code: string;
  lang: Lang;
  /** When it went on the QR; null while it waits. */
  liveAt: number | null;
  askedAt: number;
}

interface Opened {
  id: string;
  code: string;
  lang: Lang;
  /** The page that took it, so its own retry gets the same bill and never the next one. */
  key: string;
  at: number;
}

export interface QrState {
  /** The first is on the QR, the rest wait in order. */
  offers: Offer[];
  opened: Opened[];
}

export const EMPTY_QR: QrState = { offers: [], opened: [] };

export type OfferView =
  | { state: "live"; secondsLeft: number }
  | { state: "waiting"; other: string }
  | { state: "opened" }
  | { state: "gone" };

/** Takes off what ran out, and puts the next waiting bill on. */
export function settle(qr: QrState, now: number): QrState {
  const kept = qr.offers.filter((o) =>
    o.liveAt === null ? now - o.askedAt <= SILENT_MS : now - o.liveAt < LIVE_MS,
  );
  return {
    offers: kept.map((o, i) => (i === 0 && o.liveAt === null ? { ...o, liveAt: now } : o)),
    opened: qr.opened.filter((o) => now - o.at < OPENED_MS),
  };
}

export function addOffer(
  qr: QrState,
  bill: { id: string; label: string; code: string; lang: Lang },
  now: number,
): QrState {
  const offers = [...qr.offers, { ...bill, liveAt: null, askedAt: now }];
  return settle({ ...qr, offers }, now);
}

/** The staff phone asks where its bill is; asking is also what keeps a waiting bill's place. */
export function askOffer(qr: QrState, id: string, now: number): { qr: QrState; view: OfferView } {
  const heard = qr.offers.map((o) => (o.id === id ? { ...o, askedAt: now } : o));
  const next = settle({ ...qr, offers: heard }, now);
  return { qr: next, view: viewOf(next, id, now) };
}

export function viewOf(qr: QrState, id: string, now: number): OfferView {
  if (qr.opened.some((o) => o.id === id)) return { state: "opened" };
  const place = qr.offers.findIndex((o) => o.id === id);
  if (place < 0) return { state: "gone" };
  const first = qr.offers[0]!;
  if (place > 0) return { state: "waiting", other: first.label };
  return { state: "live", secondsLeft: Math.ceil((first.liveAt! + LIVE_MS - now) / 1000) };
}

export function dropOffer(
  qr: QrState,
  id: string,
  now: number,
): { qr: QrState; code: string | null } {
  const code = qr.offers.find((o) => o.id === id)?.code ?? null;
  return { qr: settle({ ...qr, offers: qr.offers.filter((o) => o.id !== id) }, now), code };
}

/** A customer's page opened the QR. The first one takes the bill; the QR is empty at once. */
export function openQr(
  qr: QrState,
  key: string,
  now: number,
): { qr: QrState; bill: { code: string; lang: Lang } | null } {
  const next = settle(qr, now);
  const mine = next.opened.find((o) => o.key === key);
  if (mine) return { qr: next, bill: { code: mine.code, lang: mine.lang } };
  const [first, ...rest] = next.offers;
  if (!first) return { qr: next, bill: null };
  const { id, code, lang } = first;
  const opened = [...next.opened, { id, code, lang, key, at: now }];
  return { qr: settle({ offers: rest, opened }, now), bill: { code, lang } };
}

/**
 * One per shop, so two phones that scan in the same second are answered one after the other and only
 * the first gets the bill.
 */
export class BillQr extends DurableObject<Env> {
  private async change<T>(work: (qr: QrState, now: number) => { qr: QrState; out: T }): Promise<T> {
    // Storage reads and writes hold back every other call until they are done (the input gate).
    const qr = (await this.ctx.storage.get<QrState>("qr")) ?? EMPTY_QR;
    const { qr: next, out } = work(qr, Date.now());
    if (JSON.stringify(next) !== JSON.stringify(qr)) await this.ctx.storage.put("qr", next);
    return out;
  }

  add(bill: { id: string; label: string; code: string; lang: Lang }): Promise<OfferView> {
    return this.change((qr, now) => {
      const next = addOffer(qr, bill, now);
      return { qr: next, out: viewOf(next, bill.id, now) };
    });
  }

  ask(id: string): Promise<OfferView> {
    return this.change((qr, now) => {
      const { qr: next, view } = askOffer(qr, id, now);
      return { qr: next, out: view };
    });
  }

  /** The picture's code, for deleting it; null when the bill was not on the QR any more. */
  drop(id: string): Promise<string | null> {
    return this.change((qr, now) => {
      const { qr: next, code } = dropOffer(qr, id, now);
      return { qr: next, out: code };
    });
  }

  open(key: string): Promise<{ code: string; lang: Lang } | null> {
    return this.change((qr, now) => {
      const { qr: next, bill } = openQr(qr, key, now);
      return { qr: next, out: bill };
    });
  }
}

// ── The pictures ─────────────────────────────────────────────────────────────────────────────────

const FOLDER = "bill-qr/";
const MAX_BYTES = 5 * 1024 * 1024;
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const CODE = /^[0-9a-f]{32}$/;
const keyOf = (code: string) => `${FOLDER}${code}.png`;

function newCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Keeps the bill's picture; null when it is not a PNG or is over 5 MB. */
export async function keepPicture(
  bucket: R2Bucket,
  bytes: ArrayBuffer,
  fileName: string,
): Promise<string | null> {
  const head = new Uint8Array(bytes.slice(0, PNG.length));
  if (bytes.byteLength > MAX_BYTES || !PNG.every((b, i) => head[i] === b)) return null;
  const code = newCode();
  // Only plain letters, so the name can go into a header as it is.
  const name = fileName.replace(/[^A-Za-z0-9._-]/g, "").slice(0, 60) || "bill.png";
  await bucket.put(keyOf(code), bytes, {
    httpMetadata: { contentType: "image/png" },
    customMetadata: { name },
  });
  return code;
}

export async function deletePicture(bucket: R2Bucket, code: string): Promise<void> {
  await bucket.delete(keyOf(code));
}

/** The bill's picture for the phone that was told its code, for one day. */
export async function readPicture(
  bucket: R2Bucket,
  code: string,
  now: number,
): Promise<{ body: R2ObjectBody["body"]; name: string } | null> {
  if (!CODE.test(code)) return null;
  const kept = await bucket.get(keyOf(code));
  if (!kept || now - kept.uploaded.getTime() > PICTURE_MS) return null;
  return { body: kept.body, name: kept.customMetadata?.name ?? "bill.png" };
}

/** Nightly: bill pictures older than a day go. */
export async function purgeBillPictures(bucket: R2Bucket, now: number): Promise<number> {
  const old: string[] = [];
  let cursor: string | undefined;
  do {
    const page = await bucket.list({ prefix: FOLDER, ...(cursor ? { cursor } : {}) });
    for (const o of page.objects) if (now - o.uploaded.getTime() > PICTURE_MS) old.push(o.key);
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);
  // R2 deletes at most 1,000 at a time.
  for (let i = 0; i < old.length; i += 1000) await bucket.delete(old.slice(i, i + 1000));
  return old.length;
}

/** A page's own random key, as bill.js makes it. */
export const pageKey = (v: unknown): string | null =>
  typeof v === "string" && /^[0-9a-f-]{16,64}$/.test(v) ? v : null;
