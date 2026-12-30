import { JOB_STATUSES } from "@l-shopee/core";
import { describe, expect, it } from "vitest";
import { billShop } from "./billShop";
import type { CarDetail } from "./customersApi";
import type { ProductRow } from "./posApi";
import type { Job, JobLine, JobSummary } from "./repairApi";
import { JobRefusal } from "./repairApi";
import {
  JOB_TABS,
  STATUS_LABEL,
  arrivalAt,
  backSteps,
  carFound,
  emptyOpenForm,
  jobSections,
  jobTone,
  jobTrouble,
  jobsUi,
  lineBoxes,
  lineTotal,
  liveLines,
  lineChange,
  linePhotoAndCode,
  mainAction,
  openBody,
  openProblems,
  jobBill,
  hasRecord,
  partName,
  partToAdd,
  waitingLines,
  withFullPlate,
  withPlate,
  pathStep,
  searchAllParts,
  searchJobs,
  statusText,
  tabCounts,
  typedLine,
  warrantyInput,
  warrantyText,
} from "./repairPage";

const at = (d: number, h = 9, m = 0) => new Date(2026, 11, d, h, m).getTime();
const NOW = at(27, 15);

const job = (o: Partial<JobSummary>): JobSummary => ({
  id: "j",
  jobNumber: "JB202612-27001",
  status: "in",
  licensePlate: "1กก 1234",
  plateProvince: "กรุงเทพมหานคร",
  vehicle: "Toyota Vigo 2014",
  problem: "แอร์ไม่เย็น",
  mechanics: ["เอก"],
  totalSatang: 0,
  waitUntil: null,
  createdAt: at(27),
  updatedAt: at(27),
  ...o,
});
const line = (o: Partial<JobLine> = {}): JobLine => ({
  id: "l1",
  lineType: "part",
  productVariantId: "v1",
  description: "ตู้แอร์ DENSO",
  quantity: 1,
  unitPriceSatang: 345000,
  discountSatang: 0,
  state: "estimate",
  expectedAt: null,
  ...o,
});
const product = (o: Partial<ProductRow> = {}): ProductRow => ({
  id: "p1",
  variantId: "v1",
  productRef: "TG447610",
  name: "ตู้แอร์ คอยล์เย็น Vigo",
  status: "active",
  imageKey: "a.jpg",
  brandName: "DENSO",
  typeNameTh: "ตู้แอร์",
  offlinePriceSatang: 345000,
  itemCostSatang: 1,
  onHand: 3,
  ...o,
});

describe("the steps", () => {
  it("given every status > then the owner's words, in the flow's order", () => {
    expect(JOB_STATUSES.map((s) => STATUS_LABEL[s].th)).toEqual([
      "เข้าใหม่",
      "ตรวจเช็ค",
      "ประเมินราคา",
      "ลูกค้าตกลงราคา",
      "รออะไหล่",
      "กำลังซ่อม",
      "พร้อมรับรถ",
      "ชำระเงินแล้ว",
      "ยกเลิก",
    ]);
  });

  it("given each status > then the one orange button and what it does", () => {
    expect(JOB_STATUSES.map((s) => [mainAction(s)?.label.th, mainAction(s)?.does])).toEqual([
      ["เริ่มตรวจเช็ค", { to: "check" }],
      ["ตกลงซ่อม", { to: "working" }],
      ["ตกลงซ่อม", { to: "working" }],
      ["ตกลงซ่อม", { to: "working" }],
      ["อะไหล่ครบแล้ว", { to: "working" }],
      ["ซ่อมเสร็จ", { to: "ready" }],
      ["ดูบิล", "bill"],
      ["ดูบิล", "bill"],
      [undefined, undefined],
    ]);
  });

  it("given a status > then its place on the strip; closed jobs have none", () => {
    expect(JOB_STATUSES.map(pathStep)).toEqual([0, 1, 1, 1, 2, 2, 3, null, null]);
  });

  it("given a job being worked on > then every earlier step can be gone back to, nearest first", () => {
    expect(backSteps("working")).toEqual(["check", "in"]);
    expect(backSteps("waiting_parts")).toEqual(["check", "in"]);
    expect(backSteps("ready")).toEqual(["working", "check", "in"]);
    expect(backSteps("in")).toEqual([]);
    expect(backSteps("paid")).toEqual([]);
    expect(backSteps("cancelled")).toEqual([]);
  });

  it("given a status > then its dot's colour", () => {
    expect(JOB_STATUSES.map(jobTone)).toEqual([
      "primary",
      "primary",
      "primary",
      "primary",
      "waiting",
      "toShip",
      "success",
      "success",
      "textFaint",
    ]);
  });

  it("given waiting parts > then until when; given closed > then the day", () => {
    expect(statusText("waiting_parts", { waitUntil: at(28, 14) }).th).toBe(
      "รออะไหล่ ถึง 28 ธ.ค. 14:00",
    );
    expect(statusText("waiting_parts", { waitUntil: null }).th).toBe("รออะไหล่");
    expect(statusText("paid", { closedAt: at(28) }).th).toBe("ชำระเงินแล้ว 28 ธ.ค.");
    expect(statusText("cancelled", { closedAt: at(27) }).th).toBe("ยกเลิก 27 ธ.ค.");
    expect(statusText("working", { waitUntil: at(28), closedAt: at(28) }).th).toBe("กำลังซ่อม");
  });

  it("given a status > then what may still change", () => {
    const ui = (s: (typeof JOB_STATUSES)[number]) => jobsUi(s);
    expect(ui("in")).toEqual({ lines: true, people: true, open: true });
    expect(ui("ready")).toEqual({ lines: false, people: true, open: true });
    expect(ui("paid")).toEqual({ lines: false, people: false, open: false });
    expect(ui("cancelled")).toEqual({ lines: false, people: false, open: false });
  });
});

describe("the list", () => {
  it("given the tabs > then ยังไม่เสร็จ first, then each step the shop uses", () => {
    expect(JOB_TABS.map((t) => t.key)).toEqual([
      "open",
      "in",
      "check",
      "waiting_parts",
      "working",
      "ready",
      "paid",
      "cancelled",
    ]);
    expect(JOB_TABS[0]!.label.th).toBe("ยังไม่เสร็จ");
  });

  it("given the server's counts > then ยังไม่เสร็จ adds up the open ones; missing ones are 0", () => {
    const c = tabCounts({ in: 2, working: 1, paid: 9, cancelled: 4 });
    expect(c).toMatchObject({ open: 3, in: 2, check: 0, working: 1, paid: 9, cancelled: 4 });
  });

  it("given jobs of three days > then today, yesterday and the date", () => {
    const s = jobSections(
      [job({ id: "a" }), job({ id: "b", createdAt: at(26) }), job({ id: "c", createdAt: at(20) })],
      NOW,
    );
    expect(s.map((x) => [x.title.th, x.rows.map((r) => r.id)])).toEqual([
      ["วันนี้", ["a"]],
      ["เมื่อวาน", ["b"]],
      ["20 ธ.ค.", ["c"]],
    ]);
  });

  it("given typed plate or job number, spaces or not > then the matching jobs", () => {
    const all = [job({ id: "a" }), job({ id: "b", licensePlate: "3ขค 5678", jobNumber: "JB9" })];
    expect(searchJobs(all, "1กก1234").map((j) => j.id)).toEqual(["a"]);
    expect(searchJobs(all, " ๕๖๗๘ ").map((j) => j.id)).toEqual(["b"]);
    expect(searchJobs(all, "jb9").map((j) => j.id)).toEqual(["b"]);
    const { licensePlate, plateProvince } = all[1]!;
    expect(searchJobs(all, `${licensePlate} ${plateProvince}`).map((j) => j.id)).toEqual(["b"]);
    expect(searchJobs(all, "  ")).toEqual([]);
    expect(searchJobs(all, "zzz")).toEqual([]);
  });
});

describe("เปิดงาน", () => {
  it("given an empty form > then plate and province are asked for, nothing else", () => {
    expect(openProblems(emptyOpenForm([]))).toEqual({
      plate: { th: "ใส่ทะเบียนรถ", en: "Enter the plate" },
      province: { th: "ใส่จังหวัด", en: "Enter the province" },
    });
  });

  it("given a mileage that is not a number > then it says so", () => {
    const f = { ...emptyOpenForm([]), plate: "1กก 1", province: "ตาก", mileage: "abc" };
    expect(openProblems(f)).toEqual({ mileage: { th: "ใส่เป็นตัวเลข", en: "Type a number" } });
  });

  it("given a filled form > then the body, empty boxes as null", () => {
    const f = {
      ...emptyOpenForm(["u1"]),
      plate: " 1กก 1234 ",
      province: "กรุงเทพมหานคร",
      mileage: "152,300 km",
      problem: " ",
    };
    expect(openProblems(f)).toEqual({});
    expect(openBody(f)).toEqual({
      licensePlate: "1กก 1234",
      plateProvince: "กรุงเทพมหานคร",
      vehicle: null,
      mileageKm: 152300,
      problem: null,
      phone: null,
      mechanicIds: ["u1"],
    });
    expect(openBody({ ...f, phone: " 0812345678 ", mechanics: ["u1", "u2"] })).toMatchObject({
      phone: "0812345678",
      mechanicIds: ["u1", "u2"],
    });
  });

  it("given a known car > then only empty boxes fill; given typed ones > then they stay", () => {
    const f = { ...emptyOpenForm([]), plate: "1กก 1234" };
    expect(
      carFound(f, "1กก 1234", { province: "ตาก", car: "Vigo", phones: ["081", "082"] }),
    ).toMatchObject({
      province: "ตาก",
      car: "Vigo",
      phone: "081, 082",
    });
    expect(
      carFound({ ...f, province: "เลย", car: "City", phone: "09" }, "1กก 1234", {
        province: "ตาก",
        car: "V",
        phones: ["081"],
      }),
    ).toMatchObject({ province: "เลย", car: "City", phone: "09" });
  });

  it("given the plate changes after a car was found > then its details go, typed ones stay", () => {
    const f = { ...emptyOpenForm([]), plate: "1กก 1234", car: "City" };
    const found = carFound(f, "1กก 1234", { province: "ตาก", car: "Vigo", phones: ["081"] });
    expect(withPlate(found, "2กก 2")).toMatchObject({
      plate: "2กก 2",
      province: "",
      phone: "",
      car: "City",
    });
    expect(withPlate({ ...found, phone: "099" }, "2กก 2").phone).toBe("099");
  });

  it("given the whole plate typed in ทะเบียน > then the province goes to its own box", () => {
    const f = { ...emptyOpenForm([]), plate: "1กก1234 กทม" };
    expect(withFullPlate(f)).toEqual({ ...f, plate: "1กก 1234", province: "กรุงเทพมหานคร" });
    expect(withFullPlate({ ...f, plate: "1กก 1234" }).province).toBe("");
  });

  it("given the plate changed while looking > then nothing fills", () => {
    const f = { ...emptyOpenForm([]), plate: "9กก 9" };
    expect(carFound(f, "1กก 1234", { province: "ตาก", car: "Vigo", phones: [] })).toEqual(f);
  });
});

describe("lines", () => {
  it("given a product > then the bill's own name and price; a size goes on the end", () => {
    expect(partToAdd(product())).toEqual({
      lineType: "part",
      productVariantId: "v1",
      description: "ตู้แอร์ DENSO",
      quantity: 1,
      unitPriceSatang: 345000,
    });
    expect(partToAdd(product({ optionValue: "1/2 กลาง" })).description).toBe(
      "ตู้แอร์ DENSO 1/2 กลาง",
    );
  });

  it("given a very long name > then it is cut to what a line can hold", () => {
    const long = partToAdd(product({ typeNameTh: null, typeName: null, name: "ก".repeat(300) }));
    expect(Array.from(long.description)).toHaveLength(200);
  });

  it("given a part > then type, brand · car, model, years (owner's pattern)", () => {
    const fitments = [
      { carBrand: "Toyota", carModel: "Vigo", yearFrom: 2005, yearTo: 2014 },
      { carBrand: "Honda", carModel: "City", yearFrom: 2016, yearTo: null },
    ];
    expect(partName(product({ fitments }), null).th).toBe("ตู้แอร์ DENSO · Toyota Vigo 2005–2014");
    // The job's own car is named when the part fits it.
    expect(partName(product({ fitments }), "Honda City 2017").th).toBe(
      "ตู้แอร์ DENSO · Honda City 2016 ขึ้นไป",
    );
    expect(partName(product({ fitments }), "Isuzu D-Max").th).toContain("Toyota Vigo");
    expect(partName(product(), null).th).toBe("ตู้แอร์ DENSO");
    expect(partName(product({ typeNameTh: null, brandName: null }), null).th).toBe(
      "ตู้แอร์ คอยล์เย็น Vigo",
    );
  });

  it("given a waiting part among the lines > then รออะไหล่ lists it alone", () => {
    const lines = [
      line(),
      line({ id: "w", state: "waiting" }),
      line({ id: "x", state: "removed" }),
    ];
    expect(waitingLines(lines).map((l) => l.id)).toEqual(["w"]);
  });

  it("given a typed line > then the line, or what is missing", () => {
    expect(typedLine("part", " ท่อแอร์ ", "900")).toEqual({
      line: {
        lineType: "part",
        productVariantId: null,
        description: "ท่อแอร์",
        quantity: 1,
        unitPriceSatang: 90000,
      },
    });
    expect(typedLine("part", "", "900")).toEqual({
      problem: { name: { th: "ใส่ชื่อ", en: "Enter a name" } },
    });
    expect(typedLine("service", "ค่าแรง", "")).toEqual({
      problem: { price: { th: "ใส่ราคา", en: "Enter a price" } },
    });
    expect(typedLine("service", "ค่าแรง", "x")).toEqual({
      problem: { price: { th: "ใส่เป็นตัวเลข", en: "Type a number" } },
    });
  });

  it("given a saved line > then its boxes, no .00 and an empty discount for none", () => {
    expect(lineBoxes(line())).toEqual({ price: "3450", quantity: "1", discount: "" });
    expect(lineBoxes(line({ discountSatang: 5050 })).discount).toBe("50.5");
  });

  it("given a removed line > then it is off the page; a discount comes off its total", () => {
    expect(liveLines([line(), line({ id: "l2", state: "removed" })]).map((l) => l.id)).toEqual([
      "l1",
    ]);
    expect(lineTotal(line({ quantity: 2, discountSatang: 5000 }))).toBe(685000);
  });

  it("given changed boxes > then only what changed is sent", () => {
    expect(lineChange(line(), { price: "3,400", quantity: "๒", discount: "" })).toEqual({
      change: { unitPriceSatang: 340000, quantity: 2 },
    });
    expect(lineChange(line(), lineBoxes(line()))).toEqual({ change: {} });
  });

  it("given wrong boxes > then each says why", () => {
    expect(lineChange(line(), { price: "", quantity: "0", discount: "x" })).toEqual({
      problem: {
        price: { th: "ใส่ราคา", en: "Enter a price" },
        quantity: { th: "ใส่จำนวน 1 ขึ้นไป", en: "1 or more" },
        discount: { th: "ใส่เป็นตัวเลข", en: "Type a number" },
      },
    });
    expect(lineChange(line(), { price: "100", quantity: "1", discount: "101" })).toEqual({
      problem: { discount: { th: "ส่วนลดมากกว่าราคา", en: "More than the price" } },
    });
  });

  it("given a day and a time > then the moment; nothing > null; one alone > what is missing", () => {
    const day = new Date(2026, 11, 28).getTime();
    expect(arrivalAt(day, 14 * 60)).toEqual({ at: at(28, 14) });
    expect(arrivalAt(null, null)).toEqual({ at: null });
    expect(arrivalAt(day, null)).toEqual({ problem: { th: "ใส่เวลา", en: "Enter the time" } });
    expect(arrivalAt(null, 60)).toEqual({ problem: { th: "ใส่วันที่", en: "Enter the date" } });
  });

  it("given a line's product > then its photo and code; a line typed by hand has none", () => {
    expect(linePhotoAndCode(line(), [product()])).toEqual({
      imageKey: "a.jpg",
      code: "TG447610",
      onHand: 3,
    });
    expect(linePhotoAndCode(line({ productVariantId: null }), [product()])).toEqual({
      imageKey: null,
      code: null,
      onHand: null,
    });
  });

  it("given a search > then sold-out parts show too, after the ones in stock", () => {
    const list = [
      product({ variantId: "out", onHand: 0 }),
      product({ variantId: "in" }),
      product({ variantId: null }),
      product({ variantId: "other", name: "คอมเพรสเซอร์", typeNameTh: "", productRef: "X" }),
    ];
    expect(searchAllParts(list, "ตู้แอร์").map((p) => p.variantId)).toEqual(["in", "out"]);
    expect(searchAllParts(list, "vigo ตู้แอร์").map((p) => p.variantId)).toEqual(["in", "out"]);
    expect(searchAllParts(list, "")).toHaveLength(3);
  });
});

describe("ดูประวัติ", () => {
  const visit = { id: "s1" } as CarDetail["history"][number];
  const record = (o: Partial<CarDetail>): CarDetail => ({
    customer: null,
    vehicle: null,
    history: [],
    quotations: [],
    legacy: [],
    lastMileage: null,
    ...o,
  });

  it("given a past bill or an old visit > then there is a record; this job's own bill is not one", () => {
    expect(hasRecord(record({ history: [visit] }), null)).toBe(true);
    expect(
      hasRecord(record({ legacy: [{ id: "o", happenedAt: 1, note: null, lines: [] }] }), null),
    ).toBe(true);
    expect(hasRecord(record({ history: [visit] }), "s1")).toBe(false);
    expect(hasRecord(record({}), null)).toBe(false);
  });
});

describe("the bill", () => {
  const ready: Job = {
    ...job({ status: "ready", totalSatang: 340000 }),
    mileageKm: 152300,
    cancelReason: null,
    saleId: null,
    closedAt: null,
    billIssuedAt: at(27, 14),
    paymentMethod: null,
    lines: [
      line({ state: "taken", discountSatang: 5000 }),
      line({ id: "x", state: "removed", description: "ลบแล้ว" }),
    ],
    mechanics: [],
    photos: [],
    warranty: { count: 6, unit: "month", note: "ค่าแรง", onBill: true, endsOn: null },
  };
  const shop = { shop: billShop({ name: "เด่นแอร์" }), lang: "th" as const };

  it("given a job not paid yet > then an invoice with its number, items, discount and warranty", () => {
    const doc = jobBill(ready, "ใจดี", ["081"], shop);
    expect(doc).toMatchObject({
      number: "JB202612-27001",
      at: at(27, 14),
      print: { style: "invoice" },
      paymentMethod: null,
      bill: {
        plate: "1กก 1234",
        customerName: "ใจดี",
        phones: ["081"],
        discount: { value: "50" },
        note: "รับประกัน 6 เดือน · ค่าแรง",
      },
    });
    expect(doc.bill.lines.map((l) => l.name)).toEqual(["ตู้แอร์ DENSO"]);
  });

  it("given it is paid > then the cash bill of that moment, saying how", () => {
    const paid = {
      ...ready,
      status: "paid" as const,
      closedAt: at(28),
      paymentMethod: "cash" as const,
      events: [
        { kind: "opened", userName: "ช่างบี" },
        { kind: "paid", userName: "ช่างเอ" },
      ],
    };
    expect(jobBill({ ...paid, warranty: null }, null, [], shop)).toMatchObject({
      at: at(28),
      print: { style: "receipt" },
      paymentMethod: "cash",
      receivedBy: "ช่างเอ",
      bill: { note: "" },
    });
    // PromptPay goes into the shop's account, so nobody took it.
    expect(jobBill({ ...paid, paymentMethod: "promptpay" }, null, [], shop).receivedBy).toBe("");
  });
});

describe("warranty", () => {
  it("given a period > then the words", () => {
    expect(warrantyText({ count: 6, unit: "month" }).th).toBe("6 เดือน");
    expect(warrantyText({ count: 30, unit: "day" }).th).toBe("30 วัน");
  });

  it("given typed boxes > then the warranty, or what is wrong", () => {
    expect(warrantyInput({ count: "๖", unit: "month", note: " ", onBill: true })).toEqual({
      warranty: { count: 6, unit: "month", note: null, onBill: true },
    });
    expect(warrantyInput({ count: "", unit: "month", note: "", onBill: true })).toEqual({
      problem: { th: "ใส่จำนวน 1 ขึ้นไป", en: "1 or more" },
    });
    expect(warrantyInput({ count: "121", unit: "month", note: "", onBill: true })).toEqual({
      problem: { th: "ไม่เกิน 120 เดือน", en: "120 months at most" },
    });
  });
});

describe("what a refusal says", () => {
  const says = (code: string, parts?: ConstructorParameters<typeof JobRefusal>[1]) =>
    jobTrouble(new JobRefusal(code, parts)).th;

  it("given the refusals a person can fix > then plain words", () => {
    expect(says("nothing_on_bill")).toBe("เพิ่มสินค้าหรือบริการก่อน");
    expect(says("closed")).toBe("งานนี้ปิดแล้ว");
    expect(says("photo_too_big")).toBe("รูปใหญ่เกินไป");
    expect(says("quantity_locked")).toBe("แก้จำนวนไม่ได้ ลบแล้วเพิ่มใหม่");
  });

  it("given parts not in stock, or not in the system > then which ones", () => {
    const p = (description: string, reason: "not_in_stock" | "not_linked") => ({
      lineId: description,
      description,
      reason,
    });
    expect(
      says("parts_missing", [p("ท่อแอร์", "not_in_stock"), p("ตู้แอร์", "not_in_stock")]),
    ).toBe("ยังไม่มีในสต็อก: ท่อแอร์, ตู้แอร์");
    expect(says("parts_missing", [p("ท่อแอร์", "not_linked")])).toBe(
      "เลือกสินค้าในระบบก่อน: ท่อแอร์",
    );
    expect(says("parts_missing", [p("ก", "not_linked"), p("ข", "not_in_stock")])).toBe(
      "เลือกสินค้าในระบบก่อน: ก · ยังไม่มีในสต็อก: ข",
    );
  });

  it("given no internet, or a code nobody knows > then try again, never the raw code", () => {
    expect(jobTrouble(new TypeError("Failed to fetch")).th).toBe("ไม่มีเน็ต ลองอีกครั้ง");
    expect(says("http_502")).toBe("ลองอีกครั้ง");
  });
});
