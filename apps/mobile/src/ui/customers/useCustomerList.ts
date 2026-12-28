import type { Phrase } from "@l-shopee/shared/lang";
import { useCallback, useEffect, useRef, useState } from "react";
import { canSeeAirplus } from "@l-shopee/core";
import { API_BASE } from "@/lib/config";
import {
  fetchAccounts,
  fetchCarList,
  fetchSummary,
  recalcAllCredit,
  type AccountRow,
  type CarRow,
  type CustomerSummary,
} from "@/lib/customersApi";
import { newestOnly } from "@/lib/newestOnly";
import { readShopAccounts } from "@/lib/posApi";
import { useAuth } from "../AppProviders";

export type Side = "shop" | "airplus";

const SEARCH_WAIT_MS = 250;
const TOAST_MS = 3500;

/** What the ลูกค้า list remembers: which side, what was typed, the counts and the rows. */
export function useCustomerList() {
  const auth = useAuth();
  const token = auth.status === "signed-in" ? auth.token : "";
  /** A ช่าง sees เด่นแอร์'s cars and their history: no AirPlus side, no summary (owner, 27 Dec 2026). */
  const seesAll = auth.status === "signed-in" && canSeeAirplus(auth.staff.role);
  const [side, setSide] = useState<Side>("shop");
  const [q, setQ] = useState("");
  /** The car list by month ("2026-11"); "" is every month. */
  const [month, setMonth] = useState("");
  const [cars, setCars] = useState<CarRow[] | null>(null);
  const [accounts, setAccounts] = useState<AccountRow[] | null>(null);
  const [summary, setSummary] = useState<Record<Side, CustomerSummary | null>>({
    shop: null,
    airplus: null,
  });
  const [shopName, setShopName] = useState("");
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  // A slow answer to what was typed before must not replace the newest one.
  const [newest] = useState(newestOnly);
  const [toast, setToastState] = useState<{ title: Phrase; detail: Phrase } | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((title: Phrase, detail: Phrase) => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToastState({ title, detail });
    toastTimer.current = setTimeout(() => setToastState(null), TOAST_MS);
  }, []);

  const loadSummary = useCallback(async () => {
    if (!token) return;
    const [shop, airplus, name] = await Promise.allSettled([
      seesAll ? fetchSummary(fetch, API_BASE, token, "shop") : null,
      seesAll ? fetchSummary(fetch, API_BASE, token, "airplus") : null,
      readShopAccounts(fetch, API_BASE, token),
    ]);
    setSummary({
      shop: shop.status === "fulfilled" ? shop.value : null,
      airplus: airplus.status === "fulfilled" ? airplus.value : null,
    });
    if (name.status === "fulfilled") setShopName(name.value.name);
  }, [token, seesAll]);

  const loadRows = useCallback(
    async (which: Side, text: string) => {
      if (!token) return;
      const answered = <T>(show: (rows: T) => void) => {
        return (rows: T) => {
          show(rows);
          setFailed(false);
        };
      };
      const failed = () => setFailed(true);
      if (which === "shop") {
        await newest(
          () => fetchCarList(fetch, API_BASE, token, text, month),
          answered(setCars),
          failed,
        );
      } else {
        await newest(
          () => fetchAccounts(fetch, API_BASE, token, text),
          answered(setAccounts),
          failed,
        );
      }
    },
    [token, newest, month],
  );

  useEffect(() => {
    void loadSummary();
  }, [loadSummary]);

  // Typing waits a moment so each key does not ask the server.
  useEffect(() => {
    const timer = setTimeout(() => void loadRows(side, q), SEARCH_WAIT_MS);
    return () => clearTimeout(timer);
  }, [side, q, loadRows]);

  const switchSide = (next: Side) => {
    setSide(next);
    setQ("");
    setMonth("");
  };

  /** Typing looks through every car, so it leaves the month; picking a month clears the typing. */
  const search = (text: string) => {
    setQ(text);
    if (text.trim() !== "") setMonth("");
  };
  const pickMonth = (next: string) => {
    if (next === month) return;
    setCars(null);
    setQ("");
    setMonth(next);
  };

  const reload = useCallback(async () => {
    await Promise.all([loadSummary(), loadRows(side, q)]);
  }, [loadSummary, loadRows, side, q]);

  /** อัปเดตเครดิตทั้งหมด. */
  const recalc = async () => {
    if (!token || busy) return;
    setBusy(true);
    try {
      await recalcAllCredit(fetch, API_BASE, token);
      showToast(
        { th: "อัปเดตเครดิตแล้ว", en: "Credit updated" },
        { th: "ทุกบัญชีใช้กติกาปัจจุบันแล้ว", en: "Every account uses today's rules" },
      );
      await loadRows("airplus", q);
    } catch {
      showToast(
        { th: "อัปเดตเครดิตไม่สำเร็จ", en: "Credit was not updated" },
        { th: "ลองอีกครั้ง", en: "Try again" },
      );
    } finally {
      setBusy(false);
    }
  };

  return {
    token,
    seesAll,
    side,
    switchSide,
    q,
    setQ: search,
    month,
    pickMonth,
    cars,
    accounts,
    summary: summary[side],
    shopName,
    failed,
    reload,
    recalc,
    toast,
    showToast,
  };
}

export type CustomerList = ReturnType<typeof useCustomerList>;
