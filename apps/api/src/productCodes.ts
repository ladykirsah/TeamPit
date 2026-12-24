/**
 * Whose code is it, and when was the product last changed (bug hunt, 24 Dec 2026).
 *
 * One code (a product's Product ID, a size's code, a barcode) means one part, so a scan never finds
 * the wrong one. A LEFTOVER is the main barcode row of a code its part no longer uses: renaming a
 * product used to leave the old one behind. A leftover belongs to nobody: whoever takes that code
 * takes the row over. The extra barcodes scanned off a box (is_primary = 0) are never leftovers.
 */

export const LEFTOVER = `(b.is_primary = 1
  AND b.barcode_value <> COALESCE(v.barcode_primary, '') COLLATE NOCASE
  AND b.barcode_value <> COALESCE(p.product_ref, '') COLLATE NOCASE)`;

export interface CodeOwner {
  id: string;
  name: string;
  productRef: string;
  status: string;
}

/** The product that uses this code, as its own code or as a barcode; null when it is free. */
export async function codeOwner(
  db: D1Database,
  code: string,
  exceptProductId: string | null = null,
): Promise<CodeOwner | null> {
  return db
    .prepare(
      `SELECT id, name, productRef, status FROM (
         SELECT 0 AS rank, p.id, p.name, p.product_ref AS productRef, p.status
           FROM products p WHERE p.product_ref = ?1 COLLATE NOCASE
         UNION ALL
         SELECT 1, p.id, p.name, p.product_ref, p.status
           FROM barcodes b
           JOIN product_variants v ON v.id = b.product_variant_id
           JOIN products p ON p.id = v.product_id
          WHERE b.barcode_value = ?1 COLLATE NOCASE AND NOT ${LEFTOVER})
        WHERE id <> COALESCE(?2, '') ORDER BY rank LIMIT 1`,
    )
    .bind(code, exceptProductId)
    .first<CodeOwner>();
}

/** Does another variant (of any product) scan by this code? Leftovers don't count. */
export async function barcodeTaken(
  db: D1Database,
  code: string,
  variantId: string | null,
): Promise<boolean> {
  const row = await db
    .prepare(
      `SELECT 1 AS x FROM barcodes b
         JOIN product_variants v ON v.id = b.product_variant_id
         JOIN products p ON p.id = v.product_id
        WHERE b.barcode_value = ? COLLATE NOCASE AND b.product_variant_id <> COALESCE(?, '')
          AND NOT ${LEFTOVER} LIMIT 1`,
    )
    .bind(code, variantId)
    .first();
  return !!row;
}

/** Someone else's leftover of this code goes, so the variant about to use it can have the row. */
export function clearLeftovers(
  db: D1Database,
  variantId: string,
  code: string,
): D1PreparedStatement {
  return db
    .prepare(
      `DELETE FROM barcodes WHERE id IN (
         SELECT b.id FROM barcodes b
           JOIN product_variants v ON v.id = b.product_variant_id
           JOIN products p ON p.id = v.product_id
          WHERE b.barcode_value = ? COLLATE NOCASE AND b.product_variant_id <> ? AND ${LEFTOVER})`,
    )
    .bind(code, variantId);
}

/**
 * The variant answers to `code` from now on, and no longer to `oldCode` (the product's code before a
 * rename). A code that is still someone else's is left with them, never an error.
 */
export function takeCode(
  db: D1Database,
  variantId: string,
  code: string,
  oldCode: string | null,
  now: number,
): D1PreparedStatement[] {
  const stmts = [
    db
      .prepare("UPDATE product_variants SET barcode_primary = ? WHERE id = ?")
      .bind(code, variantId),
    clearLeftovers(db, variantId, code),
  ];
  if (oldCode && oldCode !== code) {
    stmts.push(
      db
        .prepare(
          "DELETE FROM barcodes WHERE product_variant_id = ? AND barcode_value = ? AND is_primary = 1",
        )
        .bind(variantId, oldCode),
    );
  }
  stmts.push(
    db
      .prepare(
        `INSERT INTO barcodes (id, product_variant_id, barcode_value, is_primary, is_internal_generated, created_at)
         VALUES (?, ?, ?, 1, 0, ?)
         ON CONFLICT(barcode_value) DO UPDATE SET is_primary = 1
          WHERE product_variant_id = excluded.product_variant_id`,
      )
      .bind(crypto.randomUUID(), variantId, code, now),
  );
  return stmts;
}

/** Two saves raced for one code and the database refused the second. */
export const isCodeClash = (err: unknown): boolean =>
  /UNIQUE constraint failed: (products\.product_ref|barcodes\.barcode_value)/.test(String(err));

/**
 * products.updated_at always moves forward, even twice in one millisecond: a page sends back the
 * value it opened with, and the save is refused when it has moved.
 */
export const BUMP_UPDATED = "updated_at = MAX(?, COALESCE(updated_at, 0) + 1)";

/** The product changed (a price, a size, a switch): pages opened before this are out of date. */
export const touchProduct = (db: D1Database, productId: string): D1PreparedStatement =>
  db.prepare(`UPDATE products SET ${BUMP_UPDATED} WHERE id = ?`).bind(Date.now(), productId);

export async function updatedAtOf(db: D1Database, productId: string): Promise<number | null> {
  const row = await db
    .prepare("SELECT updated_at AS updatedAt FROM products WHERE id = ?")
    .bind(productId)
    .first<{ updatedAt: number | null }>();
  return row?.updatedAt ?? null;
}
