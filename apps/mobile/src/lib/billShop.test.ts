import { describe, expect, it } from "vitest";
import { billShop, NO_SHOP, shopWords } from "./billShop";

const shop = billShop({
  name: "เด่นแอร์ เซอร์วิส",
  nameEn: "Den Air Service",
  phone: " 061 939 6144 ",
  qrHeadline: "สแกนที่นี่",
  qrHeadlineEn: "Scan here",
  qrSubtitle: "เพื่อติดต่อเด่นแอร์",
});

describe("shopWords", () => {
  it("given a Thai bill > then the shop's name and words in Thai (owner, 30 Dec)", () => {
    expect(shopWords(shop, "th")).toEqual({
      name: "เด่นแอร์ เซอร์วิส",
      headline: "สแกนที่นี่",
      subtitle: "เพื่อติดต่อเด่นแอร์",
      phone: "061 939 6144",
    });
  });

  it("given an English bill > then in English, and a line with no English keeps its Thai", () => {
    expect(shopWords(shop, "en")).toMatchObject({
      name: "Den Air Service",
      headline: "Scan here",
      subtitle: "เพื่อติดต่อเด่นแอร์",
    });
  });

  it("given ข้อมูลร้าน was not read yet > then the shop's name still shows and nothing else", () => {
    expect(shopWords(NO_SHOP, "th")).toEqual({
      name: "Den Air Service",
      headline: "",
      subtitle: "",
      phone: "",
    });
    expect(NO_SHOP.logoKey).toBeNull();
    expect(NO_SHOP.qrKey).toBeNull();
  });
});
