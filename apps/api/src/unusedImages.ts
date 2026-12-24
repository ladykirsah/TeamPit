/** Every column that shows a public picture from the shop's bucket. */
const SHOWN_BY = [
  "product_images",
  "products",
  "product_variants",
  "product_types",
  "car_brands",
  "brands",
];

/**
 * Take picture files away once nothing shows them. Call it AFTER the database write that let go of
 * them: a file any row still names stays. A failed delete only leaves an orphan file, so it never
 * fails the save that already happened.
 */
export async function deleteUnusedImages(
  db: D1Database,
  bucket: R2Bucket,
  keys: readonly (string | null | undefined)[],
): Promise<void> {
  for (const key of new Set(keys)) {
    if (!key) continue;
    try {
      const row = await db
        .prepare(
          `SELECT ${SHOWN_BY.map((t) => `EXISTS (SELECT 1 FROM ${t} WHERE image_key = ?1)`).join(" OR ")} AS used`,
        )
        .bind(key)
        .first<{ used: number }>();
      if (!row?.used) await bucket.delete(key);
    } catch (err) {
      console.error(`[api] picture ${key} left behind: ${String(err)}`);
    }
  }
}
