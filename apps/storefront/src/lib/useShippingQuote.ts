"use client";

import { useEffect, useState } from "react";
import type { CartLine } from "./cart";

export interface ShippingFee {
  satang: number;
  isRemote: boolean;
}

/** The order button never waits longer than this for the fee; the server checks the total anyway. */
const MAX_WAIT_MS = 8000;

/**
 * The live shipping fee for the checkout summary (computer and phone). `quoting` is true only while
 * the fee is on its way: the total on the order button is not the real one yet. When the fee can't
 * be had, the button works, and the server answers with the fee before it takes the order.
 */
export function useShippingQuote(lines: CartLine[], postcode: string) {
  const [shipping, setShipping] = useState<ShippingFee | null>(null);
  const [quoting, setQuoting] = useState(false);
  // Refetch only when the cart or the destination changes, not on every render.
  const cartKey = lines.map((l) => `${l.variantId}x${l.qty}`).join(",");

  useEffect(() => {
    if (lines.length === 0 || !/^\d{5}$/.test(postcode)) {
      setShipping(null);
      setQuoting(false);
      return;
    }
    let cancelled = false;
    setQuoting(true);
    const giveUp = setTimeout(() => setQuoting(false), MAX_WAIT_MS);
    void (async () => {
      let fee: ShippingFee | null = null;
      try {
        const res = await fetch("/api/shipping/quote", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            lines: lines.map((l) => ({ variantId: l.variantId, qty: l.qty })),
            postcode,
          }),
        });
        const data = (await res.json()) as { shippingSatang?: number; isRemote?: boolean };
        if (res.ok && typeof data.shippingSatang === "number")
          fee = { satang: data.shippingSatang, isRemote: data.isRemote === true };
      } catch {
        // no fee shown
      }
      if (cancelled) return; // an older answer, after a fast address edit
      setShipping(fee);
      setQuoting(false);
    })();
    return () => {
      cancelled = true;
      clearTimeout(giveUp);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cartKey, postcode]);

  return { shipping, setShipping, quoting };
}
