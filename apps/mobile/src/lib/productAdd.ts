import { buildProductName, canBuildProductName } from "@l-shopee/core";
import type { Phrase } from "@l-shopee/shared/lang";
import {
  saveBody,
  twoNumberMoves,
  validateForm,
  type EditRights,
  type FormErrors,
  type ProductDetail,
  type ProductForm,
  type SaveBody,
  type StockCount,
} from "./productEdit";
import type { Fitment } from "./productList";
import { attrLabel, type Named } from "./productPickers";
import type { Attributes, CarBrand } from "./productsApi";
import type { HoldLine } from "./scanTabs";

/**
 * เพิ่มสินค้า's rules (canvas v196): the edit form, started empty, saved as a draft in the background
 * once it has a name and a free code, and on บันทึก made the product; the next one starts with the
 * last one's brand, car system, part name and cars. No screen code here.
 */

/** What the next product starts with (ยกมาจากชิ้นก่อน). */
export interface Carry {
  brand: string | null;
  usage: string | null;
  type: string | null;
  fitments: Fitment[];
}

/** POST /products/full for a new product: `newId` until its draft row exists, then `id`. */
export type NewProductBody = Omit<SaveBody, "id"> & {
  id?: string;
  /** The id this form gives its product, so a save sent twice makes one product. */
  newId?: string;
};

/** A new product's first stock, added to the ledger the way the web back office adds it. */
export interface OpeningStock {
  productVariantId: string;
  quantityDelta: number;
  movementType: "opening_balance";
  reason: string;
}

/** As drawn: empty, VAT on the cost, on AirPlus, not on Shopee. */
export function blankForm(carry?: Carry | null): ProductForm {
  return {
    name: "",
    code: "",
    description: "",
    cost: "",
    vat: true,
    den: "",
    mechanic: "",
    airplus: "",
    shopee: "",
    lazada: "",
    thaimart: "",
    sellable: 0,
    held: 0,
    fitments: carry ? carry.fitments.map((f) => ({ ...f })) : [],
    brand: carry?.brand ?? null,
    usage: carry?.usage ?? null,
    type: carry?.type ?? null,
    weightKg: "",
    widthCm: "",
    lengthCm: "",
    heightCm: "",
    onAirplus: true,
    onShopee: false,
    onLazada: false,
    onThaimart: false,
    descLinked: true,
  };
}

export function carryFrom(f: ProductForm): Carry | null {
  if (!f.brand && !f.usage && !f.type && f.fitments.length === 0) return null;
  return { brand: f.brand, usage: f.usage, type: f.type, fitments: f.fitments };
}

function label(list: readonly Named[] | undefined, name: string): Phrase {
  const hit = list?.find((a) => a.name === name);
  return hit ? attrLabel(hit) : { th: name, en: name };
}

/** "DENSO · คอมเพรสเซอร์ · 2 รุ่นรถ" — brand and part name as people read them, then the cars. */
export function carryLine(carry: Carry, attrs: Attributes | null): Phrase {
  const parts: Phrase[] = [];
  if (carry.brand) parts.push(label(attrs?.brands, carry.brand));
  if (carry.type) parts.push(label(attrs?.types, carry.type));
  const n = carry.fitments.length;
  if (n > 0) parts.push({ th: `${n} รุ่นรถ`, en: `${n} car model${n === 1 ? "" : "s"}` });
  return {
    th: parts.map((p) => p.th).join(" · "),
    en: parts.map((p) => p.en).join(" · "),
  };
}

/** A product that is not saved yet, so the edit form's save rules can build its body. */
const NOT_SAVED: ProductDetail = {
  product: {
    id: "",
    productRef: "",
    name: "",
    description: null,
    status: "draft",
    imageKey: null,
    shopeeListed: 0,
    shopeeItemId: null,
    weightGrams: 0,
    widthMm: null,
    lengthMm: null,
    heightMm: null,
    brandName: null,
    typeName: null,
    usageName: null,
    updatedAt: null,
  },
  variantId: null,
  barcode: null,
  onHand: 0,
  held: 0,
  fitments: [],
  pricing: null,
  images: [],
};

/**
 * The body for a draft save or for บันทึก. The first save carries the id this form gives the product,
 * so one whose answer was lost is found again and not taken for another product with that code; the
 * draft row's id goes on every save after it.
 *
 * Once the draft row exists, the server lets only the owner change its channels or sell prices.
 * So, as on แก้ไข, an admin's product is saved with the cost but no sell prices and waits off sale
 * (a draft) for the owner; the owner's goes live on AirPlus or is kept off sale (paused).
 */
export function addBody(
  f: ProductForm,
  rights: EditRights,
  draftId: string | null,
  finished: boolean,
  newId: string,
): NewProductBody {
  const { id: _none, ...body } = saveBody(NOT_SAVED, f, rights);
  const owner = finished && rights.channels;
  return {
    ...(draftId ? { id: draftId } : { newId }),
    ...body,
    status: owner ? (f.onAirplus ? "active" : "paused") : "draft",
    shopeeListed: owner && f.onShopee,
    lazadaListed: owner && f.onLazada,
    thaimartListed: owner && f.onThaimart,
  };
}

/**
 * The first stock: ขายได้ and งานนอก both come in as the opening stock, then the งานนอก part goes out
 * on its job, so the shelf shows ขายได้ and the job shows งานนอก.
 */
export function openingMoves(
  variantId: string,
  f: Pick<ProductForm, "sellable" | "held">,
): { adjust: OpeningStock | null; hold: HoldLine | null } {
  const total = f.sellable + f.held;
  return {
    adjust:
      total > 0
        ? {
            productVariantId: variantId,
            quantityDelta: total,
            movementType: "opening_balance",
            reason: "added on the phone's add-product page",
          }
        : null,
    hold: f.held > 0 ? { productVariantId: variantId, takeAway: f.held, bringBack: 0 } : null,
  };
}

/** The moves for a new product's stock: its opening stock, or a change to it before the next try. */
export function newStockMoves(
  variantId: string,
  before: { onHand: number; held: number },
  f: Pick<ProductForm, "sellable" | "held">,
): { adjust: OpeningStock | StockCount | null; hold: HoldLine | null } {
  if (before.onHand === 0 && before.held === 0) return openingMoves(variantId, f);
  return twoNumberMoves(variantId, before, f, "changed on the phone's add-product page");
}

/** A draft needs a name and a code no other product has, and nothing typed wrong. */
export function draftReady(f: ProductForm, codeTaken: boolean): boolean {
  return (
    f.name.trim() !== "" &&
    f.code.trim() !== "" &&
    !codeTaken &&
    Object.keys(validateForm(f)).length === 0
  );
}

/** What a draft save writes; stock and photos wait for บันทึก, so they are not part of it. */
export function draftKey(f: ProductForm): string {
  const { sellable: _s, held: _h, ...saved } = f;
  return JSON.stringify(saved);
}

/** Name and code missing together read as one line under them, as drawn. */
export function nameCodeProblem(errors: FormErrors): Phrase | null {
  if (errors.name && errors.code) {
    return { th: "ต้องมีชื่อสินค้าและรหัสสินค้า", en: "A product needs a name and a code" };
  }
  return errors.name ?? errors.code ?? null;
}

function modelTh(cars: CarBrand[] | null, f: Fitment): string | null {
  const brand = cars?.find((b) => b.name === f.carBrand);
  return brand?.models.find((m) => m.name === f.carModel)?.nameTh ?? null;
}

/**
 * ตั้งชื่อให้อัตโนมัติ: the shop's name pattern (packages/core productNaming) from the part name in
 * Thai, the cars and the brand and code. Null when the part name, a car or the code is missing.
 */
export function autoName(
  f: ProductForm,
  attrs: Attributes | null,
  cars: CarBrand[] | null,
): string | null {
  const input = {
    typeNameTh: f.type ? label(attrs?.types, f.type).th : null,
    fitments: f.fitments.map((car) => ({
      carBrand: car.carBrand,
      carModel: car.carModel,
      carModelTh: modelTh(cars, car),
    })),
    brandName: f.brand ? label(attrs?.brands, f.brand).en : null,
    productRef: f.code,
  };
  return canBuildProductName(input) ? buildProductName(input) : null;
}
