/**
 * TeamPit's font is Apple's own (owner, 7 Dec 2026): English in SF Pro, Thai in Thonburi, both already on
 * every Apple device. "TeamPit Thai" (public/index.html) holds only the Thai letters, from Thonburi; the
 * rest falls through to SF Pro. The printed papers use it too. appFont.test.ts fails on any text style
 * without it.
 */
export const APP_FONT =
  '"TeamPit Thai", -apple-system, BlinkMacSystemFont, system-ui, "Segoe UI", sans-serif';

/** Spread first into a text style that sets its own size: `{ ...APP_FONT_STYLE, fontSize: 13 }`. */
export const APP_FONT_STYLE = { fontFamily: APP_FONT } as const;

/**
 * Before a paper becomes a picture (bill, label sheet, parcel label): all three weights are in, or the
 * picture would fall back to the phone's font for a weight the screen hadn't used yet.
 */
export async function appFontLoaded(): Promise<void> {
  await Promise.all(
    [400, 600, 700].map((weight) => document.fonts.load(`${weight} 16px "TeamPit Thai"`)),
  );
}
