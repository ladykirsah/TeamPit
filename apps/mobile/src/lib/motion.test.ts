import { describe, expect, it } from "vitest";
import {
  CURVE,
  DURATION,
  PRESS_SCALE,
  RISE_SETTLED_MS,
  SETTLE,
  SPRING,
  exitTiming,
  pressTiming,
  staggerDelay,
  timing,
} from "./motion";

// The values come from the owner's reference, "Admin motion handover" (8 Dec 2026).
describe("motion tokens", () => {
  it("given the reference's durations > then TeamPit uses the same numbers", () => {
    expect(DURATION).toEqual({
      micro: 120,
      small: 200,
      medium: 280,
      page: 360,
      press: 90,
      release: 290,
      glide: 220,
      fold: 300,
      drop: 460,
    });
  });

  it("given the reference's curves > then TeamPit uses the same points", () => {
    expect(CURVE).toEqual({
      enter: [0.05, 0.7, 0.1, 1],
      exit: [0.3, 0, 1, 1],
      spring: [0.34, 1.3, 0.64, 1],
      glide: [0.16, 1, 0.3, 1],
    });
    expect(SETTLE).toEqual([
      0, 0.05, 0.16, 0.289, 0.416, 0.531, 0.629, 0.711, 0.777, 0.829, 0.87, 0.902, 0.926, 0.945,
      0.959, 0.969, 0.977, 0.983, 0.988, 0.991, 0.993, 0.995, 0.996, 0.997, 1,
    ]);
  });

  it("given the reference's springs > then sheets and dialogs use the app's numbers", () => {
    expect(SPRING.sheet).toEqual({ damping: 36, stiffness: 300, mass: 1 });
    expect(SPRING.gentle).toEqual({ damping: 30, stiffness: 180, mass: 1 });
  });
});

describe("timing", () => {
  it("given normal motion > then a token keeps its own duration and curve", () => {
    expect(timing("glide", "glide", false)).toEqual({ duration: 220, curve: "glide" });
    expect(timing("drop", "settle", false)).toEqual({ duration: 460, curve: "settle" });
  });

  it("given reduced motion > then every token is 120 ms and linear, so nothing overshoots", () => {
    expect(timing("drop", "settle", true)).toEqual({ duration: 120, curve: "linear" });
    expect(timing("glide", "spring", true)).toEqual({ duration: 120, curve: "linear" });
  });

  it("given anything leaving > then it goes in 200 ms on the exit curve, never slower than it came", () => {
    expect(exitTiming(false)).toEqual({ duration: 200, curve: "exit" });
    expect(exitTiming(true)).toEqual({ duration: 120, curve: "linear" });
  });
});

describe("pressTiming", () => {
  it("given a finger down > then it goes in to 97% in 90 ms on glide", () => {
    expect(pressTiming(true, false)).toEqual({ scale: PRESS_SCALE, duration: 90, curve: "glide" });
    expect(PRESS_SCALE).toBe(0.97);
  });

  it("given the finger up > then it springs back in 290 ms on settle", () => {
    expect(pressTiming(false, false)).toEqual({ scale: 1, duration: 290, curve: "settle" });
  });

  it("given reduced motion > then the button never scales", () => {
    expect(pressTiming(true, true).scale).toBe(1);
  });
});

describe("staggerDelay", () => {
  it("given frames in a row > then each starts 30 ms after the one before", () => {
    expect([0, 1, 2].map(staggerDelay)).toEqual([0, 30, 60]);
  });

  it("given many frames > then the wave stops growing after 6 steps", () => {
    expect(staggerDelay(6)).toBe(180);
    expect(staggerDelay(20)).toBe(180);
  });
});

describe("RISE_SETTLED_MS", () => {
  it("given the longest wave > then frames count as risen once 6 steps and the glide are over", () => {
    expect(RISE_SETTLED_MS).toBe(400);
  });
});
