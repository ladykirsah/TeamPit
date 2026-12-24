import { readStaff, type FetchFn, type SignedInStaff } from "./signIn";

/** The header the API reads the raw session token from (apps/api/src/staffSession.ts). */
export const STAFF_SESSION_HEADER = "X-Staff-Session";

/** "unreachable": no internet, a server in trouble or an answer that makes no sense. */
export type SessionCheck =
  { kind: "signed-in"; staff: SignedInStaff } | { kind: "refused" } | { kind: "unreachable" };

/**
 * Who is signed in, asked of the API rather than decided here. Only the API's own no (401 or 403)
 * ends a session. When it cannot be asked, the session is neither good nor over: no page opens, and
 * the phone keeps it to ask again.
 */
export async function currentStaff(
  fetchFn: FetchFn,
  base: string,
  token: string,
): Promise<SessionCheck> {
  try {
    const res = await fetchFn(`${base}/staff/me`, {
      headers: { [STAFF_SESSION_HEADER]: token },
    });
    if (res.status === 401 || res.status === 403) return { kind: "refused" };
    if (!res.ok) return { kind: "unreachable" };
    const staff = readStaff(((await res.json()) as { staff?: unknown }).staff);
    return staff ? { kind: "signed-in", staff } : { kind: "unreachable" };
  } catch {
    return { kind: "unreachable" };
  }
}

/** Best effort: the phone forgets the session whatever the API says, so this never throws. */
export async function signOut(fetchFn: FetchFn, base: string, token: string): Promise<void> {
  try {
    await fetchFn(`${base}/staff/logout`, {
      method: "POST",
      headers: { [STAFF_SESSION_HEADER]: token },
    });
  } catch {
    // Offline is fine: the session expires on the server by itself.
  }
}
