import Link from "next/link";
import { LINE_OA_URL } from "@/lib/links";

/** A page that has nothing to show: says so in Thai and gives a way on (products, or the shop on LINE). */
export function PageMessage({
  title,
  text,
  children,
}: {
  title: string;
  text: string;
  /** a first button, before the two ways on */
  children?: React.ReactNode;
}) {
  return (
    <div className="card" style={{ maxWidth: 460, margin: "24px auto", padding: 32 }}>
      <div style={{ textAlign: "center" }}>
        <h1 className="t-h2" style={{ margin: "0 0 6px", color: "var(--gray-dark)" }}>
          {title}
        </h1>
        <p className="muted" style={{ margin: "0 0 18px" }}>
          {text}
        </p>
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {children}
          <Link href="/products" className={children ? "btn" : "btn btn-primary"}>
            ดูสินค้าทั้งหมด
          </Link>
          <a href={LINE_OA_URL} target="_blank" rel="noopener noreferrer" className="btn">
            ถามช่างทาง LINE
          </a>
        </div>
      </div>
    </div>
  );
}
