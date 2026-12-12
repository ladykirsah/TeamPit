import type { Metadata } from "next";
import { LINE_OA_URL } from "./links";
import { LINK_PAGE, STORE_HOME } from "./storeHome";

/**
 * The words and links on airplusauto.com/, the link page (owner's plan A, 1 Dec 2026; canvas board 13 v3,
 * approved 1 Dec). Two parts, as in her Bento draft: ซื้ออะไหล่ (the AirPlus store, Thaimart, Shopee, LINE)
 * and บริการซ่อม (the repair shop's Facebook page and the shop on the map).
 *
 * No phone number unless the owner asks. Never show what isn't ready (owner: no fake data).
 */
export type LinkTileKey = "web" | "thaimart" | "shopee" | "line" | "facebook" | "map";

export interface LinkTile {
  key: LinkTileKey;
  name: string;
  sub: string;
  href: string;
  /** opens another site, in a new tab */
  external: boolean;
}

export const LINK_TILES: readonly LinkTile[] = [
  {
    key: "web",
    name: "เข้าร้าน AirPlus",
    sub: "ร้านค้าออนไลน์ · airplusauto.com",
    href: STORE_HOME,
    external: false,
  },
  {
    // the owner's Thaimart shop; "Thaimart" is how its own logo spells it
    key: "thaimart",
    name: "Thaimart",
    sub: "AirPlus Auto",
    href: "https://thaimart.com/s/airplus-auto-i-U16c",
    external: true,
  },
  {
    key: "shopee",
    name: "Shopee",
    sub: "air.plus.auto",
    href: "https://shopee.co.th/air.plus.auto",
    external: true,
  },
  {
    // product questions go to the AirPlus OA (service questions would go to Den Air's own LINE)
    key: "line",
    name: "LINE",
    sub: "ถามเรื่องอะไหล่",
    href: LINE_OA_URL,
    external: true,
  },
  {
    key: "facebook",
    name: "Facebook",
    sub: "Den Air Services",
    href: "https://www.facebook.com/profile.php?id=100063697504009",
    external: true,
  },
  {
    key: "map",
    name: "Den Air Service",
    sub: "สุรินทร์ · นำทาง",
    href: "https://maps.google.com/?cid=2977899125166133170",
    external: true,
  },
];

export function tileFor(key: LinkTileKey): LinkTile {
  const tile = LINK_TILES.find((t) => t.key === key);
  if (!tile) throw new Error(`no link tile "${key}"`);
  return tile;
}

/** A picture on the page: a file under public/ and the words it shows. */
export interface LinkPicture {
  src: string;
  alt: string;
}

export interface LinkSection {
  label: string;
  /** the owner's own banner at the top of the part */
  banner: LinkPicture;
  /** a picture heading for the part, when she made one */
  header?: LinkPicture;
  tiles: readonly LinkTileKey[];
}

export const LINK_SECTIONS: readonly LinkSection[] = [
  {
    label: "ซื้ออะไหล่",
    banner: { src: "/links/ready-everyday.jpg", alt: "พร้อมส่ง everyday" },
    tiles: ["web", "thaimart", "shopee", "line"],
  },
  {
    label: "บริการซ่อม",
    banner: {
      src: "/links/ask-our-team.png",
      alt: "สอบถาม หรือ ปรึกษา ทีมช่างมากประสบการณ์ของเราได้เลย",
    },
    header: { src: "/links/repair.png", alt: "บริการซ่อม" },
    tiles: ["facebook", "map"],
  },
];

/** The words under the headline: the owner's own (1 Dec 2026). */
export const LINK_PAGE_BIO =
  "แอร์พลัส ออโต้ แหล่งรวมอะไหล่รถยนต์ ทั้งรถเล็กและรถใหญ่ มีหลายเกรด หลายราคา ทั้งแบรนด์ทั่วไป Denso และ Cool Gear มีหน้าร้านจริง พร้อมทีมช่างให้คำปรึกษา";

/** The orange button on the store's big tile (owner, 1 Dec 2026: a labelled button, no long button). */
export const WEB_GO_LABEL = "เข้าร้าน";

/** The store's own promises (its home trust strip), shown on the big tile — not new claims. */
export const STORE_PROMISES: readonly string[] = [
  "ของแท้ 100%",
  "แพ็คส่งภายใน 1–2 วันทำการ",
  "จ่าย PromptPay · โอน · เก็บเงินปลายทาง",
];

/**
 * What Google and AI answer engines read for the link page (owner, 1 Dec 2026: SEO + AEO plan, canvas
 * board 13S). The Thai and English name, every place to buy, and the repair shop, in the owner's own words.
 */
export const LINK_PAGE_META = {
  title: "แอร์พลัส AirPlus อะไหล่แอร์รถยนต์ของแท้ · ร้านซ่อมแอร์ Den Air สุรินทร์",
  description:
    "แอร์พลัส ออโต้ แหล่งรวมอะไหล่รถยนต์ รถเล็กและรถใหญ่ หลายเกรด หลายราคา Denso และ Cool Gear สั่งที่เว็บ Shopee หรือ Thaimart ถามทาง LINE มีหน้าร้านจริงและทีมช่าง Den Air Service สุรินทร์",
} as const;

/** The headline on the link's share card in LINE and Facebook: the owner's words (12 Dec 2026). */
export const LINK_PAGE_SHARE_TITLE = "No.1 เรื่องแอร์รถยนต์ ทั้งซ่อมและขายอะไหล่";

/** The picture LINE and Facebook show when the link is shared: the owner's own design (1 Dec 2026). */
export const LINK_PAGE_SHARE_IMAGE = {
  url: "/links/share.jpg",
  width: 1200,
  height: 630,
  alt: "AirPlus อะไหล่แอร์รถยนต์ ของแท้ ส่งไว · airplusauto.com",
} as const;

/**
 * The owner's square design (her AirPlus logo, 12 Dec 2026), for apps whose preview is square.
 * Only her two designs are used: the wide one above and this square one, each at its own shape.
 */
export const LINK_PAGE_SHARE_SQUARE = {
  url: "/links/share-square.jpg",
  width: 630,
  height: 630,
  alt: "AirPlus อะไหล่แอร์รถยนต์ ของแท้ ส่งไว · airplusauto.com",
} as const;

/** Both share pictures, wide first (most apps), then square (apps with a square preview). */
const SHARE_IMAGES = [LINK_PAGE_SHARE_IMAGE, LINK_PAGE_SHARE_SQUARE];

/** The link page's whole metadata: Next replaces the layout's openGraph, so the site name and locale repeat. */
export function linkPageMetadata(): Metadata {
  return {
    title: LINK_PAGE_META.title,
    description: LINK_PAGE_META.description,
    alternates: { canonical: LINK_PAGE },
    openGraph: {
      title: LINK_PAGE_SHARE_TITLE,
      description: LINK_PAGE_META.description,
      siteName: "AirPlus",
      locale: "th_TH",
      type: "website",
      url: LINK_PAGE,
      images: SHARE_IMAGES,
    },
    twitter: {
      card: "summary_large_image",
      title: LINK_PAGE_SHARE_TITLE,
      description: LINK_PAGE_META.description,
      images: [LINK_PAGE_SHARE_IMAGE.url],
    },
  };
}

export const STORE_HOME_META = {
  title: "ร้านค้าออนไลน์ AirPlus — อะไหล่แอร์รถยนต์ของแท้ ส่งไว",
  description:
    "เลือกซื้ออะไหล่แอร์รถยนต์ ตู้แอร์ คอมเพรสเซอร์ แผงร้อน ค้นหาตามรุ่นรถ จ่ายผ่าน PromptPay โอนธนาคาร หรือเก็บเงินปลายทาง โดย Den Air Service",
} as const;

/** The headline on /home's share card in LINE and Facebook: the owner's words (12 Dec 2026). */
export const STORE_HOME_SHARE_TITLE = "AirPlus ขายอะไหล่แอร์รถยนต์ทุกชนิด แท้ ส่งไว";

/** The store home's whole metadata: Next replaces the layout's openGraph, so the site name and locale repeat. */
export function storeHomeMetadata(): Metadata {
  return {
    title: STORE_HOME_META.title,
    description: STORE_HOME_META.description,
    alternates: { canonical: STORE_HOME },
    openGraph: {
      title: STORE_HOME_SHARE_TITLE,
      description: STORE_HOME_META.description,
      siteName: "AirPlus",
      locale: "th_TH",
      type: "website",
      url: STORE_HOME,
      images: SHARE_IMAGES,
    },
    twitter: {
      card: "summary_large_image",
      title: STORE_HOME_SHARE_TITLE,
      description: STORE_HOME_META.description,
      images: [LINK_PAGE_SHARE_IMAGE.url],
    },
  };
}
