/**
 * TeamPit's motion, copied from the owner's reference "Admin motion handover" (8 Dec 2026):
 * the same durations, curves and springs. Two rules on top: motion never makes anyone wait, and
 * reduced motion is built into every token (120 ms, linear, no movement).
 */

/** Milliseconds. Pick by the size of the thing: micro for colour, medium for a panel. */
export const DURATION = {
  micro: 120,
  small: 200,
  medium: 280,
  page: 360,
  press: 90,
  release: 290,
  glide: 220,
  fold: 300,
  drop: 460,
} as const;
export type DurationName = keyof typeof DURATION;

/** Cubic-bezier points. enter/exit from Material 3; glide and spring from the reference app. */
export const CURVE = {
  enter: [0.05, 0.7, 0.1, 1],
  exit: [0.3, 0, 1, 1],
  spring: [0.34, 1.3, 0.64, 1],
  glide: [0.16, 1, 0.3, 1],
} as const satisfies Record<string, readonly [number, number, number, number]>;

/** A critically damped spring sampled as a CSS linear() curve: arrives and stops, no overshoot. */
export const SETTLE = [
  0, 0.05, 0.16, 0.289, 0.416, 0.531, 0.629, 0.711, 0.777, 0.829, 0.87, 0.902, 0.926, 0.945, 0.959,
  0.969, 0.977, 0.983, 0.988, 0.991, 0.993, 0.995, 0.996, 0.997, 1,
] as const;

export type CurveName = keyof typeof CURVE | "settle" | "linear";

/** Springs for sheets and side panels (sheet) and dialogs (gentle), from the reference app. */
export const SPRING = {
  sheet: { damping: 36, stiffness: 300, mass: 1 },
  gentle: { damping: 30, stiffness: 180, mass: 1 },
} as const;

/** A press goes in to 97%. */
export const PRESS_SCALE = 0.97;

/** Where things start: a page rises 8 px, a frame 12 px, a toast drops from 14 px above. */
export const RISE = { page: 8, frame: 12, toast: -14 } as const;

/** A dialog starts a little small and 6% low. */
export const DIALOG_FROM = { scale: 0.96, y: 0.06 } as const;

export interface Timing {
  duration: number;
  curve: CurveName;
}

/** A token's duration and curve; under reduced motion every token is 120 ms and linear. */
export function timing(duration: DurationName, curve: CurveName, reduced: boolean): Timing {
  return reduced
    ? { duration: DURATION.micro, curve: "linear" }
    : { duration: DURATION[duration], curve };
}

/** Anything leaving: 200 ms on the exit curve, never slower than it came. */
export function exitTiming(reduced: boolean): Timing {
  return timing("small", "exit", reduced);
}

/** In to 97% in 90 ms on glide; back in 290 ms on settle. Reduced motion: never scales. */
export function pressTiming(pressed: boolean, reduced: boolean): Timing & { scale: number } {
  const t = pressed ? timing("press", "glide", reduced) : timing("release", "settle", reduced);
  return { ...t, scale: pressed && !reduced ? PRESS_SCALE : 1 };
}

const STAGGER_STEP = 30;
const STAGGER_CAP = 6;

/** Frames in a row start 30 ms apart; the wave stops growing after 6 steps. */
export function staggerDelay(index: number): number {
  return Math.min(Math.max(index, 0), STAGGER_CAP) * STAGGER_STEP;
}

/**
 * How long after frames first show they count as "already risen": the longest wave (6 steps of
 * 30 ms) plus its 220 ms glide. A page put back on screen inside this window (the router mounting
 * it twice on the way in) still plays; after it, revisits stay still.
 */
export const RISE_SETTLED_MS = staggerDelay(STAGGER_CAP) + DURATION.glide;
