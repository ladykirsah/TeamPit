/**
 * Loading outlines (owner approved 12 Dec 2026): grey shapes shimmer where the cards will be while
 * the page loads, which feels faster than a spinner (NN/g). Used by the routes' loading.tsx.
 */
export function SkeletonGrid({ count = 8 }: { count?: number }) {
  return (
    <div className="ap-skel-grid" role="status" aria-label="กำลังโหลด">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="ap-skel-card" aria-hidden="true">
          <span className="ap-skel" style={{ aspectRatio: "1 / 1" }} />
          <span className="ap-skel" style={{ height: 12, width: "85%" }} />
          <span className="ap-skel" style={{ height: 12, width: "50%" }} />
        </div>
      ))}
    </div>
  );
}

export function SkeletonProduct() {
  return (
    <div className="ap-skel-pdp" role="status" aria-label="กำลังโหลด">
      <span className="ap-skel" style={{ aspectRatio: "1 / 1" }} aria-hidden="true" />
      <div aria-hidden="true">
        <span className="ap-skel" style={{ height: 26, width: "40%" }} />
        <span className="ap-skel" style={{ height: 16, width: "90%" }} />
        <span className="ap-skel" style={{ height: 16, width: "70%" }} />
        <span className="ap-skel" style={{ height: 44, width: "100%", marginTop: 16 }} />
      </div>
    </div>
  );
}
