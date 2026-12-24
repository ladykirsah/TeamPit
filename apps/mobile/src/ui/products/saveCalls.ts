import * as Crypto from "expo-crypto";
import { API_BASE } from "@/lib/config";
import type { PhotoCalls } from "@/lib/photoSave";
import type { ProductDetail } from "@/lib/productEdit";
import {
  countStock,
  deleteProductImage,
  fetchProductDetail,
  setImageOrder,
  uploadProductImage,
} from "@/lib/productsApi";
import { ApiError, moveHold } from "@/lib/scanApi";
import type { Figures, StockCalls } from "@/lib/stockSave";
import type { EditPhoto } from "./useProductEdit";

/** What the savers (lib/stockSave, lib/photoSave) call for one product, signed in as this person. */

async function readNow(token: string, productId: string): Promise<ProductDetail> {
  const now = await fetchProductDetail(fetch, API_BASE, token, productId);
  if (!now) throw new Error("ไม่พบสินค้านี้แล้ว");
  return now;
}

/** `variantId`: a size's own stock; the product's when it has no sizes. */
export const stockCalls = (token: string, productId: string, variantId: string): StockCalls => ({
  count: (move, requestId) => countStock(fetch, API_BASE, token, move, requestId),
  hold: async (line, requestId) => {
    const [answer] = await moveHold(fetch, API_BASE, token, [line], requestId);
    return answer ?? { applied: true };
  },
  reload: async (): Promise<Figures> => {
    const now = await readNow(token, productId);
    const own = now.choices?.find((c) => c.variantId === variantId) ?? now;
    return { onHand: own.onHand, held: own.held };
  },
  newId: () => Crypto.randomUUID(),
});

export const photoCalls = (token: string, productId: string): PhotoCalls<EditPhoto> => ({
  upload: async (photo) => {
    if (photo.kind !== "new") return photo.id;
    return (await uploadProductImage(fetch, API_BASE, token, productId, photo.blob)).id;
  },
  remove: async (id) => {
    try {
      await deleteProductImage(fetch, API_BASE, token, productId, id);
    } catch (e) {
      // Gone already: an earlier try removed it and its answer was lost.
      if (!(e instanceof ApiError && e.status === 404)) throw e;
    }
  },
  order: (ids) => setImageOrder(fetch, API_BASE, token, productId, ids),
  list: async () => storedPhotos(await readNow(token, productId)),
});

/** A product's photo ids in its own order. */
export const storedPhotos = (d: ProductDetail): string[] =>
  [...d.images].sort((a, b) => a.sortOrder - b.sortOrder).map((i) => i.id);
