import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Owner, 29 Dec 2026: หมายเหตุท้ายใบ showed its label one letter per line, because the long note
 * beside it took the whole row. A long text goes under its label, and no value squeezes a label
 * narrower than its own words.
 */
const read = (file: string) => readFileSync(join(__dirname, file), "utf8");

describe("a long value never squeezes its label", () => {
  it("given the shop's footer note > then it sits under its label", () => {
    expect(read("shop/ShopScreen.tsx")).toMatch(
      /<ColumnValue\s+label=\{t\(\{ th: "หมายเหตุท้ายใบ"/,
    );
  });

  it("given a row's label > then nothing lets it shrink below its longest word", () => {
    const parts = read("products/parts.tsx");
    expect(parts).toContain("<Text style={[TYPE.body, styles.lineLabel, { color: theme.text }]}>");
    expect(parts).toMatch(/^ {2}lineLabel: \{ flex: 1 \},$/m);
  });
});
