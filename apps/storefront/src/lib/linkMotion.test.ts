import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it, expect } from "vitest";

/**
 * Motion on the link page (owner, 1 Dec 2026: "add motion to clickable elements"). References:
 * NN/g (short feedback, ~100 ms, never decoration), Material 3 state layers (pressed 12%), Linktree's
 * Animate (one link at a time gets an attention move), Apple HIG (motion is never the only signal, and
 * people can turn it off).
 */
const css = readFileSync(join(__dirname, "../components/links/links.css"), "utf8");

/** The rules inside the one @media (prefers-reduced-motion: reduce) block. */
function reducedMotionBlock(): string {
  const start = css.indexOf("@media (prefers-reduced-motion: reduce)");
  expect(start, "links.css has a reduce-motion block").toBeGreaterThan(-1);
  return css.slice(start);
}

describe("link page motion · every tappable part answers the finger", () => {
  // each thing on the page a person can tap or click: the tiles, the logo, the store tile, the search,
  // the privacy link at the foot
  it.each([
    "a.lk-t:active",
    ".lk-logo:active",
    ".lk-web:has(.lk-web-link:active)",
    ".lk-search:active",
    ".lk-foot a:active",
  ])("link page > %s > has a pressed look", (pressed) => {
    expect(css).toContain(pressed);
  });

  it("link page > a press > starts within about 100 ms (NN/g: simple feedback is short)", () => {
    expect(css).toMatch(/--lk-press:\s*100ms/);
  });
});

describe("link page motion · the logos come alive", () => {
  it("link page > the big brand logos > pop in from their corner when the page opens", () => {
    expect(css).toMatch(/\.lk-giant\s*\{[^}]*animation:\s*lk-peek/);
  });

  it("link page > a mouse over a brand tile > its logo peeks further out of the corner", () => {
    expect(css).toMatch(/a\.lk-t:hover \.lk-giant/);
  });
});

describe("link page motion · one link asks for attention (Linktree: one at a time)", () => {
  it("link page > the เข้าร้าน button > its arrow nudges now and then", () => {
    expect(css).toMatch(/\.lk-go svg\s*\{[^}]*animation:\s*lk-nudge/);
  });

  it("link page > every endless move > only the logo, the store tile, the map pin and the เข้าร้าน arrow", () => {
    // one animation = from its lk- name (right after "animation:" or a comma) to the next comma or semicolon
    const endless = [...css.matchAll(/(?:animation:|,)\s*(lk-[a-z]+)[^;,]*\binfinite\b/g)].map(
      (m) => m[1],
    );
    expect([...new Set(endless)].sort()).toEqual(
      ["lk-breathe", "lk-float", "lk-nudge", "lk-pulse", "lk-sheen"].sort(),
    );
  });
});

describe("link page motion · people who turn motion off", () => {
  it("link page > reduce motion on the phone > stops every move, the map pin's pulse (::before) too", () => {
    const block = reducedMotionBlock();
    expect(block).toContain(".lk *::before");
    expect(block).toContain(".lk *::after");
    expect(block).toMatch(/animation:\s*none !important/);
    expect(block).toMatch(/transition:\s*none !important/);
  });
});
