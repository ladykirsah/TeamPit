import type { Phrase } from "@l-shopee/shared/lang";
import { useCallback, useEffect, useRef, useState } from "react";
import { API_BASE } from "@/lib/config";
import { joinPhones, phonesOf } from "@/lib/customerPage";
import { fetchCarDetail, type CarDetail } from "@/lib/customersApi";
import { saveCustomer } from "@/lib/posApi";
import { useAuth } from "../AppProviders";

const TOAST_MS = 3500;

export interface CarEdit {
  name: string;
  phones: string[];
  /** The car by its own name on the list, as it is saved; "" when none is known. */
  car: string;
  notes: string;
}

/** One car's page: its record, open quotation and visits; แก้ไข saves name, phones, car and notes. */
export function useCarPage(plate: string, province: string) {
  const auth = useAuth();
  const token = auth.status === "signed-in" ? auth.token : "";
  const [detail, setDetail] = useState<CarDetail | null>(null);
  const [failed, setFailed] = useState(false);
  const [edit, setEdit] = useState<CarEdit | null>(null);
  const [busy, setBusy] = useState(false);
  const [toast, setToastState] = useState<{ title: Phrase; detail: Phrase } | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = (title: Phrase, detail: Phrase) => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToastState({ title, detail });
    toastTimer.current = setTimeout(() => setToastState(null), TOAST_MS);
  };

  const load = useCallback(async () => {
    if (!token || !plate) return;
    try {
      setDetail(await fetchCarDetail(fetch, API_BASE, token, plate, province));
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [token, plate, province]);

  useEffect(() => {
    void load();
  }, [load]);

  const startEdit = () => {
    const c = detail?.customer;
    const phones = phonesOf(c?.phone ?? null);
    setEdit({
      name: c?.customerName ?? "",
      phones: phones.length > 0 ? phones : [""],
      car: c?.carModel?.trim() ?? "",
      notes: c?.notes ?? "",
    });
  };

  /** บันทึก: only what is filled goes, so a blank never wipes what is saved. */
  const save = async () => {
    if (!edit || busy || !token) return;
    setBusy(true);
    try {
      const phone = joinPhones(edit.phones);
      await saveCustomer(fetch, API_BASE, token, {
        licensePlate: detail?.customer?.licensePlate ?? plate,
        // A car is its plate AND its province (plan 13.11).
        plateProvince: detail?.customer?.plateProvince ?? province,
        ...(edit.name.trim() ? { customerName: edit.name.trim() } : {}),
        ...(phone ? { phone } : {}),
        ...(edit.car ? { carModel: edit.car } : {}),
        ...(edit.notes.trim() ? { notes: edit.notes.trim() } : {}),
      });
      setEdit(null);
      showToast(
        { th: "บันทึกแล้ว", en: "Saved" },
        { th: "ข้อมูลใหม่ขึ้นในหน้านี้", en: "Shown on this page" },
      );
      await load();
    } catch {
      showToast({ th: "บันทึกไม่สำเร็จ", en: "Not saved" }, { th: "ลองอีกครั้ง", en: "Try again" });
    } finally {
      setBusy(false);
    }
  };

  return { detail, failed, load, edit, setEdit, startEdit, save, toast };
}

export type CarPage = ReturnType<typeof useCarPage>;
