import { LINK_PAGE_BIO, tileFor } from "./linkPage";
import { LINK_PAGE, STORE_HOME } from "./storeHome";

// Helpers + data for the public agent-discovery surfaces (/llms.txt, /sitemap.md, /skills.md,
// /rss.xml, /sitemap.xml). These files describe AirPlus to AI agents and crawlers. Product names
// come from user/admin data, so anything placed inside XML must be escaped.

const XML_ENTITIES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&apos;",
};

/** Escape the five XML special characters so catalog text is safe inside RSS/sitemap XML. */
export function escapeXml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => XML_ENTITIES[c]);
}

export interface CorePage {
  path: string;
  /** bilingual label (EN + Thai) for the discovery index */
  title: string;
}

/**
 * The PUBLIC pages advertised in the discovery surfaces. Only browse/marketing routes — never
 * authenticated (/account/*) or transient (/cart, /checkout) pages, so discovery never points bots
 * or agents at private surfaces. The `discovery > core pages exclude authed/transient` test enforces
 * this.
 */
export const CORE_PAGES: CorePage[] = [
  {
    path: LINK_PAGE,
    title: "AirPlus links: online store, Thaimart, Shopee, LINE, repair shop (ลิงก์รวม)",
  },
  { path: STORE_HOME, title: "Online store home (หน้าร้านออนไลน์)" },
  { path: "/products", title: "All products (สินค้าทั้งหมด)" },
  { path: "/categories", title: "Categories (หมวดหมู่อะไหล่)" },
  { path: "/brands", title: "Car brands (ยี่ห้อรถ)" },
  { path: "/search", title: "Search by car or part (ค้นหา)" },
  { path: "/coupons", title: "Coupons (คูปอง)" },
  { path: "/tools", title: "Mechanic tools — partner (เครื่องมือช่าง)" },
  { path: "/info", title: "Shipping & payment (การจัดส่ง & ชำระเงิน)" },
  { path: "/how-to-order", title: "How to order (วิธีสั่งซื้อ)" },
  { path: "/returns", title: "Returns, cancellations & claims (การคืน ยกเลิก เคลม)" },
  { path: "/faq", title: "FAQ (คำถามที่พบบ่อย)" },
  { path: "/orders", title: "Track an order (ติดตามคำสั่งซื้อ)" },
  { path: "/privacy", title: "Privacy policy (PDPA)" },
  { path: "/terms", title: "Terms of use (ข้อกำหนดการใช้งาน)" },
  { path: "/login", title: "Login / register (เข้าสู่ระบบ / สมัครสมาชิก)" },
];

/** What AirPlus is, for AI agents: the owner's own description from the link page (1 Dec 2026). */
export const AIRPLUS_ABOUT = LINK_PAGE_BIO;

/**
 * Every place to buy from AirPlus and to reach its repair shop — the link page's own links, so AI agents
 * name the same channels the page shows (AEO, 1 Dec 2026). A path starting with "/" is on this site.
 */
export const AIRPLUS_CHANNELS: readonly { label: string; url: string }[] = [
  { label: "AirPlus online store (ร้านค้าออนไลน์)", url: STORE_HOME },
  { label: "Thaimart shop: AirPlus Auto", url: tileFor("thaimart").href },
  { label: "Shopee shop: air.plus.auto", url: tileFor("shopee").href },
  { label: "LINE Official Account: part questions (ถามเรื่องอะไหล่)", url: tileFor("line").href },
  {
    label: "Facebook: Den Air Services, the repair shop (บริการซ่อม)",
    url: tileFor("facebook").href,
  },
  { label: "The repair shop on Google Maps: Den Air Service, Surin", url: tileFor("map").href },
];
