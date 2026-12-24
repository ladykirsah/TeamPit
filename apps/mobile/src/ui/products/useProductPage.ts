import type { Phrase } from "@l-shopee/shared/lang";
import { useFocusEffect } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { API_BASE } from "@/lib/config";
import { copyText } from "@/lib/copyText";
import type { ProductDetail } from "@/lib/productEdit";
import { nameLabel } from "@/lib/productPickers";
import {
  fetchAttributes,
  fetchProductDetail,
  onlineOf,
  setOnline,
  withOnline,
  type Attributes,
  type OnlineShop,
} from "@/lib/productsApi";
import { fetchShopeeFees, NO_FEES, totalBp } from "@/lib/shopeeFees";
import { useAuth, useLang } from "../AppProviders";
import { useRights } from "./useRights";

const TOAST_MS = 3000;

/** One product, read fresh each time its page comes back into view (after แก้ไข saves). */
export function useProductPage(id: string) {
  const auth = useAuth();
  const { t } = useLang();
  const token = auth.status === "signed-in" ? auth.token : "";
  const rights = useRights();
  const [detail, setDetail] = useState<ProductDetail | null>(null);
  const [attrs, setAttrs] = useState<Attributes | null>(null);
  /** The shop's Shopee fees, all added up (ข้อมูลร้าน · ค่าคอม Shopee): the Shopee ⌄ takes them off. */
  const [shopeeFeeBp, setShopeeFeeBp] = useState(0);
  /** ค่าคอม Lazada and ค่าคอม ThaiMart, each added up the same way (6 Dec 2026). */
  const [otherFeeBp, setOtherFeeBp] = useState({ lazada: 0, thaimart: 0 });
  /** "gone": deleted elsewhere; "failed": did not load. */
  const [problem, setProblem] = useState<"gone" | "failed" | null>(null);
  const [toast, setToastState] = useState<{ title: Phrase; detail: Phrase } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((title: Phrase, detail: Phrase = { th: "", en: "" }) => {
    if (timer.current) clearTimeout(timer.current);
    setToastState({ title, detail });
    timer.current = setTimeout(() => setToastState(null), TOAST_MS);
  }, []);

  const load = useCallback(async () => {
    if (!token || !id) return;
    try {
      const [d, lists, fees, lazada, thaimart] = await Promise.all([
        fetchProductDetail(fetch, API_BASE, token, id),
        fetchAttributes(fetch, API_BASE, token),
        fetchShopeeFees(fetch, API_BASE, token),
        // A missing fee only leaves that shop's profit without it; the page still opens.
        fetchShopeeFees(fetch, API_BASE, token, "lazada").catch(() => NO_FEES),
        fetchShopeeFees(fetch, API_BASE, token, "thaimart").catch(() => NO_FEES),
      ]);
      setDetail(d);
      setAttrs(lists);
      setShopeeFeeBp(totalBp(fees));
      setOtherFeeBp({ lazada: totalBp(lazada), thaimart: totalBp(thaimart) });
      setProblem(d ? null : "gone");
    } catch {
      setProblem("failed");
    }
  }, [token, id]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const label = (kind: keyof Attributes, name: string | null): string =>
    t(nameLabel(attrs?.[kind] ?? [], name));

  const copy = async (code: string) => {
    if (await copyText(code)) showToast({ th: `คัดลอก ${code} แล้ว`, en: `${code} copied` });
    else showToast({ th: "คัดลอกไม่ได้ ลองอีกครั้ง", en: "Not copied, try again" });
  };

  /**
   * A ขายออนไลน์ switch tapped on the page itself (owner 8 Dec 2026: "adjustable in both of view
   * and edit mode as shortcut"): it flips at once and saves; a refusal puts it back and says so.
   */
  const toggleOnline = async (shop: OnlineShop, on: boolean) => {
    if (!detail) return;
    const before = detail.product;
    // Only this switch moves, and only it goes back: another may have been tapped meanwhile.
    const put = (part: Partial<ProductDetail["product"]>) =>
      setDetail((d) => d && { ...d, product: { ...d.product, ...part } });
    put(withOnline(before, shop, on));
    try {
      const updatedAt = await setOnline(fetch, API_BASE, token, before.id, shop, on);
      if (updatedAt !== null) put({ updatedAt });
    } catch {
      put(onlineOf(before, shop));
      showToast({ th: "บันทึกไม่ได้ ลองอีกครั้ง", en: "Not saved, try again" });
    }
  };

  return {
    token,
    rights,
    detail,
    toggleOnline,
    shopeeFeeBp,
    otherFeeBp,
    problem,
    load,
    label,
    copy,
    toast,
    showToast,
  };
}

export type ProductPage = ReturnType<typeof useProductPage>;
