import { describe, expect, it } from "vitest";
import {
  blankDraft,
  dayRateProblem,
  draftOf,
  hasPlace,
  newStaffBody,
  profileChanges,
  type PersonDraft,
} from "./staffForm";
import type { StaffProfile } from "./teamApi";

const localDay = (y: number, m: number, d: number) => new Date(y, m - 1, d).getTime();
const utcDay = (y: number, m: number, d: number) => Date.UTC(y, m - 1, d);

const profile: StaffProfile = {
  id: "u-boy",
  name: "บอย",
  nameTh: "บอย",
  nameEn: "Boy",
  role: "mechanic",
  status: "active",
  lastLoginAt: null,
  lockedUntil: null,
  phone: "0815555512",
  hasPhoto: false,
  email: null,
  fullNameTh: "สมชาย ใจดี",
  fullNameEn: null,
  emergencyName: "สมใจ ใจดี",
  emergencyRelation: "แม่",
  emergencyPhone: "0815550091",
  startedOn: utcDay(2025, 3, 1),
  dayRateSatang: 45000,
  bankName: "กสิกร",
  bankAccountNo: "123-4-56789-0",
  bankAccountName: "นายสมชาย ใจดี",
  password: null,
  pin: "482913",
  hasPin: true,
  hasPassword: false,
  locked: false,
};

describe("blankDraft", () => {
  it("starts as a mechanic who starts today", () => {
    const d = blankDraft(localDay(2026, 11, 2) + 5_000_000);
    expect(d.role).toBe("mechanic");
    expect(d.startedOn).toBe(localDay(2026, 11, 2));
    expect(d.nameTh).toBe("");
  });
});

describe("newStaffBody", () => {
  it("sends what was filled, trimmed, money in satang and the start day as the server keeps it", () => {
    const d: PersonDraft = {
      ...blankDraft(localDay(2026, 11, 2)),
      nameTh: " บอย ",
      phone: "081-555-5512",
      dayRate: "450",
      pin: "482913",
    };
    expect(newStaffBody(d)).toEqual({
      nameTh: "บอย",
      phone: "081-555-5512",
      role: "mechanic",
      dayRateSatang: 45000,
      startedOn: utcDay(2026, 11, 2),
      pin: "482913",
    });
  });

  it("never sends a password for a ช่าง, even one typed before the position was picked", () => {
    const d = {
      ...blankDraft(localDay(2026, 11, 2)),
      email: "boy@denair.co",
      password: "abcd2345",
    };
    expect(newStaffBody(d)).not.toHaveProperty("password");
    expect(newStaffBody({ ...d, role: "admin" }).password).toBe("abcd2345");
  });
});

describe("draftOf and profileChanges", () => {
  it("reads a person back into the boxes", () => {
    const d = draftOf(profile);
    expect(d).toMatchObject({ nameEn: "Boy", dayRate: "450", email: "", pin: "" });
    expect(d.startedOn).toBe(localDay(2025, 3, 1));
  });

  it("sends nothing when nothing changed", () => {
    expect(profileChanges(profile, draftOf(profile))).toEqual({});
  });

  it("sends only what changed; an emptied box clears it", () => {
    const d = { ...draftOf(profile), fullNameTh: "", dayRate: "500", email: "boy@denair.co" };
    expect(profileChanges(profile, d)).toEqual({
      fullNameTh: null,
      dayRateSatang: 50000,
      email: "boy@denair.co",
    });
  });

  // Bug hunt 15 Nov 2026: "450.-" — how a price is often written in Thailand — read as no amount,
  // so the save cleared the day rate and the person dropped off payroll.
  it("given a day rate written the Thai way > then it is read as that amount", () => {
    for (const typed of ["500.-", "฿500", "500 บาท", "500฿", "500.00"]) {
      expect(profileChanges(profile, { ...draftOf(profile), dayRate: typed }), typed).toEqual({
        dayRateSatang: 50000,
      });
    }
  });

  it("given a day rate that still is not an amount > then the saved rate is left alone", () => {
    expect(profileChanges(profile, { ...draftOf(profile), dayRate: "ห้าร้อย" })).toEqual({});
  });

  it("given the day rate box emptied > then it is cleared, as asked", () => {
    expect(profileChanges(profile, { ...draftOf(profile), dayRate: "" })).toEqual({
      dayRateSatang: null,
    });
  });
});

describe("dayRateProblem", () => {
  it("given an amount, however people write it, or nothing > then no problem", () => {
    for (const ok of ["", "  ", "500", "500.-", "฿500", "500 บาท", "1,200"]) {
      expect(dayRateProblem({ dayRate: ok }), ok).toEqual({});
    }
  });
  it("given something that isn't an amount > then the box says so instead of dropping it", () => {
    for (const bad of ["5oo", "600/วัน", "ห้าร้อย"]) {
      expect(dayRateProblem({ dayRate: bad }).dayRateSatang?.th, bad).toBe(
        "ค่าแรงต้องเป็นตัวเลข เช่น 450",
      );
    }
  });
});

describe("hasPlace", () => {
  it("given a refused box > then whether the form has somewhere to show it", () => {
    for (const f of ["nameTh", "phone", "email", "pin", "dayRateSatang", "startedOn"]) {
      expect(hasPlace(f), f).toBe(true);
    }
    expect(hasPlace("photo")).toBe(false);
    expect(hasPlace("bankName")).toBe(false);
  });
});
