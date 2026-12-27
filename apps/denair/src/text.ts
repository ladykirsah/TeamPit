/** Every word on the page, side by side: [Thai, English]. */
export type Text = readonly [th: string, en: string];
export type Lang = "th" | "en";

export const pick = (text: Text, lang: Lang): string => (lang === "th" ? text[0] : text[1]);

export const esc = (s: string): string =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
