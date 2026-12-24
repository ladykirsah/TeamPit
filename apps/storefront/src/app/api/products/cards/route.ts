import { getDb, listCatalog } from "@/lib/db";

/** As many as the shopper's phone remembers (RecentlyViewed). */
const MAX_IDS = 12;

/**
 * GET /api/products/cards?ids=a,b,c — those products as they are now (price, sale, sizes), for the
 * ดูล่าสุด list kept on the shopper's phone. One that is sold out or gone is left out. Public.
 */
export async function GET(req: Request): Promise<Response> {
  const ids = (new URL(req.url).searchParams.get("ids") ?? "")
    .split(",")
    .filter((id) => id !== "" && id.length <= 64)
    .slice(0, MAX_IDS);
  if (ids.length === 0) return Response.json({ items: [] });
  try {
    const items = await listCatalog(await getDb(), { productIds: ids });
    return Response.json({ items });
  } catch (err) {
    console.error("GET /api/products/cards failed", err);
    return Response.json({ error: "เกิดข้อผิดพลาดในระบบ" }, { status: 500 });
  }
}
