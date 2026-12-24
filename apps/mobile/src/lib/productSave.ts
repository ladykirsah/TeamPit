import type { Phrase } from "@l-shopee/shared/lang";
import {
  formFrom,
  saveBody,
  type EditRights,
  type ProductDetail,
  type ProductForm,
  type SaveBody,
} from "./productEdit";
import { ApiError } from "./scanApi";

const refusedAs = (e: unknown, code: string) =>
  e instanceof ApiError && e.status === 409 && e.message === code;

export const isChangedSince = (e: unknown) => refusedAs(e, "changed_since_opened");
export const isCodeTaken = (e: unknown) => refusedAs(e, "code_taken");

/** Why บันทึก failed, in the shop's words: what to do, not what the server calls it. */
export function saveProblem(e: unknown): Phrase {
  if (isChangedSince(e)) {
    return {
      th: "สินค้านี้ถูกแก้หลังจากเปิดหน้านี้ เปิดใหม่อีกครั้งแล้วค่อยแก้",
      en: "This product was changed after you opened it. Open it again, then edit",
    };
  }
  if (isCodeTaken(e)) return { th: "มีรหัสนี้แล้ว", en: "This code is taken" };
  if (e instanceof TypeError) {
    return {
      th: "ไม่มีเน็ต ลองอีกครั้งเมื่อเน็ตกลับมา",
      en: "No internet. Try again when it is back",
    };
  }
  const why = e instanceof Error ? e.message : "";
  return { th: why || "ลองอีกครั้ง", en: why || "Try again" };
}

/** The server's reasons for refusing a stock move, in Thai; one it does not know stays as sent. */
export function stockReason(why: string): string {
  const sellable = /^Only (-?\d+) sellable/.exec(why);
  if (sellable) return `ขายได้เหลือ ${sellable[1]} ชิ้น ย้ายไปงานนอกไม่พอ`;
  const held = /^Only (-?\d+) on hold/.exec(why);
  if (held) return `งานนอกเหลือ ${held[1]} ชิ้น เอากลับไม่พอ`;
  const onHand = /negative \(on hand (-?\d+)\)/.exec(why);
  if (onHand) return `สต็อกเหลือ ${onHand[1]} ชิ้น ลดไม่ได้เท่านี้`;
  return why;
}

/** The words for stock moves the server refused, as สต็อกและราคา says them. */
export const partlySaved = (reasons: readonly string[]): { title: Phrase; detail: Phrase } => ({
  title: { th: "บันทึกบางส่วน", en: "Partly saved" },
  detail: { th: reasons.map(stockReason).join(" · "), en: reasons.join(" · ") },
});

const sameSave = (a: SaveBody, b: SaveBody) => {
  const plain = ({ updatedAt: _at, ...rest }: SaveBody) => JSON.stringify(rest);
  return plain(a) === plain(b);
};

/**
 * A product form's บันทึก. Each save carries the product's แก้ไขล่าสุด as this page last knew it, and
 * the server refuses one made on an older copy. The page's own saves move it along, also one whose
 * answer was lost: when what is stored is exactly what that save sent, it was ours.
 */
export function productSaver(
  calls: {
    save: (body: SaveBody) => Promise<{ updatedAt: number | null }>;
    reload: () => Promise<ProductDetail | null>;
  },
  detail: ProductDetail,
  rights: EditRights,
) {
  let updatedAt = detail.product.updatedAt ?? null;
  let lost: SaveBody | null = null;
  const send = async (body: SaveBody) => {
    try {
      const out = await calls.save(updatedAt === null ? body : { ...body, updatedAt });
      updatedAt = out.updatedAt ?? updatedAt;
      lost = null;
    } catch (e) {
      if (!(e instanceof ApiError) || e.status >= 500) lost = body;
      throw e;
    }
  };
  return async (form: ProductForm): Promise<void> => {
    const body = saveBody(detail, form, rights);
    try {
      await send(body);
    } catch (e) {
      const mine = lost;
      if (!mine || !isChangedSince(e)) throw e;
      const now = await calls.reload();
      if (!now || !sameSave(mine, saveBody(now, formFrom(now), rights))) throw e;
      updatedAt = now.product.updatedAt ?? null;
      await send(body);
    }
  };
}
