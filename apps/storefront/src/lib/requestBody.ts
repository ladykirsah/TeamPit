/**
 * The JSON object a page sent, or null for anything else: broken JSON, but also `null`, a number or
 * a list, which are valid JSON and used to end as a system error (bug hunt, 24 Dec 2026).
 */
export async function jsonObject(req: Request): Promise<Record<string, unknown> | null> {
  const body: unknown = await req.json().catch(() => null);
  return typeof body === "object" && body !== null && !Array.isArray(body)
    ? (body as Record<string, unknown>)
    : null;
}

export const text = (v: unknown): string => (typeof v === "string" ? v : "");
