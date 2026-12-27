import type { Phrase } from "@l-shopee/shared/lang";
import { useState } from "react";
import type { Outcome } from "./useJob";

/** A sheet's save: closes it once saved, or keeps it open with why not. */
export function useSheetSave(onClose: () => void) {
  const [why, setWhy] = useState<Phrase | null>(null);
  const run = async (saving: Promise<Outcome>) => {
    const how = await saving;
    if (how === "saved") onClose();
    else if (how !== "busy") setWhy(how);
  };
  return { why, setWhy, run };
}
