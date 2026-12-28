import { JOB_STATUSES, isClosedJob } from "@l-shopee/core";
import { describe, expect, it } from "vitest";
import { HOME_MODES, JOB_STAGES, homeMode, showsModes, stageCount, stageRoute } from "./homeModes";

describe("HOME_MODES", () => {
  it("given the owner's two modes > then เด่นแอร์ first, ขายออนไลน์ second", () => {
    expect(HOME_MODES.map((m) => m.label.th)).toEqual(["เด่นแอร์", "ขายออนไลน์"]);
  });
});

describe("showsModes", () => {
  it("given the owner > then the switch shows", () => {
    expect(showsModes("super_admin")).toBe(true);
    expect(showsModes("super_admin", { airplus: true })).toBe(true);
  });

  it("given an admin or a ช่าง > then their หน้าหลัก has no switch", () => {
    expect(showsModes("admin")).toBe(false);
    expect(showsModes("mechanic")).toBe(false);
  });

  it("given a shop without the AirPlus website > then no switch", () => {
    expect(showsModes("super_admin", { airplus: false })).toBe(false);
  });
});

describe("homeMode", () => {
  it("given no mode in the address, or an unknown one > then เด่นแอร์", () => {
    expect(homeMode(undefined)).toBe("shop");
    expect(homeMode("x")).toBe("shop");
  });

  it("given ?mode=online > then ขายออนไลน์", () => {
    expect(homeMode("online")).toBe("online");
  });
});

describe("JOB_STAGES", () => {
  it("given the owner's order > then checking, repairing, done", () => {
    expect(JOB_STAGES.map((s) => s.label.th)).toEqual(["ตรวจเช็ค", "กำลังซ่อม", "ซ่อมเสร็จ"]);
  });

  it("given every open step > then each belongs to exactly one stage, closed ones to none", () => {
    const placed = JOB_STAGES.flatMap((s) => s.statuses);
    expect([...placed].sort()).toEqual(JOB_STATUSES.filter((s) => !isClosedJob(s)).sort());
  });
});

describe("stageCount", () => {
  const counts = {
    in: 1,
    check: 2,
    waiting_parts: 1,
    working: 3,
    ready: 4,
    paid: 50,
    cancelled: 6,
  };

  it("given cars at every step > then new ones count as checking, parts waited for as repairing", () => {
    expect(stageCount("checking", counts)).toBe(3);
    expect(stageCount("repairing", counts)).toBe(4);
  });

  it("given paid and cancelled jobs > then done counts only cars still to collect", () => {
    expect(stageCount("done", counts)).toBe(4);
  });

  it("given no jobs > then 0", () => {
    expect(stageCount("done", {})).toBe(0);
  });
});

describe("stageRoute", () => {
  it("given the stage's cars all sit under one งานซ่อม tab > then that tab opens", () => {
    expect(stageRoute("repairing", { waiting_parts: 2 })).toBe("/jobs?tab=waiting_parts");
    expect(stageRoute("done", { ready: 1 })).toBe("/jobs?tab=ready");
  });

  it("given they sit under two tabs, or at a step with no tab > then ยังไม่เสร็จ opens", () => {
    expect(stageRoute("checking", { in: 1, check: 1 })).toBe("/jobs?tab=open");
    expect(stageRoute("checking", { estimate: 1 })).toBe("/jobs?tab=open");
  });

  it("given none, or the count not loaded > then the stage's own tab opens", () => {
    expect(stageRoute("checking", {})).toBe("/jobs?tab=check");
    expect(stageRoute("repairing", null)).toBe("/jobs?tab=working");
  });
});
