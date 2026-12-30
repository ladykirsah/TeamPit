/**
 * Where the phone frame puts its bottom bar and a passing message (owner, 29 Oct 2026, from Apple
 * and Shopee): the tab bar belongs to the main pages only. A page with a back link sits under
 * another one, so it has no bar. The main buttons sit in the page and scroll with it; only the bar
 * floats (owner, 28 Dec 2026: "make the CTA to stay still on the page only nav bar can move").
 * No screen code here.
 */

export type BottomBar = "tabs" | "search" | "none";

/** The bar floats 22 above the bottom edge (guide), 62 tall; the page keeps 110 clear of it. */
const BAR_GAP = 22;
const BAR_HEIGHT = 62;
const BAR_CLEARANCE = 110;
/** A message above the bar sits 16 over it. */
const OVER_BAR = 16;
/** With no bar, a message sits 34 from the bottom edge (the home bar). */
const HOME = 34;
/** With no bar, the page ends this far above the home bar. */
const PAGE_END = 16;
/** Room under the page's main buttons, so a message at the end of the scroll does not cover them. */
export const MESSAGE_ROOM = 64;

export function bottomBar(chrome: { back: unknown; search: unknown; bare?: boolean }): BottomBar {
  if (chrome.bare) return "none";
  if (chrome.search) return "search";
  if (chrome.back) return "none";
  return "tabs";
}

/** The bar's own distance from the bottom edge: 22, or just above a phone's home indicator. */
export function barBottom(insetBottom: number): number {
  return Math.max(BAR_GAP, insetBottom - 12);
}

/**
 * `message`: from the bottom edge to a passing message. `content`: the room the page leaves under
 * its last part. `buttons`: the page ends in its main buttons.
 */
export function phoneBottoms(input: { bar: BottomBar; insetBottom: number; buttons: boolean }): {
  message: number;
  content: number;
} {
  const room = input.buttons ? MESSAGE_ROOM : 0;
  if (input.bar === "none") {
    const message = Math.max(HOME, input.insetBottom);
    return { message, content: message + PAGE_END + room };
  }
  return {
    message: barBottom(input.insetBottom) + BAR_HEIGHT + OVER_BAR,
    content: BAR_CLEARANCE + room + input.insetBottom,
  };
}

/** The band behind a message stays solid this far above its foot, then fades out over BAND_FADE. */
const BAND_SOLID_ABOVE = 20;
const BAND_FADE = 28;

/**
 * How tall the band of page colour at the foot of the screen is; 0 for none. Under the tab bar of a
 * page that ends in its main buttons it covers the bar's height, so a button scrolling past does not
 * show through the glass. Elsewhere it only backs a passing message (`shown`).
 */
export function bandHeight(input: {
  bar: BottomBar;
  /** phoneBottoms' `message`. */
  message: number;
  buttons: boolean;
  shown: boolean;
}): number {
  if (input.buttons) return input.bar === "tabs" ? input.message - OVER_BAR + BAND_FADE : 0;
  return input.shown ? input.message + BAND_SOLID_ABOVE + BAND_FADE : 0;
}

/**
 * The colour stops of that band, top to bottom. `edgeFade` > 0 melts its bottom away, for the
 * website, where the page shows on under Safari's bar.
 */
export function bandStops(band: number, edgeFade: number): { offset: number; opacity: number }[] {
  const top = [
    { offset: 0, opacity: 0 },
    { offset: BAND_FADE / band, opacity: 1 },
  ];
  if (edgeFade <= 0) return [...top, { offset: 1, opacity: 1 }];
  return [...top, { offset: (band - edgeFade) / band, opacity: 1 }, { offset: 1, opacity: 0 }];
}

/** How far the band melts away at the bottom on the website: the gap under the tab bar. */
export const WEB_EDGE_FADE = 22;

/** A phone sheet on a computer: a panel this wide on the right, the page still in sight. */
export const SIDE_PANEL_WIDTH = 440;

export function sheetPlacement(windowWidth: number, phoneMax: number): "bottom" | "side" {
  return windowWidth > phoneMax ? "side" : "bottom";
}

/**
 * How much of the screen a phone sheet may take. A tall one already leaves its gap at the top, so
 * a cap here would lift it off the bottom edge (owner, 30 Dec 2026: "if that gap is a bug please fix").
 */
export function sheetMaxHeight(tall: boolean): "92%" | "100%" {
  return tall ? "100%" : "92%";
}

/**
 * How wide a computer page is (guide C · Mercury, 4 Nov 2026): settings and forms read as one
 * column, 880 wide and centred; a list page with a table takes the full width, up to 1280.
 */
export type PageLayout = "column" | "full";

const COLUMN_WIDTH = 880;
const FULL_WIDTH = 1280;

export function pageWidth(layout: PageLayout): number {
  return layout === "full" ? FULL_WIDTH : COLUMN_WIDTH;
}

/**
 * From this window width a computer page sets two cards side by side; below it they stack (plan
 * 11.5, 20 Nov 2026: หน้าหลัก's วันนี้ amounts and the coupon form's labels broke in two below it).
 * The same width at which ทำบิล's fix A keeps the bill's parts on one row.
 */
export const TWO_COLUMNS_FROM = 1312;

export function deskColumns(windowWidth: number): "one" | "two" {
  return windowWidth >= TWO_COLUMNS_FROM ? "two" : "one";
}
