import { useCallback, useEffect, useState } from "react";
import { API_BASE } from "@/lib/config";
import { newestOnly } from "@/lib/newestOnly";
import { loadedOrder, type OrderLoad } from "@/lib/orderChange";
import { fetchOrderDetail } from "@/lib/ordersApi";

/** One order from the API — for its page and its files' own pages — with a way to load it again. */
export function useOrderDetail(
  id: string,
  token: string | null,
): { load: OrderLoad; reload: () => void } {
  const [load, setLoad] = useState<OrderLoad>({ status: "loading" });
  const [newest] = useState(newestOnly);
  const reload = useCallback(() => {
    if (!token) return;
    void newest(
      () => fetchOrderDetail(fetch, API_BASE, token, id),
      (detail) => setLoad((prev) => loadedOrder(prev, id, { detail })),
      (e) =>
        setLoad((prev) =>
          loadedOrder(prev, id, { failed: e instanceof Error ? e.message : String(e) }),
        ),
    );
  }, [id, token, newest]);
  useEffect(reload, [reload]);
  return { load, reload };
}
