import { useEffect, useRef, type RefObject } from "react";
import { Platform } from "react-native";
import { LOOK_EVERY_MS, SHARP_CAMERA, scanCrop, withSharpVideo } from "@/lib/scanCrop";

/** The barcodes on part boxes and shelf labels. No QR (owner, 18 Dec 2026: "read barcode only"). */
const FORMATS = [
  "ean_13",
  "ean_8",
  "upc_a",
  "upc_e",
  "code_128",
  "code_39",
  "code_93",
  "itf",
] as const;

/**
 * Every camera request on the web asks for the sharp picture from the start: the camera library
 * asks for no size, and iPhone Safari may not grow the picture once the camera is on.
 */
function askSharpFromTheStart(): void {
  const media = typeof navigator === "undefined" ? undefined : navigator.mediaDevices;
  if (!media?.getUserMedia || (media as { sharp?: boolean }).sharp) return;
  const ask = media.getUserMedia.bind(media);
  media.getUserMedia = (c?: MediaStreamConstraints) => ask(withSharpVideo(c));
  (media as { sharp?: boolean }).sharp = true;
}
if (Platform.OS === "web") askSharpFromTheStart();

interface Detector {
  detect(source: ImageData): Promise<{ rawValue: string }[]>;
}

/**
 * The web camera's barcode reader (iPhone Safari). It asks the camera for its sharpest picture and
 * reads the band across the middle of the box at full sharpness, again as soon as each look ends,
 * so a label at arm's length is read without holding the phone up to it (owner, 27 Dec 2026).
 * Phones running the app itself keep the camera's own reader.
 */
export function useWebScanner(
  box: RefObject<unknown>,
  live: boolean,
  torch: boolean,
  onCode: (code: string) => void,
): void {
  const latest = useRef(onCode);
  useEffect(() => {
    latest.current = onCode;
  });

  // The sharpest picture, focusing on its own; the torch is kept as the switch says.
  useEffect(() => {
    if (Platform.OS !== "web" || !live) return;
    let stop = false;
    const sharpen = () => {
      const video = findVideo(box);
      const track = (video?.srcObject as MediaStream | null)?.getVideoTracks()[0];
      if (!track) {
        if (!stop) setTimeout(sharpen, 300);
        return;
      }
      const can = (track.getCapabilities?.() ?? {}) as Record<string, unknown>;
      const advanced: Record<string, unknown>[] = [];
      if (Array.isArray(can.focusMode) && can.focusMode.includes("continuous"))
        advanced.push({ focusMode: "continuous" });
      if (can.torch) advanced.push({ torch });
      void track
        .applyConstraints({ ...SHARP_CAMERA, advanced } as MediaTrackConstraints)
        .catch(() => undefined);
    };
    sharpen();
    return () => {
      stop = true;
    };
  }, [box, live, torch]);

  useEffect(() => {
    if (Platform.OS !== "web" || !live) return;
    let stop = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    let detector: Detector | null = null;

    const look = async () => {
      if (stop) return;
      try {
        detector ??= await makeDetector();
        const video = findVideo(box);
        if (ctx && video && video.readyState >= 2 && video.videoWidth > 0) {
          const c = scanCrop(
            video.videoWidth,
            video.videoHeight,
            video.clientWidth || video.videoWidth,
            video.clientHeight || video.videoHeight,
          );
          if (canvas.width !== c.width) canvas.width = c.width;
          if (canvas.height !== c.height) canvas.height = c.height;
          ctx.drawImage(video, c.x, c.y, c.width, c.height, 0, 0, c.width, c.height);
          const found = await detector.detect(ctx.getImageData(0, 0, c.width, c.height));
          if (!stop && found[0]?.rawValue) latest.current(found[0].rawValue);
        }
      } catch {
        // A frame that could not be read; the next look tries again.
      }
      if (!stop) timer = setTimeout(() => void look(), LOOK_EVERY_MS);
    };
    void look();
    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, [box, live]);
}

function findVideo(box: RefObject<unknown>): HTMLVideoElement | null {
  const el = box.current as HTMLElement | null;
  return el?.querySelector?.("video") ?? null;
}

async function makeDetector(): Promise<Detector> {
  const { BarcodeDetector } = await import("barcode-detector/ponyfill");
  return new BarcodeDetector({ formats: [...FORMATS] }) as unknown as Detector;
}
