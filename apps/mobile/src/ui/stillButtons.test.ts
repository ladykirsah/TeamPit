import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Owner, 28 Dec 2026: "make the CTA to stay still on the page only nav bar can move" and "not just
 * this button > fix all moving CTA". A main button sits in the page and scrolls with it; only the
 * tab bar, the search field in its place, a form's head and a passing message are held to the screen.
 */
const SRC = join(__dirname, "..");
const files = (readdirSync(SRC, { recursive: true }) as string[])
  .filter((f) => f.endsWith(".tsx"))
  .map((f) => ({ name: f.replaceAll("\\", "/"), code: readFileSync(join(SRC, f), "utf8") }));

describe("main buttons stay still", () => {
  it("given every part held to the screen > then only these files have one", () => {
    const held = files.filter((f) => /style=\{[^}]*PINNED_TO_SCREEN/.test(f.code));
    expect(held.map((f) => f.name).sort()).toEqual([
      "ui/PinnedMessage.tsx",
      "ui/Shell.tsx",
      "ui/products/FormPage.tsx",
    ]);
  });

  it("given a part placed over a page (an absolute style, or held to the screen) > then no main button is inside it", () => {
    const floats = (code: string) => {
      const over = [...code.matchAll(/^ {2}(\w+): \{[^}]*position: "absolute"/gm)].map((m) => m[1]);
      const names = ["PINNED_TO_SCREEN", ...over.map((n) => `styles\\.${n}\\b`)].join("|");
      return new RegExp(
        `<View\\s+style=\\{[^>]*(?:${names})[^>]*>(?:(?!</View>)[\\s\\S])*<BigButton`,
      ).test(code);
    };
    // The check itself catches a floating button.
    expect(
      floats(
        '<View style={[styles.go, { bottom }]}>\n<BigButton />\n</View>\n  go: { position: "absolute" }',
      ),
    ).toBe(true);
    expect(files.filter((f) => floats(f.code)).map((f) => f.name)).toEqual([]);
  });
});
