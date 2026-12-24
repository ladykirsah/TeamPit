import type { Metadata } from "next";

/** The page itself runs in the browser, so its tab title is set here. */
export const metadata: Metadata = { title: "ติดตามคำสั่งซื้อ — AirPlus" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
