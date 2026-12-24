"use client";

import { useEffect } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { CONSENT_EVENT, getConsent } from "@/lib/consent";
import { visit } from "@/lib/visit";
import { adEvent, startAdTags } from "@/lib/adTags";

/**
 * The detailed journey for visitors who said yes (see lib/visit.ts): every page with its query,
 * searches, every tap on a link or button, how far down each page they scrolled, and how long they
 * stayed. Also starts the ad tags the visitor's choice allows. Does nothing without consent.
 */
export function VisitTracker() {
  const pathname = usePathname();
  const search = useSearchParams().toString();

  // Tags start on load (returning visitor) and the moment a choice is saved.
  useEffect(() => {
    startAdTags();
    const on = () => {
      startAdTags();
      const c = getConsent();
      if (c)
        visit("consent", {
          detail: `analytics=${c.analytics ? 1 : 0} marketing=${c.marketing ? 1 : 0}`,
        });
      visit("page_view");
    };
    window.addEventListener(CONSENT_EVENT, on);
    return () => window.removeEventListener(CONSENT_EVENT, on);
  }, []);

  // One page_view per page (path or query change), plus search and checkout start.
  useEffect(() => {
    visit("page_view");
    adEvent("page_view");
    const q = new URLSearchParams(search).get("q");
    if (pathname.startsWith("/search") && q) {
      visit("search", { detail: q.slice(0, 200) });
      adEvent("search", { search: q.slice(0, 200) });
    }
    if (pathname === "/checkout") {
      visit("checkout_start");
      adEvent("checkout_start");
    }

    // Scroll depth (25/50/75/100) and time on this page.
    const start = Date.now();
    const hit = new Set<number>();
    const onScroll = () => {
      const h = document.documentElement.scrollHeight - innerHeight;
      const pct = h <= 0 ? 100 : Math.round((scrollY / h) * 100);
      for (const m of [25, 50, 75, 100]) {
        if (pct >= m && !hit.has(m)) {
          hit.add(m);
          visit("scroll", { detail: String(m) });
        }
      }
    };
    let sent = false;
    const leave = () => {
      if (sent) return;
      sent = true;
      visit("page_time", { detail: String(Math.round((Date.now() - start) / 1000)) });
    };
    const onHide = () => {
      if (document.visibilityState === "hidden") leave();
    };
    addEventListener("scroll", onScroll, { passive: true });
    document.addEventListener("visibilitychange", onHide);
    addEventListener("pagehide", leave);
    return () => {
      leave();
      removeEventListener("scroll", onScroll);
      document.removeEventListener("visibilitychange", onHide);
      removeEventListener("pagehide", leave);
    };
  }, [pathname, search]);

  // Every tap on a link or button: its words and where it goes.
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const el = (e.target as Element | null)?.closest?.("a,button,[role=button],[role=switch]");
      if (!el) return;
      const label = (el.getAttribute("aria-label") || el.textContent || "")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 80);
      const href = el instanceof HTMLAnchorElement ? el.getAttribute("href") || "" : "";
      visit("tap", {
        detail: href ? `${label} → ${href}`.slice(0, 300) : label || el.tagName.toLowerCase(),
      });
    };
    document.addEventListener("click", onClick, { capture: true });
    return () => document.removeEventListener("click", onClick, { capture: true });
  }, []);

  return null;
}
