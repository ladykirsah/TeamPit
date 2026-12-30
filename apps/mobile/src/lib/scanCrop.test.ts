import { describe, expect, it } from "vitest";
import { scanCrop, withSharpVideo } from "./scanCrop";

describe("scanCrop: the band of the camera picture that is read", () => {
  it("an iPhone's upright 4K picture in the wide scan box: full width, the middle of what shows", () => {
    // 2160×3840 picture, box 846×635 (owner's screenshot): the box shows 2160×1621 of it.
    const c = scanCrop(2160, 3840, 846, 635);
    expect(c.x).toBe(0);
    expect(c.width).toBe(2160);
    expect(c.height).toBe(Math.round(((2160 * 635) / 846) * 0.6));
    expect(c.y).toBe(Math.round((3840 - c.height) / 2));
  });

  it("a wide picture in a narrower box cuts the sides that do not show", () => {
    const c = scanCrop(1920, 1080, 400, 400);
    expect(c).toEqual({ x: 420, y: 216, width: 1080, height: 648 });
  });

  it("before the box is measured it reads the middle of the whole picture", () => {
    expect(scanCrop(640, 480, 640, 480, 1)).toEqual({ x: 0, y: 0, width: 640, height: 480 });
  });
});

describe("withSharpVideo: the first camera request asks for the sharp picture", () => {
  it("adds the size to the back camera request", () => {
    expect(
      withSharpVideo({ audio: false, video: { facingMode: { ideal: "environment" } } }),
    ).toEqual({
      audio: false,
      video: {
        facingMode: { ideal: "environment" },
        width: { ideal: 3840 },
        height: { ideal: 2160 },
      },
    });
  });
  it("adds it to a plain video: true", () => {
    expect(withSharpVideo({ video: true })).toEqual({
      video: { width: { ideal: 3840 }, height: { ideal: 2160 } },
    });
  });
  it("leaves sound-only requests and requests with their own size alone", () => {
    expect(withSharpVideo({ audio: true })).toEqual({ audio: true });
    const own = { video: { width: { ideal: 640 } } };
    expect(withSharpVideo(own)).toBe(own);
  });
});
