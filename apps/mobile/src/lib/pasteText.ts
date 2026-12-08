/**
 * The words a paste should put in a text box, with the lines the copied text had (owner, 8 Dec 2026:
 * "make it follow the original content i copy. if it has extra line > show extra line. if it not >
 * not extra line"). Pages and shop editors copy one <p> per line, and the browser's plain text adds
 * an empty line after each <p>; the copied HTML says where the lines really are, so it is read
 * here: every block or <br> ends one line, an empty block is an empty line. Text laid out as-is
 * (<pre>, white-space: pre) and pastes with no HTML keep the plain text. No screen code here.
 */
const BLOCK = "p|div|li|h[1-6]|tr|blockquote|section|article|header|footer|dt|dd";

const ENTITIES: Record<string, string> = {
  nbsp: " ",
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
};

function decode(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (all, code: string) => {
    if (code[0] === "#") {
      const n =
        code[1] === "x" || code[1] === "X" ? parseInt(code.slice(2), 16) : Number(code.slice(1));
      return Number.isFinite(n) ? String.fromCodePoint(n) : all;
    }
    return ENTITIES[code.toLowerCase()] ?? all;
  });
}

export function pastedText(html: string | null | undefined, plain: string): string {
  const asIs = plain.replace(/\r\n?/g, "\n");
  if (!html || !html.trim() || /<pre[\s>]|white-space:\s*pre/i.test(html)) return asIs;
  let s = html
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<(head|style|script|title)[\s\S]*?<\/\1>/gi, "")
    .replace(/\s+/g, " ")
    // A <br> that only keeps an empty block open is not a second break.
    .replace(new RegExp(`<br\\s*/?>\\s*(</(?:${BLOCK})>)`, "gi"), "$1")
    .replace(/<br\s*\/?>/gi, "\n")
    // Nested blocks closing together end one line, not one each.
    .replace(new RegExp(`(?:\\s*</(?:${BLOCK})>)+`, "gi"), "\n")
    .replace(/<[^>]*>/g, "");
  s = decode(s)
    .split("\n")
    .map((line) => line.replace(/^ +| +$/g, ""))
    .join("\n");
  return s.replace(/^\n+/, "").replace(/\n+$/, "");
}
