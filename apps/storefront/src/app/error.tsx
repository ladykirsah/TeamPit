"use client";

import { useEffect } from "react";
import { PageMessage } from "@/components/PageMessage";

/** Any page that failed to load: the shop's header stays, and one tap tries again. */
export default function PageError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("page failed", error);
  }, [error]);
  return (
    <PageMessage
      title="เปิดหน้านี้ไม่สำเร็จ"
      text="กรุณาลองใหม่อีกครั้ง หากยังไม่ได้ ทักช่างทาง LINE ได้เลย"
    >
      <button type="button" className="btn btn-primary" onClick={reset}>
        ลองใหม่
      </button>
    </PageMessage>
  );
}
