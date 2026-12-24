/** The parts of a file box and a window this needs; the browser's own have them. */
interface FileBox {
  files: ArrayLike<File> | null;
  addEventListener: (name: "change" | "cancel", then: () => void) => void;
  click: () => void;
}
interface FocusWindow {
  addEventListener: (name: "focus", then: () => void, options: { once: true }) => void;
}

/**
 * How long after the page is back in front a chooser that said nothing counts as closed. A big
 * photo from iCloud takes many seconds to arrive after that; 0.8 s threw it away (audit, 24 Dec 2026).
 */
const GIVE_UP_MS = 60_000;

/**
 * Opens the browser's file chooser and waits for the file; null when it was closed without one.
 * Browsers say so themselves ("cancel"); only an old one is waited out. Must run in the tap itself.
 */
export function chosenFile(box: FileBox, win: FocusWindow): Promise<File | null> {
  return new Promise((resolve) => {
    box.addEventListener("change", () => resolve(box.files?.[0] ?? null));
    box.addEventListener("cancel", () => resolve(null));
    win.addEventListener("focus", () => setTimeout(() => resolve(null), GIVE_UP_MS), {
      once: true,
    });
    box.click();
  });
}
