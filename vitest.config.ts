import { join } from "node:path";
import { defineConfig } from "vitest/config";

/** The storefront's own "@/…" imports, so a test can run its real route files (24 Dec 2026). */
const storefrontPaths = {
  name: "storefront-paths",
  enforce: "pre" as const,
  resolveId(
    this: { resolve: (id: string, from?: string, o?: object) => Promise<unknown> },
    source: string,
    importer?: string,
  ) {
    const app = importer?.match(/^(.*\/apps\/storefront)\/src\//)?.[1];
    if (!app || !source.startsWith("@/")) return null;
    return this.resolve(join(app, "src", source.slice(2)), importer, { skipSelf: true });
  },
};

export default defineConfig({
  plugins: [storefrontPaths],
  test: {
    include: ["{packages,apps}/**/src/**/*.test.ts", "scripts/**/*.test.mjs"],
    environment: "node",
    coverage: {
      include: ["{packages,apps}/**/src/**/*.ts"],
      exclude: ["**/*.test.ts", "**/index.ts"],
    },
  },
});
