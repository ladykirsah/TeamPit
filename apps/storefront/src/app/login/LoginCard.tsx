"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { OtpLogin } from "@/components/OtpLogin";
import { safeNext } from "@/lib/safeNext";

/** Friendly message for a `?e=` code set by the LINE Login redirect routes. */
function lineErrorMessage(code: string | null): string | null {
  switch (code) {
    case "line_denied":
      return "การเข้าสู่ระบบด้วย LINE ถูกยกเลิก";
    case "line_unavailable":
      return "การเข้าสู่ระบบด้วย LINE ยังไม่พร้อมใช้งาน กรุณาลองใหม่ภายหลัง";
    case "line_state":
    case "line_exchange":
    case "line_token":
      return "เข้าสู่ระบบด้วย LINE ไม่สำเร็จ กรุณาลองใหม่อีกครั้ง";
    case "line_expired":
      return "หมดเวลาสมัครสมาชิก กรุณาเข้าสู่ระบบด้วย LINE อีกครั้ง";
    case "account_closed":
      return "บัญชีนี้ถูกปิดการใช้งาน กรุณาติดต่อร้านทาง LINE";
    default:
      return null;
  }
}

/** Centered login card. ?next= deep-links back to the page that demanded auth (checkout). */
export function LoginCard() {
  const router = useRouter();
  const searchParams = useSearchParams();
  // Same-site paths only, read the way a browser reads them — never an open redirect.
  const target = safeNext(searchParams.get("next"));
  const lineError = lineErrorMessage(searchParams.get("e"));
  return (
    <div style={{ maxWidth: 420, margin: "24px auto 0" }}>
      <div className="card" style={{ padding: 24 }}>
        <h1 className="t-h1" style={{ margin: "0 0 6px", color: "var(--gray-dark)" }}>
          เข้าสู่ระบบ / สมัครสมาชิก
        </h1>
        <p style={{ margin: "0 0 18px", fontSize: 15, lineHeight: 1.5, color: "var(--gray-mid)" }}>
          เข้าสู่ระบบด้วย LINE ในคลิกเดียว — ปลอดภัย ไม่ต้องจำรหัสผ่าน
        </p>
        {lineError && (
          <div
            role="alert"
            style={{
              margin: "0 0 14px",
              padding: "10px 14px",
              background: "var(--danger-soft)",
              color: "var(--danger)",
              borderRadius: "var(--radius-sm)",
              fontSize: 14,
              fontWeight: 600,
            }}
          >
            {lineError}
          </div>
        )}
        <OtpLogin onLoggedIn={() => router.push(target)} />
      </div>
    </div>
  );
}
