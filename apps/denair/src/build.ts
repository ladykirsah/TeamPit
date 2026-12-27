import { cpSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { buildSite } from "./site.ts";

const dist = fileURLToPath(new URL("../dist/", import.meta.url));
rmSync(dist, { recursive: true, force: true });
cpSync(fileURLToPath(new URL("../public/", import.meta.url)), dist, { recursive: true });
const files = buildSite();
for (const [path, text] of files) {
  mkdirSync(dirname(dist + path), { recursive: true });
  writeFileSync(dist + path, text);
}
console.log(`Den Air page: ${files.size} files in apps/denair/dist`);
