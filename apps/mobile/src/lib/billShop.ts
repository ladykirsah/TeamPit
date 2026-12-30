/**
 * The shop as its bill shows it, all of it from ข้อมูลร้าน (owner, 30 Dec 2026: "we have this part
 * setup already … make sure you tire them"), so a change there is on the next bill.
 */
export interface BillShop {
  name: string;
  nameEn: string;
  phone: string;
  logoKey: string | null;
  /** QR ติดต่อ and the two lines beside it: หัวข้อใต้ QR and ข้อความรอง. */
  qrKey: string | null;
  qrHeadline: string;
  qrHeadlineEn: string;
  qrSubtitle: string;
  qrSubtitleEn: string;
}

type ShopReply = { [K in keyof BillShop]?: string | null };

/** What GET /shop-info sent; anything not set yet reads empty. */
export function billShop(reply: ShopReply): BillShop {
  return {
    name: reply.name ?? "",
    nameEn: reply.nameEn ?? "",
    phone: reply.phone ?? "",
    logoKey: reply.logoKey || null,
    qrKey: reply.qrKey || null,
    qrHeadline: reply.qrHeadline ?? "",
    qrHeadlineEn: reply.qrHeadlineEn ?? "",
    qrSubtitle: reply.qrSubtitle ?? "",
    qrSubtitleEn: reply.qrSubtitleEn ?? "",
  };
}

/** Until ข้อมูลร้าน has been read. */
export const NO_SHOP: BillShop = billShop({});

/** The words a bill in this language prints: its own language's, else the other's. */
export function shopWords(
  shop: BillShop,
  lang: "th" | "en",
): { name: string; headline: string; subtitle: string; phone: string } {
  const say = (th: string, en: string) => {
    const [own, other] = lang === "en" ? [en, th] : [th, en];
    return own.trim() || other.trim();
  };
  return {
    name: say(shop.name, shop.nameEn) || "Den Air Service",
    headline: say(shop.qrHeadline, shop.qrHeadlineEn),
    subtitle: say(shop.qrSubtitle, shop.qrSubtitleEn),
    phone: shop.phone.trim(),
  };
}
