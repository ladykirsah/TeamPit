"use client";

import { useRouter } from "next/navigation";
import { STORE_HOME } from "./storeHome";

/**
 * Has the shopper opened another page of the store in this tab? InnerHeader (always mounted) sets it.
 * `history.length` cannot say: a link opened from Google or Facebook already has pages behind it, and
 * ‹ back then left the shop.
 */
const KEY = "ap:navigated";

export function markNavigated(): void {
  try {
    sessionStorage.setItem(KEY, "1");
  } catch {
    /* storage unavailable: ‹ back goes to the store home */
  }
}

export function hasNavigated(): boolean {
  try {
    return sessionStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

/** ‹ back: the page before when it was one of ours, else the store home. */
export function useGoBack(): () => void {
  const router = useRouter();
  return () => (hasNavigated() ? router.back() : router.push(STORE_HOME));
}
