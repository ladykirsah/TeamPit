import type { BillShop } from "@/lib/billShop";
import { splitFullPlate } from "@l-shopee/core";
import type { Phrase } from "@l-shopee/shared/lang";
import * as Crypto from "expo-crypto";
import { router } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Platform } from "react-native";
import { API_BASE } from "@/lib/config";
import {
  customerSummary,
  deleteDraft,
  fetchCustomer,
  onlyCarProvince,
  fetchDrafts,
  partLine,
  saveCustomer,
  saveDraft,
  sendBill,
  serviceLine,
  type CustomerSummary,
  type OpenDraft,
  type ProductRow,
} from "@/lib/posApi";
import {
  billMissing,
  buildBillDraft,
  buildBillSale,
  customerUpsert,
  discountOf,
  emptyBill,
  forBuyer,
  nextDocNumber,
  nextQuoteNumber,
  subtotal,
  type BillState,
  type Discount,
  type DocKind,
  type PosLine,
} from "@/lib/posBill";
import { clearCar, fillCar, otherCar, type CarFill } from "@/lib/carFill";
import { fetchCarList } from "@/lib/customersApi";
import { billFromDraft } from "@/lib/posDraft";
import {
  isNetworkError,
  queueAdd,
  queueAfterSend,
  queueKeeper,
  billPayment,
  paymentToSend,
  queueRefusal,
  saleToSend,
  type QueuedBill,
  type SendOutcome,
} from "@/lib/posQueue";
import { recordPayment, todaysSaleNumbers } from "@/lib/scanApi";
import { numberTaken, saleRefusal, saleSaved, type Buyer } from "@/lib/scanSale";
import { inTurn, keepForThisTab, unlessBusy } from "@/lib/tabLock";
import {
  readWorkingBill,
  saveWorkingBill,
  workingBillKey,
  worthKeeping,
  type IssueAttempt,
} from "@/lib/workingBill";
import { useAuth } from "../AppProviders";
import { readPref, writePref } from "../prefs";
import { PREF } from "@/lib/prefNames";
import { usePosData, type PosData } from "./usePosData";

export type PosSheet =
  | "part"
  | "service"
  | "discount"
  | "drafts"
  | "car"
  | "pay"
  | "queue"
  | "note"
  | "date"
  | "style"
  | "language"
  | "customer"
  | "preview"
  | { line: string }
  | { deleteDraft: string };

/** How the printed bill looks — on paper only, the record is the same. */
export interface PrintSettings {
  style: "receipt" | "invoice";
  lang: "th" | "en";
  /** The date printed on the bill; null = the day it is issued. */
  date: number | null;
}

/** The bill or quotation just finished, for the page that shows its file. */
export interface IssuedDoc {
  kind: "bill" | "quote";
  number: string;
  at: number;
  bill: BillState;
  print: PrintSettings;
  shop: BillShop;
  paymentMethod: "cash" | "promptpay" | null;
  receivedBy: string;
  /** Issued with no internet: on this phone, waiting to go to the system. */
  offline: boolean;
}

export interface Lookup {
  plate: string;
  /** The province looked up with the plate: a car is both (plan 13.11). */
  province: string;
  status: "idle" | "loading" | "done" | "error";
  summary: CustomerSummary | null;
}

const QUEUE_KEY = PREF.posQueue;
const RECEIVER_KEY = PREF.posReceiver;
const LAST_BILL_KEY = PREF.posLastBill;
/** This phone's last QT number, so a quote that became a bill is not numbered again. */
const LAST_QUOTE_KEY = PREF.posLastQuote;
/** Scan's last bill number on this phone (useScanSession) — both pages number DAS bills. */
const SCAN_LAST_BILL_KEY = PREF.lastSaleNumber;
/** How often bills waiting on this phone try the server again. */
const RETRY_MS = 60_000;

const NO_LOOKUP: Lookup = { plate: "", province: "", status: "idle", summary: null };

/** How long to wait for a tab that is closing or reloading to let go of the bill being made. */
const OTHER_TAB_MS = 1_500;

const newId = () => Crypto.randomUUID();

let lastChange: Promise<unknown> = Promise.resolve();
/** The bills waiting on this phone, changed one at a time, in this tab and any other. */
const waiting = queueKeeper({
  read: () => readPref(QUEUE_KEY),
  write: (raw) => writePref(QUEUE_KEY, raw),
  inTurn: (change) => {
    const mine = lastChange.then(() => inTurn(QUEUE_KEY, change));
    lastChange = mine.catch(() => undefined);
    return mine;
  },
});

/** The bills being made that this tab keeps; a second open tab leaves the saved one alone. */
const keptHere = new Map<string, Promise<boolean>>();
function keepsHere(key: string): Promise<boolean> {
  const asked = keptHere.get(key) ?? keepForThisTab(key, OTHER_TAB_MS);
  keptHere.set(key, asked);
  void asked.then((ours) => ours || keptHere.delete(key));
  return asked;
}

export function usePosSession() {
  const auth = useAuth();
  const token = auth.status === "signed-in" ? auth.token : "";
  const workingKey = auth.status === "signed-in" ? workingBillKey(auth.staff.userId) : "";
  const data: PosData = usePosData();
  const [bill, setBillState] = useState<BillState>(emptyBill);
  const [draftId, setDraftIdState] = useState<string | null>(null);
  const [quoteNumber, setQuoteNumberState] = useState<string | null>(null);
  const [print, setPrint] = useState<PrintSettings>({ style: "receipt", lang: "th", date: null });
  const [lookup, setLookup] = useState<Lookup>(NO_LOOKUP);
  const [sheet, setSheet] = useState<PosSheet | null>(null);
  const [tried, setTried] = useState(false);
  const [short, setShort] = useState<Record<string, number>>({});
  const [toast, setToastState] = useState<{ title: Phrase; detail: Phrase } | null>(null);
  const [payMethod, setPayMethod] = useState<"cash" | "promptpay">("cash");
  const [receiver, setReceiverState] = useState("");
  const [accountId, setAccountId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [issued, setIssued] = useState<IssuedDoc | null>(null);
  const [queue, setQueueState] = useState<QueuedBill[]>([]);
  const [lastBill, setLastBill] = useState<string | null>(null);
  /** This tab keeps the bill being made on the phone (set once a saved one has been read). */
  const [keeping, setKeeping] = useState(false);
  // One try of one bill keeps its id and number, so a retry is never a second sale (the server
  // keys on clientUuid). Any change to the bill starts a new try.
  const attempt = useRef<IssueAttempt | null>(null);
  /** The bill as it is now, for a step that waits on the server and then carries on. */
  const live = useRef({ bill, draftId, quoteNumber });
  /** What the plate filled in, so it goes when the plate changes. */
  const fill = useRef<CarFill | null>(null);
  const lookups = useRef(0);
  /** Keeping, opening, issuing: one at a time, so two quick taps never save or sell twice. */
  const job = useRef<Promise<unknown> | null>(null);
  /** Resolves when the saved bill, if any, is back on screen. */
  const restored = useRef<Promise<unknown>>(Promise.resolve());
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((title: Phrase, detail: Phrase) => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToastState({ title, detail });
    toastTimer.current = setTimeout(() => setToastState(null), 3500);
  }, []);

  const putBill = useCallback((change: (b: BillState) => BillState) => {
    live.current.bill = change(live.current.bill);
    setBillState(live.current.bill);
  }, []);
  const setDraftId = useCallback((id: string | null) => {
    live.current.draftId = id;
    setDraftIdState(id);
  }, []);
  const setQuoteNumber = useCallback((number: string | null) => {
    live.current.quoteNumber = number;
    setQuoteNumberState(number);
  }, []);
  const setBill = useCallback(
    (change: (b: BillState) => BillState) => {
      attempt.current = null;
      setShort({});
      putBill(change);
    },
    [putBill],
  );

  const showQueue = useCallback((next: readonly QueuedBill[]) => {
    setQueueState((was) => (JSON.stringify(was) === JSON.stringify(next) ? was : [...next]));
  }, []);

  useEffect(() => {
    void waiting.read().then(showQueue);
    void readPref(RECEIVER_KEY).then((v) => setReceiverState(v ?? ""));
    void readPref(LAST_BILL_KEY).then(setLastBill);
  }, [showQueue]);

  /** Runs unless something is already being saved; then the tap does nothing. */
  async function once<T>(run: () => Promise<T>): Promise<T | null> {
    if (job.current) return null;
    const mine = run();
    job.current = mine.catch(() => undefined);
    try {
      return await mine;
    } finally {
      job.current = null;
    }
  }
  /** For a page that sent staff here with a bill to open: it waits its turn instead. */
  async function whenFree<T>(run: () => Promise<T>): Promise<T | null> {
    await restored.current;
    while (job.current) await job.current;
    return once(run);
  }

  const setReceiver = (name: string) => {
    setReceiverState(name);
    void writePref(RECEIVER_KEY, name.trim() || null);
  };

  // ── the car and its customer ────────────────────────────────────────────────────────────────
  /**
   * The car on the bill: a car is its plate AND its province (plan 13.11). With only the plate
   * typed, a car the shop knows fills its province in when it is the only car with that plate;
   * otherwise the lookup waits for staff to type the province. Another car first takes away what
   * the last one filled in, and only the newest lookup may answer. The whole plate typed at once
   * ("1กก 1234 กทม") goes to its two boxes first.
   */
  const lookupPlate = useCallback(
    async (plate: string, province = "") => {
      const mine = ++lookups.current;
      const full = splitFullPlate(plate);
      const p = full?.plate ?? plate.trim();
      let typed = full?.province ?? province.trim();
      const was = fill.current;
      if (was && otherCar(was, p, typed)) {
        if (!full && typed === was.boxes.province) typed = "";
        fill.current = null;
        putBill((b) => clearCar(b, was));
      }
      if (full) putBill((b) => (b.plate.trim() === plate.trim() ? { ...b, ...full } : b));
      if (!p || !token) {
        setLookup({ ...NO_LOOKUP, plate: p, province: typed });
        return;
      }
      setLookup({ plate: p, province: typed, status: "loading", summary: null });
      try {
        const prov =
          typed || (onlyCarProvince(await fetchCarList(fetch, API_BASE, token, p), p) ?? "");
        if (mine !== lookups.current) return;
        if (!prov) {
          setLookup({ ...NO_LOOKUP, plate: p });
          return;
        }
        const summary = customerSummary(await fetchCustomer(fetch, API_BASE, token, p, prov));
        if (mine !== lookups.current) return;
        setLookup({ plate: p, province: prov, status: "done", summary });
        if (summary.known) {
          putBill((b) => {
            const next = fillCar(b, p, prov, summary);
            fill.current = next.fill;
            return next.bill;
          });
        }
      } catch {
        if (mine !== lookups.current) return;
        setLookup({ plate: p, province: typed, status: "error", summary: null });
      }
    },
    [token, putBill],
  );

  // ── the bill being made, kept on this phone ─────────────────────────────────────────────────
  useEffect(() => {
    if (!workingKey) return;
    let mounted = true;
    restored.current = (async () => {
      if (!(await keepsHere(workingKey)) || !mounted) return;
      const saved = readWorkingBill(await readPref(workingKey));
      if (!mounted) return;
      if (saved && !worthKeeping(live.current.bill)) {
        putBill(() => saved.bill);
        setDraftId(saved.draftId);
        setQuoteNumber(saved.quoteNumber);
        setPrint(saved.print);
        attempt.current = saved.attempt;
        fill.current = saved.fill;
        if (saved.bill.plate) void lookupPlate(saved.bill.plate, saved.bill.province);
      }
      setKeeping(true);
    })();
    return () => {
      mounted = false;
      setKeeping(false);
    };
    // Once per sign-in: a new `lookupPlate` is only a new token.
  }, [workingKey]);

  const keepWorking = () =>
    writePref(
      workingKey,
      saveWorkingBill({ ...live.current, print, attempt: attempt.current, fill: fill.current }),
    );
  useEffect(() => {
    if (keeping) void keepWorking();
  }, [keeping, bill, draftId, quoteNumber, print]);

  // ── items ───────────────────────────────────────────────────────────────────────────────────
  const addPart = (p: ProductRow) => {
    const there = bill.lines.find((l) => l.variantId === p.variantId);
    if (there) {
      step(there.key, 1);
      return;
    }
    setBill((b) => ({ ...b, lines: [...b.lines, partLine(p, b.buyer, newId())] }));
  };
  const addService = (s: { name: string; priceSatang: number }) =>
    setBill((b) => ({ ...b, lines: [...b.lines, serviceLine(s, newId())] }));
  const updateLine = (line: PosLine) =>
    setBill((b) => ({ ...b, lines: b.lines.map((l) => (l.key === line.key ? line : l)) }));
  const removeLine = (key: string) =>
    setBill((b) => ({ ...b, lines: b.lines.filter((l) => l.key !== key) }));

  function step(key: string, by: number) {
    const line = bill.lines.find((l) => l.key === key);
    if (!line) return;
    const next = line.quantity + by;
    if (next < 1) return;
    if (by > 0 && line.onHand !== null && next > line.onHand) {
      showToast(
        { th: `ในร้านเหลือ ${line.onHand} ชิ้น`, en: `${line.onHand} left in the shop` },
        { th: line.name, en: line.name },
      );
      return;
    }
    updateLine({ ...line, quantity: next });
  }

  const setBuyer = (buyer: Buyer) =>
    setBill((b) => ({ ...b, buyer, lines: forBuyer(b.lines, buyer) }));
  const setDoc = (doc: DocKind) => setBill((b) => ({ ...b, doc }));
  const setDiscount = (discount: Discount) => setBill((b) => ({ ...b, discount }));

  const total = subtotal(bill.lines) - discountOf(subtotal(bill.lines), bill.discount);
  const missing = billMissing(bill);

  // ── drafts and quotations ───────────────────────────────────────────────────────────────────
  const reset = () => {
    lookups.current += 1;
    fill.current = null;
    setBill(() => emptyBill());
    setDraftId(null);
    setQuoteNumber(null);
    setPrint({ style: "receipt", lang: "th", date: null });
    setLookup(NO_LOOKUP);
    setTried(false);
  };

  /** A new quote's number: the drafts as the server has them now, and this phone's last quote. */
  async function newQuoteNumber(): Promise<string> {
    const drafts = await fetchDrafts(fetch, API_BASE, token).catch(() => data.drafts);
    const last = await readPref(LAST_QUOTE_KEY);
    return nextQuoteNumber(
      drafts.map((d) => d.saleNumber),
      last,
      Date.now(),
    );
  }

  async function storeDraft(asDoc: DocKind): Promise<{ id: string; number: string | null } | null> {
    const now = live.current;
    const id = now.draftId ?? newId();
    try {
      const number = asDoc === "quote" ? (now.quoteNumber ?? (await newQuoteNumber())) : null;
      await saveDraft(
        fetch,
        API_BASE,
        token,
        buildBillDraft({ ...live.current.bill, doc: asDoc }, { draftId: id, saleNumber: number }),
      );
      setDraftId(id);
      setQuoteNumber(number);
      if (number) void writePref(LAST_QUOTE_KEY, number);
      void data.reloadDrafts();
      return { id, number };
    } catch (e) {
      showToast(
        { th: "บันทึกไม่ได้", en: "Not saved" },
        isNetworkError(e)
          ? {
              th: "ไม่มีเน็ต ลองอีกครั้งเมื่อเน็ตกลับมา",
              en: "No internet. Try again when it is back.",
            }
          : { th: String((e as Error).message), en: String((e as Error).message) },
      );
      return null;
    }
  }

  /** Keeps the bill on screen as a draft; again when it was changed while it was being saved. */
  async function park(): Promise<boolean> {
    for (;;) {
      const kept = live.current.bill;
      if (!(await storeDraft(kept.doc))) return false;
      if (live.current.bill === kept) return true;
    }
  }

  /** เก็บบิลนี้เป็นร่าง — park it and start a new bill. */
  const keepDraft = async (): Promise<boolean> => (await once(keepDraftNow)) ?? false;
  async function keepDraftNow(): Promise<boolean> {
    if (live.current.bill.lines.length === 0) {
      showToast(
        { th: "ยังไม่มีรายการ", en: "Nothing on the bill yet" },
        { th: "เพิ่มสินค้าหรือบริการก่อน", en: "Add a part or service first" },
      );
      return false;
    }
    if (!(await park())) return false;
    reset();
    showToast(
      { th: "เก็บเป็นร่างแล้ว", en: "Kept as a draft" },
      { th: "เปิดต่อได้จากถาด", en: "Open it again from the tray" },
    );
    return true;
  }

  /** Opening a draft never loses the bill on screen: it is kept as a draft first. */
  const openDraft = async (d: OpenDraft) => void (await once(() => openDraftNow(d)));
  async function openDraftNow(d: OpenDraft) {
    const now = live.current;
    if (now.bill.lines.length > 0 && now.draftId !== d.id && !(await park())) return;
    reset();
    const { bill: opened, quoteNumber: qt } = billFromDraft(d, data.products, newId);
    setBill(() => ({ ...opened, phones: opened.phones.length ? opened.phones : [""] }));
    setDraftId(d.id);
    setQuoteNumber(qt);
    setSheet(null);
    if (opened.plate) void lookupPlate(opened.plate, opened.province);
  }

  /** Scan's ลูกค้า sale, parked as a draft: open it here, ready for the customer's details. */
  const openFromScan = async (id: string, from: "scan" | "customer" = "scan") =>
    void (await whenFree(() => openFromScanNow(id, from)));
  async function openFromScanNow(id: string, from: "scan" | "customer") {
    const scan = from === "scan";
    try {
      const found = (await fetchDrafts(fetch, API_BASE, token)).find((d) => d.id === id);
      if (!found) {
        showToast(
          scan
            ? { th: "ไม่พบบิลจากหน้าสแกน", en: "The bill from Scan was not found" }
            : { th: "ไม่พบใบเสนอราคานี้", en: "This quotation was not found" },
          { th: "ดูในฉบับร่าง", en: "Look in drafts" },
        );
        return;
      }
      await openDraftNow(found);
      showToast(
        scan
          ? { th: "รับของจากหน้าสแกนแล้ว", en: "Items from Scan are in" }
          : {
              th: `เปิด ${found.saleNumber ?? "ใบเสนอราคา"} แล้ว`,
              en: `${found.saleNumber ?? "Quotation"} opened`,
            },
        { th: `${found.lines.length} รายการ`, en: `${found.lines.length} items` },
      );
      void data.reloadDrafts();
    } catch {
      showToast(
        { th: "เปิดบิลจากหน้าสแกนไม่ได้", en: "Could not open the bill from Scan" },
        { th: "บิลอยู่ในฉบับร่าง ลองอีกครั้ง", en: "It is in drafts · try again" },
      );
    }
  }

  /**
   * ลูกค้า's ทำใบเสนอราคา or ทำบิลให้: a fresh bill or quotation with this car already in. The bill on
   * screen is kept as a draft first, as opening a draft does.
   */
  const startForCar = async (plate: string, doc: DocKind, province = "") =>
    void (await whenFree(() => startForCarNow(plate, doc, province)));
  async function startForCarNow(plate: string, doc: DocKind, province: string) {
    if (live.current.bill.lines.length > 0 && !(await park())) return;
    reset();
    setBill(() => ({ ...emptyBill(), plate: plate.trim(), province: province.trim(), doc }));
    void lookupPlate(plate, province);
  }

  async function removeDraft(id: string) {
    try {
      await deleteDraft(fetch, API_BASE, token, id);
      if (live.current.draftId === id) setDraftId(null);
      await data.reloadDrafts();
    } catch {
      showToast({ th: "ลบไม่ได้", en: "Not deleted" }, { th: "ลองอีกครั้ง", en: "Try again" });
    }
  }

  /** A file of the bill before payment is kept as a quotation (drawn note: not a sale yet). */
  async function fileAsQuote(): Promise<string | null> {
    return (await once(() => storeDraft("quote")))?.number ?? null;
  }

  const saveQuote = async () => void (await once(saveQuoteNow));
  async function saveQuoteNow() {
    setTried(true);
    if (missing.length > 0) {
      showToast(
        { th: "ยังใส่ไม่ครบ", en: "Something is missing" },
        { th: "ดูช่องที่ขึ้นสีแดง", en: "See the fields marked in red" },
      );
      return;
    }
    setBusy(true);
    const saved = await storeDraft("quote");
    setBusy(false);
    if (!saved?.number) return;
    setIssued({
      kind: "quote",
      number: saved.number,
      at: Date.now(),
      bill: live.current.bill,
      print,
      shop: data.shop,
      paymentMethod: null,
      receivedBy: "",
      offline: false,
    });
    router.push("/pos/done");
  }

  // ── paying and issuing the bill ─────────────────────────────────────────────────────────────
  function startPay() {
    setTried(true);
    if (missing.length > 0) {
      showToast(
        { th: "ยังใส่ไม่ครบ", en: "Something is missing" },
        { th: "ดูช่องที่ขึ้นสีแดง", en: "See the fields marked in red" },
      );
      return;
    }
    setSheet("pay");
  }

  const account =
    data.accounts.find((a) => a.id === accountId) ??
    data.accounts.find((a) => a.isDefault) ??
    data.accounts[0] ??
    null;

  /** A second tap while the bill is on its way does nothing: it must not be issued twice. */
  const issue = async () => {
    try {
      await once(issueNow);
    } finally {
      setBusy(false);
    }
  };

  async function issueNow() {
    setBusy(true);
    const now = Date.now();
    // The bill as it is at this tap; the screen starts a new one before the last steps finish.
    const sold = live.current.bill;
    const sum = subtotal(sold.lines) - discountOf(subtotal(sold.lines), sold.discount);
    // Its own id, held here: a customer looked up meanwhile changes the bill on screen, and the
    // sale must still go out under an id (audit, 24 Dec 2026).
    const uuid = attempt.current?.uuid ?? newId();
    let number = attempt.current?.number ?? null;
    if (number === null) {
      // Today's numbers from the server right now, and Scan's last one on this phone — not only the
      // list this page loaded (bug hunt 15 Nov 2026: two bills got one number). Offline: that list.
      const fresh = await todaysSaleNumbers(fetch, API_BASE, token).catch(() => []);
      const scanLast = await readPref(SCAN_LAST_BILL_KEY);
      const known = [
        ...data.issuedNumbers,
        ...fresh,
        ...(await waiting.read()).map((q) => q.sale.saleNumber),
        lastBill,
        scanLast,
      ];
      number = nextDocNumber("DAS", known, now);
    }
    // Kept with the bill before it goes: after a page that died waiting, the same bill is tried
    // again under the same id.
    attempt.current = { uuid, number };
    if (keeping) await keepWorking();
    const sale = buildBillSale(sold, {
      clientUuid: uuid,
      saleNumber: number,
      paymentMethod: payMethod,
      receivedBy: receiver,
    });
    const after = {
      customer: customerUpsert(sold),
      draftId: live.current.draftId,
      payment: billPayment(payMethod, account, sum, number),
    };
    let offline = false;
    try {
      const result = await sendBill(fetch, API_BASE, token, sale);
      if (!saleSaved(result)) {
        // Nothing was saved, so the next tap takes a new number (the id stays the same).
        attempt.current = { uuid, number: numberTaken(result) ? null : number };
        setBusy(false);
        setSheet(null);
        setShort(
          Object.fromEntries(result.conflicts.map((c) => [c.productVariantId, c.available])),
        );
        const why = saleRefusal(result);
        showToast({ th: "ยังออกบิลไม่ได้", en: "The bill was not issued" }, why);
        return;
      }
    } catch (e) {
      if (!isNetworkError(e)) {
        setBusy(false);
        const msg = String((e as Error).message);
        showToast({ th: "ยังออกบิลไม่ได้", en: "The bill was not issued" }, { th: msg, en: msg });
        return;
      }
      offline = true;
      const bill: QueuedBill = {
        sale,
        issuedAt: now,
        totalSatang: sum,
        label: sold.buyer === "customer" ? sold.plate.trim() : sold.mechanicName.trim(),
        status: "waiting",
        reason: null,
        after,
      };
      showQueue(await waiting.change((q) => queueAdd(q, bill)));
    }
    setLastBill(number);
    void writePref(LAST_BILL_KEY, number);
    // Scan reads this one, so it follows a bill made here.
    void writePref(SCAN_LAST_BILL_KEY, number);
    setIssued({
      kind: "bill",
      number,
      at: now,
      bill: sold,
      print,
      shop: data.shop,
      paymentMethod: payMethod,
      receivedBy: payMethod === "cash" ? receiver.trim() : "",
      offline,
    });
    // Issued: the page starts an empty bill at once, so going back can never sell this one again
    // (audit, 24 Dec 2026).
    reset();
    setBusy(false);
    setSheet(null);
    router.push("/pos/done");
    if (!offline) void finishSent(sale, after, "issued");
  }

  /** The rest of a saved bill: the money record, the customer's car, the parked draft. Never silent. */
  async function finishSent(
    sale: QueuedBill["sale"],
    after: QueuedBill["after"],
    how: "issued" | "sent",
  ) {
    const tasks: Promise<unknown>[] = [];
    if (after?.payment) {
      const payment = paymentToSend(after.payment, sale.clientUuid);
      tasks.push(recordPayment(fetch, API_BASE, token, payment));
    }
    if (after?.customer) tasks.push(saveCustomer(fetch, API_BASE, token, after.customer));
    if (after?.draftId) tasks.push(deleteDraft(fetch, API_BASE, token, after.draftId));
    const results = await Promise.allSettled(tasks);
    if (results.some((r) => r.status === "rejected")) {
      const n = sale.saleNumber;
      showToast(
        how === "issued"
          ? { th: `ออกบิล ${n} แล้ว`, en: `Bill ${n} issued` }
          : { th: `ส่ง ${n} เข้าระบบแล้ว`, en: `${n} sent` },
        {
          th: "แต่บันทึกข้อมูลลูกค้าหรือการโอนไม่ครบ ลองแก้ในหน้าลูกค้า",
          en: "But the customer or payment record did not save",
        },
      );
    }
    void data.reload();
  }

  // ── bills waiting on this phone ─────────────────────────────────────────────────────────────
  const sending = useRef(false);
  /**
   * Sends every waiting bill once, one after another. Each is taken from the queue as it is saved
   * at that moment, so a bill issued meanwhile goes too and one already sent does not go again.
   * One tab sends at a time.
   */
  const resend = useCallback(async () => {
    if (sending.current || !token) return;
    sending.current = true;
    try {
      await unlessBusy(`${QUEUE_KEY}_send`, async () => {
        const tried = new Set<string>();
        for (;;) {
          const q = (await waiting.read()).find((b) => !tried.has(b.sale.clientUuid));
          if (!q) return;
          const { clientUuid } = q.sale;
          tried.add(clientUuid);
          const settle = async (outcome: SendOutcome) =>
            showQueue(await waiting.change((all) => queueAfterSend(all, clientUuid, outcome)));
          try {
            const result = await sendBill(fetch, API_BASE, token, saleToSend(q.sale, q.issuedAt));
            if (saleSaved(result)) {
              await settle({ kind: "saved" });
              void finishSent(q.sale, q.after, "sent");
            } else {
              await settle({ kind: "refused", reason: queueRefusal(q.sale, result) });
            }
          } catch (e) {
            if (isNetworkError(e)) return;
            await settle({ kind: "refused", reason: String((e as Error).message) });
          }
        }
      });
    } finally {
      sending.current = false;
      showQueue(await waiting.read());
    }
  }, [token, showQueue]);

  // Back online → the waiting bills go by themselves: when the phone says so, and every minute,
  // because shop wifi can stay "connected" while the internet behind it is down.
  useEffect(() => {
    if (queue.length === 0) return;
    const go = () => void resend();
    const timer = setInterval(go, RETRY_MS);
    if (Platform.OS === "web") window.addEventListener("online", go);
    go();
    return () => {
      clearInterval(timer);
      if (Platform.OS === "web") window.removeEventListener("online", go);
    };
  }, [queue.length, resend]);

  const newBill = () => {
    // An issued bill has already left the page; a saved quotation is still on it.
    if (issued?.kind !== "bill") reset();
    setIssued(null);
    router.replace("/pos");
  };

  return {
    data,
    bill,
    setBill,
    setBuyer,
    setDoc,
    setDiscount,
    draftId,
    quoteNumber,
    print,
    setPrint,
    lookup,
    lookupPlate,
    addPart,
    addService,
    updateLine,
    removeLine,
    step,
    total,
    missing,
    tried,
    short,
    sheet,
    setSheet,
    toast,
    showToast,
    payMethod,
    setPayMethod,
    receiver,
    setReceiver,
    account,
    setAccountId,
    busy,
    startPay,
    issue,
    saveQuote,
    keepDraft,
    fileAsQuote,
    openDraft,
    openFromScan,
    startForCar,
    removeDraft,
    issued,
    newBill,
    queue,
    resend,
  };
}

export type PosSession = ReturnType<typeof usePosSession>;
