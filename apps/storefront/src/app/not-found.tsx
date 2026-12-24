import type { Metadata } from "next";
import { PageMessage } from "@/components/PageMessage";

export const metadata: Metadata = { title: "ไม่พบหน้านี้ — AirPlus" };

export default function NotFound() {
  return (
    <PageMessage title="ไม่พบหน้านี้" text="หน้านี้อาจถูกย้าย สินค้าเลิกขายแล้ว หรือลิงก์ไม่ครบ" />
  );
}
