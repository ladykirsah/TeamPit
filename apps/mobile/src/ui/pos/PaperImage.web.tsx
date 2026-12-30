import type { PaperImageProps } from "./PaperImage";

/**
 * On the web a real <img>: the bill's file is a picture of this paper at 3×, and React Native's own
 * image (a background) is copied into it at 1×, so the logo and the QR came out blurred.
 */
export function PaperImage({ uri, width, height, label }: PaperImageProps) {
  return (
    <img
      src={uri}
      alt={label}
      crossOrigin="anonymous"
      style={{ width, height, objectFit: "contain", display: "block" }}
    />
  );
}
