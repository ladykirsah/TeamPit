import { describe, expect, it } from "vitest";
import { formFrom, saveBody, type ProductDetail, type SaveBody } from "./productEdit";
import { productSaver, saveProblem } from "./productSave";
import { ApiError } from "./scanApi";

const RIGHTS = { prices: true, channels: true };
const DETAIL: ProductDetail = {
  product: {
    id: "p1",
    productRef: "DN-1",
    name: "คอม",
    description: null,
    status: "active",
    imageKey: null,
    shopeeListed: 1,
    shopeeItemId: null,
    weightGrams: 0,
    widthMm: null,
    lengthMm: null,
    heightMm: null,
    brandName: null,
    typeName: null,
    usageName: null,
    updatedAt: 100,
  },
  variantId: "v1",
  barcode: "DN-1",
  onHand: 1,
  held: 0,
  fitments: [],
  pricing: null,
  images: [],
};

/** A server that refuses a save made on an older copy, as POST /products/full does. */
function server() {
  let stored = DETAIL;
  let at = 100;
  let lose = false;
  return {
    lose: () => void (lose = true),
    rename: (name: string) => {
      at += 1;
      stored = { ...stored, product: { ...stored.product, name, updatedAt: at } };
    },
    name: () => stored.product.name,
    calls: {
      save: async (body: SaveBody) => {
        if (body.updatedAt !== at) throw new ApiError("changed_since_opened", 409);
        at += 1;
        const { name } = body;
        stored = { ...stored, product: { ...stored.product, name, updatedAt: at } };
        if (lose) {
          lose = false;
          throw new TypeError("Load failed");
        }
        return { updatedAt: at };
      },
      reload: async () => stored,
    },
  };
}
const named = (name: string) => ({ ...formFrom(DETAIL), name });

describe("saving a product form", () => {
  it("given someone else changed it since > refused, and their change stays", async () => {
    const s = server();
    const save = productSaver(s.calls, DETAIL, RIGHTS);
    s.rename("ของคนอื่น");
    const refused = await save(named("ของฉัน")).catch((e: unknown) => e);
    expect(saveProblem(refused).en).toContain("changed after you opened it");
    expect(s.name()).toBe("ของคนอื่น");
  });

  it("given a second save from the same page > not refused by its own first one", async () => {
    const s = server();
    const save = productSaver(s.calls, DETAIL, RIGHTS);
    await save(named("หนึ่ง"));
    await save(named("สอง"));
    expect(s.name()).toBe("สอง");
  });

  it("given a save whose answer was lost > tapping again saves; someone else's change still refuses", async () => {
    const s = server();
    const save = productSaver(s.calls, DETAIL, RIGHTS);
    s.lose();
    await expect(save(named("หนึ่ง"))).rejects.toThrow("Load failed");
    await save(named("สอง"));
    expect(s.name()).toBe("สอง");

    s.lose();
    await expect(save(named("สาม"))).rejects.toThrow("Load failed");
    s.rename("ของคนอื่น");
    await expect(save(named("สาม"))).rejects.toThrow("changed_since_opened");
    expect(s.name()).toBe("ของคนอื่น");
  });

  it("given a server that says nothing about it > saves as before", async () => {
    const sent: SaveBody[] = [];
    const save = productSaver(
      {
        save: async (b) => {
          sent.push(b);
          return { updatedAt: null };
        },
        reload: async () => null,
      },
      DETAIL,
      RIGHTS,
    );
    await save(named("หนึ่ง"));
    expect(sent[0]).toEqual({ ...saveBody(DETAIL, named("หนึ่ง"), RIGHTS), updatedAt: 100 });
  });
});

describe("saveProblem", () => {
  it("given each refusal > plain words, never the server's code or the browser's", () => {
    expect(saveProblem(new ApiError("code_taken", 409)).th).toBe("มีรหัสนี้แล้ว");
    expect(saveProblem(new TypeError("Load failed")).en).toContain("No internet");
    expect(saveProblem(new Error("ราคาไม่ถูกต้อง")).th).toBe("ราคาไม่ถูกต้อง");
  });
});
