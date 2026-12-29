/** Metro gives a picture on the web as its address and size. */
const MARK = require("./denAirMark.png") as { uri: string };

/**
 * The same mark as a plain picture tag. React Native's Image becomes a CSS background on the web,
 * and html2canvas paints those at screen size, so the logo came out blurred on the saved label.
 */
export function DenAirMark({ width, height }: { width: number; height: number }) {
  return <img src={MARK.uri} alt="" width={width} height={height} style={{ display: "block" }} />;
}
