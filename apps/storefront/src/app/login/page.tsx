import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { safeNext } from "@/lib/safeNext";
import { LoginCard } from "./LoginCard";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "เข้าสู่ระบบ — AirPlus" };

/** Someone already signed in goes straight to where they were heading. */
export default async function LoginPage(props: {
  searchParams: Promise<{ next?: string | string[] }>;
}) {
  const { next } = await props.searchParams;
  if (await getSession()) redirect(safeNext(typeof next === "string" ? next : null));
  return (
    <Suspense fallback={<p className="muted">กำลังโหลด…</p>}>
      <LoginCard />
    </Suspense>
  );
}
