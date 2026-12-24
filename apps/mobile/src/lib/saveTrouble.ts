import type { Phrase } from "@l-shopee/shared/lang";

const TRY_AGAIN: Phrase = { th: "ลองอีกครั้ง", en: "Try again" };

/** The server's refusals a person can do something about, in plain words. First match wins. */
const SAID: readonly [RegExp, Phrase][] = [
  [
    /no longer be shipped|already cancelled or expired/,
    { th: "ออเดอร์นี้ถูกยกเลิกหรือหมดเวลาแล้ว", en: "This order was cancelled or expired" },
  ],
  [
    /changed while it was being/,
    {
      th: "ออเดอร์นี้เพิ่งถูกแก้จากที่อื่น ดูใหม่แล้วลองอีกครั้ง",
      en: "This order was just changed elsewhere. Check it, then try again",
    },
  ],
  [/record the refund first/, { th: "บันทึกการคืนเงินก่อน", en: "Record the refund first" }],
  [/already been refunded/, { th: "ออเดอร์นี้คืนเงินแล้ว", en: "This order is already refunded" }],
  [/not awaiting slip review/, { th: "สลิปนี้ตรวจไปแล้ว", en: "This slip was already reviewed" }],
  [/has no slip/, { th: "ออเดอร์นี้ยังไม่มีสลิป", en: "This order has no slip yet" }],
  [/^forbidden$/, { th: "บัญชีนี้ทำรายการนี้ไม่ได้", en: "This account can't do this" }],
  [
    /already in the campaign/,
    { th: "สินค้านี้อยู่ในแคมเปญแล้ว", en: "This product is already in the sale" },
  ],
  [
    /variant not found/,
    {
      th: "มีสินค้าที่ถูกลบไปแล้ว เอาออกก่อนบันทึก",
      en: "A product here was deleted; take it out first",
    },
  ],
  [
    /price.*(lower|below|less than|normal|too.?high)/i,
    { th: "ราคาลดต้องต่ำกว่าราคาปกติ", en: "Must be below the normal price" },
  ],
  [
    /endsAt must be after/,
    { th: "เวลาสิ้นสุดต้องอยู่หลังเวลาเริ่ม", en: "The end must be after the start" },
  ],
  [
    /signupTo must be after/,
    {
      th: "วันสมัครสิ้นสุดต้องอยู่หลังวันเริ่ม",
      en: "The last sign-up day must be after the first",
    },
  ],
  [
    /coupon code .* already exists/,
    { th: "มีโค้ดนี้อยู่แล้ว ใช้โค้ดอื่น", en: "This code is taken; use another" },
  ],
  [/redemption/, { th: "มีคนใช้คูปองนี้แล้ว", en: "Someone has already used this coupon" }],
  [
    /pick at least one target/,
    { th: "ยังไม่ได้เลือกว่าใช้กับอะไร", en: "Pick what it applies to first" },
  ],
  [/^(name|title) is required$/, { th: "ยังไม่ได้ใส่ชื่อ", en: "No name yet" }],
  [
    /must be an https/,
    { th: "ลิงก์ต้องขึ้นต้นด้วย https://", en: "The link must start with https://" },
  ],
  [/not[ _]found$/, { th: "รายการนี้ถูกลบไปแล้ว", en: "This was already deleted" }],
];

/**
 * Why a save, a move or a delete failed, for the toast's second line. The server answers in English
 * for programmers; what has no plain words here says only to try again, never the raw sentence.
 */
export function saveTrouble(e: unknown): Phrase {
  if (e instanceof TypeError) return { th: "ไม่มีเน็ต ลองอีกครั้ง", en: "No internet · try again" };
  const why = e instanceof Error ? e.message : "";
  if (/[\u0E00-\u0E7F]/.test(why)) return { th: why, en: why };
  return SAID.find(([said]) => said.test(why))?.[1] ?? TRY_AGAIN;
}
