/**
 * Where the store's pages live since the owner's plan A (1 Dec 2026): airplusauto.com/ is the link page (every
 * place to buy AirPlus, one bento grid), and the store home moved to /home. The parcel-label QR still opens
 * the root on purpose, so it now lands on the link page.
 *
 * Every in-store "home" link, back-button fallback and page check uses these, never a bare "/"
 * (storeHome.test.ts guards it).
 */
export const STORE_HOME = "/home";
export const LINK_PAGE = "/";
/** The store search page (recent searches, search by car) — typing happens there. */
export const STORE_SEARCH = "/search";

export function isStoreHome(path: string): boolean {
  return path === STORE_HOME;
}

export function isLinkPage(path: string): boolean {
  return path === LINK_PAGE;
}
