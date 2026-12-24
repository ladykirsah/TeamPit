import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const SRC = fileURLToPath(new URL("..", import.meta.url));
const files = (readdirSync(SRC, { recursive: true }) as string[]).map((f) => f.replace(/\\/g, "/"));
const read = (f: string) => readFileSync(SRC + f, "utf8");
const BANNER_CSS = "components/consent.css";

/** Every rule's selectors, with comments and declarations removed. */
const selectors = (css: string): string[] =>
  css
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .split(/[{}]/)
    .filter((part) => !part.includes(";") && !part.trim().startsWith("@"))
    .flatMap((part) => part.split(","))
    .map((s) => s.trim())
    .filter(Boolean);

// The storefront's CSS is global. The banner once shared .ck / .ck-item with the phone checkout and
// turned the whole checkout page into one white card (24 Dec 2026).
describe("cookie banner styles > given the storefront's global CSS", () => {
  it("then every rule is held by an apc- class", () => {
    const loose = selectors(read(BANNER_CSS)).filter((s) => !/\.apc-/.test(s));
    expect(loose).toEqual([]);
  });

  it("then no banner class other than apc- is styled by the phone checkout", () => {
    const banner = read("components/ConsentBanner.tsx");
    expect(banner.match(/["\s]ck(-[a-z]+)?["\s]/g)).toBeNull();
  });

  it("then no other file uses an apc- class", () => {
    const users = files.filter((f) => /\.(css|tsx)$/.test(f) && read(f).includes("apc-")).sort();
    expect(users).toEqual(["components/ConsentBanner.tsx", BANNER_CSS]);
  });
});
