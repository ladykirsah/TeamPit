import { describe, expect, it } from "vitest";
import type { FetchFn } from "./signIn";
import { currentStaff, signOut } from "./staffApi";

const staff = { userId: "u1", email: "a@b.co", name: "Lady", role: "admin" };

function recording(reply: () => Promise<Response>) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fetchFn: FetchFn = async (url, init) => {
    calls.push({ url, init });
    return reply();
  };
  return { calls, fetchFn };
}

describe("currentStaff", () => {
  it("given a live session > asks the API with the session header and returns the person", async () => {
    const { calls, fetchFn } = recording(async () => Response.json({ staff }));

    const who = await currentStaff(fetchFn, "http://api", "tok-1");

    expect(who).toEqual({ kind: "signed-in", staff });
    expect(calls[0]?.url).toBe("http://api/staff/me");
    expect(calls[0]?.init.headers).toEqual({ "X-Staff-Session": "tok-1" });
  });

  it("given the API refuses the session > it is over", async () => {
    for (const status of [401, 403]) {
      const { fetchFn } = recording(async () =>
        Response.json({ error: "unauthorized" }, { status }),
      );
      expect(await currentStaff(fetchFn, "http://api", "t")).toEqual({ kind: "refused" });
    }
  });

  // Audit, 24 Dec 2026: a moment without internet, or a server restart, signed everyone out.
  it("given no network, a broken server or a garbled reply > nothing is known, so nobody is signed out", async () => {
    const replies = [
      async () => {
        throw new TypeError("Network request failed");
      },
      async () => Response.json({}, { status: 503 }),
      async () => Response.json({}, { status: 429 }),
      async () => Response.json({ staff: { name: "no role" } }),
      async () => new Response("<html>"),
    ];
    for (const reply of replies) {
      const { fetchFn } = recording(reply);
      expect(await currentStaff(fetchFn, "http://api", "t")).toEqual({ kind: "unreachable" });
    }
  });
});

describe("signOut", () => {
  it("given a session > tells the API to end it", async () => {
    const { calls, fetchFn } = recording(async () => Response.json({ ok: true }));

    await signOut(fetchFn, "http://api", "tok-2");

    expect(calls[0]?.url).toBe("http://api/staff/logout");
    expect(calls[0]?.init).toMatchObject({
      method: "POST",
      headers: { "X-Staff-Session": "tok-2" },
    });
  });

  it("given no network > still finishes, so the phone can forget the session anyway", async () => {
    const { fetchFn } = recording(async () => {
      throw new TypeError("Network request failed");
    });

    await expect(signOut(fetchFn, "http://api", "t")).resolves.toBeUndefined();
  });
});
