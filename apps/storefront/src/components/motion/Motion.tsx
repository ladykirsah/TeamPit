"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  ADDED_EVENT,
  PHONE_MAX,
  flyTo,
  reducedMotion,
  replay,
  type AddedDetail,
} from "@/lib/motion";
import { CartDrawer } from "./CartDrawer";

const isPhone = () => window.innerWidth <= PHONE_MAX;
const isMouse = () => window.matchMedia("(hover: hover)").matches;

/** The first cart icon the shopper can see right now (header, photo bar or bottom tab). */
function visibleCartTarget(): Element | null {
  for (const el of document.querySelectorAll("[data-cart-target]")) {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < window.innerHeight) return el;
  }
  return null;
}

/** Phone: the photo flies in an arc to the cart icon on screen, then the count pops. */
function flyToCart(from: Element | null, img: string | null) {
  const target = visibleCartTarget();
  if (target) void flyTo(from, target, img);
}

/**
 * Store-wide motion, mounted once in the root layout: cart adds (fly on phone, drawer on computer),
 * sections that rise as they scroll in (computer), and the card photo growing into its product
 * page (computer, View Transitions — Safari 18+ / Chrome; others just navigate).
 */
export function Motion() {
  const pathname = usePathname();
  const router = useRouter();
  const [drawer, setDrawer] = useState(0);
  const vtDone = useRef<(() => void) | null>(null);

  // cart adds
  useEffect(() => {
    const on = (e: Event) => {
      const { from, img } = (e as CustomEvent<AddedDetail>).detail;
      if (isPhone()) flyToCart(from, img);
      else {
        replay(visibleCartTarget(), "ap-bump");
        setDrawer(1);
      }
    };
    window.addEventListener(ADDED_EVENT, on);
    return () => window.removeEventListener(ADDED_EVENT, on);
  }, []);

  // the drawer closes on any page change
  useEffect(() => setDrawer(0), [pathname]);

  // sections and cards below the first screen rise once as they scroll in (computer)
  useEffect(() => {
    if (isPhone() || reducedMotion() || !("IntersectionObserver" in window)) return;
    const io = new IntersectionObserver(
      (entries) => {
        let i = 0;
        for (const en of entries) {
          if (!en.isIntersecting) continue;
          const el = en.target as HTMLElement;
          el.style.setProperty("--i", String(i++ % 8));
          el.classList.add("ap-in");
          io.unobserve(el);
        }
      },
      { threshold: 0.15 },
    );
    const raf = requestAnimationFrame(() => {
      const els = document.querySelectorAll(
        ".home-desk > .section:not(.qa-section), .home-desk .section > .product-grid > *, .product-grid > *",
      );
      for (const el of els) {
        if (el.closest(".ap-rv")) continue;
        if (el.getBoundingClientRect().top < window.innerHeight) continue; // already on screen: leave it
        el.classList.add("ap-rv");
        io.observe(el);
      }
    });
    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      for (const el of document.querySelectorAll(".ap-rv")) el.classList.remove("ap-rv", "ap-in");
    };
  }, [pathname]);

  // the page change finished: let the view transition take its "after" picture
  useEffect(() => {
    vtDone.current?.();
    vtDone.current = null;
  }, [pathname]);

  // card photo → product page photo (computer with a mouse)
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)
        return;
      if (!("startViewTransition" in document) || isPhone() || !isMouse() || reducedMotion())
        return;
      const a = (e.target as Element).closest?.(
        "a[href^='/products/']",
      ) as HTMLAnchorElement | null;
      if (!a || a.target === "_blank") return;
      const pic = a.querySelector("img");
      const href = a.getAttribute("href");
      if (!pic || !href || href === pathname) return;
      e.preventDefault();
      for (const el of document.querySelectorAll<HTMLElement>(".ap-pimg"))
        el.style.viewTransitionName = "none";
      pic.style.viewTransitionName = "ap-pimg";
      const vt = (
        document as Document & {
          startViewTransition: (cb: () => Promise<void>) => { finished: Promise<void> };
        }
      ).startViewTransition(
        () =>
          new Promise<void>((resolve) => {
            vtDone.current = resolve;
            setTimeout(resolve, 1500); // never hold the page if the change is slow
            router.push(href);
          }),
      );
      void vt.finished.finally(() => {
        pic.style.viewTransitionName = "";
        for (const el of document.querySelectorAll<HTMLElement>(".ap-pimg"))
          el.style.viewTransitionName = "";
      });
    };
    // capture phase: runs before the Link's own handler, which then sees the click is taken
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [pathname, router]);

  return drawer > 0 ? <CartDrawer onClose={() => setDrawer(0)} /> : null;
}
