import { carWords } from "@l-shopee/core";
import { useCallback } from "react";
import { usePos } from "./PosSessionProvider";

/** A car's saved text, said in Thai and English with the names on the shop's own car list. */
export function useCarWords() {
  const { cars } = usePos().data;
  return useCallback((text: string | null | undefined) => carWords(text, cars), [cars]);
}
