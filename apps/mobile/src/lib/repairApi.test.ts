import { describe, expect, it } from "vitest";
import {
  JobRefusal,
  addLine,
  addPhoto,
  cancelJob,
  changeLine,
  fetchJob,
  fetchJobs,
  fetchStaffNames,
  jobPhotoPath,
  moveJob,
  openJob,
  payJob,
  removeLine,
  removePhoto,
  setMechanics,
  setWarranty,
} from "./repairApi";
import type { FetchFn } from "./signIn";

const JOB = { id: "j1", status: "check" };

function api(reply: () => Response = () => Response.json({ ok: true, job: JOB })) {
  const calls: { url: string; method: string; body: unknown; headers: Record<string, string> }[] =
    [];
  const fetchFn: FetchFn = async (url, init) => {
    const raw = init?.body;
    calls.push({
      url: String(url),
      method: init?.method ?? "GET",
      body: typeof raw === "string" ? JSON.parse(raw) : raw,
      headers: init?.headers as Record<string, string>,
    });
    return reply();
  };
  return { calls, call: [fetchFn, "http://api", "tok"] as const };
}

describe("reading jobs", () => {
  it("given the open jobs > then the address says open, signed in", async () => {
    const a = api(() => Response.json({ jobs: [], counts: { in: 1 } }));
    expect(await fetchJobs(...a.call, { tab: "open" })).toEqual({
      jobs: [],
      counts: { in: 1 },
    });
    expect(a.calls[0]!.url).toBe("http://api/repair-jobs?open=1");
    expect(JSON.stringify(a.calls[0]!.headers)).toContain("tok");
  });

  it("given one status, or every job > then only that is asked", async () => {
    const a = api(() => Response.json({ jobs: [], counts: {} }));
    await fetchJobs(...a.call, { tab: "paid" });
    await fetchJobs(...a.call, {});
    expect(a.calls.map((c) => c.url)).toEqual([
      "http://api/repair-jobs?status=paid",
      "http://api/repair-jobs",
    ]);
  });

  it("given one job > then the job; given it is gone > then a refusal with its code", async () => {
    expect(await fetchJob(...api().call, "j 1")).toEqual(JOB);
    const gone = api(() => Response.json({ ok: false, error: "not_found" }, { status: 404 }));
    await expect(fetchJob(...gone.call, "j1")).rejects.toMatchObject({ code: "not_found" });
  });

  it("given the people > then their names; a photo's path is the job's own", async () => {
    const names = api(() => Response.json({ people: [{ id: "u1", name: "เอก" }] }));
    expect(await fetchStaffNames(...names.call)).toEqual([{ id: "u1", name: "เอก" }]);
    expect(names.calls[0]!.url).toBe("http://api/staff/names");
    expect(jobPhotoPath("j1", "p1")).toBe("/repair-jobs/j1/photos/p1");
  });
});

describe("changing a job", () => {
  it("given each action > then its own address, method and body", async () => {
    const a = api();
    const line = {
      lineType: "part" as const,
      productVariantId: "v1",
      description: "ตู้แอร์",
      quantity: 1,
      unitPriceSatang: 100,
    };
    const open = {
      licensePlate: "1กก 1234",
      plateProvince: "กรุงเทพมหานคร",
      vehicle: null,
      mileageKm: null,
      problem: null,
      phone: null,
      mechanicIds: ["u1"],
    };
    const warranty = { count: 6, unit: "month" as const, note: null, onBill: true };
    await openJob(...a.call, open);
    await moveJob(...a.call, "j1", "check");
    await addLine(...a.call, "j1", line);
    await changeLine(...a.call, "j1", "l1", { quantity: 2 });
    await removeLine(...a.call, "j1", "l1");
    await setMechanics(...a.call, "j1", ["u1"]);
    await cancelJob(...a.call, "j1", "เปลี่ยนใจ");
    await payJob(...a.call, "j1", "cash");
    await setWarranty(...a.call, "j1", warranty);
    await setWarranty(...a.call, "j1", null);
    await removePhoto(...a.call, "j1", "p1");
    expect(
      a.calls.map((c) => [c.method, c.url.replace("http://api/repair-jobs", ""), c.body]),
    ).toEqual([
      ["POST", "", open],
      ["POST", "/j1/status", { to: "check" }],
      ["POST", "/j1/lines", line],
      ["PATCH", "/j1/lines/l1", { quantity: 2 }],
      ["DELETE", "/j1/lines/l1", undefined],
      ["PUT", "/j1/mechanics", { userIds: ["u1"] }],
      ["POST", "/j1/cancel", { reason: "เปลี่ยนใจ" }],
      ["POST", "/j1/pay", { paymentMethod: "cash" }],
      ["PUT", "/j1/warranty", warranty],
      ["DELETE", "/j1/warranty", undefined],
      ["DELETE", "/j1/photos/p1", undefined],
    ]);
  });

  it("given a photo > then its bytes go with their own type", async () => {
    const a = api();
    const photo = new Blob(["x"], { type: "image/png" });
    expect(await addPhoto(...a.call, "j1", photo)).toEqual(JOB);
    expect(a.calls[0]).toMatchObject({ method: "POST", url: "http://api/repair-jobs/j1/photos" });
    expect(a.calls[0]!.body).toBe(photo);
    expect(a.calls[0]!.headers["content-type"]).toBe("image/png");
  });

  it("given missing parts > then the refusal carries them", async () => {
    const parts = [{ lineId: "l1", description: "ท่อแอร์", reason: "not_in_stock" }];
    const a = api(() =>
      Response.json({ ok: false, error: "parts_missing", parts }, { status: 409 }),
    );
    const e = await moveJob(...a.call, "j1", "working").catch((x: unknown) => x);
    expect(e).toBeInstanceOf(JobRefusal);
    expect(e).toMatchObject({ code: "parts_missing", parts });
  });

  it("given an answer that is not JSON > then a refusal, never a crash", async () => {
    const a = api(() => new Response("<html>", { status: 502 }));
    await expect(moveJob(...a.call, "j1", "check")).rejects.toMatchObject({ code: "http_502" });
  });
});
