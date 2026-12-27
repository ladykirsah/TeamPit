import { useEffect, useRef, useState, type ComponentRef } from "react";
import { Platform, type View } from "react-native";

/** Rows drawn at first, and added each time the end of the list comes near. */
const STEP = 100;
/** How far below the screen the end may be when the next rows are drawn. */
const AHEAD_PX = 1500;

/**
 * Thousands of cars are too many to draw at once on a phone: draw the first rows, then more as the
 * list is scrolled. Put `end` on the View after the last row; on a phone app it is a button.
 */
export function useFirstRows<T>(all: readonly T[]) {
  const [shown, setShown] = useState({ all, count: STEP });
  // A new search starts again from the top.
  const count = shown.all === all ? shown.count : STEP;
  const end = useRef<ComponentRef<typeof View>>(null);
  const more = () => setShown({ all, count: count + STEP });
  const left = all.length > count;

  useEffect(() => {
    if (Platform.OS !== "web" || !left || !end.current) return;
    const watch = new IntersectionObserver(
      (seen) => {
        if (seen.some((s) => s.isIntersecting)) setShown({ all, count: count + STEP });
      },
      { rootMargin: `${AHEAD_PX}px` },
    );
    watch.observe(end.current as unknown as Element);
    return () => watch.disconnect();
  }, [all, count, left]);

  return { rows: left ? all.slice(0, count) : all, left, more, end };
}
