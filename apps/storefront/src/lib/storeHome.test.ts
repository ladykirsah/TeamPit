import { describe, it, expect } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { LINK_PAGE, STORE_HOME, STORE_SEARCH, isLinkPage, isStoreHome } from "./storeHome";

/** Owner's plan A (1 Dec 2026): the link page is airplusauto.com/, the store home moved to /home. */
describe("store home", () => {
  it("store home > given plan A > the store home is /home, the root is the link page, search is /search", () => {
    expect(STORE_HOME).toBe("/home");
    expect(LINK_PAGE).toBe("/");
    expect(STORE_SEARCH).toBe("/search");
  });

  it("isStoreHome / isLinkPage > given a path > tell the two pages apart", () => {
    expect(isStoreHome("/home")).toBe(true);
    expect(isStoreHome("/")).toBe(false);
    expect(isLinkPage("/")).toBe(true);
    expect(isLinkPage("/home")).toBe(false);
  });
});

const SRC = join(__dirname, "..");

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : [];
  });
}

/** A link, a back-button fallback, a tab or a page check that still means "the store home is /". */
const ROOT_AS_HOME = [
  /href=["']\/["']/,
  /href:\s*["']\/["']/,
  /(push|replace)\(\s*["']\/["']\s*\)/,
  /pathname\s*[!=]==?\s*["']\/["']/,
  /case\s+["']\/["']\s*:/,
  /\$\{SITE_ORIGIN\}\/`/,
];

describe("store links after the move", () => {
  it("store links > given the store home moved to /home > nothing in the store still sends people to the root as its home", () => {
    const hits = sourceFiles(SRC)
      .filter((f) => !f.endsWith(join("lib", "storeHome.ts")))
      .flatMap((f) =>
        readFileSync(f, "utf8")
          .split("\n")
          .map((line, i) => ({ line, at: `${relative(SRC, f)}:${i + 1}` }))
          .filter(({ line }) => ROOT_AS_HOME.some((re) => re.test(line)))
          .map(({ at, line }) => `${at} ${line.trim()}`),
      );
    expect(hits).toEqual([]);
  });
});
