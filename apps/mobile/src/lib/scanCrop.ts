/**
 * Web camera scanning (owner, 27 Dec 2026: "too difficult… I have to scan too close… I want to detect
 * fast like in the distance of pic5"). The cause was the picture, not the reader: the web camera asked
 * for no size, so an iPhone gave 640×480, and a whole DENSO label at arm's length left under one dot
 * per bar. Now the camera asks for its sharpest picture and the reader looks only at the band the
 * person sees across the middle of the box, at full sharpness.
 */

/** What the camera is asked for: the sharpest the phone gives, back camera, focusing on its own. */
export const SHARP_CAMERA = {
  width: { ideal: 3840 },
  height: { ideal: 2160 },
} as const;

/** How often the reader looks again once it has finished a look (ms). */
export const LOOK_EVERY_MS = 90;

export interface Crop {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * The part of the camera picture to read: what the box shows (the picture fills the box and its
 * overflow is cut off, as object-fit: cover does), then the middle `band` of that height, full width.
 * A barcode held anywhere across the box is read; the label's other lines above and below are not.
 */
export function scanCrop(
  videoWidth: number,
  videoHeight: number,
  boxWidth: number,
  boxHeight: number,
  band = 0.6,
): Crop {
  const scale = Math.max(boxWidth / videoWidth, boxHeight / videoHeight);
  const seenWidth = Math.min(videoWidth, boxWidth / scale);
  const seenHeight = Math.min(videoHeight, boxHeight / scale);
  const height = seenHeight * band;
  return {
    x: Math.round((videoWidth - seenWidth) / 2),
    y: Math.round((videoHeight - height) / 2),
    width: Math.round(seenWidth),
    height: Math.round(height),
  };
}
