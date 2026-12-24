"use client";

import { useEffect, useRef, useState } from "react";
import { baht } from "@/lib/format";
import { reducedMotion } from "@/lib/motion";

/**
 * A baht amount that counts to its new value (ease-out, 600 ms) instead of jumping — totals,
 * savings. Screen readers get the final amount only. `from` sets where the first count starts
 * (default: no count on first show).
 */
export function CountUp({
  satang,
  from,
  ms = 600,
}: {
  satang: number;
  from?: number;
  ms?: number;
}) {
  const [shown, setShown] = useState(from ?? satang);
  const last = useRef(from ?? satang);
  useEffect(() => {
    const a = last.current;
    last.current = satang;
    if (a === satang || reducedMotion()) {
      setShown(satang);
      return;
    }
    const t0 = performance.now();
    let raf = 0;
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / ms);
      setShown(k < 1 ? Math.round((a + (satang - a) * (1 - (1 - k) ** 3)) / 100) * 100 : satang);
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [satang, ms]);
  return (
    <span>
      <span aria-hidden="true">{baht(shown)}</span>
      <span className="sr-only">{baht(satang)}</span>
    </span>
  );
}
