import { describe, expect, it } from "vitest";
import { BILL_QR_URL, minutesLeft, putBillOnQr, readBillQr, takeBillOffQr } from "./billQrApi";

function server(body: unknown, status = 200) {
  const calls: { url: string; init?: RequestInit }[] = [];
  const fetchFn = async (url: string, init?: RequestInit) => {
    calls.push({ url, ...(init ? { init } : {}) });
    return new Response(JSON.stringify(body), { status });
  };
  return { calls, fetchFn };
}

describe("bill QR calls", () => {
  it("puts the bill's picture on the QR with its plate, language and file name", async () => {
    const { calls, fetchFn } = server({ id: "b1", state: "live", secondsLeft: 180 });
    const png = new Blob(["x"], { type: "image/png" });
    const got = await putBillOnQr(fetchFn, "http://api", "tok", {
      png,
      label: "1กข 1234 กรุงเทพมหานคร",
      lang: "th",
      fileName: "JB1.png",
    });
    expect(got).toEqual({ id: "b1", now: { state: "live", secondsLeft: 180 } });
    const url = new URL(calls[0]!.url);
    expect(url.pathname).toBe("/bill-qr");
    expect(Object.fromEntries(url.searchParams)).toEqual({
      label: "1กข 1234 กรุงเทพมหานคร",
      lang: "th",
      name: "JB1.png",
    });
    expect(calls[0]!.init).toMatchObject({ method: "POST", body: png });
    expect(calls[0]!.init!.headers).toMatchObject({ "content-type": "image/png" });
  });

  it("reads whose bill it waits for, and a state it does not know as gone", async () => {
    const waiting = server({ state: "waiting", other: "2ขค 5678" });
    expect(await readBillQr(waiting.fetchFn, "http://api", "tok", "b1")).toEqual({
      state: "waiting",
      other: "2ขค 5678",
    });
    expect(waiting.calls[0]!.url).toBe("http://api/bill-qr/b1");
    const odd = server({ state: "later" });
    expect(await readBillQr(odd.fetchFn, "http://api", "tok", "b1")).toEqual({ state: "gone" });
  });

  it("takes the bill off, and says when the server refused", async () => {
    const ok = server({ ok: true });
    await takeBillOffQr(ok.fetchFn, "http://api", "tok", "b1");
    expect(ok.calls[0]!.init!.method).toBe("DELETE");
    const bad = server({ error: "x" }, 500);
    await expect(takeBillOffQr(bad.fetchFn, "http://api", "tok", "b1")).rejects.toThrow();
  });
});

describe("the QR itself", () => {
  it("opens the Den Air bill page in the phone's own browser, even from LINE", () => {
    expect(BILL_QR_URL).toBe("https://denair.formulal.cc/bill?openExternalBrowser=1");
  });

  it("counts down in minutes and seconds", () => {
    expect(minutesLeft(180)).toBe("3:00");
    expect(minutesLeft(165)).toBe("2:45");
    expect(minutesLeft(4.2)).toBe("0:05");
    expect(minutesLeft(-1)).toBe("0:00");
  });
});
