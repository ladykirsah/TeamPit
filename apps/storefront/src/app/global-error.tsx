"use client";

import { useEffect } from "react";

/** The last resort, when the shop's frame itself failed: no shared styles or components here. */
export default function GlobalError({ error }: { error: Error & { digest?: string } }) {
  useEffect(() => {
    console.error("the shop's frame failed", error);
  }, [error]);
  return (
    <html lang="th">
      <body style={{ fontFamily: "system-ui, sans-serif", textAlign: "center", padding: 40 }}>
        <h1 style={{ fontSize: 22 }}>เปิดหน้านี้ไม่สำเร็จ</h1>
        <p>กรุณาลองใหม่อีกครั้ง</p>
        <button type="button" onClick={() => window.location.reload()} style={{ fontSize: 16 }}>
          ลองใหม่
        </button>
      </body>
    </html>
  );
}
