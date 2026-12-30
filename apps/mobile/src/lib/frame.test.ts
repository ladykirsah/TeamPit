import { describe, expect, it } from "vitest";
import {
  bandHeight,
  bandStops,
  bottomBar,
  deskColumns,
  pageWidth,
  phoneBottoms,
  sheetMaxHeight,
  sheetPlacement,
  SIDE_PANEL_WIDTH,
} from "./frame";

describe("bottomBar", () => {
  it("given a main page > then the tab bar shows", () => {
    expect(bottomBar({ back: null, search: null })).toBe("tabs");
  });

  it("given a page with a back link (a sub-page) > then there is no bar at all (owner, 29 Oct)", () => {
    expect(bottomBar({ back: { label: "ออเดอร์" }, search: null })).toBe("none");
  });

  it("given a page that draws its whole screen itself (a form on the website) > then there is no bar", () => {
    expect(bottomBar({ back: null, search: null, bare: true })).toBe("none");
  });

  it("given a main page that is searching > then the search field takes the bar's place", () => {
    expect(bottomBar({ back: null, search: { value: "" } })).toBe("search");
  });
});

describe("phoneBottoms", () => {
  it("given the tab bar > then a message sits 16 above it", () => {
    expect(phoneBottoms({ bar: "tabs", insetBottom: 0, buttons: true }).message).toBe(22 + 62 + 16);
  });

  it("given no bar on a phone without a home bar > then a message sits 34 from the edge, as drawn", () => {
    expect(phoneBottoms({ bar: "none", insetBottom: 0, buttons: true }).message).toBe(34);
  });

  it("given no bar on a phone with a taller home bar > then a message clears it", () => {
    expect(phoneBottoms({ bar: "none", insetBottom: 40, buttons: true }).message).toBe(40);
  });

  it("given a page with no main button > then its last card only clears the bar", () => {
    expect(phoneBottoms({ bar: "tabs", insetBottom: 0, buttons: false }).content).toBe(110);
    expect(phoneBottoms({ bar: "none", insetBottom: 0, buttons: false }).content).toBe(34 + 16);
  });

  // Owner, 28 Dec 2026: "make the CTA to stay still on the page only nav bar can move".
  it("given main buttons at the page's end > then a message fits under them at the end of the scroll", () => {
    expect(phoneBottoms({ bar: "tabs", insetBottom: 0, buttons: true }).content).toBe(110 + 64);
    expect(phoneBottoms({ bar: "none", insetBottom: 0, buttons: true }).content).toBe(34 + 16 + 64);
  });
});

describe("bandHeight", () => {
  it("given a page that ends in its main buttons, under the tab bar > then the band covers the bar, so a button never shows through it", () => {
    expect(bandHeight({ bar: "tabs", message: 100, buttons: true, shown: false })).toBe(84 + 28);
    expect(bandHeight({ bar: "tabs", message: 100, buttons: true, shown: true })).toBe(84 + 28);
  });

  it("given main buttons and no bar > then there is no band", () => {
    expect(bandHeight({ bar: "none", message: 34, buttons: true, shown: true })).toBe(0);
  });

  it("given a message on a page with no main button > then the band reaches 20 over its foot, then fades", () => {
    expect(bandHeight({ bar: "tabs", message: 100, buttons: false, shown: true })).toBe(148);
    expect(bandHeight({ bar: "tabs", message: 100, buttons: false, shown: false })).toBe(0);
  });
});

describe("bandStops", () => {
  it("given the phone app > then the band fades in at the top and stays solid to the bottom edge", () => {
    expect(bandStops(140, 0)).toEqual([
      { offset: 0, opacity: 0 },
      { offset: 28 / 140, opacity: 1 },
      { offset: 1, opacity: 1 },
    ]);
  });

  it("given the website, where the page shows on under Safari's bar > then the band also melts away over its last 22", () => {
    expect(bandStops(140, 22)).toEqual([
      { offset: 0, opacity: 0 },
      { offset: 28 / 140, opacity: 1 },
      { offset: (140 - 22) / 140, opacity: 1 },
      { offset: 1, opacity: 0 },
    ]);
  });
});

describe("sheetPlacement", () => {
  it("given a phone-size window > then a sheet rises from the bottom", () => {
    expect(sheetPlacement(390, 741)).toBe("bottom");
  });

  it("given exactly the phone limit > then it is still the phone's sheet", () => {
    expect(sheetPlacement(741, 741)).toBe("bottom");
  });

  it("given a computer window > then the sheet opens as a panel on the right (computer guide, 4 Nov)", () => {
    expect(sheetPlacement(1440, 741)).toBe("side");
    expect(SIDE_PANEL_WIDTH).toBe(440);
  });
});

describe("sheetMaxHeight", () => {
  it("given a tall sheet > then nothing caps it, so it reaches the bottom edge (owner, 30 Dec)", () => {
    expect(sheetMaxHeight(true)).toBe("100%");
  });

  it("given a short sheet > then the page stays in sight above it", () => {
    expect(sheetMaxHeight(false)).toBe("92%");
  });
});

describe("pageWidth", () => {
  it("given a page laid out as one column (settings, forms) > then it is 880 wide, centred (guide)", () => {
    expect(pageWidth("column")).toBe(880);
  });

  it("given a list page with a table > then it uses the full width, up to 1280", () => {
    expect(pageWidth("full")).toBe(1280);
  });
});

describe("deskColumns", () => {
  // Plan 11.5 (20 Nov 2026): หน้าหลัก's วันนี้ amounts broke in two below about 1,250 px and the coupon
  // form's labels below about 1,280 px. Side by side from the width ทำบิล's fix A keeps one row.
  it("deskColumns > given a computer window from 1,312 px > then two cards sit side by side", () => {
    expect(deskColumns(1312)).toBe("two");
    expect(deskColumns(1440)).toBe("two");
  });

  it("deskColumns > given a mid-size window > then the cards stack", () => {
    expect(deskColumns(1311)).toBe("one");
    expect(deskColumns(1024)).toBe("one");
    expect(deskColumns(742)).toBe("one");
  });
});
