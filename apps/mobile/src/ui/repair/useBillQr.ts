import { useCallback, useEffect, useRef, useState } from "react";
import { putBillOnQr, readBillQr, takeBillOffQr, type BillQrState } from "@/lib/billQrApi";
import { API_BASE } from "@/lib/config";
import { useAuth } from "../AppProviders";

/** How often the staff phone asks where its bill is. */
const ASK_EVERY_MS = 2000;

/**
 * One bill on the shop's bill QR, from the tap until it is opened, taken off or its time runs out.
 * `now` is null while no bill of this phone is on it.
 */
export function useBillQr() {
  const auth = useAuth();
  const token = auth.status === "signed-in" ? auth.token : "";
  const [bill, setBill] = useState<{ id: string; now: BillQrState } | null>(null);

  const open = useRef(true);
  useEffect(() => {
    open.current = true;
    return () => {
      open.current = false;
    };
  }, []);

  const put = async (b: Parameters<typeof putBillOnQr>[3]) => {
    const on = await putBillOnQr(fetch, API_BASE, token, b);
    if (open.current) return setBill(on);
    // The bill was closed while its picture went up: it must not hold the QR.
    takeBillOffQr(fetch, API_BASE, token, on.id).catch(() => {});
  };

  const id = bill?.id;
  const over = bill?.now.state === "opened";
  useEffect(() => {
    if (!id || over) return;
    let here = true;
    let asking = false;
    const ask = async () => {
      if (asking) return;
      asking = true;
      try {
        const now = await readBillQr(fetch, API_BASE, token, id);
        if (here) setBill(now.state === "gone" ? null : { id, now });
      } catch {
        // No internet for a moment: the last answer stays, and the next ask puts it right.
      }
      asking = false;
    };
    const timer = setInterval(() => void ask(), ASK_EVERY_MS);
    return () => {
      here = false;
      clearInterval(timer);
    };
  }, [id, over, token]);

  /** ปิด or เสร็จ. A bill nobody opened comes off the QR; if that fails, its three minutes do it. */
  const close = useCallback(() => {
    if (id && !over) takeBillOffQr(fetch, API_BASE, token, id).catch(() => {});
    setBill(null);
  }, [id, over, token]);

  return { now: bill?.now ?? null, put, close };
}
