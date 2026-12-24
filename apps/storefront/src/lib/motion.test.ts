import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it, expect } from "vitest";
import { arcKeyframes } from "./motion";

/** Store motion (owner, 12 Dec 2026: "apply them all > ship" — calm, no confetti). */
const css = readFileSync(join(__dirname, "../app/motion.css"), "utf8");

describe("fly to cart path", () => {
  const k = arcKeyframes({ x: 100, y: 300 }, { x: 300, y: 40 }, 48);

  it("starts on the photo and ends on the cart, small and fading", () => {
    expect(k[0].transform).toBe("translate(76px, 276px) scale(1)");
    expect(k[2].transform).toBe("translate(276px, 16px) scale(0.25)");
    expect(k[2].opacity).toBe(0.4);
  });

  it("arcs above both ends on the way", () => {
    const low = arcKeyframes({ x: 100, y: 600 }, { x: 300, y: 400 }, 48);
    expect(low[1].transform).toBe("translate(176px, 326px) scale(0.8)");
    expect(k[1].offset).toBe(0.45);
  });

  it("cart at the very top > the arc stays on screen", () => {
    expect(k[1].transform).toBe("translate(176px, 8px) scale(0.8)");
  });
});

describe("store motion css", () => {
  it("has no confetti (owner: unprofessional)", () => {
    expect(css.toLowerCase()).not.toContain("confetti");
  });

  it("turns everything off under Reduce Motion", () => {
    const block = css.slice(css.indexOf("@media (prefers-reduced-motion: reduce)"));
    expect(block).toContain("animation: none !important");
    expect(block).toContain("transition: none !important");
  });

  it.each([
    ".ap-bump", // cart count pop
    ".ap-goal", // coupon goal bar
    ".cd-digit", // flash countdown roll
    ".ap-tick", // order placed tick
    ".ap-stamp", // coupon collected stamp
    ".ap-skel", // loading outline shimmer
    ".ap-tl", // order tracking steps
    ".ap-card", // computer card hover
    ".ap-drawer", // computer cart drawer
    ".ap-rv", // scroll rise
    "::view-transition-group(ap-pimg)", // picture grows into the product page
    ".ap-save", // savings pill
    ".ap-sheen", // main button sweep
  ])("has %s", (sel) => {
    expect(css).toContain(sel);
  });

  it("card add-to-cart stays visible (owner: don't hide it)", () => {
    expect(css).not.toMatch(/\.ap-card[^{]*button[^{]*\{[^}]*opacity:\s*0/);
  });
});
