/**
 * Ad and analytics tag IDs. Empty = that tag never loads. These IDs are public by design (they
 * appear in every page's source), so they live here rather than in secrets.
 * Owner sends them; paste each one in and ship.
 */
export const AD_IDS = {
  /** Google Analytics 4, "G-XXXXXXX". Loads after analytics consent. */
  ga4: "",
  /** Google Ads, "AW-XXXXXXX". Loads after marketing consent. */
  googleAds: "",
  /** Meta (Facebook) Pixel, digits. Loads after marketing consent. */
  metaPixel: "",
  /** LINE Tag ID. Loads after marketing consent. */
  lineTag: "",
  /** TikTok Pixel ID. Loads after marketing consent. */
  tiktokPixel: "",
};
