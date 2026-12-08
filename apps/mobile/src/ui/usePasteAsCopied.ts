import { useEffect, useRef, type RefObject } from "react";
import { Platform } from "react-native";
import { pastedText } from "@/lib/pasteText";

/**
 * A text box that pastes the copied text's own lines (owner, 8 Dec 2026: "it keeps adding extra
 * line"). Web only: the browser's plain text puts an empty line after every copied <p>, so the
 * paste reads the copied HTML instead (lib/pasteText) and puts the words in where the cursor is.
 */
export function usePasteAsCopied(
  ref: RefObject<unknown>,
  value: string,
  onChange: (v: string) => void,
) {
  const latest = useRef({ value, onChange });
  latest.current = { value, onChange };
  useEffect(() => {
    if (Platform.OS !== "web") return;
    const box = ref.current as unknown as HTMLTextAreaElement | null;
    if (!box?.addEventListener) return;
    const onPaste = (e: ClipboardEvent) => {
      const data = e.clipboardData;
      if (!data) return;
      const plain = data.getData("text/plain");
      const text = pastedText(data.getData("text/html"), plain);
      if (text === plain) return; // nothing to change: the browser pastes as usual
      e.preventDefault();
      const { value: now, onChange: set } = latest.current;
      const start = box.selectionStart ?? now.length;
      const end = box.selectionEnd ?? start;
      set(now.slice(0, start) + text + now.slice(end));
      const caret = start + text.length;
      requestAnimationFrame(() => box.setSelectionRange?.(caret, caret));
    };
    box.addEventListener("paste", onPaste);
    return () => box.removeEventListener("paste", onPaste);
  }, [ref]);
}
