/**
 * Store motion (owner approved the motion page 12 Dec 2026: "apply them all > ship"; no confetti,
 * calm and professional). Values follow NN/g (tap ~100 ms, screen change 200–300 ms, long move
 * ≤ 400 ms, leaving faster than arriving) and the TeamPit motion already live (press 97 % in 90 ms,
 * settle 290 ms). Everything here is skipped under the OS Reduce Motion setting.
 */
export const EASE_OUT = "cubic-bezier(.2,.8,.2,1)";
export const EASE_IN = "cubic-bezier(.4,0,1,1)";
export const EASE_POP = "cubic-bezier(.34,1.56,.64,1)";
export const FLY_MS = 620;
export const BUMP_MS = 380;
/** Below this width the store shows its phone layout (same break as HomePhone). */
export const PHONE_MAX = 719;

export interface Point {
  x: number;
  y: number;
}

/**
 * The fly-to-cart path: start → a point above both ends (so it arcs up and over) → end, shrinking as
 * it goes. Points are the centres of a `size`-px dot.
 */
export function arcKeyframes(a: Point, b: Point, size = 48): Keyframe[] {
  const h = size / 2;
  const mx = (a.x + b.x) / 2;
  const my = Math.max(h + 8, Math.min(a.y, b.y) - 50); // stays on screen when the cart is at the top
  const at = (x: number, y: number, s: number) => `translate(${x - h}px, ${y - h}px) scale(${s})`;
  return [
    { transform: at(a.x, a.y, 1), opacity: 1 },
    { transform: at(mx, my, 0.8), opacity: 1, offset: 0.45 },
    { transform: at(b.x, b.y, 0.25), opacity: 0.4 },
  ];
}

/** The event a cart add sends; the root Motion part flies it (phone) or opens the drawer (computer). */
export const ADDED_EVENT = "airplus:added";

export interface AddedDetail {
  /** where the add started (the product photo, the button) */
  from: Element | null;
  /** photo url for the flying dot */
  img: string | null;
}

export function announceAdd(from: Element | null, img: string | null): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<AddedDetail>(ADDED_EVENT, { detail: { from, img } }));
}

export function reducedMotion(): boolean {
  return (
    typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

function centre(el: Element): Point {
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}

/**
 * A small round dot (the product photo, or a plain colour) flies in an arc from one element to
 * another, then the target pops. Under Reduce Motion only the target pops.
 */
export async function flyTo(
  from: Element | null,
  to: Element,
  img: string | null,
  extraClass = "",
): Promise<void> {
  if (from && !reducedMotion()) {
    const dot = document.createElement("div");
    dot.className = `ap-fly ${extraClass}`.trim();
    if (img) dot.style.backgroundImage = `url("${img.replace(/"/g, "%22")}")`;
    document.body.appendChild(dot);
    try {
      await dot.animate(arcKeyframes(centre(from), centre(to)), {
        duration: FLY_MS,
        easing: "cubic-bezier(.45,0,.55,1)",
        fill: "both",
      }).finished;
    } catch {
      // cancelled (page left): nothing to undo
    }
    dot.remove();
  }
  replay(to, "ap-bump");
}

/** The first element matching `selector` that is on screen now, else null. */
export function visibleEl(selector: string): Element | null {
  if (typeof document === "undefined") return null;
  for (const el of document.querySelectorAll(selector)) {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.bottom > 0 && r.top < window.innerHeight) return el;
  }
  return null;
}

/** Replays a CSS one-shot class (e.g. the badge pop) on an element. */
export function replay(el: Element | null, cls: string): void {
  if (!el) return;
  el.classList.remove(cls);
  void (el as HTMLElement).offsetWidth;
  el.classList.add(cls);
}
